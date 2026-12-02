# Backend setup

## Backend environment

Copy `.env.example` to `.env` in the `backend` directory and replace the
database credentials and `SECRET_KEY` placeholder. The backend loads settings
through Pydantic Settings (without calling `load_dotenv`); process environment
variables take precedence, and `.env` takes precedence over a legacy
`.env.local` file.

All required settings must be present before the backend starts. Verify the
configuration without printing its values:

```powershell
uv run python -c "from app.core.config import settings; print('Backend configuration loaded')"
```

## Database migrations

For a new database, configure both `DATABASE_URL` and `READONLY_DATABASE_URL`,
then run:

```powershell
uv run alembic upgrade head
```

For a database created from the previous `database/Schema.sql`, mark its existing schema as the baseline and apply the administrator-role migration:

```powershell
uv run alembic stamp 0001_schema_baseline
uv run alembic upgrade head
```

The role migration promotes any existing administrator to `data_admin`. Back up the database before applying migrations.

## Seed administrator accounts

Set these six optional values in `backend/.env` or the backend process
environment. Use distinct usernames and emails, and passwords of at least eight
characters:

```text
DATA_ADMIN_USERNAME=
DATA_ADMIN_EMAIL=
DATA_ADMIN_PASSWORD=
SCHOOL_ADMIN_USERNAME=
SCHOOL_ADMIN_EMAIL=
SCHOOL_ADMIN_PASSWORD=
```

Then seed both accounts:

```powershell
uv run python -m app.cli seed-admins
```

The command stores Argon2id hashes, does not overwrite existing matching accounts, and never prints passwords. `python -m app.cli create-admin --role data_admin` and `--role school_admin` remain available for interactive one-account setup.

Data Admins can access all application functionality. School Admins can use school analytics and imports but cannot access data-quality reports or alerts, rejection details, reconciliation results, or ETL quality reports.