from typing import Any
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.api.v1.auth import get_current_admin

router = APIRouter(prefix="/dashboard", tags=["Dashboard & Analytics"])


@router.get("/overview")
def get_executive_overview(
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """
    Returns Executive DWBI Overview metrics:
    - Student population & status distribution
    - Attendance summary
    - Academic performance & pass rate
    - Fee financial KPIs
    - Data quality & ETL health indicators
    """
    # 1. Students KPI
    student_stats = db.execute(text("""
        SELECT
            count(*) as total_students,
            count(*) FILTER (WHERE status = 'active') as active_students,
            count(*) FILTER (WHERE status = 'inactive') as inactive_students,
            count(*) FILTER (WHERE status = 'graduated') as graduated_students,
            count(*) FILTER (WHERE status = 'withdrawn') as withdrawn_students
        FROM warehouse.vw_student_current;
    """)).mappings().first() or {}

    # 2. Attendance KPI
    attendance_stats = db.execute(text("""
        SELECT
            COALESCE(sum(sessions_scheduled), 0) as scheduled,
            COALESCE(sum(sessions_present), 0) as present,
            COALESCE(sum(sessions_late), 0) as late,
            COALESCE(sum(sessions_absent), 0) as absent,
            CASE
                WHEN COALESCE(sum(sessions_scheduled), 0) > 0
                THEN round((sum(sessions_present + sessions_late)::numeric * 100) / sum(sessions_scheduled), 2)
                ELSE 0.0
            END as overall_attendance_rate
        FROM warehouse.attendance_facts;
    """)).mappings().first() or {}

    # 3. Academic KPI
    academic_stats = db.execute(text("""
        SELECT
            count(*) as results_count,
            round(avg(percentage), 2) as avg_score,
            count(*) FILTER (WHERE is_pass = true) as pass_count,
            count(*) FILTER (WHERE is_pass = false) as fail_count,
            count(*) FILTER (WHERE is_absent = true) as absent_count,
            CASE
                WHEN count(*) FILTER (WHERE is_absent = false) > 0
                THEN round(100.0 * count(*) FILTER (WHERE is_pass = true) / count(*) FILTER (WHERE is_absent = false), 2)
                ELSE 0.0
            END as overall_pass_rate
        FROM warehouse.academic_performance_facts;
    """)).mappings().first() or {}

    # 4. Financial KPI (from vw_fee_summary, excludes cancelled invoices)
    fee_stats = db.execute(text("""
        SELECT
            COALESCE(sum(total_invoiced), 0) as total_invoiced,
            COALESCE(sum(total_collected), 0) as total_collected,
            COALESCE(sum(total_outstanding), 0) as total_outstanding,
            COALESCE(sum(overdue_invoices), 0) as overdue_invoices_count
        FROM warehouse.vw_fee_summary;
    """)).mappings().first() or {}

    monthly_fee_collections = db.execute(text("""
        WITH months AS (
            SELECT month_start::date
            FROM generate_series(
                date_trunc('month', current_date) - interval '2 months',
                date_trunc('month', current_date),
                interval '1 month'
            ) AS series(month_start)
        ),
        collections AS (
            SELECT
                make_date(calendar_year, month_number, 1) AS month_start,
                sum(amount_collected) AS amount_collected
            FROM warehouse.vw_fee_collection_monthly
            GROUP BY calendar_year, month_number
        )
        SELECT
            to_char(months.month_start, 'Mon') AS month,
            COALESCE(collections.amount_collected, 0) AS amount_collected
        FROM months
        LEFT JOIN collections ON collections.month_start = months.month_start
        ORDER BY months.month_start;
    """)).mappings().all()

    # 5. Data Quality & ETL Health
    dq_stats = db.execute(text("""
        SELECT
            (SELECT count(*) FROM staging.raw_records) as total_staged,
            (SELECT count(*) FROM staging.raw_records WHERE status = 'loaded') as total_loaded,
            (SELECT count(*) FROM staging.raw_records WHERE status = 'duplicate') as total_duplicates,
            (SELECT count(*) FROM staging.rejected_records) as total_rejected,
            (SELECT count(*) FROM staging.rejected_records WHERE NOT is_resolved) as unresolved_errors,
            (SELECT count(*) FROM management.etl_job_runs WHERE status = 'failed') as failed_etl_runs;
    """)).mappings().first() or {}

    return {
        "students": dict(student_stats),
        "attendance": dict(attendance_stats),
        "academics": dict(academic_stats),
        "finance": {
            **dict(fee_stats),
            "monthly_fee_collections": [dict(row) for row in monthly_fee_collections],
        },
        "data_quality": dict(dq_stats),
    }


@router.get("/students")
def get_students_analytics(
    academic_year: str | None = None,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Students population breakdown by academic year, department, and class."""
    query = """
        SELECT academic_year, department_name, class_name, grade_level, section,
               active_students, total_students
        FROM warehouse.vw_student_population_by_year
    """
    params: dict[str, Any] = {}
    if academic_year:
        query += " WHERE academic_year = :ay"
        params["ay"] = academic_year
    query += " ORDER BY academic_year DESC, department_name, grade_level, section;"

    rows = db.execute(text(query), params).mappings().all()
    return [dict(r) for r in rows]


@router.get("/attendance")
def get_attendance_analytics(
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Monthly attendance trends and student summary."""
    monthly = db.execute(text("""
        SELECT academic_year, department_name, class_name, calendar_year, month_name,
               sessions_scheduled, sessions_present, sessions_absent, sessions_late, attendance_rate
        FROM warehouse.vw_attendance_monthly
        ORDER BY calendar_year DESC, month_number DESC, department_name, class_name;
    """)).mappings().all()

    low_attendance = db.execute(text("""
        SELECT academic_year, student_number, student_name, department_name, class_name,
               sessions_scheduled, sessions_attended, sessions_absent, attendance_rate
        FROM warehouse.vw_student_attendance_summary
        WHERE attendance_rate < 75
        ORDER BY attendance_rate ASC
        LIMIT 50;
    """)).mappings().all()

    return {
        "monthly_trends": [dict(r) for r in monthly],
        "at_risk_students": [dict(r) for r in low_attendance],
    }


@router.get("/academics")
def get_academic_analytics(
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Exam performance averages and pass rates by exam, subject, and class."""
    rows = db.execute(text("""
        SELECT academic_year, term_name, examination_name, department_name, class_name,
               subject_name, results_count, avg_percentage, pass_rate, pass_count, fail_count
        FROM warehouse.vw_exam_performance_summary
        ORDER BY academic_year DESC, examination_name, subject_name;
    """)).mappings().all()
    return [dict(r) for r in rows]


@router.get("/finance")
def get_financial_analytics(
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Fee summaries and monthly collection trends."""
    fee_summary = db.execute(text("""
        SELECT academic_year, department_name, class_name, invoice_count,
               total_invoiced, total_collected, total_outstanding, overdue_invoices
        FROM warehouse.vw_fee_summary
        ORDER BY academic_year DESC, department_name, class_name;
    """)).mappings().all()

    monthly_collections = db.execute(text("""
        SELECT academic_year, department_name, class_name, calendar_year, month_name,
               payment_method, payment_count, amount_collected, late_payments
        FROM warehouse.vw_fee_collection_monthly
        ORDER BY calendar_year DESC, month_number DESC;
    """)).mappings().all()

    return {
        "summary": [dict(r) for r in fee_summary],
        "monthly_collections": [dict(r) for r in monthly_collections],
    }


@router.get("/data-quality")
def get_data_quality_report(
    admin: dict = Depends(get_current_admin),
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

