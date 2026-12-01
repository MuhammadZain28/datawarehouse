"""Install the database contract from database/Schema.sql.

Revision ID: 0001_schema_baseline
"""

from pathlib import Path

from alembic import op

revision = "0001_schema_baseline"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    schema_file = Path(__file__).resolve().parents[3] / "database" / "Schema.sql"
    schema_sql = schema_file.read_text(encoding="utf-8")
    schema_sql = schema_sql.split("BEGIN;", 1)[1].rsplit("COMMIT;", 1)[0]
    driver_connection = op.get_bind().connection.driver_connection
    driver_connection.execute(schema_sql, prepare=False)


def downgrade():
    raise RuntimeError(
        "The schema baseline is irreversible; restore the database from a backup."
    )
