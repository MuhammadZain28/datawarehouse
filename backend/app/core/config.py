from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator


class Settings(BaseSettings):
    PROJECT_NAME: str = "School DWBI Backend"
    API_V1_PREFIX: str = "/api/v1"
    
    # Database connections
    DATABASE_URL: str = "postgresql+psycopg://postgres:adb172@localhost:5432/school_datawarehouse"
    READONLY_DATABASE_URL: str | None = None
    
    # Storage configuration
    BASE_DIR: Path = Path(__file__).resolve().parent.parent.parent
    STORAGE_DIR: Path = BASE_DIR / "storage" / "uploads"
    REPORTS_DIR: Path = BASE_DIR / "storage" / "reports"
    
    # Security & Sessions
    SECRET_KEY: str = "school-dwbi-insecure-secret-key-change-in-production"
    SESSION_TIMEOUT_MINUTES: int = 30
    MAX_FAILED_LOGINS: int = 5

    # Optional administrator bootstrap credentials; consumed only by `seed-admins`.
    DATA_ADMIN_USERNAME: str | None = None
    DATA_ADMIN_EMAIL: str | None = None
    DATA_ADMIN_PASSWORD: str | None = None
    SCHOOL_ADMIN_USERNAME: str | None = None
    SCHOOL_ADMIN_EMAIL: str | None = None
    SCHOOL_ADMIN_PASSWORD: str | None = None
    
    # Data Quality & Thresholds
    ATTENDANCE_THRESHOLD_PCT: float = 75.0
    LATE_COUNTS_AS_PRESENT: bool = True
    
    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def assemble_db_connection(cls, v: str) -> str:
        if isinstance(v, str) and v.startswith("postgresql://"):
            return v.replace("postgresql://", "postgresql+psycopg://", 1)
        return v

    @field_validator("READONLY_DATABASE_URL", mode="before")
    @classmethod
    def assemble_readonly_db_connection(cls, v: str | None) -> str | None:
        if isinstance(v, str) and v.startswith("postgresql://"):
            return v.replace("postgresql://", "postgresql+psycopg://", 1)
        return v

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parent.parent.parent / ".env.local",
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()
# Ensure storage directories exist
settings.STORAGE_DIR.mkdir(parents=True, exist_ok=True)
settings.REPORTS_DIR.mkdir(parents=True, exist_ok=True)

