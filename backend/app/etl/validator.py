from datetime import date, datetime
from typing import Any
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.etl.constants import ENTITY_SCHEMAS


class ValidationError:
    def __init__(self, row_number: int, rule_code: str, reason: str, payload: dict[str, Any]):
        self.row_number = row_number
        self.rule_code = rule_code
        self.reason = reason
        self.payload = payload

    def to_dict(self) -> dict[str, Any]:
        return {
            "row_number": self.row_number,
            "rule_code": self.rule_code,
            "reason": self.reason,
            "payload": self.payload,
        }


class ValidationResult:
    def __init__(self):
        self.valid_records: list[dict[str, Any]] = []
        self.rejected_records: list[ValidationError] = []
        self.duplicate_in_batch_count: int = 0

    @property
    def total_records(self) -> int:
        return len(self.valid_records) + len(self.rejected_records)

    @property
    def valid_count(self) -> int:
        return len(self.valid_records)

    @property
    def rejected_count(self) -> int:
        return len(self.rejected_records)

    @property
    def rejection_rate(self) -> float:
        if self.total_records == 0:
            return 0.0
        return round(self.rejected_count / self.total_records, 4)

    def summary(self) -> dict[str, Any]:
        rule_breakdown: dict[str, int] = {}
        for rej in self.rejected_records:
            rule_breakdown[rej.rule_code] = rule_breakdown.get(rej.rule_code, 0) + 1

        return {
            "total_records": self.total_records,
            "valid_records": self.valid_count,
            "rejected_records": self.rejected_count,
            "duplicate_records": self.duplicate_in_batch_count,
            "rejection_rate": self.rejection_rate,
            "rule_breakdown": rule_breakdown,
        }


