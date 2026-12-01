from typing import Any

from sqlalchemy import text
from sqlalchemy.orm import Session


class AlertService:
    """Evaluates analytical exception rules and manages open, acknowledged, and resolved alerts."""

    def __init__(self, db: Session):
        self.db = db

    def evaluate_all_rules(self, include_data_quality: bool = True) -> dict[str, Any]:
        """
        Evaluate all enabled alert rules from management.alert_rules.
        Returns counts of newly created alerts and evaluated rules.
        """
        rules = self.db.execute(text("""
            SELECT rule_id, code, name, category, metric, comparison, threshold, severity
            FROM management.alert_rules
            WHERE is_enabled = true
              AND (:include_data_quality OR category <> 'data_quality');
        """), {"include_data_quality": include_data_quality}).fetchall()

        created_alerts = []
        for r in rules:
            rule_id, code, name, _category, _metric, _comparison, threshold, _severity = r
            alerts = self._evaluate_single_rule(rule_id, code, name, threshold)
            created_alerts.extend(alerts)

        return {
            "rules_evaluated": len(rules),
            "new_alerts_count": len(created_alerts),
            "alerts": created_alerts,
        }

    def _evaluate_single_rule(self, rule_id: int, code: str, name: str, threshold: float) -> list[dict[str, Any]]:
        """Evaluate logic for each specific rule code and create alerts using partial unique index conflict."""
        new_alerts = []

        # 1. LOW_ATTENDANCE: Attendance rate < threshold
        if code == "LOW_ATTENDANCE":
            rows = self.db.execute(text("""
                SELECT student_number, student_name, attendance_rate, class_name
                FROM warehouse.vw_student_attendance_summary
                WHERE attendance_rate < :threshold;
            """), {"threshold": threshold}).fetchall()

            for student_number, student_name, rate, class_name in rows:
                msg = f"Student {student_name} ({student_number}) in {class_name} has attendance rate of {rate}%, below threshold {threshold}%."
                alert = self._insert_alert_if_not_open(
                    rule_id=rule_id,
                    entity_type="student",
                    entity_key=str(student_number),
                    measured=float(rate),
                    threshold=float(threshold),
                    message=msg,
                )
                if alert:
                    new_alerts.append(alert)

        # 2. HIGH_OUTSTANDING: Overdue balance > threshold
        elif code == "HIGH_OUTSTANDING":
            rows = self.db.execute(text("""
                SELECT department_name, class_name, sum(total_outstanding) as outstanding
                FROM warehouse.vw_fee_summary
                GROUP BY department_name, class_name
                HAVING sum(total_outstanding) > :threshold;
            """), {"threshold": threshold}).fetchall()

            for dept, cls, outstanding in rows:
                msg = f"Class {cls} ({dept}) has high outstanding balance of ${float(outstanding):,.2f}, exceeding ${float(threshold):,.2f}."
                alert = self._insert_alert_if_not_open(
                    rule_id=rule_id,
                    entity_type="class",
                    entity_key=f"{dept}:{cls}",
                    measured=float(outstanding),
                    threshold=float(threshold),
                    message=msg,
                )
                if alert:
                    new_alerts.append(alert)

        # 3. ETL_REJECT_RATIO: Rejection ratio > threshold in recent runs
        elif code == "ETL_REJECT_RATIO":
            rows = self.db.execute(text("""
                SELECT run_id, source_name, records_read, records_rejected,
                       round(records_rejected::numeric / NULLIF(records_read, 0), 4) as rej_ratio
                FROM management.etl_job_runs
                WHERE records_read > 0 AND records_rejected::numeric / records_read > :threshold
                ORDER BY started_at DESC
                LIMIT 5;
            """), {"threshold": threshold}).fetchall()

            for run_id_val, source_name, r_read, r_rej, ratio in rows:
                msg = f"ETL Run #{run_id_val} ({source_name}) has high rejection ratio {float(ratio)*100:.1f}% ({r_rej}/{r_read} rejected)."
                alert = self._insert_alert_if_not_open(
                    rule_id=rule_id,
                    entity_type="etl_run",
                    entity_key=str(run_id_val),
                    measured=float(ratio),
                    threshold=float(threshold),
                    message=msg,
                )
                if alert:
                    new_alerts.append(alert)

        # 4. FEE_COLLECTION_DROP: compare the latest two months per reporting group.
        elif code == "FEE_COLLECTION_DROP":
            rows = self.db.execute(text("""
                WITH monthly AS (
                    SELECT academic_year, department_name, class_name,
                           calendar_year, month_number, SUM(amount_collected) AS collected
                    FROM warehouse.vw_fee_collection_monthly
                    GROUP BY academic_year, department_name, class_name, calendar_year, month_number
                ), ranked AS (
                    SELECT *, ROW_NUMBER() OVER (
                        PARTITION BY academic_year, department_name, class_name
                        ORDER BY calendar_year DESC, month_number DESC
                    ) AS rn
                    FROM monthly
                )
                SELECT current_month.academic_year, current_month.department_name,
                       current_month.class_name, current_month.collected,
                       previous_month.collected AS previous_collected,
                       (current_month.collected - previous_month.collected)
                       * 100.0 / NULLIF(previous_month.collected, 0) AS pct_change
                FROM ranked current_month
                JOIN ranked previous_month
                  ON previous_month.academic_year = current_month.academic_year
                 AND previous_month.department_name IS NOT DISTINCT FROM current_month.department_name
                 AND previous_month.class_name IS NOT DISTINCT FROM current_month.class_name
                 AND previous_month.rn = 2
                WHERE current_month.rn = 1
                  AND previous_month.collected > 0
                  AND (current_month.collected - previous_month.collected)
                      * 100.0 / NULLIF(previous_month.collected, 0) < :threshold;
            """), {"threshold": threshold}).fetchall()
            for year, dept, cls, current, previous, change in rows:
                entity_key = f"{year}:{dept or '-'}:{cls or '-'}"
                alert = self._insert_alert_if_not_open(
                    rule_id, "fee_group", entity_key, float(change), float(threshold),
                    f"Fee collection for {cls or 'all classes'} ({dept or 'all departments'}) "
                    f"fell {abs(float(change)):.1f}% from the previous month."
                )
                if alert:
                    new_alerts.append(alert)

        # 5. EXAM_PERFORMANCE_DROP: compare the two latest examinations per group.
        elif code == "EXAM_PERFORMANCE_DROP":
            rows = self.db.execute(text("""
                WITH ranked AS (
                    SELECT academic_year, examination_name, department_name, class_name,
                           subject_name, avg_percentage,
                           ROW_NUMBER() OVER (
                               PARTITION BY academic_year, department_name, class_name, subject_name
                               ORDER BY examination_name DESC
                           ) AS rn
                    FROM warehouse.vw_exam_performance_summary
                    WHERE avg_percentage IS NOT NULL
                )
                SELECT current_row.academic_year, current_row.department_name,
                       current_row.class_name, current_row.subject_name,
                       current_row.avg_percentage, previous_row.avg_percentage,
                       (current_row.avg_percentage - previous_row.avg_percentage)
                       * 100.0 / NULLIF(previous_row.avg_percentage, 0) AS pct_change
                FROM ranked current_row
                JOIN ranked previous_row
                  ON previous_row.academic_year = current_row.academic_year
                 AND previous_row.department_name IS NOT DISTINCT FROM current_row.department_name
                 AND previous_row.class_name IS NOT DISTINCT FROM current_row.class_name
                 AND previous_row.subject_name = current_row.subject_name
                 AND previous_row.rn = 2
                WHERE current_row.rn = 1
                  AND previous_row.avg_percentage > 0
                  AND (current_row.avg_percentage - previous_row.avg_percentage)
                      * 100.0 / NULLIF(previous_row.avg_percentage, 0) < :threshold;
            """), {"threshold": threshold}).fetchall()
            for year, dept, cls, subject, current, previous, change in rows:
                entity_key = f"{year}:{dept or '-'}:{cls or '-'}:{subject}"
                alert = self._insert_alert_if_not_open(
                    rule_id, "academic_group", entity_key, float(change), float(threshold),
                    f"Average performance in {subject} for {cls or 'all classes'} "
                    f"({dept or 'all departments'}) fell {abs(float(change)):.1f}%."
                )
                if alert:
                    new_alerts.append(alert)

        # 6. STUDENT_COUNT_CHANGE: compare the two latest academic-year totals.
        elif code == "STUDENT_COUNT_CHANGE":
            rows = self.db.execute(text("""
                WITH yearly AS (
                    SELECT academic_year, SUM(total_students) AS total_students
                    FROM warehouse.vw_student_population_by_year
                    GROUP BY academic_year
                ), ranked AS (
                    SELECT *, ROW_NUMBER() OVER (ORDER BY academic_year DESC) AS rn
                    FROM yearly
                )
                SELECT current_year.academic_year, current_year.total_students,
                       previous_year.total_students,
                       (current_year.total_students - previous_year.total_students)
                       * 100.0 / NULLIF(previous_year.total_students, 0) AS pct_change
                FROM ranked current_year
                JOIN ranked previous_year ON previous_year.rn = 2
                WHERE current_year.rn = 1
                  AND previous_year.total_students > 0
                  AND ABS((current_year.total_students - previous_year.total_students)
                          * 100.0 / previous_year.total_students) > :threshold;
            """), {"threshold": threshold}).fetchall()
            for year, current, previous, change in rows:
                alert = self._insert_alert_if_not_open(
                    rule_id, "academic_year", str(year), float(change), float(threshold),
                    f"Student population changed by {float(change):.1f}% in {year} "
                    f"({int(previous)} to {int(current)} students)."
                )
                if alert:
                    new_alerts.append(alert)

        return new_alerts

    def _insert_alert_if_not_open(
        self,
        rule_id: int,
        entity_type: str,
        entity_key: str,
        measured: float,
        threshold: float,
        message: str
    ) -> dict[str, Any] | None:
        """Insert alert into management.alerts respecting uq_alert_open partial unique index."""
        query = text("""
            INSERT INTO management.alerts (
                rule_id, entity_type, entity_key, measured_value, threshold_value, message, status
            )
            VALUES (
                :rule_id, :entity_type, :entity_key, :measured, :threshold, :message, 'open'
            )
            ON CONFLICT (rule_id, entity_type, entity_key) WHERE status = 'open' DO NOTHING
            RETURNING alert_id;
        """)
        alert_id = self.db.execute(
            query,
            {
                "rule_id": rule_id,
                "entity_type": entity_type,
                "entity_key": entity_key,
                "measured": measured,
                "threshold": threshold,
                "message": message,
            }
        ).scalar()
        self.db.commit()

        if alert_id:
            return {
                "alert_id": alert_id,
                "rule_id": rule_id,
                "entity_type": entity_type,
                "entity_key": entity_key,
                "measured_value": measured,
                "threshold_value": threshold,
                "message": message,
                "status": "open",
            }
        return None

    def get_alerts(
        self,
        status_filter: str | None = None,
        limit: int = 50,
        include_data_quality: bool = True,
    ) -> list[dict[str, Any]]:
        """Get list of alerts with rule metadata."""
        query = """
            SELECT a.alert_id, r.code as rule_code, r.name as rule_name, r.category,
                   r.severity, a.entity_type, a.entity_key, a.measured_value,
                   a.threshold_value, a.message, a.status, a.detected_at,
                   a.acknowledged_at, a.resolved_at
            FROM management.alerts a
            JOIN management.alert_rules r ON r.rule_id = a.rule_id
        """
        conditions = []
        params: dict[str, Any] = {"limit": limit, "include_data_quality": include_data_quality}
        if status_filter:
            conditions.append("a.status = :status")
            params["status"] = status_filter
        conditions.append("(:include_data_quality OR r.category <> 'data_quality')")
        query += " WHERE " + " AND ".join(conditions)
        query += " ORDER BY a.detected_at DESC LIMIT :limit;"

        rows = self.db.execute(text(query), params).mappings().all()
        return [dict(r) for r in rows]

    def acknowledge_alert(self, alert_id: int) -> bool:
        """Acknowledge an open alert."""
        res = self.db.execute(
            text("""
                UPDATE management.alerts
                SET status = 'acknowledged', acknowledged_at = now()
                WHERE alert_id = :id AND status = 'open';
            """),
            {"id": alert_id}
        )
        self.db.commit()
        return res.rowcount > 0

    def resolve_alert(self, alert_id: int) -> bool:
        """Resolve an open or acknowledged alert."""
        res = self.db.execute(
            text("""
                UPDATE management.alerts
                SET status = 'resolved', resolved_at = now()
                WHERE alert_id = :id AND status IN ('open', 'acknowledged');
            """),
            {"id": alert_id}
        )
        self.db.commit()
        return res.rowcount > 0

    def get_alert_rules(self, include_data_quality: bool = True) -> list[dict[str, Any]]:
        """List all configured alert rules."""
        rows = self.db.execute(text("""
            SELECT rule_id, code, name, category, metric, comparison, threshold, severity, is_enabled
            FROM management.alert_rules
            WHERE (:include_data_quality OR category <> 'data_quality')
            ORDER BY category, code;
        """), {"include_data_quality": include_data_quality}).mappings().all()
        return [dict(r) for r in rows]

    def update_rule_threshold(self, rule_id: int, new_threshold: float, actor: str = "admin") -> bool:
        """Update alert rule threshold and log config_change audit event."""
        res = self.db.execute(
            text("""
                UPDATE management.alert_rules
                SET threshold = :threshold
                WHERE rule_id = :rule_id;
            """),
            {"threshold": new_threshold, "rule_id": rule_id}
        )
        if res.rowcount == 0:
            self.db.rollback()
            return False
        self.db.execute(
            text("""
                INSERT INTO management.audit_log (event_type, success, actor, entity_type, entity_id, details)
                VALUES ('config_change', true, :actor, 'alert_rules', :id, CAST(:details AS jsonb));
            """),
            {
                "actor": actor,
                "id": str(rule_id),
                "details": f'{{"new_threshold": {new_threshold}}}',
            }
        )
        self.db.commit()
        return True

