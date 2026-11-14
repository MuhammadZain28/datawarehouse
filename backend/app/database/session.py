from typing import Generator
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from app.core.config import settings

engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Readonly connection for Ask the Data
readonly_url = settings.READONLY_DATABASE_URL or settings.DATABASE_URL
readonly_engine = create_engine(
    readonly_url,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
)
ReadonlySessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=readonly_engine)


def get_db() -> Generator[Session, None, None]:
    """Dependency that provides a transactional database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_readonly_db() -> Generator[Session, None, None]:
    """Dependency that provides a read-only database session."""
    db = ReadonlySessionLocal()
    try:
        yield db
    finally:
        db.close()

