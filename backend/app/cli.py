import sys
import argparse
import getpass
from sqlalchemy import text
from app.database.session import SessionLocal
from app.core.security import hash_password


def create_admin(username: str | None = None, email: str | None = None, password: str | None = None):
    """Bootstrap command to create the single administrator account."""
    db = SessionLocal()
    try:
        # Check if an admin already exists
        existing = db.execute(text("SELECT count(*) FROM management.admin_account;")).scalar()
        if existing and existing > 0:
            print("ERROR: An administrator account already exists. Only one administrator is permitted.")
            sys.exit(1)
        
        if not username:
            print("=== School DWBI System: Administrator Bootstrap ===")
            username = input("Enter admin username: ").strip()
        if not username:
            print("ERROR: Username cannot be blank.")
            sys.exit(1)
            
        if not email:
            email = input("Enter admin email: ").strip()
        if not email or "@" not in email:
            print("ERROR: Valid email is required.")
            sys.exit(1)
            
        if not password:
            pwd1 = getpass.getpass("Enter admin password: ")
            if len(pwd1) < 8:
                print("ERROR: Password must be at least 8 characters.")
                sys.exit(1)
            pwd2 = getpass.getpass("Confirm admin password: ")
            if pwd1 != pwd2:
                print("ERROR: Passwords do not match.")
                sys.exit(1)
            password = pwd1
        elif len(password) < 8:
            print("ERROR: Password must be at least 8 characters.")
            sys.exit(1)
            
        pw_hash = hash_password(password)
        
        db.execute(
            text("""
                INSERT INTO management.admin_account (username, email, password_hash)
                VALUES (:username, :email, :password_hash);
            """),
            {"username": username, "email": email, "password_hash": pw_hash}
        )
        
        # Log to audit_log
        db.execute(
            text("""
                INSERT INTO management.audit_log (event_type, success, actor, entity_type, entity_id, details)
                VALUES ('config_change', true, 'system_bootstrap', 'admin_account', :username, '{"action": "create_initial_admin"}'::jsonb);
            """),
            {"username": username}
        )
        
        db.commit()
        print(f"SUCCESS: Administrator '{username}' created successfully!")
    except Exception as e:
        db.rollback()
        print(f"ERROR: Failed to create admin: {e}")
        sys.exit(1)
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description="School DWBI CLI")
    subparsers = parser.add_subparsers(dest="command")
    
    admin_parser = subparsers.add_parser("create-admin", help="Create the single administrator account")
    admin_parser.add_argument("--username", "-u", type=str, help="Admin username")
    admin_parser.add_argument("--email", "-e", type=str, help="Admin email")
    admin_parser.add_argument("--password", "-p", type=str, help="Admin password")
    
    args = parser.parse_args()
    if args.command == "create-admin":
        create_admin(args.username, args.email, args.password)
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()
