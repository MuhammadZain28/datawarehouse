import argparse
import getpass
import sys

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.database.session import SessionLocal

ADMIN_ROLES = ("data_admin", "school_admin")


def _insert_admin(
    db: Session, username: str, email: str, password: str, role: str
) -> bool:
    existing = db.execute(
        text("""
            SELECT username, email, role
            FROM management.admin_account
            WHERE username = :username OR email = :email;
        """),
        {"username": username, "email": email},
    ).fetchone()
    if existing:
        if (
            existing[0].casefold() == username.casefold()
            and existing[1].casefold() == email.casefold()
            and existing[2] == role
        ):
            return False
        raise ValueError(f"Account username/email conflict for role '{role}'.")

    db.execute(
        text("""
            INSERT INTO management.admin_account (username, email, password_hash, role)
            VALUES (:username, :email, :password_hash, :role);
        """),
        {
            "username": username,
            "email": email,
            "password_hash": hash_password(password),
            "role": role,
        },
    )
    db.execute(
        text("""
            INSERT INTO management.audit_log (
                event_type, success, actor, entity_type, entity_id, details
            )
            VALUES (
                'config_change', true, 'system_bootstrap', 'admin_account', :username,
                jsonb_build_object('action', 'seed_admin', 'role', :role)
            );
        """),
        {"username": username, "role": role},
    )
    return True


def create_admin(
    username: str | None = None,
    email: str | None = None,
    password: str | None = None,
    role: str = "data_admin",
):
    """Create one administrator account interactively or from explicit arguments."""
    if role not in ADMIN_ROLES:
        print(f"ERROR: Role must be one of: {', '.join(ADMIN_ROLES)}.")
        sys.exit(1)

    if not username:
        username = input("Enter admin username: ").strip()
    else:
        username = username.strip()
    if not username:
        print("ERROR: Username cannot be blank.")
        sys.exit(1)

    if not email:
        email = input("Enter admin email: ").strip()
    else:
        email = email.strip()
    if not email or "@" not in email:
        print("ERROR: Valid email is required.")
        sys.exit(1)

    if not password:
        password = getpass.getpass("Enter admin password: ")
        if len(password) < 8:
            print("ERROR: Password must be at least 8 characters.")
            sys.exit(1)
        if password != getpass.getpass("Confirm admin password: "):
            print("ERROR: Passwords do not match.")
            sys.exit(1)
    elif len(password) < 8:
        print("ERROR: Password must be at least 8 characters.")
        sys.exit(1)

    db = SessionLocal()
    try:
        created = _insert_admin(db, username, email, password, role)
        if not created:
            print(
                f"Administrator '{username}' exists with role '{role}'; "
                "no changes made."
            )
            db.rollback()
            return
        db.commit()
        print(f"SUCCESS: Administrator '{username}' created with role '{role}'.")
    except (SQLAlchemyError, ValueError) as exc:
        db.rollback()
        print(f"ERROR: Failed to create administrator: {exc}")
        sys.exit(1)
    finally:
        db.close()


def seed_admins():
    """Seed both configured administrator roles.

    Existing accounts are not overwritten.
    """
    configured = [
        (
            settings.DATA_ADMIN_USERNAME,
            settings.DATA_ADMIN_EMAIL,
            settings.DATA_ADMIN_PASSWORD,
            "data_admin",
        ),
        (
            settings.SCHOOL_ADMIN_USERNAME,
            settings.SCHOOL_ADMIN_EMAIL,
            settings.SCHOOL_ADMIN_PASSWORD,
            "school_admin",
        ),
    ]
    configured = [
        (username.strip(), email.strip(), password, role)
        if username and email
        else (username, email, password, role)
        for username, email, password, role in configured
    ]
    for username, email, password, role in configured:
        if not username or not email or not password:
            print(
                "ERROR: Set DATA_ADMIN_USERNAME/EMAIL/PASSWORD and "
                "SCHOOL_ADMIN_USERNAME/EMAIL/PASSWORD in the backend environment."
            )
            sys.exit(1)
        if "@" not in email or len(password) < 8:
            print(f"ERROR: Invalid credentials configured for role '{role}'.")
            sys.exit(1)

    if (
        configured[0][0].casefold() == configured[1][0].casefold()
        or configured[0][1].casefold() == configured[1][1].casefold()
    ):
        print("ERROR: Admin roles need distinct usernames and emails.")
        sys.exit(1)

    db = SessionLocal()
    try:
        created = [
            _insert_admin(db, username, email, password, role)
            for username, email, password, role in configured
        ]
        db.commit()
        created_count = sum(created)
        print(
            f"SUCCESS: Created {created_count} account(s); "
            "matching existing accounts were unchanged."
        )
    except (SQLAlchemyError, ValueError) as exc:
        db.rollback()
        print(f"ERROR: Failed to seed administrator accounts: {exc}")
        sys.exit(1)
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description="School DWBI CLI")
    subparsers = parser.add_subparsers(dest="command")

    admin_parser = subparsers.add_parser(
        "create-admin", help="Create one administrator account"
    )
    admin_parser.add_argument("--username", "-u", type=str, help="Admin username")
    admin_parser.add_argument("--email", "-e", type=str, help="Admin email")
    admin_parser.add_argument("--password", "-p", type=str, help="Admin password")
    admin_parser.add_argument(
        "--role", choices=ADMIN_ROLES, default="data_admin", help="Administrator role"
    )
    subparsers.add_parser(
        "seed-admins",
        help="Seed both administrator roles from backend environment variables",
    )

    args = parser.parse_args()
    if args.command == "create-admin":
        create_admin(args.username, args.email, args.password, args.role)
    elif args.command == "seed-admins":
        seed_admins()
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()
