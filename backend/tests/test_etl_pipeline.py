import io
import uuid
import pandas as pd
import pytest
from app.database.session import SessionLocal
from app.etl.cleaner import Cleaner
from app.etl.validator import Validator
from app.etl.pipeline import ETLPipeline


def test_cleaner_date_parsing():
    assert Cleaner.parse_date("2025-09-01") == "2025-09-01"
    assert Cleaner.parse_date("01/09/2025") == "2025-09-01"
    assert Cleaner.parse_date("2025/09/01") == "2025-09-01"
    assert Cleaner.parse_date("  2025-10-15  ") == "2025-10-15"
    assert Cleaner.parse_date(None) is None
    assert Cleaner.parse_date("N/A") is None


def test_cleaner_numeric_parsing():
    assert Cleaner.clean_value("$1,250.50", "number") == 1250.50
    assert Cleaner.clean_value("Rs 5,000", "number") == 5000.0
    assert Cleaner.clean_value("10.0", "integer") == 10
    assert Cleaner.clean_value("  15  ", "integer") == 15


def test_cleaner_auto_map_headers():
    src_headers = ["Dept Code", "Department Name", "Is Active"]
    mapping = Cleaner.auto_map_headers(src_headers, "departments")
    assert mapping["Dept Code"] == "code"
    assert mapping["Department Name"] == "name"
    assert mapping["Is Active"] == "is_active"


def test_pipeline_departments_csv():
    """Test full ETL cycle with departments CSV including valid and rejected rows."""
    db = SessionLocal()
    try:
        pipeline = ETLPipeline(db)
        u_suffix = uuid.uuid4().hex[:6].upper()
        c1 = f"SC_{u_suffix}"
        c2 = f"MA_{u_suffix}"
        c3 = f"EN_{u_suffix}"

        # Create sample CSV with:
        # Row 1: Valid
        # Row 2: Valid
        # Row 3: Missing required 'name' (should be rejected)
        # Row 4: Duplicate code in batch (should be rejected)
        csv_content = (
            f"code,name,is_active\n"
            f"{c1},Science Department {u_suffix},true\n"
            f"{c2},Mathematics Department {u_suffix},true\n"
            f"{c3},,true\n"
            f"{c1},Duplicate Science,true\n"
        ).encode("utf-8")

        # 1. Upload
        upload_res = pipeline.upload_file(
            original_filename=f"test_dept_{u_suffix}.csv",
            file_bytes=csv_content,
            target_entity="departments"
        )
        assert not upload_res["is_duplicate"]
        import_file_id = upload_res["import_file_id"]

        # 2. Validate
        val_res = pipeline.validate_and_stage(import_file_id=import_file_id)
        assert val_res["total_records"] == 4
        assert val_res["valid_records"] == 2
        assert val_res["rejected_records"] == 2
        assert "MISSING_REQUIRED_FIELD" in val_res["rule_breakdown"]
        assert "DUP_NATURAL_KEY_IN_BATCH" in val_res["rule_breakdown"]

        run_id = val_res["run_id"]

        # 3. Approve and Load
        load_res = pipeline.approve_and_load(import_file_id=import_file_id, run_id=run_id)
        assert load_res["success"] is True
        assert load_res["metrics"]["records_inserted"] == 2
        assert load_res["metrics"]["records_rejected"] == 2
        assert load_res["metrics"]["is_reconciled"] is True

    finally:
        db.close()


def test_pipeline_academic_years_xlsx():
    """Test full ETL cycle with Excel (.xlsx) file including date sequence error."""
    db = SessionLocal()
    try:
        pipeline = ETLPipeline(db)
        # Use years in future so exclusion constraint doesn't overlap
        y_base = 2030 + (uuid.uuid4().int % 10)
        y1 = f"{y_base}-{y_base+1}"
        
        data = [
            {"Academic Year": y1, "Start Date": f"{y_base}-09-01", "End Date": f"{y_base+1}-06-30", "Is Current": False},
            # Missing label -> rejected
            {"Academic Year": None, "Start Date": f"{y_base+1}-09-01", "End Date": f"{y_base+2}-06-30", "Is Current": False},
            # Invalid date sequence: end date before start date -> rejected
            {"Academic Year": f"{y_base+2}-{y_base+3}", "Start Date": f"{y_base+3}-09-01", "End Date": f"{y_base+2}-06-30", "Is Current": False},
        ]
        df = pd.DataFrame(data)
        excel_buffer = io.BytesIO()
        df.to_excel(excel_buffer, index=False, engine="openpyxl")
        xlsx_bytes = excel_buffer.getvalue()

        # 1. Upload
        upload_res = pipeline.upload_file(
            original_filename=f"test_years_{y_base}.xlsx",
            file_bytes=xlsx_bytes,
            target_entity="academic_years"
        )
        assert not upload_res["is_duplicate"]
        import_file_id = upload_res["import_file_id"]

        # 2. Validate
        val_res = pipeline.validate_and_stage(import_file_id=import_file_id)
        assert val_res["total_records"] == 3
        assert val_res["valid_records"] == 1
        assert val_res["rejected_records"] == 2
        assert "MISSING_REQUIRED_FIELD" in val_res["rule_breakdown"]
        assert "DATE_SEQUENCE_ERROR" in val_res["rule_breakdown"]

        run_id = val_res["run_id"]

        # 3. Approve & Load
        load_res = pipeline.approve_and_load(import_file_id=import_file_id, run_id=run_id)
        assert load_res["success"] is True
        assert load_res["metrics"]["records_inserted"] == 1
        assert load_res["metrics"]["records_rejected"] == 2
        assert load_res["metrics"]["is_reconciled"] is True

    finally:
        db.close()
