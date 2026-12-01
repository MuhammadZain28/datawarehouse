from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.v1.auth import get_current_admin, require_data_admin
from app.database.session import get_db

router = APIRouter(prefix="/dashboard", tags=["Dashboard & Analytics"])


def _filter_clause(
    filters: dict[str, str | None],
    *,
    date_expression: str | None = None,
    include_term: bool = False,
    include_status: bool = False,
    include_payment_method: bool = False,
    include_subject: bool = False,
) -> tuple[str, dict[str, str]]:
    conditions: list[str] = []
    params: dict[str, str] = {}
    columns = {
        "academic_year": "academic_year",
        "department": "department_name",
        "class_name": "class_name",
    }
    if include_subject:
        columns["subject"] = "subject_name"
    if include_term:
        columns["term"] = "term_name"
    if include_status:
        columns["status"] = "status"
    if include_payment_method:
        columns["payment_method"] = "payment_method"
    for key, column in columns.items():
        value = filters.get(key)
        if value:
            conditions.append(f"{column} = :{key}")
            params[key] = value
    if date_expression:
        if filters.get("date_from"):
            conditions.append(f"{date_expression} >= CAST(:date_from AS date)")
            params["date_from"] = filters["date_from"] or ""
        if filters.get("date_to"):
            conditions.append(f"{date_expression} <= CAST(:date_to AS date)")
            params["date_to"] = filters["date_to"] or ""
    return (" WHERE " + " AND ".join(conditions)) if conditions else "", params


def _dashboard_filters(
    academic_year: str | None = None,
    department: str | None = None,
    class_name: str | None = None,
    term: str | None = None,
    subject: str | None = None,
    status: str | None = None,
    payment_method: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
) -> dict[str, str | None]:
    return {
        "academic_year": academic_year,
        "department": department,
        "class_name": class_name,
        "term": term,
        "subject": subject,
        "status": status,
        "payment_method": payment_method,
        "date_from": date_from,
        "date_to": date_to,
    }


