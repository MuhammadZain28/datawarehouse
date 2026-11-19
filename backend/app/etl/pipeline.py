import json
import hashlib
from pathlib import Path
from typing import Any
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.etl.constants import ENTITY_SCHEMAS
from app.etl.extractor import Extractor
from app.etl.cleaner import Cleaner
from app.etl.validator import Validator, ValidationResult
from app.etl.staging_manager import StagingManager
from app.etl.loader import Loader
from app.etl.transformer import Transformer
from app.etl.reconciler import Reconciler


class ETLPipeline:
    """Orchestrates the 11-step ETL workflow for CSV and XLSX school datasets."""

    def __init__(self, db: Session):
        self.db = db
        self.staging_mgr = StagingManager(db)
        self.loader = Loader(db)
        self.transformer = Transformer(db)
        self.reconciler = Reconciler(db)

    def upload_file(self, original_filename: str, file_bytes: bytes, target_entity: str) -> dict[str, Any]:
        """
        Step 1 & 2: Upload, check duplicate content, identify entity, and store file.
        """
        if target_entity not in ENTITY_SCHEMAS:
            raise ValueError(f"Target entity '{target_entity}' is not recognized.")

        size_bytes = len(file_bytes)
        file_sha256 = hashlib.sha256(file_bytes).hexdigest()

        # Permanent stored path
        stored_filename = f"{file_sha256[:16]}_{original_filename}"
        permanent_path = settings.STORAGE_DIR / stored_filename
        with open(permanent_path, "wb") as f:
            f.write(file_bytes)

        # Check idempotency: uq_import_file_content (target_entity, file_sha256)
        existing = self.db.execute(
            text("""
                SELECT import_file_id, target_entity, original_filename, stored_path,
                       file_sha256, size_bytes, status, uploaded_at,
                       rows_total, rows_valid, rows_rejected
                FROM management.import_files
                WHERE target_entity = :entity AND file_sha256 = :sha256;
            """),
            {"entity": target_entity, "sha256": file_sha256}
        ).fetchone()

        if existing:
            existing_path = Path(existing[3])
            inspection = Extractor.inspect_file(existing_path) if existing_path.exists() else {"headers": [], "preview_sample": []}
            return {
                "is_duplicate": True,
                "message": f"This file was already uploaded for entity '{target_entity}'.",
                "import_file_id": existing[0],
                "target_entity": existing[1],
                "original_filename": existing[2],
                "file_sha256": existing[4],
                "size_bytes": existing[5],
                "status": existing[6],
                "uploaded_at": str(existing[7]),
                "rows_total": existing[8],
                "rows_valid": existing[9],
                "rows_rejected": existing[10],
                "headers": inspection["headers"],
                "suggested_mapping": Cleaner.auto_map_headers(inspection["headers"], target_entity),
                "preview_sample": inspection["preview_sample"],
            }

        # Insert new import_file record
        import_file_id = self.db.execute(
            text("""
                INSERT INTO management.import_files (
                    target_entity, original_filename, stored_path, file_sha256, size_bytes, status
                )
                VALUES (
                    :entity, :filename, :path, :sha256, :size, 'uploaded'
                )
                RETURNING import_file_id;
            """),
            {
                "entity": target_entity,
                "filename": original_filename,
                "path": str(permanent_path),
                "sha256": file_sha256,
                "size": size_bytes,
            }
        ).scalar()

        # Audit log data_upload
        import json
        details_json = json.dumps({"filename": original_filename, "size": size_bytes})
        self.db.execute(
            text("""
                INSERT INTO management.audit_log (event_type, success, actor, entity_type, entity_id, details)
                VALUES ('data_upload', true, 'admin', :entity, :file_id, CAST(:details AS jsonb));
            """),
            {
                "entity": target_entity,
                "file_id": str(import_file_id),
                "details": details_json,
            }
        )

        self.db.commit()

        # Extract preview sample & suggest header mapping
        inspection = Extractor.inspect_file(permanent_path)
        suggested_mapping = Cleaner.auto_map_headers(inspection["headers"], target_entity)

        return {
            "is_duplicate": False,
            "import_file_id": import_file_id,
            "target_entity": target_entity,
            "original_filename": original_filename,
            "file_sha256": file_sha256,
            "size_bytes": size_bytes,
            "status": "uploaded",
            "headers": inspection["headers"],
            "suggested_mapping": suggested_mapping,
            "preview_sample": inspection["preview_sample"],
        }

    def validate_and_stage(
        self,
        import_file_id: int,
        column_mapping: dict[str, str] | None = None
    ) -> dict[str, Any]:
        """
        Step 3-6: Preview, Map, Validate, Review.
        Stages records, cleans fields, checks business rules, writes rejections to staging.
        """
        import_file = self.db.execute(
            text("SELECT target_entity, stored_path, original_filename, status FROM management.import_files WHERE import_file_id = :id;"),
            {"id": import_file_id}
        ).fetchone()

        if not import_file:
            raise ValueError(f"Import file #{import_file_id} not found.")

        target_entity = import_file[0]
        stored_path = import_file[1]
        original_filename = import_file[2]

        # Extract records from file
        raw_records, headers, _, _ = Extractor.extract_records(stored_path)

        # Mapping: if not supplied, auto-detect
        if not column_mapping:
            column_mapping = Cleaner.auto_map_headers(headers, target_entity)

        # Create parent etl_job_runs row
        run_id = self.staging_mgr.create_etl_job_run(
            source_name=f"{target_entity}:{original_filename}",
            target_entity=target_entity,
            import_file_id=import_file_id,
        )

        # Stage raw records in staging.raw_records
        self.staging_mgr.stage_raw_records(run_id, target_entity, raw_records, import_file_id)

        # Clean records
        cleaned_records = []
        for rec in raw_records:
            cleaned = Cleaner.clean_record(rec, column_mapping, target_entity)
            cleaned_records.append(cleaned)

        # Validate with Validator
        validator = Validator(self.db, target_entity)
        validation_result: ValidationResult = validator.validate_batch(cleaned_records)

        # Record validation outcomes in staging
        self.staging_mgr.record_validation_results(run_id, target_entity, validation_result, import_file_id)

        summary = validation_result.summary()
        summary["run_id"] = run_id
        summary["import_file_id"] = import_file_id
        summary["target_entity"] = target_entity
        summary["column_mapping"] = column_mapping
        summary["sample_rejections"] = [rej.to_dict() for rej in validation_result.rejected_records[:10]]
        summary["sample_valid"] = validation_result.valid_records[:5]

        return summary

    def approve_and_load(self, import_file_id: int, run_id: int) -> dict[str, Any]:
        """
        Step 7-11: Approve, Load to Source, Transform to Warehouse, Reconcile, and Report.
        """
        import_file = self.db.execute(
            text("SELECT target_entity, stored_path, status FROM management.import_files WHERE import_file_id = :id;"),
            {"id": import_file_id}
        ).fetchone()

        if not import_file:
            raise ValueError(f"Import file #{import_file_id} not found.")

        target_entity = import_file[0]
        current_status = import_file[2]

        if current_status not in ["validated", "uploaded"]:
            raise ValueError(f"Cannot approve import in status '{current_status}'. Must be 'validated'.")

        run = self.db.execute(
            text("""
                SELECT run_id, status
                FROM management.etl_job_runs
                WHERE run_id = :run_id AND import_file_id = :import_file_id;
            """),
            {"run_id": run_id, "import_file_id": import_file_id},
        ).fetchone()
        if not run:
            raise ValueError(
                f"ETL run #{run_id} was not found for import file #{import_file_id}. "
                "Validate the import again before approving it."
            )
        if run[1] != "running":
            raise ValueError(f"ETL run #{run_id} is already '{run[1]}' and cannot be approved.")

        # Mark import approved & loading
        self.db.execute(
            text("""
                UPDATE management.import_files
                SET status = 'loading', approved_at = now()
                WHERE import_file_id = :id;
            """),
            {"id": import_file_id}
        )
        self.db.commit()

        try:
            # Fetch valid records from staging.raw_records for this run
            valid_raw_rows = self.db.execute(
                text("""
                    SELECT row_number, payload
                    FROM staging.raw_records
                    WHERE etl_run_id = :run_id AND entity = :entity AND status = 'valid'
                    ORDER BY row_number;
                """),
                {"run_id": run_id, "entity": target_entity}
            ).fetchall()

            # Build cleaned records for loading
            # We get column_mapping from headers
            headers = list(valid_raw_rows[0][1].keys()) if valid_raw_rows else []
            mapping = Cleaner.auto_map_headers(headers, target_entity)

            valid_records = []
            for r_num, payload in valid_raw_rows:
                cleaned = Cleaner.clean_record(payload, mapping, target_entity)
                cleaned["_row_number"] = r_num
                valid_records.append(cleaned)

            # Step 8: Load into source tables
            load_metrics = self.loader.load_records(target_entity, valid_records)

            # Mark loaded in staging.raw_records
            self.staging_mgr.mark_raw_records_loaded(run_id, target_entity, load_metrics.loaded_row_numbers)

            # Step 9: Transform into warehouse dimensions and facts
            self.transformer.transform_facts(run_id=run_id)

            # Reconstruct ValidationResult metrics for reconciliation
            validation_result = ValidationResult()
            validation_result.valid_records = valid_records

            rejected_count = self.db.execute(
                text("SELECT count(*) FROM staging.rejected_records WHERE etl_run_id = :run_id;"),
                {"run_id": run_id}
            ).scalar() or 0

            # Step 10: Reconcile and close ETL run
            reconciliation = self.reconciler.reconcile_and_finish_run(
                run_id=run_id,
                entity=target_entity,
                validation_result=validation_result,
                load_metrics=load_metrics,
            )

            # Step 11: Mark import_files as loaded
            self.db.execute(
                text("""
                    UPDATE management.import_files
                    SET status = 'loaded', processed_at = now()
                    WHERE import_file_id = :id;
                """),
                {"id": import_file_id}
            )

            # Audit log
            details_json = json.dumps({
                "records_inserted": load_metrics.inserted,
                "records_updated": load_metrics.updated,
                "records_rejected": rejected_count,
            })
            self.db.execute(
                text("""
                    INSERT INTO management.audit_log (event_type, success, actor, entity_type, entity_id, details)
                    VALUES ('etl_run', true, 'admin', :entity, :run_id, CAST(:details AS jsonb));
                """),
                {
                    "entity": target_entity,
                    "run_id": str(run_id),
                    "details": details_json,
                }
            )
            self.db.commit()

            return {
                "success": True,
                "message": f"Successfully loaded and transformed {load_metrics.total_loaded} records for entity '{target_entity}'.",
                "import_file_id": import_file_id,
                "run_id": run_id,
                "target_entity": target_entity,
                "metrics": {
                    "records_inserted": load_metrics.inserted,
                    "records_updated": load_metrics.updated,
                    "records_unchanged": load_metrics.unchanged,
                    "records_rejected": rejected_count,
                    "expected_count": reconciliation["expected_count"],
                    "loaded_count": reconciliation["loaded_count"],
                    "is_reconciled": reconciliation["is_match"],
                },
            }

        except Exception as e:
            self.db.rollback()
            # The run is normally guaranteed by the preflight check, but keep
            # error reporting safe if it was removed between statements.
            run_exists = self.db.execute(
                text("SELECT 1 FROM management.etl_job_runs WHERE run_id = :run_id;"),
                {"run_id": run_id},
            ).scalar()
            if run_exists:
                self.db.execute(
                    text("""
                        INSERT INTO management.etl_run_errors (run_id, step, message, detail)
                        VALUES (:run_id, 'load', :msg, CAST(:detail AS jsonb));
                    """),
                    {"run_id": run_id, "msg": str(e), "detail": json.dumps({"status": "aborted"})}
                )
                self.db.execute(
                    text("UPDATE management.etl_job_runs SET status = 'failed', finished_at = now(), error_summary = :err WHERE run_id = :run_id;"),
                    {"err": str(e), "run_id": run_id}
                )
            self.db.execute(
                text("UPDATE management.import_files SET status = 'failed', error_message = :err WHERE import_file_id = :id;"),
                {"err": str(e), "id": import_file_id}
            )
            self.db.commit()
            raise

    def repair_rejected_record(
        self,
        rejected_id: int,
        corrected_payload: dict[str, Any],
        apply: bool = False,
    ) -> dict[str, Any]:
        """Validate one corrected rejected row and optionally load it."""
        rejection = self.db.execute(
            text("""
                SELECT rejected_id, import_file_id, entity, row_number, is_resolved
                FROM staging.rejected_records
                WHERE rejected_id = :rejected_id
            """),
            {"rejected_id": rejected_id},
        ).mappings().first()
        if not rejection:
            raise ValueError(f"Rejected record #{rejected_id} was not found.")
        if rejection["is_resolved"]:
            raise ValueError(f"Rejected record #{rejected_id} is already resolved.")

        entity = rejection["entity"]
        validator = Validator(self.db, entity)
        cleaned = Cleaner.clean_record(
            corrected_payload,
            {key: key for key in corrected_payload},
            entity,
        )
        validation = validator.validate_batch([cleaned])
        if validation.rejected_records:
            return {
                "success": False,
                "valid": False,
                "applied": False,
                "rejected_id": rejected_id,
                "target_entity": entity,
                "normalized_payload": cleaned,
                "errors": [error.to_dict() for error in validation.rejected_records],
            }

        normalized = validation.valid_records[0]
        normalized.pop("_row_number", None)
        if not apply:
            return {
                "success": True,
                "valid": True,
                "applied": False,
                "rejected_id": rejected_id,
                "target_entity": entity,
                "normalized_payload": normalized,
                "message": "Correction passed validation. Confirm apply to load it.",
            }

        run_id = self.staging_mgr.create_etl_job_run(
            source_name=f"repair:{entity}:rejection-{rejected_id}",
            target_entity=entity,
            import_file_id=rejection["import_file_id"],
        )
        row_number = rejection["row_number"] or 1
        stored_payload = dict(normalized)
        normalized["_row_number"] = row_number
        payload_json = json.dumps(Cleaner.sanitize_for_json(stored_payload), default=str)
        raw_record_id = None

        try:
            raw_record_id = self.db.execute(
                text("""
                    INSERT INTO staging.raw_records (
                        etl_run_id, import_file_id, entity, row_number, payload, row_hash, status
                    )
                    VALUES (
                        :run_id, :import_file_id, :entity, :row_number,
                        CAST(:payload AS jsonb), :row_hash, 'valid'
                    )
                    RETURNING raw_record_id
                """),
                {
                    "run_id": run_id,
                    "import_file_id": rejection["import_file_id"],
                    "entity": entity,
                    "row_number": row_number,
                    "payload": payload_json,
                    "row_hash": Cleaner.compute_row_hash(stored_payload),
                },
            ).scalar()
            load_metrics = self.loader.load_records(entity, [normalized])
            self.staging_mgr.mark_raw_records_loaded(run_id, entity, load_metrics.loaded_row_numbers)
            self.transformer.transform_facts(run_id=run_id)

            reconciliation = self.reconciler.reconcile_and_finish_run(
                run_id=run_id,
                entity=entity,
                validation_result=validation,
                load_metrics=load_metrics,
            )
            self.db.execute(
                text("""
                    UPDATE staging.rejected_records
                    SET is_resolved = true
                    WHERE rejected_id = :rejected_id
                """),
                {"rejected_id": rejected_id},
            )
            self.db.execute(
                text("""
                    INSERT INTO management.audit_log (
                        event_type, success, actor, entity_type, entity_id, details
                    )
                    VALUES (
                        'data_upload', true, 'admin', :entity, :entity_id,
                        CAST(:details AS jsonb)
                    )
                """),
                {
                    "entity": entity,
                    "entity_id": str(rejected_id),
                    "details": json.dumps({
                        "action": "repair_rejected_record",
                        "rejected_id": rejected_id,
                        "run_id": run_id,
                        "raw_record_id": raw_record_id,
                    }),
                },
            )
            self.db.commit()
            return {
                "success": True,
                "valid": True,
                "applied": True,
                "rejected_id": rejected_id,
                "target_entity": entity,
                "run_id": run_id,
                "raw_record_id": raw_record_id,
                "normalized_payload": stored_payload,
                "metrics": {
                    "records_inserted": load_metrics.inserted,
                    "records_updated": load_metrics.updated,
                    "records_unchanged": load_metrics.unchanged,
                    "is_reconciled": reconciliation["is_match"],
                },
                "message": f"Rejected record #{rejected_id} was corrected and loaded.",
            }
        except Exception as error:
            self.db.rollback()
            self.db.execute(
                text("""
                    UPDATE management.etl_job_runs
                    SET status = 'failed', finished_at = now(), error_summary = :error
                    WHERE run_id = :run_id
                """),
                {"run_id": run_id, "error": str(error)},
            )
            self.db.commit()
            raise
