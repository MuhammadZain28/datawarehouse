from pathlib import Path
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.services.report_service import ReportService
from app.api.v1.auth import get_current_admin

router = APIRouter(prefix="/reports", tags=["Reports & Exports"])


class GenerateReportRequest(BaseModel):
    report_type: str  # student_roster, low_attendance, exam_performance, fee_summary, etl_summary
    format: str       # csv, pdf
    filters: dict[str, Any] | None = None


@router.post("/generate")
def generate_report(
    req: GenerateReportRequest,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Generate analytical PDF or CSV report and record in management.report_runs."""
    if admin["role"] == "school_admin" and req.report_type == "etl_summary":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Data Admin access required")
    service = ReportService(db)
    try:
        res = service.generate_report(
            report_type=req.report_type,
            export_format=req.format,
            filters=req.filters,
            actor=admin["username"]
        )
        return res
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Report error: {str(e)}")


@router.get("/history")
def get_report_runs(
    limit: int = 50,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """List historical report runs and download links."""
    rows = db.execute(
        text("""
            SELECT report_run_id, report_type, filters, format, file_path, generated_at
            FROM management.report_runs
            WHERE (:include_etl_summary OR report_type <> 'etl_summary')
            ORDER BY generated_at DESC
            LIMIT :limit;
        """),
        {"limit": limit, "include_etl_summary": admin["role"] == "data_admin"}
    ).fetchall()

    return [
        {
            "report_run_id": r[0],
            "report_type": r[1],
            "filters": r[2],
            "format": r[3],
            "filename": Path(r[4]).name if r[4] else None,
            "generated_at": r[5].isoformat() if r[5] else None,
        }
        for r in rows
    ]


@router.get("/download/{report_run_id}")
def download_report(
    report_run_id: int,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Download the generated report file."""
    row = db.execute(
        text("SELECT file_path, format, report_type FROM management.report_runs WHERE report_run_id = :id;"),
        {"id": report_run_id}
    ).fetchone()

    if not row or not row[0]:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report file not found")
    if admin["role"] == "school_admin" and row[2] == "etl_summary":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Data Admin access required")

    file_path = Path(row[0])
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File on disk has been moved or cleaned up")

    media_type = "application/pdf" if row[1] == "pdf" else "text/csv"
    return FileResponse(
        path=file_path,
        media_type=media_type,
        filename=file_path.name
    )