class Validator:
    """Validates cleaned records against schema constraints and business rules."""

    def __init__(self, db: Session, target_entity: str):
        self.db = db
        self.target_entity = target_entity
        self.schema = ENTITY_SCHEMAS.get(target_entity, {})
        self.natural_keys = self.schema.get("natural_keys", [])
        self.seen_natural_keys: set[str] = set()

        # Cached reference data for foreign key checks
        self._ref_cache: dict[str, set[Any]] = {}
        self._load_reference_cache()

    def _load_reference_cache(self):
        """Pre-load foreign keys / lookup keys to validate references efficiently."""
        if self.target_entity in ["terms", "classes", "admissions", "student_academic_records", "examinations", "fee_invoices"]:
            rows = self.db.execute(text("SELECT label FROM source.academic_years;")).fetchall()
            self._ref_cache["academic_years"] = {r[0] for r in rows}

        if self.target_entity in ["classes", "courses", "admissions"]:
            rows = self.db.execute(text("SELECT code FROM source.departments;")).fetchall()
            self._ref_cache["departments"] = {r[0] for r in rows}

        if self.target_entity in ["students", "admissions", "student_academic_records", "exam_schedules", "exam_results", "attendances", "fee_invoices"]:
            rows = self.db.execute(text("SELECT name FROM source.classes;")).fetchall()
            self._ref_cache["classes"] = {r[0] for r in rows}

        if self.target_entity in ["admissions", "student_academic_records", "exam_results", "attendances", "fee_invoices"]:
            rows = self.db.execute(text("SELECT student_number FROM source.students;")).fetchall()
            self._ref_cache["students"] = {r[0] for r in rows}

        if self.target_entity in ["exam_schedules", "exam_results"]:
            rows = self.db.execute(text("SELECT code FROM source.courses;")).fetchall()
            self._ref_cache["courses"] = {r[0] for r in rows}

        if self.target_entity in ["fee_invoices"]:
            rows = self.db.execute(text("SELECT code FROM source.fee_types;")).fetchall()
            self._ref_cache["fee_types"] = {r[0] for r in rows}

        if self.target_entity in ["fee_payments"]:
            rows = self.db.execute(text("""
                SELECT invoice_number, amount_due,
                       COALESCE((SELECT sum(amount_paid) FROM source.fee_payments p WHERE p.invoice_id = i.invoice_id), 0) as paid
                FROM source.fee_invoices i;
            """)).fetchall()
            # Map invoice_number -> (amount_due - paid)
            self._ref_cache["invoices_balance"] = {r[0]: float(r[1] - r[2]) for r in rows}

    def validate_batch(self, cleaned_records: list[dict[str, Any]]) -> ValidationResult:
        """Validate all cleaned records in batch."""
        result = ValidationResult()

        for idx, record in enumerate(cleaned_records, start=1):
            error = self._validate_single_record(record, row_number=idx)
            if error:
                result.rejected_records.append(error)
                if error.rule_code == "DUP_NATURAL_KEY_IN_BATCH":
                    result.duplicate_in_batch_count += 1
            else:
                record["_row_number"] = idx
                result.valid_records.append(record)

        return result

    def _validate_single_record(self, record: dict[str, Any], row_number: int) -> ValidationError | None:
        """Validate an individual record."""
        fields_def = self.schema.get("fields", {})

        # 1. Missing Required Fields
        for field_name, f_spec in fields_def.items():
            if f_spec.get("required") and (field_name not in record or record[field_name] is None):
                return ValidationError(
                    row_number,
                    "MISSING_REQUIRED_FIELD",
                    f"Field '{field_name}' is required but was empty or missing.",
                    record,
                )

        # 2. Type & Value Checks
        for field_name, val in record.items():
            if val is None:
                continue
            f_spec = fields_def.get(field_name, {})
            f_type = f_spec.get("type")

            if f_type == "date":
                # Check if it's a valid ISO date
                if not isinstance(val, str) or not self._is_valid_date(val):
                    return ValidationError(
                        row_number,
                        "INVALID_DATE",
                        f"Field '{field_name}' must be a valid date (got: '{val}').",
                        record,
                    )
            elif f_type == "integer":
                if not isinstance(val, int):
                    return ValidationError(
                        row_number,
                        "INVALID_NUMBER",
                        f"Field '{field_name}' must be an integer (got: '{val}').",
                        record,
                    )
                if "min" in f_spec and val < f_spec["min"]:
                    return ValidationError(
                        row_number,
                        "OUT_OF_RANGE",
                        f"Field '{field_name}' value {val} is below minimum allowed ({f_spec['min']}).",
                        record,
                    )
                if "max" in f_spec and val > f_spec["max"]:
                    return ValidationError(
                        row_number,
                        "OUT_OF_RANGE",
                        f"Field '{field_name}' value {val} exceeds maximum allowed ({f_spec['max']}).",
                        record,
                    )
            elif f_type == "number":
                if not isinstance(val, (int, float)):
                    return ValidationError(
                        row_number,
                        "INVALID_NUMBER",
                        f"Field '{field_name}' must be a valid number (got: '{val}').",
                        record,
                    )
                if "min" in f_spec and val < f_spec["min"]:
                    return ValidationError(
                        row_number,
                        "OUT_OF_RANGE",
                        f"Field '{field_name}' value {val} is below minimum allowed ({f_spec['min']}).",
                        record,
                    )

            # Option / Enum checks
            if "options" in f_spec:
                allowed = f_spec["options"]
                if str(val).lower() not in allowed:
                    return ValidationError(
                        row_number,
                        "INVALID_ENUM_VALUE",
                        f"Field '{field_name}' value '{val}' is not one of allowed: {allowed}.",
                        record,
                    )

        # 3. Natural Key Duplicate in Batch Check
        if self.natural_keys:
            key_values = [str(record.get(k)) for k in self.natural_keys if record.get(k) is not None]
            if len(key_values) == len(self.natural_keys):
                nk_composite = "::".join(key_values)
                if nk_composite in self.seen_natural_keys:
                    return ValidationError(
                        row_number,
                        "DUP_NATURAL_KEY_IN_BATCH",
                        f"Duplicate natural key ({nk_composite}) found within this batch.",
                        record,
                    )
                self.seen_natural_keys.add(nk_composite)

        # 4. Entity-specific business and cross-field rules
        error = self._validate_entity_business_rules(record, row_number)
        if error:
            return error

        return None

    def _validate_entity_business_rules(self, record: dict[str, Any], row_number: int) -> ValidationError | None:
        """Entity-specific cross-field and foreign-key checks."""
        today_iso = date.today().isoformat()

        if self.target_entity == "academic_years":
            if record.get("start_date") and record.get("end_date"):
                if record["end_date"] <= record["start_date"]:
                    return ValidationError(
                        row_number,
                        "DATE_SEQUENCE_ERROR",
                        f"Academic year end_date ({record['end_date']}) must be after start_date ({record['start_date']}).",
                        record,
                    )

        elif self.target_entity == "terms":
            ay = record.get("academic_year_label")
            if ay and "academic_years" in self._ref_cache and ay not in self._ref_cache["academic_years"]:
                return ValidationError(
                    row_number,
                    "UNKNOWN_REFERENCE",
                    f"Referenced academic year '{ay}' does not exist in the system.",
                    record,
                )
            if record.get("start_date") and record.get("end_date"):
                if record["end_date"] <= record["start_date"]:
                    return ValidationError(
                        row_number,
                        "DATE_SEQUENCE_ERROR",
                        f"Term end_date ({record['end_date']}) must be after start_date ({record['start_date']}).",
                        record,
                    )

        elif self.target_entity == "classes":
            ay = record.get("academic_year_label")
            if ay and "academic_years" in self._ref_cache and ay not in self._ref_cache["academic_years"]:
                return ValidationError(
                    row_number,
                    "UNKNOWN_REFERENCE",
                    f"Referenced academic year '{ay}' does not exist.",
                    record,
                )
            dept = record.get("department_code")
            if dept and "departments" in self._ref_cache and dept not in self._ref_cache["departments"]:
                return ValidationError(
                    row_number,
                    "UNKNOWN_REFERENCE",
                    f"Referenced department '{dept}' does not exist.",
                    record,
                )

        elif self.target_entity == "students":
            dob = record.get("date_of_birth")
            if dob and dob > today_iso:
                return ValidationError(
                    row_number,
                    "DATE_SEQUENCE_ERROR",
                    f"Date of birth ({dob}) cannot be in the future.",
                    record,
                )
            adm_date = record.get("admission_date")
            if adm_date and dob and adm_date < dob:
                return ValidationError(
                    row_number,
                    "DATE_SEQUENCE_ERROR",
                    f"Admission date ({adm_date}) cannot be before date of birth ({dob}).",
                    record,
                )
            cls_name = record.get("class_name")
            if cls_name and "classes" in self._ref_cache and cls_name not in self._ref_cache["classes"]:
                return ValidationError(
                    row_number,
                    "UNKNOWN_REFERENCE",
                    f"Referenced class '{cls_name}' does not exist in the database.",
                    record,
                )

        elif self.target_entity == "admissions":
            app_date = record.get("application_date")
            dec_date = record.get("decision_date")
            if app_date and dec_date and dec_date < app_date:
                return ValidationError(
                    row_number,
                    "DATE_SEQUENCE_ERROR",
                    f"Decision date ({dec_date}) cannot be before application date ({app_date}).",
                    record,
                )
            stu_num = record.get("student_number")
            status = record.get("status")
            if stu_num and status not in ["admitted", "enrolled"]:
                return ValidationError(
                    row_number,
                    "INVALID_ADMISSION_STATE",
                    f"student_number can only be assigned when status is 'admitted' or 'enrolled' (current status: '{status}').",
                    record,
                )

        elif self.target_entity == "exam_schedules":
            max_m = record.get("max_marks")
            pass_m = record.get("passing_marks")
            if max_m is not None and pass_m is not None and pass_m > max_m:
                return ValidationError(
                    row_number,
                    "MARKS_OUT_OF_RANGE",
                    f"passing_marks ({pass_m}) cannot exceed max_marks ({max_m}).",
                    record,
                )

        elif self.target_entity == "exam_results":
            is_absent = record.get("is_absent", False)
            marks = record.get("marks_obtained")
            if is_absent and marks is not None:
                return ValidationError(
                    row_number,
                    "EXAM_RESULT_INCONSISTENCY",
                    f"Student marked absent, so marks_obtained must be empty/null (got: {marks}).",
                    record,
                )
            if not is_absent and marks is None:
                return ValidationError(
                    row_number,
                    "EXAM_RESULT_INCONSISTENCY",
                    "Student is not marked absent, so marks_obtained must be provided.",
                    record,
                )

        elif self.target_entity == "fee_invoices":
            issue_d = record.get("issue_date")
            due_d = record.get("due_date")
            if issue_d and due_d and due_d < issue_d:
                return ValidationError(
                    row_number,
                    "DATE_SEQUENCE_ERROR",
                    f"due_date ({due_d}) cannot be before issue_date ({issue_d}).",
                    record,
                )
            # Normalize billing period to 1st of month
            bp = record.get("billing_period")
            if bp:
                try:
                    dt = datetime.strptime(bp, "%Y-%m-%d")
                    record["billing_period"] = date(dt.year, dt.month, 1).isoformat()
                except Exception:
                    pass

        elif self.target_entity == "fee_payments":
            inv_no = record.get("invoice_number")
            amt = record.get("amount_paid")
            if inv_no and "invoices_balance" in self._ref_cache:
                if inv_no not in self._ref_cache["invoices_balance"]:
                    return ValidationError(
                        row_number,
                        "UNKNOWN_REFERENCE",
                        f"Referenced invoice '{inv_no}' does not exist in the database.",
                        record,
                    )
                outstanding = self._ref_cache["invoices_balance"][inv_no]
                # Pre-check overpayment constraint: amount_paid <= outstanding balance
                if amt is not None and amt > (outstanding + 0.001):
                    return ValidationError(
                        row_number,
                        "OVERPAYMENT_VIOLATION",
                        f"Payment amount ({amt}) exceeds outstanding invoice balance ({outstanding:.2f}).",
                        record,
                    )

        return None

    @staticmethod
    def _is_valid_date(val: str) -> bool:
        """Verify format YYYY-MM-DD and calendar validity."""
        try:
            parts = val.split("-")
            if len(parts) != 3 or len(parts[0]) != 4:
                return False
            datetime.strptime(val, "%Y-%m-%d")
            return True
        except ValueError:
            return False

