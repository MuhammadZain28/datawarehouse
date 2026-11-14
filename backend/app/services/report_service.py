import csv
import json
from datetime import datetime
from pathlib import Path
from typing import Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import landscape, letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings


class ReportService:
    """Generates PDF and CSV analytical reports and maintains management.report_runs audit."""

    def __init__(self, db: Session):
        self.db = db

    def generate_report(
        self,
        report_type: str,
        export_format: str,
        filters: dict[str, Any] | None = None,
        actor: str = "admin"
    ) -> dict[str, Any]:
        """
        Generate report in CSV or PDF format and log to management.report_runs and audit_log.
        Supported report_types:
        - 'student_roster': Current students with class and status
        - 'low_attendance': At-risk students below 75% attendance threshold
        - 'exam_performance': Subject averages and pass rates
        - 'fee_summary': Invoiced, collected, and outstanding fee breakdown
        - 'etl_summary': Recent ETL jobs, record counts, and data quality indicators
        """
        if export_format not in ["csv", "pdf"]:
            raise ValueError(f"Unsupported report format: {export_format}. Allowed: 'csv', 'pdf'.")

        filters = filters or {}
        data, headers, title = self._fetch_report_data(report_type, filters)

        timestamp_str = datetime.now().strftime("%Y%m%d_%H%M%S_%f")
        filename = f"{report_type}_{timestamp_str}.{export_format}"
        file_path = settings.REPORTS_DIR / filename

        if export_format == "csv":
            self._write_csv(file_path, headers, data)
        elif export_format == "pdf":
            self._write_pdf(file_path, title, headers, data, filters)

        # Record in management.report_runs
        filters_json = json.dumps(filters)
        report_run_id = self.db.execute(
            text("""
                INSERT INTO management.report_runs (report_type, filters, format, file_path)
                VALUES (:rtype, CAST(:filters AS jsonb), :fmt, :path)
                RETURNING report_run_id;
            """),
            {
                "rtype": report_type,
                "filters": filters_json,
                "fmt": export_format,
                "path": str(file_path),
            }
        ).scalar()

        # Audit log
        self.db.execute(
            text("""
                INSERT INTO management.audit_log (event_type, success, actor, entity_type, entity_id, details)
                VALUES ('report_export', true, :actor, 'report', :run_id, CAST(:details AS jsonb));
            """),
            {
                "actor": actor,
                "run_id": str(report_run_id),
                "details": json.dumps({"report_type": report_type, "format": export_format, "rows": len(data)}),
            }
        )
        self.db.commit()

        return {
            "report_run_id": report_run_id,
            "report_type": report_type,
            "format": export_format,
            "filename": filename,
            "row_count": len(data),
            "generated_at": datetime.now().isoformat(),
        }

    def _fetch_report_data(self, report_type: str, filters: dict[str, Any]) -> tuple[list[list[Any]], list[str], str]:
        """Fetch rows and headers from approved warehouse views according to report type."""
        conditions, params = self._build_filters(filters)
        if report_type == "student_roster":
            title = "School Student Roster Report"
            headers = ["Student No", "Full Name", "Gender", "Status", "Class Name", "Grade", "Section", "Department"]
            rows = self.db.execute(text(f"""
                SELECT student_number, full_name, gender, status,
                       COALESCE(class_name, '-'), COALESCE(grade_level::text, '-'),
                       COALESCE(section, '-'), COALESCE(department_name, '-')
                FROM warehouse.vw_student_current
                WHERE 1 = 1 {conditions}
                ORDER BY department_name, grade_level, section, full_name;
            """), params).fetchall()
            return [list(r) for r in rows], headers, title

        elif report_type == "low_attendance":
            title = "At-Risk Low Attendance Report (< 75%)"
            headers = ["Academic Year", "Student No", "Student Name", "Class", "Department", "Scheduled", "Attended", "Absences", "Rate (%)"]
            rows = self.db.execute(text(f"""
                SELECT academic_year, student_number, student_name, class_name, department_name,
                       sessions_scheduled, sessions_attended, sessions_absent, attendance_rate
                FROM warehouse.vw_student_attendance_summary
                WHERE attendance_rate < :threshold {conditions}
                ORDER BY attendance_rate ASC;
            """), {"threshold": self._get_threshold("attendance_threshold_pct", 75), **params}).fetchall()
            return [list(r) for r in rows], headers, title

        elif report_type == "exam_performance":
            title = "Academic Examination Performance Summary"
            headers = ["Academic Year", "Examination", "Subject", "Department", "Class", "Results", "Avg Score (%)", "Pass Rate (%)", "Passed", "Failed"]
            rows = self.db.execute(text(f"""
                SELECT academic_year, examination_name, subject_name, department_name, class_name,
                       results_count, avg_percentage, pass_rate, pass_count, fail_count
                FROM warehouse.vw_exam_performance_summary
                WHERE 1 = 1 {conditions}
                ORDER BY academic_year DESC, examination_name, subject_name;
            """), params).fetchall()
            return [list(r) for r in rows], headers, title

        elif report_type == "fee_summary":
            title = "School Fee Invoicing & Collection Summary"
            headers = ["Academic Year", "Department", "Class", "Invoices", "Invoiced ($)", "Collected ($)", "Outstanding ($)", "Overdue Invoices"]
            rows = self.db.execute(text(f"""
                SELECT academic_year, department_name, class_name, invoice_count,
                       total_invoiced, total_collected, total_outstanding, overdue_invoices
                FROM warehouse.vw_fee_summary
                WHERE 1 = 1 {conditions}
                ORDER BY academic_year DESC, department_name, class_name;
            """), params).fetchall()
            return [list(r) for r in rows], headers, title

        elif report_type == "etl_summary":
            title = "ETL Job Runs & Data Quality Reconciliation"
            headers = ["Run ID", "Source / Job", "Triggered By", "Status", "Read", "Inserted", "Updated", "Rejected", "Duration"]
            rows = self.db.execute(text("""
                SELECT run_id, source_name, triggered_by, status, records_read,
                       records_inserted, records_updated, records_rejected,
                       COALESCE(duration::text, '0s')
                FROM management.etl_job_runs
                WHERE 1 = 1
                ORDER BY started_at DESC
                LIMIT 50;
            """)).fetchall()
            return [list(r) for r in rows], headers, title

        else:
            raise ValueError(f"Unknown report type '{report_type}'.")

    def _build_filters(self, filters: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        """Build conditions only from known analytical view columns."""
        column_map = {
            "academic_year": "academic_year",
            "department_name": "department_name",
            "class_name": "class_name",
            "status": "status",
        }
        clauses: list[str] = []
        params: dict[str, Any] = {}
        for key, column in column_map.items():
            value = filters.get(key)
            if value not in (None, ""):
                clauses.append(f" AND {column} = :filter_{key}")
                params[f"filter_{key}"] = value
        return "".join(clauses), params

    def _get_threshold(self, key: str, default: float) -> float:
        value = self.db.execute(
            text("SELECT value FROM management.system_settings WHERE setting_key = :key"),
            {"key": key},
        ).scalar()
        try:
            return float(value) if value is not None else default
        except (TypeError, ValueError):
            return default

    def _write_csv(self, file_path: Path, headers: list[str], data: list[list[Any]]):
        """Write tabular data to standard UTF-8 CSV with headings."""
        with open(file_path, "w", newline="", encoding="utf-8-sig") as f:
            writer = csv.writer(f)
            writer.writerow(headers)
            writer.writerows(data)

    def _write_pdf(self, file_path: Path, title: str, headers: list[str], data: list[list[Any]], filters: dict[str, Any]):
        """Generate formatted PDF using ReportLab with headers, metadata, and clean styling."""
        doc = SimpleDocTemplate(
            str(file_path),
            pagesize=landscape(letter),
            rightMargin=36,
            leftMargin=36,
            topMargin=36,
            bottomMargin=36
        )

        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            "ReportTitle",
            parent=styles["Heading1"],
            fontSize=16,
            leading=20,
            textColor=colors.HexColor("#0f172a"),
            spaceAfter=6
        )
        meta_style = ParagraphStyle(
            "ReportMeta",
            parent=styles["Normal"],
            fontSize=9,
            leading=12,
            textColor=colors.HexColor("#64748b"),
            spaceAfter=14
        )

        elements = []
        elements.append(Paragraph(f"<b>{title}</b>", title_style))
        gen_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        filter_str = f"Filters: {json.dumps(filters)}" if filters else "Filters: None (All records)"
        elements.append(Paragraph(f"Generated On: {gen_time} | {filter_str} | Total Records: {len(data)}", meta_style))
        elements.append(Spacer(1, 8))

        # Format table data
        table_content = [headers] + [[str(c if c is not None else "") for c in row] for row in data[:200]]
        if len(data) > 200:
            table_content.append(["..."] * len(headers))

        col_count = len(headers)
        avail_width = 720
        col_width = avail_width / col_count

        t = Table(table_content, colWidths=[col_width] * col_count, repeatRows=1)
        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 8),
            ("BOTTOMPADDING", (0, 0), (-1, 0), 6),
            ("TOPPADDING", (0, 0), (-1, 0), 6),
            ("ALIGN", (0, 0), (-1, -1), "LEFT"),
            ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
            ("FONTSIZE", (0, 1), (-1, -1), 7.5),
            ("BOTTOMPADDING", (0, 1), (-1, -1), 4),
            ("TOPPADDING", (0, 1), (-1, -1), 4),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
        ]))

        elements.append(t)
        doc.build(elements)

