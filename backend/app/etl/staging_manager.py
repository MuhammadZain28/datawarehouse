import json
from typing import Any
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.etl.cleaner import Cleaner
from app.etl.validator import ValidationResult


class StagingManager:
    """Manages raw staging, rejected records, and ETL job runs."""

    def __init__(self, db: Session):
        self.db = db

    def create_etl_job_run(
        self,
        source_name: str,
        target_entity: str,
        import_file_id: int | None = None,
        job_id: int | None = None,
        triggered_by: str = "manual"
    ) -> int:
        """Create a parent etl_job_runs row before writing any staging or fact rows."""
        query = text("""
            INSERT INTO management.etl_job_runs (
                job_id, import_file_id, source_name, triggered_by, status,
                started_at, records_read, records_inserted, records_updated, records_rejected
            )
            VALUES (
                :job_id, :import_file_id, :source_name, :triggered_by, 'running',
                now(), 0, 0, 0, 0
            )
            RETURNING run_id;
        """)
        run_id = self.db.execute(
            query,
            {
                "job_id": job_id,
                "import_file_id": import_file_id,
                "source_name": source_name,
                "triggered_by": triggered_by,
            }
        ).scalar()
        self.db.commit()
        return run_id

    def stage_raw_records(
        self,
        run_id: int,
        target_entity: str,
        raw_records: list[dict[str, Any]],
        import_file_id: int | None = None
    ) -> list[dict[str, Any]]:
        """
        Write incoming records to staging.raw_records with normalized payload, row_hash, and row_number.
        Returns staged rows with raw_record_id.
        """
        staged_rows = []
        for idx, rec in enumerate(raw_records, start=1):
            row_hash = Cleaner.compute_row_hash(rec)
            sanitized_rec = Cleaner.sanitize_for_json(rec)
            payload_json = json.dumps(sanitized_rec, default=str)
            
            # Check for existing duplicate raw_hash in this entity
            existing_hash = self.db.execute(
                text("SELECT raw_record_id FROM staging.raw_records WHERE entity = :entity AND row_hash = :row_hash LIMIT 1;"),
                {"entity": target_entity, "row_hash": row_hash}
            ).scalar()

            initial_status = "duplicate" if existing_hash else "pending"

            query = text("""
                INSERT INTO staging.raw_records (
                    etl_run_id, import_file_id, entity, row_number, payload, row_hash, status
                )
                VALUES (
                    :run_id, :import_file_id, :entity, :row_number, CAST(:payload AS jsonb), :row_hash, :status
                )
                ON CONFLICT (etl_run_id, entity, row_number) DO UPDATE
                SET payload = EXCLUDED.payload, row_hash = EXCLUDED.row_hash, status = EXCLUDED.status
                RETURNING raw_record_id;
            """)
            raw_record_id = self.db.execute(
                query,
                {
                    "run_id": run_id,
                    "import_file_id": import_file_id,
                    "entity": target_entity,
                    "row_number": idx,
                    "payload": payload_json,
                    "row_hash": row_hash,
                    "status": initial_status,
                }
            ).scalar()

            staged_rows.append({
                "raw_record_id": raw_record_id,
                "row_number": idx,
                "payload": rec,
                "row_hash": row_hash,
                "status": initial_status,
            })

        self.db.commit()
        return staged_rows

    def record_validation_results(
        self,
        run_id: int,
        target_entity: str,
        validation_result: ValidationResult,
        import_file_id: int | None = None,
    ):
        """
        Update staging.raw_records statuses and write to staging.rejected_records.
        """
        # Mark valid rows in staging
        valid_row_numbers = [rec["_row_number"] for rec in validation_result.valid_records if "_row_number" in rec]
        if valid_row_numbers:
            self.db.execute(
                text("""
                    UPDATE staging.raw_records
                    SET status = 'valid'
                    WHERE etl_run_id = :run_id AND entity = :entity AND row_number = ANY(:row_numbers) AND status != 'duplicate';
                """),
                {"run_id": run_id, "entity": target_entity, "row_numbers": valid_row_numbers}
            )

        # Record rejected rows in staging.rejected_records
        for rej in validation_result.rejected_records:
            sanitized_payload = Cleaner.sanitize_for_json(rej.payload)
            payload_json = json.dumps(sanitized_payload, default=str)
            
            # Find raw_record_id if possible
            raw_rec_id = self.db.execute(
                text("SELECT raw_record_id FROM staging.raw_records WHERE etl_run_id = :run_id AND entity = :entity AND row_number = :row_no;"),
                {"run_id": run_id, "entity": target_entity, "row_no": rej.row_number}
            ).scalar()

            self.db.execute(
                text("""
                    INSERT INTO staging.rejected_records (
                        etl_run_id, import_file_id, raw_record_id, entity, row_number, rule_code, reason, payload, is_resolved
                    )
                    VALUES (
                        :run_id, :import_file_id, :raw_rec_id, :entity, :row_no, :rule_code, :reason, CAST(:payload AS jsonb), false
                    );
                """),
                {
                    "run_id": run_id,
                    "import_file_id": import_file_id,
                    "raw_rec_id": raw_rec_id,
                    "entity": target_entity,
                    "row_no": rej.row_number,
                    "rule_code": rej.rule_code,
                    "reason": rej.reason,
                    "payload": payload_json,
                }
            )

            # Update raw record status to 'rejected'
            if raw_rec_id:
                self.db.execute(
                    text("UPDATE staging.raw_records SET status = 'rejected' WHERE raw_record_id = :id;"),
                    {"id": raw_rec_id}
                )

        # Update import_files record if provided
        if import_file_id:
            status = "rejected" if validation_result.valid_count == 0 and validation_result.rejected_count > 0 else "validated"
            self.db.execute(
                text("""
                    UPDATE management.import_files
                    SET status = :status,
                        rows_total = :total,
                        rows_valid = :valid,
                        rows_rejected = :rejected
                    WHERE import_file_id = :import_file_id;
                """),
                {
                    "status": status,
                    "total": validation_result.total_records,
                    "valid": validation_result.valid_count,
                    "rejected": validation_result.rejected_count,
                    "import_file_id": import_file_id,
                }
            )

        self.db.commit()

    def mark_raw_records_loaded(self, run_id: int, target_entity: str, row_numbers: list[int]):
        """Mark successfully loaded rows as 'loaded' in staging."""
        if not row_numbers:
            return
        self.db.execute(
            text("""
                UPDATE staging.raw_records
                SET status = 'loaded'
                WHERE etl_run_id = :run_id AND entity = :entity AND row_number = ANY(:row_numbers);
            """),
            {"run_id": run_id, "entity": target_entity, "row_numbers": row_numbers}
        )
        self.db.commit()
