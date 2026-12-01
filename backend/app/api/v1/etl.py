from typing import Any
from fastapi import APIRouter, Depends, File, Form, UploadFile, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.etl.constants import ENTITY_DEPENDENCY_ORDER, ENTITY_SCHEMAS
from app.etl.pipeline import ETLPipeline
from app.api.v1.auth import get_current_admin, require_data_admin

router = APIRouter(prefix="/etl", tags=["ETL Pipeline"])


class ValidateRequest(BaseModel):
    import_file_id: int
    column_mapping: dict[str, str] | None = None


class ApproveRequest(BaseModel):
    import_file_id: int
    run_id: int


class RejectionRepairRequest(BaseModel):
    payload: dict[str, Any]
    apply: bool = False


@router.get("/entities")
def get_loadable_entities(admin: dict = Depends(get_current_admin)):
    """
    Returns the 15 loadable entities in dependency order,
    along with their expected fields, types, required flags, and natural keys.
    """
    entities_info = []
    for entity in ENTITY_DEPENDENCY_ORDER:
        schema = ENTITY_SCHEMAS.get(entity, {})
        entities_info.append({
            "name": entity,
            "natural_keys": schema.get("natural_keys", []),
            "fields": schema.get("fields", {}),
        })
    return {
        "dependency_order": ENTITY_DEPENDENCY_ORDER,
        "entities": entities_info,
    }


