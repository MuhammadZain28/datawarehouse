from pathlib import Path

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    PROJECT_NAME: str
    API_V1_PREFIX: str

    DATABASE_URL: str
    READONLY_DATABASE_URL: str

    STORAGE_DIR: Path
    REPORTS_DIR: Path

    SECRET_KEY: SecretStr
    SESSION_TIMEOUT_MINUTES: int
    MAX_FAILED_LOGINS: int

    DATA_ADMIN_USERNAME: str | None = None
    DATA_ADMIN_EMAIL: str | None = None
    DATA_ADMIN_PASSWORD: str | None = None
    SCHOOL_ADMIN_USERNAME: str | None = None
    SCHOOL_ADMIN_EMAIL: str | None = None
    SCHOOL_ADMIN_PASSWORD: str | None = None

    ATTENDANCE_THRESHOLD_PCT: float
    LATE_COUNTS_AS_PRESENT: bool

    @field_validator("DATABASE_URL", "READONLY_DATABASE_URL", mode="before")
    @classmethod
    def assemble_db_connection(cls, value: str) -> str:
        if value.startswith("postgresql://"):
            return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value

    @field_validator("STORAGE_DIR", "REPORTS_DIR", mode="before")
    @classmethod
    def resolve_storage_path(cls, value: str | Path) -> Path:
        path = Path(value).expanduser()
        return path if path.is_absolute() else BACKEND_DIR / path

    model_config = SettingsConfigDict(
        env_file=(BACKEND_DIR / ".env.local", BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
settings.STORAGE_DIR.mkdir(parents=True, exist_ok=True)
settings.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
