from sqlalchemy import text
from sqlalchemy.orm import Session
from app.etl.loader import LoadMetrics
from app.etl.validator import ValidationResult


class Reconciler:
    """Handles ETL reconciliation and run completion updates."""

    def __init__(self, db: Session):
        self.db = db

    def reconcile_and_finish_run(
        self,
        run_id: int,
        entity: str,
        validation_result: ValidationResult,
        load_metrics: LoadMetrics,
        error_summary: str | None = None
    ) -> dict:
        """
        Record reconciliation comparison between source expectations and loaded outcomes.
        Update parent management.etl_job_runs row.
        """
        expected_count = validation_result.total_records - validation_result.rejected_count
        loaded_count = load_metrics.total_loaded

        # Record in management.etl_reconciliation
        # Note: is_match is a generated column in Schema.sql
        self.db.execute(
            text("""
                INSERT INTO management.etl_reconciliation (run_id, entity, expected_count, loaded_count)
                VALUES (:run_id, :entity, :expected_count, :loaded_count)
                ON CONFLICT (run_id, entity) DO UPDATE
                SET expected_count = EXCLUDED.expected_count, loaded_count = EXCLUDED.loaded_count;
            """),
            {
                "run_id": run_id,
                "entity": entity,
                "expected_count": expected_count,
                "loaded_count": loaded_count,
            }
        )

        # Determine run status
        if error_summary:
            status = "failed"
        elif validation_result.rejected_count > 0:
            status = "partial"
        else:
            status = "succeeded"

        # Update management.etl_job_runs
        self.db.execute(
            text("""
                UPDATE management.etl_job_runs
                SET finished_at = now(),
                    status = :status,
                    records_read = :records_read,
                    records_inserted = :records_inserted,
                    records_updated = :records_updated,
                    records_rejected = :records_rejected,
                    error_summary = :error_summary
                WHERE run_id = :run_id;
            """),
            {
                "status": status,
                "records_read": validation_result.total_records,
                "records_inserted": load_metrics.inserted,
                "records_updated": load_metrics.updated,
                "records_rejected": validation_result.rejected_count,
                "error_summary": error_summary,
                "run_id": run_id,
            }
        )

        self.db.commit()

        is_match = (expected_count == loaded_count)
        return {
            "run_id": run_id,
            "entity": entity,
            "status": status,
            "records_read": validation_result.total_records,
            "records_inserted": load_metrics.inserted,
            "records_updated": load_metrics.updated,
            "records_unchanged": load_metrics.unchanged,
            "records_rejected": validation_result.rejected_count,
            "expected_count": expected_count,
            "loaded_count": loaded_count,
            "is_match": is_match,
        }