@router.post("/upload")
async def upload_file(
    target_entity: str = Form(...),
    file: UploadFile = File(...),
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """
    Step 1 & 2: Upload CSV or XLSX file, check SHA-256 for duplicates,
    inspect headers, suggest column mapping, and return a preview sample.
    """
    pipeline = ETLPipeline(db)
    contents = await file.read()
    filename = file.filename or "upload.csv"

    try:
        result = pipeline.upload_file(
            original_filename=filename,
            file_bytes=contents,
            target_entity=target_entity
        )
        if admin["role"] == "school_admin":
            for key in ("rows_total", "rows_valid", "rows_rejected"):
                result.pop(key, None)
        return result
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Upload error: {str(e)}")


@router.post("/validate")
def validate_import(
    req: ValidateRequest,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """
    Step 3-6: Map columns, stage raw records into staging.raw_records,
    clean and normalize, execute validation rules, and record rejections.
    """
    pipeline = ETLPipeline(db)
    try:
        summary = pipeline.validate_and_stage(
            import_file_id=req.import_file_id,
            column_mapping=req.column_mapping
        )
        if admin["role"] == "school_admin":
            return {
                "run_id": summary["run_id"],
                "import_file_id": summary["import_file_id"],
                "target_entity": summary["target_entity"],
                "valid_records": summary["valid_records"],
                "column_mapping": summary["column_mapping"],
            }
        return summary
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Validation error: {str(e)}")


@router.post("/approve")
def approve_and_load(
    req: ApproveRequest,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """
    Step 7-11: Confirm approval, load valid records into source tables idempotently,
    transform into warehouse dimensions & facts, reconcile, and close ETL run.
    """
    pipeline = ETLPipeline(db)
    try:
        result = pipeline.approve_and_load(
            import_file_id=req.import_file_id,
            run_id=req.run_id
        )
        if admin["role"] == "school_admin":
            result["metrics"] = {
                key: result["metrics"][key]
                for key in ("records_inserted", "records_updated", "records_unchanged")
            }
        return result
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"ETL Execution error: {str(e)}")


@router.get("/history")
def get_import_history(
    limit: int = 50,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """List historical file imports and their outcomes."""
    rows = db.execute(
        text("""
            SELECT import_file_id, target_entity, original_filename, file_sha256,
                   size_bytes, status, rows_total, rows_valid, rows_rejected,
                   error_message, uploaded_at, approved_at, processed_at
            FROM management.import_files
            ORDER BY uploaded_at DESC
            LIMIT :limit;
        """),
        {"limit": limit}
    ).fetchall()

    return [
        {
            "import_file_id": r[0],
            "target_entity": r[1],
            "original_filename": r[2],
            "file_sha256": r[3],
            "size_bytes": r[4],
            "status": r[5],
            "rows_total": r[6] if admin["role"] == "data_admin" else None,
            "rows_valid": r[7] if admin["role"] == "data_admin" else None,
            "rows_rejected": r[8] if admin["role"] == "data_admin" else None,
            "error_message": r[9] if admin["role"] == "data_admin" else None,
            "uploaded_at": r[10].isoformat() if r[10] else None,
            "approved_at": r[11].isoformat() if r[11] else None,
            "processed_at": r[12].isoformat() if r[12] else None,
        }
        for r in rows
    ]


@router.get("/runs")
def get_etl_runs(
    limit: int = 50,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """List ETL job runs with execution times and record metrics."""
    rows = db.execute(
        text("""
            SELECT run_id, source_name, triggered_by, status, started_at, finished_at,
                   records_read, records_inserted, records_updated, records_rejected,
                   error_summary, duration
            FROM management.etl_job_runs
            ORDER BY started_at DESC
            LIMIT :limit;
        """),
        {"limit": limit}
    ).fetchall()

    return [
        {
            "run_id": r[0],
            "source_name": r[1],
            "triggered_by": r[2],
            "status": r[3],
            "started_at": r[4].isoformat() if r[4] else None,
            "finished_at": r[5].isoformat() if r[5] else None,
            "records_read": r[6],
            "records_inserted": r[7],
            "records_updated": r[8],
            "records_rejected": r[9] if admin["role"] == "data_admin" else None,
            "error_summary": r[10] if admin["role"] == "data_admin" else None,
            "duration": str(r[11]) if r[11] else None,
        }
        for r in rows
    ]


@router.get("/runs/{run_id}/rejections")
def get_run_rejections(
    run_id: int,
    limit: int = 100,
    admin: dict = Depends(require_data_admin),
    db: Session = Depends(get_db)
):
    """Inspect rejected records for an ETL run with rule codes and payloads."""
    rows = db.execute(
        text("""
            SELECT rejected_id, entity, row_number, rule_code, reason, payload, is_resolved, rejected_at
            FROM staging.rejected_records
            WHERE etl_run_id = :run_id
            ORDER BY row_number
            LIMIT :limit;
        """),
        {"run_id": run_id, "limit": limit}
    ).fetchall()

    return [
        {
            "rejected_id": r[0],
            "entity": r[1],
            "row_number": r[2],
            "rule_code": r[3],
            "reason": r[4],
            "payload": r[5],
            "is_resolved": r[6],
            "rejected_at": r[7].isoformat() if r[7] else None,
        }
        for r in rows
    ]


@router.post("/rejections/{rejected_id}/repair")
def repair_rejection(
    rejected_id: int,
    req: RejectionRepairRequest,
    admin: dict = Depends(require_data_admin),
    db: Session = Depends(get_db)
):
    """Validate a corrected rejection, or load it after explicit confirmation."""
    pipeline = ETLPipeline(db)
    try:
        return pipeline.repair_rejected_record(
            rejected_id=rejected_id,
            corrected_payload=req.payload,
            apply=req.apply,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Repair error: {str(e)}")


@router.post("/rejections/{rejected_id}/resolve")
def resolve_rejection(
    rejected_id: int,
    admin: dict = Depends(require_data_admin),
    db: Session = Depends(get_db)
):
    """Retain the legacy manual resolution action for already-reviewed records."""
    result = db.execute(
        text("""
            UPDATE staging.rejected_records
            SET is_resolved = true
            WHERE rejected_id = :id AND NOT is_resolved
            RETURNING rejected_id;
        """),
        {"id": rejected_id}
    ).scalar()
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rejected record not found or already resolved")
    db.commit()
    return {"message": f"Rejected record #{rejected_id} marked as resolved"}


@router.get("/reconciliation")
def get_reconciliation_summary(
    limit: int = 50,
    admin: dict = Depends(require_data_admin),
    db: Session = Depends(get_db)
):
    """List ETL reconciliation records comparing expected vs loaded counts."""
    rows = db.execute(
        text("""
            SELECT r.reconciliation_id, r.run_id, r.entity, r.expected_count, r.loaded_count,
                   r.is_match, jr.started_at, jr.source_name
            FROM management.etl_reconciliation r
            JOIN management.etl_job_runs jr ON jr.run_id = r.run_id
            ORDER BY jr.started_at DESC
            LIMIT :limit;
        """),
        {"limit": limit}
    ).fetchall()

    return [
        {
            "reconciliation_id": r[0],
            "run_id": r[1],
            "entity": r[2],
            "expected_count": r[3],
            "loaded_count": r[4],
            "is_match": r[5],
            "started_at": r[6].isoformat() if r[6] else None,
            "source_name": r[7],
        }
        for r in rows
    ]

