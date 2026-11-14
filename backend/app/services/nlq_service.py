import json
import logging
import re
import time
from typing import Any

import sqlglot
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from sqlglot import exp
from sqlglot.errors import ParseError

logger = logging.getLogger(__name__)

# Approved analytical views that Ask the Data may query
APPROVED_VIEWS = {
    "vw_student_current",
    "vw_student_population_by_year",
    "vw_attendance_detail",
    "vw_attendance_monthly",
    "vw_student_attendance_summary",
    "vw_exam_results_detail",
    "vw_exam_performance_summary",
    "vw_fee_invoice_detail",
    "vw_fee_summary",
    "vw_fee_collection_monthly",
    "vw_admissions_monthly",
}


class NLQService:
    """Provides validated Natural Language Analytics (Ask the Data) over approved analytical views."""

    def __init__(self, db: Session, readonly_db: Session):
        self.db = db
        self.readonly_db = readonly_db
        self.ensure_catalog_descriptions()

    def ensure_catalog_descriptions(self):
        """Populate business descriptions into management.nlq_approved_columns if missing."""
        descriptions = {
            ("vw_student_current", "student_number"): "Unique identifier for student (e.g. STU-001)",
            ("vw_student_current", "full_name"): "Full legal name of the student",
            ("vw_student_current", "status"): "Current operational status: active, inactive, graduated, withdrawn",
            ("vw_student_current", "department_name"): "Academic department or wing",
            ("vw_student_current", "class_name"): "Classroom name including grade and section",
            ("vw_student_population_by_year", "active_students"): "Count of active students enrolled in the academic year",
            ("vw_student_population_by_year", "total_students"): "Total count of students enrolled in the academic year",
            ("vw_attendance_monthly", "attendance_rate"): "Monthly attendance rate percentage (note: late counts as attended)",
            ("vw_student_attendance_summary", "attendance_rate"): "Overall attendance percentage for the student",
            ("vw_exam_performance_summary", "avg_percentage"): "Average percentage score across students for the exam and subject",
            ("vw_exam_performance_summary", "pass_rate"): "Percentage of non-absent students who met or exceeded passing marks",
            ("vw_fee_summary", "total_invoiced"): "Total fees billed excluding cancelled invoices",
            ("vw_fee_summary", "total_collected"): "Total fees successfully collected via payments",
            ("vw_fee_summary", "total_outstanding"): "Remaining uncollected balance (invoiced minus collected)",
            ("vw_fee_summary", "overdue_invoices"): "Count of unpaid or partial invoices that are past their due date",
        }

        catalog_rows = self.db.execute(text("""
            SELECT view_name, column_name
            FROM management.nlq_approved_columns
            WHERE is_enabled = true;
        """)).fetchall()
        for view_name, col_name in catalog_rows:
            desc = descriptions.get(
                (view_name, col_name),
                f"Analytical {col_name.replace('_', ' ')} from the {view_name.replace('_', ' ')} view.",
            )
            self.db.execute(
                text("""
                    UPDATE management.nlq_approved_columns
                    SET description = :desc
                    WHERE view_name = :vname AND column_name = :cname AND (description IS NULL OR description = '');
                """),
                {"desc": desc, "vname": view_name, "cname": col_name}
            )
        self.db.commit()

    def answer_question(self, question: str, actor: str = "admin") -> dict[str, Any]:
        """
        Process user natural language analytical question:
        1. Translate question to SQL targeting approved warehouse views.
        2. Validate SQL with SQLGlot (read-only SELECT only, approved views only).
        3. Execute through read-only connection with strict row limits.
        4. Log to management.nlq_query_log and management.audit_log.
        """
        start_time = time.time()
        generated_sql, explanation = self._translate_question_to_sql(question)
        validation_error = self.validate_sql(generated_sql)

        if validation_error:
            duration_ms = int((time.time() - start_time) * 1000)
            self._log_query(
                question=question,
                sql=generated_sql,
                validated=False,
                error=validation_error,
                row_count=0,
                duration_ms=duration_ms,
                actor=actor,
            )
            return {
                "success": False,
                "question": question,
                "error": validation_error,
                "generated_sql": generated_sql,
            }

        # Safe execution through readonly DB
        try:
            row_limit = self._get_setting_int("nlq_row_limit", 1000, minimum=1, maximum=10000)
            timeout_seconds = self._get_setting_int("nlq_timeout_seconds", 5, minimum=1, maximum=60)
            limited_sql = self._apply_row_limit(generated_sql, row_limit)
            self.readonly_db.execute(text(f"SET LOCAL statement_timeout = {timeout_seconds * 1000}"))

            cursor = self.readonly_db.execute(text(limited_sql))
            columns = list(cursor.keys())
            rows = cursor.fetchall()
            results = [dict(zip(columns, r)) for r in rows]

            duration_ms = int((time.time() - start_time) * 1000)
            self._log_query(
                question=question,
                sql=limited_sql,
                validated=True,
                error=None,
                row_count=len(results),
                duration_ms=duration_ms,
                actor=actor,
            )

            return {
                "success": True,
                "question": question,
                "explanation": explanation,
                "generated_sql": limited_sql,
                "columns": columns,
                "rows": results,
                "row_count": len(results),
                "duration_ms": duration_ms,
            }
        except SQLAlchemyError as e:
            duration_ms = int((time.time() - start_time) * 1000)
            err_msg = str(e)
            self._log_query(
                question=question,
                sql=generated_sql,
                validated=False,
                error=err_msg,
                row_count=0,
                duration_ms=duration_ms,
                actor=actor,
            )
            return {
                "success": False,
                "question": question,
                "error": f"Database execution error: {err_msg}",
                "generated_sql": generated_sql,
            }

    def _get_setting_int(self, key: str, default: int, minimum: int, maximum: int) -> int:
        """Read a bounded integer setting without allowing invalid operational config."""
        value = self.db.execute(
            text("SELECT value FROM management.system_settings WHERE setting_key = :key"),
            {"key": key},
        ).scalar()
        try:
            parsed = int(value) if value is not None else default
        except (TypeError, ValueError):
            parsed = default
        return max(minimum, min(parsed, maximum))

    @staticmethod
    def _apply_row_limit(sql_query: str, row_limit: int) -> str:
        """Cap result rows even when generated SQL includes a larger LIMIT."""
        parsed = sqlglot.parse_one(sql_query, read="postgres")
        existing_limit = parsed.args.get("limit")
        if existing_limit is not None and isinstance(existing_limit.expression, exp.Limit):
            existing_limit = existing_limit.expression
        if existing_limit is not None:
            current = existing_limit.expression
            if isinstance(current, exp.Literal) and current.is_int:
                existing_limit.set("expression", exp.Literal.number(min(int(current.this), row_limit)))
                return parsed.sql(dialect="postgres")
        parsed.set("limit", exp.Limit(expression=exp.Literal.number(row_limit)))
        return parsed.sql(dialect="postgres")

    def validate_sql(self, sql_query: str) -> str | None:
        """
        Validates SQL using SQLGlot:
        - Must parse cleanly.
        - Must be a single SELECT statement.
        - Must only reference approved warehouse views (vw_*).
        - Rejects any DDL, DML, or references to system catalogs.
        Returns None if valid, or a human-readable rejection reason string.
        """
        try:
            statements = sqlglot.parse(sql_query, read="postgres")
        except ParseError as e:
            return f"SQL Parsing failed: {e!s}"

        if len(statements) != 1:
            return "Multiple SQL statements are not permitted."

        stmt = statements[0]
        if not isinstance(stmt, exp.Select):
            return "Only SELECT queries are permitted for Ask the Data."

        # Verify all referenced tables/views are in APPROVED_VIEWS
        tables = [t.name.lower() for t in stmt.find_all(exp.Table)]
        for tbl in tables:
            # Strip schema if present (e.g. warehouse.vw_student_current -> vw_student_current)
            tbl_clean = tbl.split(".")[-1]
            if tbl_clean not in APPROVED_VIEWS:
                return f"Disallowed table or view '{tbl}'. Ask the Data may only query approved views ({', '.join(sorted(APPROVED_VIEWS))})."

        return None

    def _translate_question_to_sql(self, q: str) -> tuple[str, str]:
        """
        Translate natural language question to validated SQL over approved analytical views.
        Includes built-in domain analytics patterns.
        """
        q_lower = q.lower().strip()

        # 1. Low attendance / Attendance below threshold
        if "attendance" in q_lower and ("below" in q_lower or "less" in q_lower or "<" in q_lower or "risk" in q_lower):
            # Extract threshold number or default to 75
            match = re.search(r"(\d+)", q_lower)
            pct = int(match.group(1)) if match else 75
            sql = f"""
                SELECT academic_year, student_number, student_name, department_name, class_name, attendance_rate
                FROM warehouse.vw_student_attendance_summary
                WHERE attendance_rate < {pct}
                ORDER BY attendance_rate ASC;
            """
            expl = f"Here are the students whose attendance rate is below {pct}%, ordered from lowest attendance."
            return sql.strip(), expl

        # 2. Monthly attendance trends
        elif "attendance" in q_lower and ("month" in q_lower or "trend" in q_lower):
            sql = """
                SELECT academic_year, month_name, calendar_year, department_name, class_name, attendance_rate
                FROM warehouse.vw_attendance_monthly
                ORDER BY calendar_year DESC, month_number DESC, department_name, class_name;
            """
            expl = "Here is the monthly attendance summary across academic years, departments, and classes."
            return sql.strip(), expl

        # 3. Overall attendance
        elif "attendance" in q_lower:
            sql = """
                SELECT academic_year, department_name, class_name, count(*) as student_count,
                       round(avg(attendance_rate), 2) as average_attendance_rate
                FROM warehouse.vw_student_attendance_summary
                GROUP BY academic_year, department_name, class_name
                ORDER BY academic_year DESC, average_attendance_rate ASC;
            """
            expl = "Here is the average student attendance rate aggregated by academic year, department, and class."
            return sql.strip(), expl

        # 4. Fee outstanding balances / unpaid
        elif ("fee" in q_lower or "balance" in q_lower or "money" in q_lower) and ("outstanding" in q_lower or "highest" in q_lower or "due" in q_lower):
            sql = """
                SELECT invoice_number, student_number, student_name, class_name, fee_type,
                       amount_due, amount_collected, outstanding_balance, days_past_due
                FROM warehouse.vw_fee_invoice_detail
                WHERE outstanding_balance > 0
                ORDER BY outstanding_balance DESC;
            """
            expl = "Here are the fee invoices with outstanding balances, ordered by the largest unpaid amounts."
            return sql.strip(), expl

        # 5. Fee collections by month / method
        elif "fee" in q_lower and ("collection" in q_lower or "collected" in q_lower or "paid" in q_lower):
            sql = """
                SELECT calendar_year, month_name, payment_method, payment_count, amount_collected
                FROM warehouse.vw_fee_collection_monthly
                ORDER BY calendar_year DESC, month_number DESC, amount_collected DESC;
            """
            expl = "Here is the monthly fee collection breakdown by payment method and month."
            return sql.strip(), expl

        # 6. Fee financial summary by class / department
        elif "fee" in q_lower or "financial" in q_lower or "invoiced" in q_lower:
            sql = """
                SELECT academic_year, department_name, class_name, invoice_count,
                       total_invoiced, total_collected, total_outstanding, overdue_invoices
                FROM warehouse.vw_fee_summary
                ORDER BY academic_year DESC, total_outstanding DESC;
            """
            expl = "Here is the overall fee summary showing invoiced, collected, and outstanding balances by department and class."
            return sql.strip(), expl

        # 7. Exam performance by department / pass rates
        elif "exam" in q_lower or "academic" in q_lower or "grade" in q_lower or "score" in q_lower:
            sql = """
                SELECT academic_year, examination_name, subject_name, department_name, class_name,
                       results_count, avg_percentage, pass_rate
                FROM warehouse.vw_exam_performance_summary
                ORDER BY academic_year DESC, pass_rate ASC;
            """
            expl = "Here is the examination performance summary showing average scores and pass rates by subject and department."
            return sql.strip(), expl

        # 8. Student population by year / class
        elif "population" in q_lower or "how many student" in q_lower or "student count" in q_lower or "students by" in q_lower:
            sql = """
                SELECT academic_year, department_name, class_name, grade_level, section,
                       active_students, total_students
                FROM warehouse.vw_student_population_by_year
                ORDER BY academic_year DESC, department_name, grade_level, section;
            """
            expl = "Here is the student population breakdown by academic year, department, and class."
            return sql.strip(), expl

        # 9. Current student list
        elif "student" in q_lower and ("list" in q_lower or "roster" in q_lower or "who" in q_lower):
            sql = """
                SELECT student_number, full_name, gender, status, class_name, grade_level, section, department_name
                FROM warehouse.vw_student_current
                ORDER BY department_name, class_name, full_name;
            """
            expl = "Here is the current student directory with class, grade, and active enrollment status."
            return sql.strip(), expl

        # Default fallback
        else:
            sql = """
                SELECT academic_year, department_name, class_name, active_students, total_students
                FROM warehouse.vw_student_population_by_year
                ORDER BY academic_year DESC;
            """
            expl = "Showing student population summary by academic year and class."
            return sql.strip(), expl

    def _log_query(
        self,
        question: str,
        sql: str,
        validated: bool,
        error: str | None,
        row_count: int,
        duration_ms: int,
        actor: str = "admin"
    ):
        """Record query log into management.nlq_query_log and management.audit_log."""
        try:
            self.db.execute(
                text("""
                    INSERT INTO management.nlq_query_log (
                        question, llm_provider, generated_sql, was_validated,
                        rejection_reason, row_count, duration_ms
                    )
                    VALUES (
                        :q, 'built_in_analyst', :sql, :val, :err, :cnt, :dur
                    );
                """),
                {
                    "q": question,
                    "sql": sql,
                    "val": validated,
                    "err": error,
                    "cnt": row_count,
                    "dur": duration_ms,
                }
            )

            # Audit log
            self.db.execute(
                text("""
                    INSERT INTO management.audit_log (event_type, success, actor, entity_type, details)
                    VALUES ('nlq_query', :success, :actor, 'nlq', CAST(:details AS jsonb));
                """),
                {
                    "success": validated and error is None,
                    "actor": actor,
                    "details": json.dumps({"question": question, "duration_ms": duration_ms, "row_count": row_count}),
                }
            )
            self.db.commit()
        except SQLAlchemyError:
            self.db.rollback()
            logger.exception("Failed to log NLQ query")