@router.get("/overview")
def get_executive_overview(
    academic_year: str | None = None,
    department: str | None = None,
    class_name: str | None = None,
    term: str | None = None,
    subject: str | None = None,
    status: str | None = None,
    payment_method: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Returns Executive DWBI Overview metrics."""
    filters = _dashboard_filters(academic_year, department, class_name, term, subject, status, payment_method, date_from, date_to)
    student_where, student_params = _filter_clause(filters, include_status=True)
    student_stats = db.execute(text(f"""
        SELECT
            count(*) as total_students,
            count(*) FILTER (WHERE status = 'active') as active_students,
            count(*) FILTER (WHERE status = 'inactive') as inactive_students,
            count(*) FILTER (WHERE status = 'graduated') as graduated_students,
            count(*) FILTER (WHERE status = 'withdrawn') as withdrawn_students
        FROM warehouse.vw_student_current
        {student_where};
    """), student_params).mappings().first() or {}

    attendance_where, attendance_params = _filter_clause(
        filters,
        date_expression="attendance_date",
    )
    attendance_stats = db.execute(text(f"""
        SELECT
            COALESCE(sum(sessions_present), 0) as present,
            COALESCE(sum(sessions_absent), 0) as absent,
            COALESCE(sum(sessions_late), 0) as late,
            COALESCE(sum(sessions_scheduled), 0) as scheduled,
            CASE WHEN sum(sessions_scheduled) > 0
                 THEN round(((sum(sessions_present) + sum(sessions_late))::numeric / sum(sessions_scheduled)) * 100, 2)
                 ELSE 0 END as attendance_rate
        FROM warehouse.vw_attendance_detail
        {attendance_where};
    """), attendance_params).mappings().first() or {}

    academic_where, academic_params = _filter_clause(
        filters,
        include_term=True,
        include_subject=True,
    )
    academic_stats = db.execute(text(f"""
        SELECT
            count(*) as results_count,
            COALESCE(avg(avg_percentage), 0) as avg_score,
            count(*) FILTER (WHERE pass_rate >= 60) as pass_count,
            count(*) FILTER (WHERE pass_rate < 60 AND pass_rate > 0) as fail_count,
            count(*) FILTER (WHERE pass_rate = 0) as absent_count,
            COALESCE(avg(pass_rate), 0) as overall_pass_rate
        FROM warehouse.vw_exam_performance_summary
        {academic_where};
    """), academic_params).mappings().first() or {}

    finance_where, finance_params = _filter_clause(
        filters,
        include_payment_method=False,
    )
    finance_stats = db.execute(text(f"""
        SELECT
            sum(total_invoiced) as total_invoiced,
            sum(total_collected) as total_collected,
            sum(total_outstanding) as total_outstanding,
            count(*) FILTER (WHERE overdue_invoices > 0) as overdue_invoices_count
        FROM warehouse.vw_fee_summary
        {finance_where};
    """), finance_params).mappings().first() or {}

    monthly_filter, monthly_params = _filter_clause(
        {
            "academic_year": academic_year,
            "department": department,
            "class_name": class_name,
            "payment_method": payment_method,
        },
        include_payment_method=True,
    )
    monthly_collections = db.execute(text(f"""
        SELECT month_name AS month, sum(amount_collected) AS amount_collected
        FROM warehouse.vw_fee_collection_monthly
        {monthly_filter}
        GROUP BY month_name, month_number
        ORDER BY month_number;
    """), monthly_params).mappings().all()

    result = {
        "students": student_stats,
        "attendance": {
            "scheduled": attendance_stats.get("scheduled", 0),
            "present": attendance_stats.get("present", 0),
            "late": attendance_stats.get("late", 0),
            "absent": attendance_stats.get("absent", 0),
            "overall_attendance_rate": attendance_stats.get("attendance_rate", 0),
        },
        "academics": academic_stats,
        "finance": {
            "total_invoiced": finance_stats.get("total_invoiced", 0),
            "total_collected": finance_stats.get("total_collected", 0),
            "total_outstanding": finance_stats.get("total_outstanding", 0),
            "overdue_invoices_count": finance_stats.get("overdue_invoices_count", 0),
            "monthly_fee_collections": [dict(r) for r in monthly_collections],
        },
    }
    if admin["role"] == "data_admin":
        result["data_quality"] = {
            "total_staged": db.execute(text("SELECT count(*) FROM staging.raw_records")).scalar() or 0,
            "total_loaded": db.execute(text("SELECT count(*) FROM staging.raw_records WHERE status = 'loaded'")).scalar() or 0,
            "total_duplicates": db.execute(text("SELECT count(*) FROM staging.raw_records WHERE status = 'duplicate'")).scalar() or 0,
            "total_rejected": db.execute(text("SELECT count(*) FROM staging.rejected_records")).scalar() or 0,
            "unresolved_errors": db.execute(text("SELECT count(*) FROM staging.rejected_records WHERE NOT is_resolved")).scalar() or 0,
            "failed_etl_runs": db.execute(text("SELECT count(*) FROM management.etl_job_runs WHERE status = 'failed'")).scalar() or 0,
        }
    return result



@router.get("/students")
def get_students_analytics(
    academic_year: str | None = None,
    department: str | None = None,
    class_name: str | None = None,
    term: str | None = None,
    subject: str | None = None,
    status: str | None = None,
    payment_method: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Student population metrics."""
    filters = _dashboard_filters(academic_year, department, class_name, term, subject, status, payment_method, date_from, date_to)
    where, params = _filter_clause(filters, include_status=True)
    rows = db.execute(text(f"""
        SELECT academic_year, department_name, class_name, status,
               count(*) as student_count
        FROM warehouse.vw_student_current
        {where}
        GROUP BY academic_year, department_name, class_name, status
        ORDER BY academic_year DESC, department_name, class_name;
    """), params).mappings().all()
    return [dict(r) for r in rows]


@router.get("/attendance")
def get_attendance_analytics(
    academic_year: str | None = None,
    department: str | None = None,
    class_name: str | None = None,
    term: str | None = None,
    subject: str | None = None,
    status: str | None = None,
    payment_method: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    risk_threshold: float | None = Query(default=None, ge=0, le=100),
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Attendance analytics."""
    filters = _dashboard_filters(academic_year, department, class_name, term, subject, status, payment_method, date_from, date_to)
    monthly_where, monthly_params = _filter_clause(filters, date_expression="make_date(calendar_year, month_number, 1)")
    monthly_rows = db.execute(text(f"""
        SELECT calendar_year, month_name, department_name, class_name,
               sum(sessions_present) as sessions_present,
               sum(sessions_absent) as sessions_absent,
               sum(sessions_late) as sessions_late,
               sum(sessions_scheduled) as sessions_scheduled,
               CASE WHEN sum(sessions_scheduled) > 0
                    THEN round(((sum(sessions_present) + sum(sessions_late))::numeric / sum(sessions_scheduled)) * 100, 2)
                    ELSE 0 END as attendance_rate
        FROM warehouse.vw_attendance_monthly
        {monthly_where}
        GROUP BY calendar_year, month_name, month_number, department_name, class_name
        ORDER BY calendar_year DESC, month_number DESC;
    """), monthly_params).mappings().all()

    at_risk_where, at_risk_params = _filter_clause(
        filters,
        include_status=False,
    )
    threshold_value = db.execute(text("""
        SELECT value
        FROM management.system_settings
        WHERE setting_key = 'attendance_threshold_pct'
    """)).scalar()
    try:
        attendance_threshold = risk_threshold if risk_threshold is not None else float(threshold_value)
    except (TypeError, ValueError):
        attendance_threshold = 75.0
    threshold_clause = " WHERE " if not at_risk_where else at_risk_where + " AND "
    if at_risk_where:
        threshold_clause = at_risk_where + " AND "
    at_risk_rows = db.execute(text(f"""
        SELECT academic_year, student_number, student_name, department_name, class_name,
               sessions_scheduled, sessions_attended, sessions_absent, attendance_rate
        FROM warehouse.vw_student_attendance_summary
        {threshold_clause} attendance_rate < :attendance_threshold
        ORDER BY attendance_rate ASC, student_number;
    """), {**at_risk_params, "attendance_threshold": attendance_threshold}).mappings().all()

    return {
        "monthly_trends": [dict(r) for r in monthly_rows],
        "at_risk_students": [dict(r) for r in at_risk_rows],
    }


@router.get("/academics")
def get_academic_analytics(
    academic_year: str | None = None,
    department: str | None = None,
    class_name: str | None = None,
    term: str | None = None,
    subject: str | None = None,
    status: str | None = None,
    payment_method: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Exam performance averages and pass rates by exam, subject, and class."""
    filters = _dashboard_filters(academic_year, department, class_name, term, subject, status, payment_method, date_from, date_to)
    where, params = _filter_clause(filters, include_term=True, include_subject=True)
    rows = db.execute(text(f"""
        SELECT academic_year, term_name, examination_name, department_name, class_name,
               subject_name, results_count, avg_percentage, pass_rate, pass_count, fail_count
        FROM warehouse.vw_exam_performance_summary
        {where}
        ORDER BY academic_year DESC, examination_name, subject_name;
    """), params).mappings().all()
    return [dict(r) for r in rows]


@router.get("/finance")
def get_financial_analytics(
    academic_year: str | None = None,
    department: str | None = None,
    class_name: str | None = None,
    term: str | None = None,
    subject: str | None = None,
    status: str | None = None,
    payment_method: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Fee summaries and monthly collection trends."""
    filters = _dashboard_filters(academic_year, department, class_name, term, subject, status, payment_method, date_from, date_to)
    summary_where, summary_params = _filter_clause(filters)
    fee_summary = db.execute(text(f"""
        SELECT academic_year, department_name, class_name, invoice_count,
               total_invoiced, total_collected, total_outstanding, overdue_invoices
        FROM warehouse.vw_fee_summary
        {summary_where}
        ORDER BY academic_year DESC, department_name, class_name;
    """), summary_params).mappings().all()

    monthly_where, monthly_params = _filter_clause(
        filters,
        date_expression="make_date(calendar_year, month_number, 1)",
        include_payment_method=True,
    )
    monthly_collections = db.execute(text(f"""
        SELECT academic_year, department_name, class_name, calendar_year, month_name,
               payment_method, payment_count, amount_collected, late_payments
        FROM warehouse.vw_fee_collection_monthly
        {monthly_where}
        ORDER BY calendar_year DESC, month_number DESC;
    """), monthly_params).mappings().all()

    return {
        "summary": [dict(r) for r in fee_summary],
        "monthly_collections": [dict(r) for r in monthly_collections],
    }


@router.get("/data-quality")
def get_data_quality_report(
    academic_year: str | None = None,
    department: str | None = None,
    class_name: str | None = None,
    term: str | None = None,
    subject: str | None = None,
    status: str | None = None,
    payment_method: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    admin: dict = Depends(require_data_admin),
    db: Session = Depends(get_db)
):
    """Comprehensive data quality report with rejection rule frequency and unresolved records."""
    rule_breakdown = db.execute(text("""
        SELECT rule_code, count(*) as count, count(*) FILTER (WHERE NOT is_resolved) as unresolved_count
        FROM staging.rejected_records
        GROUP BY rule_code
        ORDER BY count DESC;
    """)).mappings().all()

    recent_rejections = db.execute(text("""
        SELECT rejected_id, etl_run_id, entity, row_number, rule_code, reason, payload, is_resolved, rejected_at
        FROM staging.rejected_records
        WHERE NOT is_resolved
        ORDER BY rejected_at DESC
        LIMIT 50;
    """)).mappings().all()

    return {
        "rule_breakdown": [dict(r) for r in rule_breakdown],
        "unresolved_rejections": [dict(r) for r in recent_rejections],
    }


@router.get("/subjects")
def get_subjects(
    academic_year: str | None = None,
    department: str | None = None,
    class_name: str | None = None,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Returns the list of subjects, optionally filtered by academic year and department."""
    where, params = _filter_clause(
        {
            "academic_year": academic_year,
            "department": department,
            "class_name": class_name,
        },
        include_subject=True,
    )
    rows = db.execute(text(f"""
        SELECT DISTINCT subject_name
        FROM warehouse.vw_exam_performance_summary
        {where}
        ORDER BY subject_name;
    """), params).mappings().all()
    subjects = [r["subject_name"] for r in rows]
    return {"subjects": subjects}
