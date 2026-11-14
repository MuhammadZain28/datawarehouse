import os
import pytest
from app.database.session import SessionLocal, ReadonlySessionLocal
from app.services.report_service import ReportService
from app.services.alert_service import AlertService
from app.services.nlq_service import NLQService, APPROVED_VIEWS


def test_report_service_csv_and_pdf():
    db = SessionLocal()
    try:
        service = ReportService(db)

        # 1. Generate CSV Report
        res_csv = service.generate_report(report_type="student_roster", export_format="csv")
        assert res_csv["format"] == "csv"
        assert res_csv["report_run_id"] is not None
        assert os.path.exists(os.path.join("storage", "reports", res_csv["filename"]))

        # 2. Generate PDF Report with ReportLab
        res_pdf = service.generate_report(report_type="fee_summary", export_format="pdf")
        assert res_pdf["format"] == "pdf"
        assert res_pdf["report_run_id"] is not None
        assert os.path.exists(os.path.join("storage", "reports", res_pdf["filename"]))

    finally:
        db.close()


def test_alert_service_evaluation():
    db = SessionLocal()
    try:
        service = AlertService(db)

        # Evaluate all rules
        eval_res = service.evaluate_all_rules()
        assert eval_res["rules_evaluated"] >= 6

        # Fetch alert rules
        rules = service.get_alert_rules()
        assert len(rules) >= 6

        # Update threshold
        r1 = rules[0]
        update_ok = service.update_rule_threshold(r1["rule_id"], float(r1["threshold"]))
        assert update_ok is True

        # Fetch alerts
        alerts = service.get_alerts(limit=10)
        assert isinstance(alerts, list)

    finally:
        db.close()


def test_nlq_service_sqlglot_validation():
    db = SessionLocal()
    readonly_db = ReadonlySessionLocal()
    try:
        service = NLQService(db, readonly_db)

        # 1. Valid Query on approved view
        valid_sql = "SELECT student_number, full_name, status FROM warehouse.vw_student_current WHERE status = 'active';"
        assert service.validate_sql(valid_sql) is None

        # 2. Disallowed DML (UPDATE) -> Rejection
        dml_sql = "UPDATE warehouse.vw_student_current SET status = 'active';"
        err_dml = service.validate_sql(dml_sql)
        assert err_dml is not None
        assert "Only SELECT queries are permitted" in err_dml

        # 3. Disallowed Table (accessing underlying source table or postgres catalogs) -> Rejection
        raw_table_sql = "SELECT * FROM source.students;"
        err_raw = service.validate_sql(raw_table_sql)
        assert err_raw is not None
        assert "Disallowed table" in err_raw

        # 4. Multiple Statements -> Rejection
        multi_sql = "SELECT * FROM warehouse.vw_student_current; DROP TABLE test;"
        err_multi = service.validate_sql(multi_sql)
        assert err_multi is not None
        assert "Multiple SQL statements are not permitted" in err_multi

        # 5. Natural Language Question Answering
        q_res = service.answer_question("Which classes had attendance below 75%?")
        assert q_res["success"] is True
        assert "vw_student_attendance_summary" in q_res["generated_sql"]
        assert "attendance_rate < 75" in q_res["generated_sql"]

    finally:
        readonly_db.close()
        db.close()

