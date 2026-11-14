from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.api.v1 import auth, etl, dashboard, reports, alerts, ask_data

app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.0.0",
    description="School Data Warehouse & Business Intelligence (DWBI) API with automated ETL cleaning and analytical dashboards."
)

# CORS configuration for desktop Tauri frontend and local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:1420",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:1420",
        "tauri://localhost",
        "https://tauri.localhost",
        "*",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API v1 Routers
app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(etl.router, prefix=settings.API_V1_PREFIX)
app.include_router(dashboard.router, prefix=settings.API_V1_PREFIX)
app.include_router(reports.router, prefix=settings.API_V1_PREFIX)
app.include_router(alerts.router, prefix=settings.API_V1_PREFIX)
app.include_router(ask_data.router, prefix=settings.API_V1_PREFIX)


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "project": settings.PROJECT_NAME,
        "version": "1.0.0",
    }


@app.get("/")
def root():
    return {
        "message": "Welcome to School DWBI System API",
        "docs": "/docs",
        "health": "/health",
    }

