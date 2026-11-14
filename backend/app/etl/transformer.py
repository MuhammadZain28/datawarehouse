import hashlib
from datetime import date
from sqlalchemy import text
from sqlalchemy.orm import Session


class Transformer:
    """Transforms clean operational 'source' data into 'warehouse' dimensions and fact tables."""

    def __init__(self, db: Session):
        self.db = db

    def sync_all_dimensions(self):
        """Synchronize all warehouse dimensions from source tables."""
        self.sync_dim_academic_year()
        self.sync_dim_department()
        self.sync_dim_term()
        self.sync_dim_class()
        self.sync_dim_subject()
        self.sync_dim_examination()
        self.sync_dim_fee_type()
        self.sync_dim_students_scd2()

    def sync_dim_academic_year(self):
        self.db.execute(text("""
            INSERT INTO warehouse.dim_academic_year (academic_year_id, label, start_date, end_date, is_current)
            SELECT academic_year_id, label, start_date, end_date, is_current
            FROM source.academic_years
            ON CONFLICT (academic_year_id) DO UPDATE
            SET label = EXCLUDED.label, start_date = EXCLUDED.start_date,
                end_date = EXCLUDED.end_date, is_current = EXCLUDED.is_current;
        """))
        self.db.commit()

    def sync_dim_department(self):
        self.db.execute(text("""
            INSERT INTO warehouse.dim_department (department_id, code, name, is_active)
            SELECT department_id, code, name, is_active
            FROM source.departments
            ON CONFLICT (department_id) DO UPDATE
            SET code = EXCLUDED.code, name = EXCLUDED.name, is_active = EXCLUDED.is_active;
        """))
        self.db.commit()

    def sync_dim_term(self):
        self.db.execute(text("""
            INSERT INTO warehouse.dim_term (term_id, academic_year_key, name, start_date, end_date)
            SELECT t.term_id, ay.academic_year_key, t.name, t.start_date, t.end_date
            FROM source.terms t
            JOIN warehouse.dim_academic_year ay ON ay.academic_year_id = t.academic_year_id
            ON CONFLICT (term_id) DO UPDATE
            SET academic_year_key = EXCLUDED.academic_year_key,
                name = EXCLUDED.name, start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date;
        """))
        self.db.commit()

    def sync_dim_class(self):
        self.db.execute(text("""
            INSERT INTO warehouse.dim_class (class_id, academic_year_key, department_key, class_name, grade_level, section)
            SELECT c.class_id, ay.academic_year_key, d.department_key, c.name, c.grade_level, c.section
            FROM source.classes c
            JOIN warehouse.dim_academic_year ay ON ay.academic_year_id = c.academic_year_id
            JOIN warehouse.dim_department d ON d.department_id = c.department_id
            ON CONFLICT (class_id) DO UPDATE
            SET academic_year_key = EXCLUDED.academic_year_key,
                department_key = EXCLUDED.department_key,
                class_name = EXCLUDED.class_name,
                grade_level = EXCLUDED.grade_level,
                section = EXCLUDED.section;
        """))
        self.db.commit()

    def sync_dim_subject(self):
        self.db.execute(text("""
            INSERT INTO warehouse.dim_subject (course_id, code, name, department_key, credit_hours)
            SELECT c.course_id, c.code, c.name, d.department_key, c.credit_hours
            FROM source.courses c
            LEFT JOIN warehouse.dim_department d ON d.department_id = c.department_id
            ON CONFLICT (course_id) DO UPDATE
            SET code = EXCLUDED.code, name = EXCLUDED.name,
                department_key = EXCLUDED.department_key, credit_hours = EXCLUDED.credit_hours;
        """))
        self.db.commit()

    def sync_dim_examination(self):
        self.db.execute(text("""
            INSERT INTO warehouse.dim_examination (examination_id, academic_year_key, term_key, name, exam_type)
            SELECT e.examination_id, ay.academic_year_key, t.term_key, e.name, e.exam_type
            FROM source.examinations e
            JOIN warehouse.dim_academic_year ay ON ay.academic_year_id = e.academic_year_id
            LEFT JOIN warehouse.dim_term t ON t.term_id = e.term_id
            ON CONFLICT (examination_id) DO UPDATE
            SET academic_year_key = EXCLUDED.academic_year_key,
                term_key = EXCLUDED.term_key, name = EXCLUDED.name, exam_type = EXCLUDED.exam_type;
        """))
        self.db.commit()

    def sync_dim_fee_type(self):
        self.db.execute(text("""
            INSERT INTO warehouse.dim_fee_type (fee_type_id, code, name)
            SELECT fee_type_id, code, name
            FROM source.fee_types
            ON CONFLICT (fee_type_id) DO UPDATE
            SET code = EXCLUDED.code, name = EXCLUDED.name;
        """))
        self.db.commit()

    def sync_dim_students_scd2(self):
        """
        SCD Type 2 maintenance for warehouse.dim_students.
        Tracked attributes: status, class_key, department_key.
        Hash comparison: if hash differs from current row, close current row (effective_to = now, is_current = false)
        and insert a new row with effective_from = now, effective_to = 9999-12-31, is_current = true.
        """
        students = self.db.execute(text("""
            SELECT s.student_id, s.student_number, (s.first_name || ' ' || s.last_name) AS full_name,
                   s.gender, s.date_of_birth, s.status, s.admission_date,
                   dc.class_key, dc.department_key
            FROM source.students s
            LEFT JOIN warehouse.dim_class dc ON dc.class_id = s.current_class_id;
        """)).fetchall()

        today = date.today()

        for st in students:
            student_id = st[0]
            student_number = st[1]
            full_name = st[2]
            gender = st[3]
            dob = st[4]
            status = st[5]
            adm_date = st[6]
            class_key = st[7]
            dept_key = st[8]

            # Compute row hash of tracked attributes: status, class_key, department_key
            tracked_str = f"{status}|{class_key}|{dept_key}"
            row_hash = hashlib.sha256(tracked_str.encode("utf-8")).hexdigest()

            # Find current active row in dim_students
            current_row = self.db.execute(
                text("""
                    SELECT student_key, row_hash, effective_from
                    FROM warehouse.dim_students
                    WHERE student_id = :sid AND is_current = true;
                """),
                {"sid": student_id}
            ).fetchone()

            if current_row is None:
                # Brand new student dimension entry
                effective_from = adm_date if adm_date else today
                self.db.execute(
                    text("""
                        INSERT INTO warehouse.dim_students (
                            student_id, student_number, full_name, gender, date_of_birth,
                            status, class_key, department_key, effective_from, effective_to,
                            is_current, row_hash
                        )
                        VALUES (
                            :sid, :snum, :fname, :gender, :dob,
                            :status, :ckey, :dkey, :eff_from, DATE '9999-12-31',
                            true, :rhash
                        );
                    """),
                    {
                        "sid": student_id,
                        "snum": student_number,
                        "fname": full_name,
                        "gender": gender,
                        "dob": dob,
                        "status": status,
                        "ckey": class_key,
                        "dkey": dept_key,
                        "eff_from": effective_from,
                        "rhash": row_hash,
                    }
                )
            else:
                curr_key, curr_hash, curr_eff_from = current_row[0], current_row[1], current_row[2]
                if curr_hash != row_hash:
                    # Attributes changed! Close current version and insert new version
                    # Avoid zero-length validity range if updated on the same day
                    eff_new = today if today > curr_eff_from else date.fromordinal(curr_eff_from.toordinal() + 1)

                    # Close existing row
                    self.db.execute(
                        text("""
                            UPDATE warehouse.dim_students
                            SET effective_to = :eff_new, is_current = false
                            WHERE student_key = :curr_key;
                        """),
                        {"eff_new": eff_new, "curr_key": curr_key}
                    )

                    # Insert new current row
                    self.db.execute(
                        text("""
                            INSERT INTO warehouse.dim_students (
                                student_id, student_number, full_name, gender, date_of_birth,
                                status, class_key, department_key, effective_from, effective_to,
                                is_current, row_hash
                            )
                            VALUES (
                                :sid, :snum, :fname, :gender, :dob,
                                :status, :ckey, :dkey, :eff_from, DATE '9999-12-31',
                                true, :rhash
                            );
                        """),
                        {
                            "sid": student_id,
                            "snum": student_number,
                            "fname": full_name,
                            "gender": gender,
                            "dob": dob,
                            "status": status,
                            "ckey": class_key,
                            "dkey": dept_key,
                            "eff_from": eff_new,
                            "rhash": row_hash,
                        }
                    )
                else:
                    # Tracked attributes unchanged; update non-tracked fields (name corrections, etc.) in place
                    self.db.execute(
                        text("""
                            UPDATE warehouse.dim_students
                            SET full_name = :fname, gender = :gender, date_of_birth = :dob, student_number = :snum
                            WHERE student_key = :curr_key;
                        """),
                        {"fname": full_name, "gender": gender, "dob": dob, "snum": student_number, "curr_key": curr_key}
                    )

        self.db.commit()

    # --- Facts Transformation ---

    def transform_facts(self, run_id: int | None = None):
        """Transform operational source tables to warehouse fact tables."""
        self.sync_all_dimensions()
        self.load_student_facts(run_id)
        self.load_admission_facts(run_id)
        self.load_attendance_facts(run_id)
        self.load_academic_performance_facts(run_id)
        self.load_fee_invoice_facts(run_id)
        self.load_fee_payment_facts(run_id)

    def load_student_facts(self, run_id: int | None = None):
        """Grain: one student per academic year per snapshot date."""
        today_date_key = int(date.today().strftime("%Y%m%d"))
        self.db.execute(text("""
            INSERT INTO warehouse.student_facts (
                student_key, academic_year_key, term_key, snapshot_date_key,
                class_key, department_key, is_active, etl_run_id
            )
            SELECT ds.student_key, dc.academic_year_key, NULL, :snap_key,
                   dc.class_key, dc.department_key, (ds.status = 'active'), :run_id
            FROM warehouse.dim_students ds
            JOIN warehouse.dim_class dc ON dc.class_key = ds.class_key
            WHERE ds.is_current
            ON CONFLICT (student_key, academic_year_key, snapshot_date_key, COALESCE(term_key, 0)) DO UPDATE
            SET class_key = EXCLUDED.class_key, department_key = EXCLUDED.department_key,
                is_active = EXCLUDED.is_active, etl_run_id = EXCLUDED.etl_run_id;
        """), {"snap_key": today_date_key, "run_id": run_id})
        self.db.commit()

    def load_admission_facts(self, run_id: int | None = None):
        """Grain: one admission application."""
        self.db.execute(text("""
            INSERT INTO warehouse.admission_facts (
                admission_id, application_number, academic_year_key, department_key,
                class_key, student_key, application_date_key, decision_date_key,
                admission_status, application_count, days_to_decision, etl_run_id
            )
            SELECT a.admission_id, a.application_number, ay.academic_year_key,
                   d.department_key, c.class_key, ds.student_key,
                   to_char(a.application_date, 'YYYYMMDD')::int,
                   CASE WHEN a.decision_date IS NOT NULL THEN to_char(a.decision_date, 'YYYYMMDD')::int END,
                   a.status, 1,
                   CASE WHEN a.decision_date IS NOT NULL THEN (a.decision_date - a.application_date) END,
                   :run_id
            FROM source.admissions a
            JOIN warehouse.dim_academic_year ay ON ay.academic_year_id = a.academic_year_id
            LEFT JOIN warehouse.dim_department d ON d.department_id = a.department_id
            LEFT JOIN warehouse.dim_class c ON c.class_id = a.applied_class_id
            LEFT JOIN warehouse.dim_students ds ON ds.student_id = a.student_id AND ds.is_current
            ON CONFLICT (admission_id) DO UPDATE
            SET academic_year_key = EXCLUDED.academic_year_key,
                department_key = EXCLUDED.department_key,
                class_key = EXCLUDED.class_key,
                student_key = EXCLUDED.student_key,
                decision_date_key = EXCLUDED.decision_date_key,
                admission_status = EXCLUDED.admission_status,
                days_to_decision = EXCLUDED.days_to_decision,
                etl_run_id = EXCLUDED.etl_run_id;
        """), {"run_id": run_id})
        self.db.commit()

    def load_attendance_facts(self, run_id: int | None = None):
        """Grain: one student per class, date, and session."""
        self.db.execute(text("""
            INSERT INTO warehouse.attendance_facts (
                student_key, class_key, department_key, academic_year_key,
                date_key, session_no, sessions_scheduled, sessions_present,
                sessions_absent, sessions_late, etl_run_id
            )
            SELECT ds.student_key, dc.class_key, dc.department_key, dc.academic_year_key,
                   to_char(att.attendance_date, 'YYYYMMDD')::int,
                   att.session_no, 1,
                   CASE WHEN att.status = 'present' THEN 1 ELSE 0 END,
                   CASE WHEN att.status = 'absent' THEN 1 ELSE 0 END,
                   CASE WHEN att.status = 'late' THEN 1 ELSE 0 END,
                   :run_id
            FROM source.attendances att
            JOIN warehouse.dim_students ds ON ds.student_id = att.student_id
                AND att.attendance_date >= ds.effective_from AND att.attendance_date < ds.effective_to
            JOIN warehouse.dim_class dc ON dc.class_id = att.class_id
            ON CONFLICT (student_key, class_key, date_key, session_no) DO UPDATE
            SET sessions_present = EXCLUDED.sessions_present,
                sessions_absent = EXCLUDED.sessions_absent,
                sessions_late = EXCLUDED.sessions_late,
                etl_run_id = EXCLUDED.etl_run_id;
        """), {"run_id": run_id})
        self.db.commit()

    def load_academic_performance_facts(self, run_id: int | None = None):
        """Grain: one student per exam schedule (with grade and grade points derived from source.grade_scales)."""
        self.db.execute(text("""
            WITH graded_results AS (
                SELECT r.exam_schedule_id, r.student_id, r.marks_obtained, r.is_absent,
                       es.max_marks, es.passing_marks, es.exam_date,
                       de.examination_key, de.academic_year_key, de.term_key,
                       dsub.subject_key, dc.class_key, dc.department_key,
                       CASE
                           WHEN r.marks_obtained IS NOT NULL THEN round(r.marks_obtained * 100.0 / es.max_marks, 2)
                       END AS pct,
                       CASE
                           WHEN r.is_absent THEN NULL
                           ELSE (r.marks_obtained >= es.passing_marks)
                       END AS pass_status
                FROM source.exam_results r
                JOIN source.exam_schedules es ON es.exam_schedule_id = r.exam_schedule_id
                JOIN warehouse.dim_examination de ON de.examination_id = es.examination_id
                JOIN warehouse.dim_subject dsub ON dsub.course_id = es.course_id
                JOIN warehouse.dim_class dc ON dc.class_id = es.class_id
            )
            INSERT INTO warehouse.academic_performance_facts (
                exam_schedule_id, student_key, examination_key, subject_key,
                class_key, department_key, academic_year_key, term_key,
                exam_date_key, marks_obtained, max_marks, passing_marks,
                grade, grade_points, is_absent, is_pass, etl_run_id
            )
            SELECT gr.exam_schedule_id, ds.student_key, gr.examination_key, gr.subject_key,
                   gr.class_key, gr.department_key, gr.academic_year_key, gr.term_key,
                   to_char(gr.exam_date, 'YYYYMMDD')::int,
                   gr.marks_obtained, gr.max_marks, gr.passing_marks,
                   gs.grade, gs.grade_points, gr.is_absent, gr.pass_status, :run_id
            FROM graded_results gr
            JOIN warehouse.dim_students ds ON ds.student_id = gr.student_id
                AND gr.exam_date >= ds.effective_from AND gr.exam_date < ds.effective_to
            LEFT JOIN LATERAL (
                SELECT grade, grade_points
                FROM source.grade_scales
                WHERE gr.pct IS NOT NULL AND min_percentage <= gr.pct
                ORDER BY min_percentage DESC
                LIMIT 1
            ) gs ON true
            ON CONFLICT (student_key, exam_schedule_id) DO UPDATE
            SET marks_obtained = EXCLUDED.marks_obtained,
                grade = EXCLUDED.grade,
                grade_points = EXCLUDED.grade_points,
                is_absent = EXCLUDED.is_absent,
                is_pass = EXCLUDED.is_pass,
                etl_run_id = EXCLUDED.etl_run_id;
        """), {"run_id": run_id})
        self.db.commit()

    def load_fee_invoice_facts(self, run_id: int | None = None):
        """Grain: one row per invoice. Refreshes amount_collected, days_past_due, invoice_status."""
        self.db.execute(text("""
            WITH payment_totals AS (
                SELECT invoice_id, COALESCE(sum(amount_paid), 0) AS total_paid
                FROM source.fee_payments
                GROUP BY invoice_id
            )
            INSERT INTO warehouse.fee_invoice_facts (
                invoice_id, invoice_number, student_key, class_key, department_key,
                academic_year_key, fee_type_key, billing_period_date_key,
                issue_date_key, due_date_key, amount_due, amount_collected,
                invoice_status, days_past_due, snapshot_date, etl_run_id
            )
            SELECT i.invoice_id, i.invoice_number, ds.student_key, dc.class_key, dc.department_key,
                   ay.academic_year_key, ft.fee_type_key,
                   to_char(i.billing_period, 'YYYYMMDD')::int,
                   to_char(i.issue_date, 'YYYYMMDD')::int,
                   to_char(i.due_date, 'YYYYMMDD')::int,
                   i.amount_due,
                   LEAST(COALESCE(pt.total_paid, 0), i.amount_due),
                   CASE
                       WHEN i.status = 'cancelled' THEN 'cancelled'
                       WHEN COALESCE(pt.total_paid, 0) >= i.amount_due THEN 'paid'
                       WHEN COALESCE(pt.total_paid, 0) > 0 THEN 'partial'
                       ELSE 'unpaid'
                   END,
                   GREATEST(0, (CURRENT_DATE - i.due_date)),
                   CURRENT_DATE,
                   :run_id
            FROM source.fee_invoices i
            JOIN warehouse.dim_academic_year ay ON ay.academic_year_id = i.academic_year_id
            JOIN warehouse.dim_fee_type ft ON ft.fee_type_id = i.fee_type_id
            LEFT JOIN warehouse.dim_class dc ON dc.class_id = i.class_id
            JOIN warehouse.dim_students ds ON ds.student_id = i.student_id AND ds.is_current
            LEFT JOIN payment_totals pt ON pt.invoice_id = i.invoice_id
            ON CONFLICT (invoice_id) DO UPDATE
            SET amount_collected = EXCLUDED.amount_collected,
                invoice_status = EXCLUDED.invoice_status,
                days_past_due = EXCLUDED.days_past_due,
                snapshot_date = CURRENT_DATE,
                etl_run_id = EXCLUDED.etl_run_id;
        """), {"run_id": run_id})
        self.db.commit()

    def load_fee_payment_facts(self, run_id: int | None = None):
        """Grain: one row per payment transaction."""
        self.db.execute(text("""
            INSERT INTO warehouse.fee_payment_facts (
                payment_id, transaction_reference, invoice_id, student_key,
                class_key, department_key, academic_year_key, fee_type_key,
                payment_date_key, amount_paid, payment_method, is_late_payment, etl_run_id
            )
            SELECT p.payment_id, p.transaction_reference, fif.invoice_id, fif.student_key,
                   fif.class_key, fif.department_key, fif.academic_year_key, fif.fee_type_key,
                   to_char(p.payment_date, 'YYYYMMDD')::int,
                   p.amount_paid, p.payment_method,
                   (p.payment_date > fi.due_date),
                   :run_id
            FROM source.fee_payments p
            JOIN source.fee_invoices fi ON fi.invoice_id = p.invoice_id
            JOIN warehouse.fee_invoice_facts fif ON fif.invoice_id = p.invoice_id
            ON CONFLICT (payment_id) DO UPDATE
            SET payment_date_key = EXCLUDED.payment_date_key,
                amount_paid = EXCLUDED.amount_paid,
                payment_method = EXCLUDED.payment_method,
                is_late_payment = EXCLUDED.is_late_payment,
                etl_run_id = EXCLUDED.etl_run_id;
        """), {"run_id": run_id})
        self.db.commit()

