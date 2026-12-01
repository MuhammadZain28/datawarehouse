from datetime import datetime, timezone, timedelta
from typing import Annotated, Literal
from fastapi import APIRouter, Depends, HTTPException, Header, status
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.core.config import settings
from app.core.security import verify_password, hash_password, generate_session_token, hash_token

router = APIRouter(prefix="/auth", tags=["Authentication"])


class LoginRequest(BaseModel):
    username_or_email: str
    password: str


class PasswordChangeRequest(BaseModel):
    old_password: str
    new_password: str


class AdminResponse(BaseModel):
    admin_id: int
    username: str
    email: str
    role: Literal["data_admin", "school_admin"]
    last_login_at: str | None


def get_current_admin(
    authorization: Annotated[str | None, Header()] = None,
    x_session_token: Annotated[str | None, Header()] = None,
    db: Session = Depends(get_db)
) -> dict:
    """Dependency that authenticates admin via Bearer token or X-Session-Token header."""
    token = None
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split("Bearer ", 1)[1].strip()
    elif x_session_token:
        token = x_session_token.strip()

    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session token missing or invalid",
            headers={"WWW-Authenticate": "Bearer"},
        )

    t_hash = hash_token(token)
    session_row = db.execute(
        text("""
            SELECT s.session_id, s.admin_id, s.expires_at, s.revoked_at,
                   a.username, a.email, a.is_active, a.role
            FROM management.admin_sessions s
            JOIN management.admin_account a ON a.admin_id = s.admin_id
            WHERE s.token_hash = :thash;
        """),
        {"thash": t_hash}
    ).fetchone()

    if not session_row:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session token")

    session_id, admin_id, expires_at, revoked_at, username, email, is_active, role = session_row

    if revoked_at is not None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session has been revoked")

    now = datetime.now(timezone.utc)
    if expires_at < now:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session has expired")

    if not is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin account is disabled")

    return {
        "admin_id": admin_id,
        "username": username,
        "email": email,
        "role": role,
        "session_id": str(session_id),
        "token_hash": t_hash,
    }


def require_data_admin(admin: dict = Depends(get_current_admin)) -> dict:
    """Restrict data-quality administration endpoints to Data Admins."""
    if admin["role"] != "data_admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Data Admin access required")
    return admin


@router.post("/login")
def login(req: LoginRequest, db: Session = Depends(get_db)):
    """Sign in an administrator account."""
    admin = db.execute(
        text("""
            SELECT admin_id, username, email, password_hash, is_active,
                   failed_login_count, locked_until, role
            FROM management.admin_account
            WHERE username = :identifier OR email = :identifier;
        """),
        {"identifier": req.username_or_email.strip()}
    ).fetchone()

    if not admin:
        # Record failed attempt in audit_log
        db.execute(
            text("""
                INSERT INTO management.audit_log (event_type, success, actor, entity_type, details)
                VALUES ('login_failed', false, 'anonymous', 'admin_account', '{"reason": "unknown_account"}'::jsonb);
            """)
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    admin_id, username, email, pw_hash, is_active, failed_count, locked_until, role = admin

    if not is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated")

    now = datetime.now(timezone.utc)
    if locked_until and locked_until > now:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=f"Account locked until {locked_until}")

    if not verify_password(req.password, pw_hash):
        new_failed = failed_count + 1
        lock_clause = ""
        lock_until_val = None
        if new_failed >= settings.MAX_FAILED_LOGINS:
            lock_until_val = now + timedelta(minutes=15)
            lock_clause = ", locked_until = :locked_until"

        db.execute(
            text(f"""
                UPDATE management.admin_account
                SET failed_login_count = :failed {lock_clause}
                WHERE admin_id = :id;
            """),
            {"failed": new_failed, "locked_until": lock_until_val, "id": admin_id}
        )
        db.execute(
            text("""
                INSERT INTO management.audit_log (event_type, success, actor, entity_type, entity_id, details)
                VALUES ('login_failed', false, :actor, 'admin_account', :id, '{"reason": "wrong_password"}'::jsonb);
            """),
            {"actor": username, "id": str(admin_id)}
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    # Success: reset failed logins & update last_login_at
    token = generate_session_token()
    t_hash = hash_token(token)
    expires_at = now + timedelta(minutes=settings.SESSION_TIMEOUT_MINUTES)

    db.execute(
        text("""
            UPDATE management.admin_account
            SET failed_login_count = 0, locked_until = NULL, last_login_at = now()
            WHERE admin_id = :id;
        """),
        {"id": admin_id}
    )

    db.execute(
        text("""
            INSERT INTO management.admin_sessions (admin_id, token_hash, expires_at)
            VALUES (:admin_id, :thash, :expires_at);
        """),
        {"admin_id": admin_id, "thash": t_hash, "expires_at": expires_at}
    )

    db.execute(
        text("""
            INSERT INTO management.audit_log (event_type, success, actor, entity_type, entity_id, details)
            VALUES ('login', true, :actor, 'admin_account', :id, '{}'::jsonb);
        """),
        {"actor": username, "id": str(admin_id)}
    )
    db.commit()

    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": expires_at.isoformat(),
        "admin": {
            "admin_id": admin_id,
            "username": username,
            "email": email,
            "role": role,
        }
    }


@router.post("/logout")
def logout(admin: dict = Depends(get_current_admin), db: Session = Depends(get_db)):
    """Revoke active administrator session."""
    db.execute(
        text("UPDATE management.admin_sessions SET revoked_at = now() WHERE token_hash = :thash;"),
        {"thash": admin["token_hash"]}
    )
    db.execute(
        text("""
            INSERT INTO management.audit_log (event_type, success, actor, entity_type, entity_id, details)
            VALUES ('logout', true, :actor, 'admin_account', :id, '{}'::jsonb);
        """),
        {"actor": admin["username"], "id": str(admin["admin_id"])}
    )
    db.commit()
    return {"message": "Logged out successfully"}


@router.get("/me", response_model=AdminResponse)
def get_me(admin: dict = Depends(get_current_admin), db: Session = Depends(get_db)):
    """Get current logged in administrator profile."""
    res = db.execute(
        text("SELECT admin_id, username, email, role, last_login_at FROM management.admin_account WHERE admin_id = :id;"),
        {"id": admin["admin_id"]}
    ).fetchone()
    return {
        "admin_id": res[0],
        "username": res[1],
        "email": res[2],
        "role": res[3],
        "last_login_at": res[4].isoformat() if res[4] else None,
    }


@router.post("/change-password")
def change_password(
    req: PasswordChangeRequest,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Change administrator password."""
    row = db.execute(
        text("SELECT password_hash FROM management.admin_account WHERE admin_id = :id;"),
        {"id": admin["admin_id"]}
    ).fetchone()

    if not verify_password(req.old_password, row[0]):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password incorrect")

    if len(req.new_password) < 8:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="New password must be at least 8 characters")

    new_hash = hash_password(req.new_password)
    db.execute(
        text("""
            UPDATE management.admin_account
            SET password_hash = :phash, password_changed_at = now()
            WHERE admin_id = :id;
        """),
        {"phash": new_hash, "id": admin["admin_id"]}
    )
    db.execute(
        text("""
            INSERT INTO management.audit_log (event_type, success, actor, entity_type, entity_id, details)
            VALUES ('password_change', true, :actor, 'admin_account', :id, '{}'::jsonb);
        """),
        {"actor": admin["username"], "id": str(admin["admin_id"])}
    )
    db.commit()
    return {"message": "Password updated successfully"}

