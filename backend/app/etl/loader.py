from typing import Any
from sqlalchemy import text
from sqlalchemy.orm import Session


class LoadMetrics:
    def __init__(self):
        self.inserted: int = 0
        self.updated: int = 0
        self.unchanged: int = 0
        self.loaded_row_numbers: list[int] = []

    @property
    def total_loaded(self) -> int:
        return self.inserted + self.updated + self.unchanged


class Loader:
    """Loads validated records into the operational 'source' schema tables with idempotent upsert logic."""

    def __init__(self, db: Session):
        self.db = db

    def load_records(self, target_entity: str, valid_records: list[dict[str, Any]]) -> LoadMetrics:
        """Dispatch to entity-specific load method."""
        method_name = f"_load_{target_entity}"
        if not hasattr(self, method_name):
            raise NotImplementedError(f"Loader method for entity '{target_entity}' is not implemented.")
        
        loader_func = getattr(self, method_name)
        return loader_func(valid_records)

    # 1. DEPARTMENTS
    def _load_departments(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            res = self.db.execute(text("""
                INSERT INTO source.departments (code, name, is_active)
                VALUES (:code, :name, :is_active)
                ON CONFLICT (code) DO UPDATE
                SET name = EXCLUDED.name, is_active = EXCLUDED.is_active
                WHERE source.departments.name IS DISTINCT FROM EXCLUDED.name
                   OR source.departments.is_active IS DISTINCT FROM EXCLUDED.is_active
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "code": rec["code"],
                "name": rec["name"],
                "is_active": rec.get("is_active", True),
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 2. ACADEMIC YEARS
    def _load_academic_years(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            res = self.db.execute(text("""
                INSERT INTO source.academic_years (label, start_date, end_date, is_current)
                VALUES (:label, :start_date, :end_date, :is_current)
                ON CONFLICT (label) DO UPDATE
                SET start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date, is_current = EXCLUDED.is_current
                WHERE source.academic_years.start_date IS DISTINCT FROM EXCLUDED.start_date
                   OR source.academic_years.end_date IS DISTINCT FROM EXCLUDED.end_date
                   OR source.academic_years.is_current IS DISTINCT FROM EXCLUDED.is_current
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "label": rec["label"],
                "start_date": rec["start_date"],
                "end_date": rec["end_date"],
                "is_current": rec.get("is_current", False),
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 3. TERMS
    def _load_terms(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            ay_id = self._get_academic_year_id(rec["academic_year_label"])
            res = self.db.execute(text("""
                INSERT INTO source.terms (academic_year_id, name, start_date, end_date)
                VALUES (:academic_year_id, :name, :start_date, :end_date)
                ON CONFLICT (academic_year_id, name) DO UPDATE
                SET start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date
                WHERE source.terms.start_date IS DISTINCT FROM EXCLUDED.start_date
                   OR source.terms.end_date IS DISTINCT FROM EXCLUDED.end_date
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "academic_year_id": ay_id,
                "name": rec["name"],
                "start_date": rec["start_date"],
                "end_date": rec["end_date"],
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 4. CLASSES
    def _load_classes(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            ay_id = self._get_academic_year_id(rec["academic_year_label"])
            dept_id = self._get_department_id(rec["department_code"])
            res = self.db.execute(text("""
                INSERT INTO source.classes (academic_year_id, department_id, grade_level, section, name)
                VALUES (:academic_year_id, :department_id, :grade_level, :section, :name)
                ON CONFLICT (academic_year_id, department_id, grade_level, section) DO UPDATE
                SET name = EXCLUDED.name
                WHERE source.classes.name IS DISTINCT FROM EXCLUDED.name
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "academic_year_id": ay_id,
                "department_id": dept_id,
                "grade_level": rec["grade_level"],
                "section": rec.get("section", "A"),
                "name": rec["name"],
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 5. FEE TYPES
    def _load_fee_types(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            res = self.db.execute(text("""
                INSERT INTO source.fee_types (code, name)
                VALUES (:code, :name)
                ON CONFLICT (code) DO UPDATE
                SET name = EXCLUDED.name
                WHERE source.fee_types.name IS DISTINCT FROM EXCLUDED.name
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "code": rec["code"],
                "name": rec["name"],
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 6. COURSES
    def _load_courses(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            dept_id = self._get_department_id(rec.get("department_code")) if rec.get("department_code") else None
            res = self.db.execute(text("""
                INSERT INTO source.courses (code, name, department_id, credit_hours, is_active)
                VALUES (:code, :name, :department_id, :credit_hours, :is_active)
                ON CONFLICT (code) DO UPDATE
                SET name = EXCLUDED.name, department_id = EXCLUDED.department_id,
                    credit_hours = EXCLUDED.credit_hours, is_active = EXCLUDED.is_active
                WHERE source.courses.name IS DISTINCT FROM EXCLUDED.name
                   OR source.courses.department_id IS DISTINCT FROM EXCLUDED.department_id
                   OR source.courses.credit_hours IS DISTINCT FROM EXCLUDED.credit_hours
                   OR source.courses.is_active IS DISTINCT FROM EXCLUDED.is_active
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "code": rec["code"],
                "name": rec["name"],
                "department_id": dept_id,
                "credit_hours": rec.get("credit_hours"),
                "is_active": rec.get("is_active", True),
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 7. STUDENTS
    def _load_students(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            class_id = self._get_class_id(rec.get("class_name")) if rec.get("class_name") else None
            res = self.db.execute(text("""
                INSERT INTO source.students (
                    student_number, first_name, last_name, gender, date_of_birth,
                    guardian_name, guardian_phone, address, admission_date, status, current_class_id
                )
                VALUES (
                    :student_number, :first_name, :last_name, :gender, :date_of_birth,
                    :guardian_name, :guardian_phone, :address, :admission_date, :status, :current_class_id
                )
                ON CONFLICT (student_number) DO UPDATE
                SET first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name,
                    gender = EXCLUDED.gender, date_of_birth = EXCLUDED.date_of_birth,
                    guardian_name = EXCLUDED.guardian_name, guardian_phone = EXCLUDED.guardian_phone,
                    address = EXCLUDED.address, admission_date = EXCLUDED.admission_date,
                    status = EXCLUDED.status, current_class_id = EXCLUDED.current_class_id
                WHERE source.students.first_name IS DISTINCT FROM EXCLUDED.first_name
                   OR source.students.last_name IS DISTINCT FROM EXCLUDED.last_name
                   OR source.students.gender IS DISTINCT FROM EXCLUDED.gender
                   OR source.students.date_of_birth IS DISTINCT FROM EXCLUDED.date_of_birth
                   OR source.students.guardian_name IS DISTINCT FROM EXCLUDED.guardian_name
                   OR source.students.guardian_phone IS DISTINCT FROM EXCLUDED.guardian_phone
                   OR source.students.address IS DISTINCT FROM EXCLUDED.address
                   OR source.students.admission_date IS DISTINCT FROM EXCLUDED.admission_date
                   OR source.students.status IS DISTINCT FROM EXCLUDED.status
                   OR source.students.current_class_id IS DISTINCT FROM EXCLUDED.current_class_id
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "student_number": rec["student_number"],
                "first_name": rec["first_name"],
                "last_name": rec["last_name"],
                "gender": rec["gender"],
                "date_of_birth": rec["date_of_birth"],
                "guardian_name": rec.get("guardian_name"),
                "guardian_phone": rec.get("guardian_phone"),
                "address": rec.get("address"),
                "admission_date": rec.get("admission_date"),
                "status": rec.get("status", "active"),
                "current_class_id": class_id,
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 8. ADMISSIONS
    def _load_admissions(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            ay_id = self._get_academic_year_id(rec["academic_year_label"])
            dept_id = self._get_department_id(rec.get("department_code")) if rec.get("department_code") else None
            class_id = self._get_class_id(rec.get("applied_class_name")) if rec.get("applied_class_name") else None
            student_id = self._get_student_id(rec.get("student_number")) if rec.get("student_number") else None

            res = self.db.execute(text("""
                INSERT INTO source.admissions (
                    application_number, student_id, applicant_name, academic_year_id,
                    department_id, applied_class_id, application_date, decision_date,
                    status, decision_notes
                )
                VALUES (
                    :application_number, :student_id, :applicant_name, :academic_year_id,
                    :department_id, :applied_class_id, :application_date, :decision_date,
                    :status, :decision_notes
                )
                ON CONFLICT (application_number) DO UPDATE
                SET student_id = EXCLUDED.student_id, applicant_name = EXCLUDED.applicant_name,
                    academic_year_id = EXCLUDED.academic_year_id, department_id = EXCLUDED.department_id,
                    applied_class_id = EXCLUDED.applied_class_id, application_date = EXCLUDED.application_date,
                    decision_date = EXCLUDED.decision_date, status = EXCLUDED.status,
                    decision_notes = EXCLUDED.decision_notes
                WHERE source.admissions.student_id IS DISTINCT FROM EXCLUDED.student_id
                   OR source.admissions.applicant_name IS DISTINCT FROM EXCLUDED.applicant_name
                   OR source.admissions.academic_year_id IS DISTINCT FROM EXCLUDED.academic_year_id
                   OR source.admissions.department_id IS DISTINCT FROM EXCLUDED.department_id
                   OR source.admissions.applied_class_id IS DISTINCT FROM EXCLUDED.applied_class_id
                   OR source.admissions.application_date IS DISTINCT FROM EXCLUDED.application_date
                   OR source.admissions.decision_date IS DISTINCT FROM EXCLUDED.decision_date
                   OR source.admissions.status IS DISTINCT FROM EXCLUDED.status
                   OR source.admissions.decision_notes IS DISTINCT FROM EXCLUDED.decision_notes
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "application_number": rec["application_number"],
                "student_id": student_id,
                "applicant_name": rec["applicant_name"],
                "academic_year_id": ay_id,
                "department_id": dept_id,
                "applied_class_id": class_id,
                "application_date": rec["application_date"],
                "decision_date": rec.get("decision_date"),
                "status": rec.get("status", "applied"),
                "decision_notes": rec.get("decision_notes"),
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 9. STUDENT ACADEMIC RECORDS
    def _load_student_academic_records(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            student_id = self._get_student_id(rec["student_number"])
            ay_id = self._get_academic_year_id(rec["academic_year_label"])
            class_id = self._get_class_id(rec["class_name"])

            res = self.db.execute(text("""
                INSERT INTO source.student_academic_records (
                    student_id, academic_year_id, class_id, roll_number,
                    enrollment_status, start_date, end_date
                )
                VALUES (
                    :student_id, :academic_year_id, :class_id, :roll_number,
                    :enrollment_status, :start_date, :end_date
                )
                ON CONFLICT (student_id, academic_year_id) DO UPDATE
                SET class_id = EXCLUDED.class_id, roll_number = EXCLUDED.roll_number,
                    enrollment_status = EXCLUDED.enrollment_status,
                    start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date
                WHERE source.student_academic_records.class_id IS DISTINCT FROM EXCLUDED.class_id
                   OR source.student_academic_records.roll_number IS DISTINCT FROM EXCLUDED.roll_number
                   OR source.student_academic_records.enrollment_status IS DISTINCT FROM EXCLUDED.enrollment_status
                   OR source.student_academic_records.start_date IS DISTINCT FROM EXCLUDED.start_date
                   OR source.student_academic_records.end_date IS DISTINCT FROM EXCLUDED.end_date
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "student_id": student_id,
                "academic_year_id": ay_id,
                "class_id": class_id,
                "roll_number": rec.get("roll_number"),
                "enrollment_status": rec.get("enrollment_status", "enrolled"),
                "start_date": rec.get("start_date"),
                "end_date": rec.get("end_date"),
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 10. EXAMINATIONS
    def _load_examinations(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            ay_id = self._get_academic_year_id(rec["academic_year_label"])
            term_id = self._get_term_id(ay_id, rec.get("term_name")) if rec.get("term_name") else None

            res = self.db.execute(text("""
                INSERT INTO source.examinations (academic_year_id, term_id, name, exam_type)
                VALUES (:academic_year_id, :term_id, :name, :exam_type)
                ON CONFLICT (academic_year_id, name) DO UPDATE
                SET term_id = EXCLUDED.term_id, exam_type = EXCLUDED.exam_type
                WHERE source.examinations.term_id IS DISTINCT FROM EXCLUDED.term_id
                   OR source.examinations.exam_type IS DISTINCT FROM EXCLUDED.exam_type
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "academic_year_id": ay_id,
                "term_id": term_id,
                "name": rec["name"],
                "exam_type": rec.get("exam_type", "term"),
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 11. EXAM SCHEDULES
    def _load_exam_schedules(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            ay_id = self._get_academic_year_id(rec["academic_year_label"])
            exam_id = self._get_examination_id(ay_id, rec["examination_name"])
            course_id = self._get_course_id(rec["course_code"])
            class_id = self._get_class_id(rec["class_name"])

            res = self.db.execute(text("""
                INSERT INTO source.exam_schedules (
                    examination_id, course_id, class_id, exam_date, max_marks, passing_marks
                )
                VALUES (
                    :examination_id, :course_id, :class_id, :exam_date, :max_marks, :passing_marks
                )
                ON CONFLICT (examination_id, course_id, class_id) DO UPDATE
                SET exam_date = EXCLUDED.exam_date, max_marks = EXCLUDED.max_marks,
                    passing_marks = EXCLUDED.passing_marks
                WHERE source.exam_schedules.exam_date IS DISTINCT FROM EXCLUDED.exam_date
                   OR source.exam_schedules.max_marks IS DISTINCT FROM EXCLUDED.max_marks
                   OR source.exam_schedules.passing_marks IS DISTINCT FROM EXCLUDED.passing_marks
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "examination_id": exam_id,
                "course_id": course_id,
                "class_id": class_id,
                "exam_date": rec["exam_date"],
                "max_marks": rec["max_marks"],
                "passing_marks": rec["passing_marks"],
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 12. EXAM RESULTS
    def _load_exam_results(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            ay_id = self._get_academic_year_id(rec["academic_year_label"])
            exam_id = self._get_examination_id(ay_id, rec["examination_name"])
            course_id = self._get_course_id(rec["course_code"])
            class_id = self._get_class_id(rec["class_name"])
            sched_id = self._get_exam_schedule_id(exam_id, course_id, class_id)
            student_id = self._get_student_id(rec["student_number"])

            res = self.db.execute(text("""
                INSERT INTO source.exam_results (
                    exam_schedule_id, student_id, marks_obtained, is_absent, remarks
                )
                VALUES (
                    :exam_schedule_id, :student_id, :marks_obtained, :is_absent, :remarks
                )
                ON CONFLICT (exam_schedule_id, student_id) DO UPDATE
                SET marks_obtained = EXCLUDED.marks_obtained, is_absent = EXCLUDED.is_absent,
                    remarks = EXCLUDED.remarks
                WHERE source.exam_results.marks_obtained IS DISTINCT FROM EXCLUDED.marks_obtained
                   OR source.exam_results.is_absent IS DISTINCT FROM EXCLUDED.is_absent
                   OR source.exam_results.remarks IS DISTINCT FROM EXCLUDED.remarks
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "exam_schedule_id": sched_id,
                "student_id": student_id,
                "marks_obtained": rec.get("marks_obtained"),
                "is_absent": rec.get("is_absent", False),
                "remarks": rec.get("remarks"),
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 13. ATTENDANCES
    def _load_attendances(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            student_id = self._get_student_id(rec["student_number"])
            class_id = self._get_class_id(rec["class_name"])

            res = self.db.execute(text("""
                INSERT INTO source.attendances (
                    student_id, class_id, attendance_date, session_no, status, remarks
                )
                VALUES (
                    :student_id, :class_id, :attendance_date, :session_no, :status, :remarks
                )
                ON CONFLICT (student_id, class_id, attendance_date, session_no) DO UPDATE
                SET status = EXCLUDED.status, remarks = EXCLUDED.remarks
                WHERE source.attendances.status IS DISTINCT FROM EXCLUDED.status
                   OR source.attendances.remarks IS DISTINCT FROM EXCLUDED.remarks
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "student_id": student_id,
                "class_id": class_id,
                "attendance_date": rec["attendance_date"],
                "session_no": rec.get("session_no", 1),
                "status": rec["status"],
                "remarks": rec.get("remarks"),
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 14. FEE INVOICES
    def _load_fee_invoices(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            student_id = self._get_student_id(rec["student_number"])
            ay_id = self._get_academic_year_id(rec["academic_year_label"])
            class_id = self._get_class_id(rec.get("class_name")) if rec.get("class_name") else None
            fee_type_id = self._get_fee_type_id(rec["fee_type_code"])

            res = self.db.execute(text("""
                INSERT INTO source.fee_invoices (
                    invoice_number, student_id, academic_year_id, class_id,
                    fee_type_id, billing_period, issue_date, due_date, amount_due, status
                )
                VALUES (
                    :invoice_number, :student_id, :academic_year_id, :class_id,
                    :fee_type_id, :billing_period, :issue_date, :due_date, :amount_due, :status
                )
                ON CONFLICT (invoice_number) DO UPDATE
                SET class_id = EXCLUDED.class_id, fee_type_id = EXCLUDED.fee_type_id,
                    amount_due = EXCLUDED.amount_due, due_date = EXCLUDED.due_date,
                    status = EXCLUDED.status
                WHERE source.fee_invoices.class_id IS DISTINCT FROM EXCLUDED.class_id
                   OR source.fee_invoices.fee_type_id IS DISTINCT FROM EXCLUDED.fee_type_id
                   OR source.fee_invoices.amount_due IS DISTINCT FROM EXCLUDED.amount_due
                   OR source.fee_invoices.due_date IS DISTINCT FROM EXCLUDED.due_date
                   OR source.fee_invoices.status IS DISTINCT FROM EXCLUDED.status
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "invoice_number": rec["invoice_number"],
                "student_id": student_id,
                "academic_year_id": ay_id,
                "class_id": class_id,
                "fee_type_id": fee_type_id,
                "billing_period": rec["billing_period"],
                "issue_date": rec["issue_date"],
                "due_date": rec["due_date"],
                "amount_due": rec["amount_due"],
                "status": rec.get("status", "unpaid"),
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # 15. FEE PAYMENTS
    def _load_fee_payments(self, records: list[dict[str, Any]]) -> LoadMetrics:
        metrics = LoadMetrics()
        for rec in records:
            inv_id = self._get_invoice_id(rec["invoice_number"])

            res = self.db.execute(text("""
                INSERT INTO source.fee_payments (
                    transaction_reference, invoice_id, payment_date, amount_paid, payment_method
                )
                VALUES (
                    :transaction_reference, :invoice_id, :payment_date, :amount_paid, :payment_method
                )
                ON CONFLICT (transaction_reference) DO UPDATE
                SET payment_date = EXCLUDED.payment_date, amount_paid = EXCLUDED.amount_paid,
                    payment_method = EXCLUDED.payment_method
                WHERE source.fee_payments.payment_date IS DISTINCT FROM EXCLUDED.payment_date
                   OR source.fee_payments.amount_paid IS DISTINCT FROM EXCLUDED.amount_paid
                   OR source.fee_payments.payment_method IS DISTINCT FROM EXCLUDED.payment_method
                RETURNING (xmax = 0) AS is_insert;
            """), {
                "transaction_reference": rec["transaction_reference"],
                "invoice_id": inv_id,
                "payment_date": rec["payment_date"],
                "amount_paid": rec["amount_paid"],
                "payment_method": rec["payment_method"],
            }).fetchone()

            if res is not None:
                if res[0]:
                    metrics.inserted += 1
                else:
                    metrics.updated += 1
            else:
                metrics.unchanged += 1

            if "_row_number" in rec:
                metrics.loaded_row_numbers.append(rec["_row_number"])

        self.db.commit()
        return metrics

    # --- Foreign Key Resolution Helpers ---
    def _get_department_id(self, code: str) -> int:
        dept_id = self.db.execute(text("SELECT department_id FROM source.departments WHERE code = :code;"), {"code": code}).scalar()
        if not dept_id:
            raise ValueError(f"Department code '{code}' not found.")
        return dept_id

    def _get_academic_year_id(self, label: str) -> int:
        ay_id = self.db.execute(text("SELECT academic_year_id FROM source.academic_years WHERE label = :label;"), {"label": label}).scalar()
        if not ay_id:
            raise ValueError(f"Academic year '{label}' not found.")
        return ay_id

    def _get_term_id(self, academic_year_id: int, term_name: str) -> int:
        term_id = self.db.execute(
            text("SELECT term_id FROM source.terms WHERE academic_year_id = :ay_id AND name = :name;"),
            {"ay_id": academic_year_id, "name": term_name}
        ).scalar()
        if not term_id:
            raise ValueError(f"Term '{term_name}' for academic year ID {academic_year_id} not found.")
        return term_id

    def _get_class_id(self, name: str) -> int:
        class_id = self.db.execute(text("SELECT class_id FROM source.classes WHERE name = :name;"), {"name": name}).scalar()
        if not class_id:
            raise ValueError(f"Class '{name}' not found.")
        return class_id

    def _get_student_id(self, student_number: str) -> int:
        student_id = self.db.execute(text("SELECT student_id FROM source.students WHERE student_number = :sn;"), {"sn": student_number}).scalar()
        if not student_id:
            raise ValueError(f"Student '{student_number}' not found.")
        return student_id

    def _get_course_id(self, code: str) -> int:
        course_id = self.db.execute(text("SELECT course_id FROM source.courses WHERE code = :code;"), {"code": code}).scalar()
        if not course_id:
            raise ValueError(f"Course '{code}' not found.")
        return course_id

    def _get_examination_id(self, academic_year_id: int, name: str) -> int:
        exam_id = self.db.execute(
            text("SELECT examination_id FROM source.examinations WHERE academic_year_id = :ay_id AND name = :name;"),
            {"ay_id": academic_year_id, "name": name}
        ).scalar()
        if not exam_id:
            raise ValueError(f"Examination '{name}' for academic year ID {academic_year_id} not found.")
        return exam_id

    def _get_exam_schedule_id(self, examination_id: int, course_id: int, class_id: int) -> int:
        sched_id = self.db.execute(
            text("""
                SELECT exam_schedule_id FROM source.exam_schedules
                WHERE examination_id = :eid AND course_id = :cid AND class_id = :clid;
            """),
            {"eid": examination_id, "cid": course_id, "clid": class_id}
        ).scalar()
        if not sched_id:
            raise ValueError(f"Exam schedule for exam {examination_id}, course {course_id}, class {class_id} not found.")
        return sched_id

    def _get_fee_type_id(self, code: str) -> int:
        ft_id = self.db.execute(text("SELECT fee_type_id FROM source.fee_types WHERE code = :code;"), {"code": code}).scalar()
        if not ft_id:
            raise ValueError(f"Fee type '{code}' not found.")
        return ft_id

    def _get_invoice_id(self, invoice_number: str) -> int:
        inv_id = self.db.execute(text("SELECT invoice_id FROM source.fee_invoices WHERE invoice_number = :inv;"), {"inv": invoice_number}).scalar()
        if not inv_id:
            raise ValueError(f"Invoice '{invoice_number}' not found.")
        return inv_id

