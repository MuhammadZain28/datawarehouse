"""Replace the singleton admin account with role-based admin accounts.

Revision ID: 0002_admin_roles
"""

from alembic import op

revision = "0002_admin_roles"
down_revision = "0001_schema_baseline"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        ALTER TABLE management.admin_account
        ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'data_admin';
    """)
    op.execute("""
        ALTER TABLE management.admin_account
        DROP CONSTRAINT IF EXISTS admin_account_singleton,
        DROP CONSTRAINT IF EXISTS admin_account_one_row,
        DROP CONSTRAINT IF EXISTS admin_account_role_check;
    """)
    op.execute("ALTER TABLE management.admin_account DROP COLUMN IF EXISTS singleton;")
    op.execute("""
        ALTER TABLE management.admin_account
        ADD CONSTRAINT admin_account_role_check
        CHECK (role IN ('data_admin', 'school_admin'));
    """)


def downgrade():
    op.execute("""
        DO $$
        BEGIN
            IF (SELECT count(*) FROM management.admin_account) > 1 THEN
                RAISE EXCEPTION 'Cannot restore the singleton admin model';
            END IF;
        END $$;
    """)
    op.execute("""
        ALTER TABLE management.admin_account
        ADD COLUMN singleton boolean NOT NULL DEFAULT true;
    """)
    op.execute("""
        ALTER TABLE management.admin_account
        ADD CONSTRAINT admin_account_singleton CHECK (singleton),
        ADD CONSTRAINT admin_account_one_row UNIQUE (singleton);
    """)
    op.execute("ALTER TABLE management.admin_account DROP COLUMN role;")

if __name__ == "__main__":
    upgrade()