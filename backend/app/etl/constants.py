from typing import Any

# 15 Loadable Entities in dependency order (parents before children)
ENTITY_DEPENDENCY_ORDER = [
    "departments",
    "academic_years",
    "terms",
    "classes",
    "fee_types",
    "courses",
    "students",
    "admissions",
    "student_academic_records",
    "examinations",
    "exam_schedules",
    "exam_results",
    "attendances",
    "fee_invoices",
    "fee_payments",
]

# Field definitions for each entity
# required: whether value must be present
# type: 'string', 'integer', 'number', 'date', 'boolean'
# options: set of allowed values for enum checks
ENTITY_SCHEMAS: dict[str, dict[str, Any]] = {
    "departments": {
        "natural_keys": ["code"],
        "fields": {
            "code": {"required": True, "type": "string"},
            "name": {"required": True, "type": "string"},
            "is_active": {"required": False, "type": "boolean", "default": True},
        },
    },
    "academic_years": {
        "natural_keys": ["label"],
        "fields": {
            "label": {"required": True, "type": "string"},  # e.g. '2025-2026'
            "start_date": {"required": True, "type": "date"},
            "end_date": {"required": True, "type": "date"},
            "is_current": {"required": False, "type": "boolean", "default": False},
        },
    },
    "terms": {
        "natural_keys": ["academic_year_label", "name"],
        "fields": {
            "academic_year_label": {"required": True, "type": "string"},
            "name": {"required": True, "type": "string"},
            "start_date": {"required": True, "type": "date"},
            "end_date": {"required": True, "type": "date"},
        },
    },
    "classes": {
        "natural_keys": ["academic_year_label", "department_code", "grade_level", "section"],
        "fields": {
            "academic_year_label": {"required": True, "type": "string"},
            "department_code": {"required": True, "type": "string"},
            "grade_level": {"required": True, "type": "integer", "min": 0, "max": 16},
            "section": {"required": False, "type": "string", "default": "A"},
            "name": {"required": True, "type": "string"},
        },
    },
    "fee_types": {
        "natural_keys": ["code"],
        "fields": {
            "code": {"required": True, "type": "string"},
            "name": {"required": True, "type": "string"},
        },
    },
    "courses": {
        "natural_keys": ["code"],
        "fields": {
            "code": {"required": True, "type": "string"},
            "name": {"required": True, "type": "string"},
            "department_code": {"required": False, "type": "string"},
            "credit_hours": {"required": False, "type": "number", "min": 0.1},
            "is_active": {"required": False, "type": "boolean", "default": True},
        },
    },
    "students": {
        "natural_keys": ["student_number"],
        "fields": {
            "student_number": {"required": True, "type": "string"},
            "first_name": {"required": True, "type": "string"},
            "last_name": {"required": True, "type": "string"},
            "gender": {"required": True, "type": "string", "options": ["male", "female", "other"]},
            "date_of_birth": {"required": True, "type": "date"},
            "guardian_name": {"required": False, "type": "string"},
            "guardian_phone": {"required": False, "type": "string"},
            "address": {"required": False, "type": "string"},
            "admission_date": {"required": False, "type": "date"},
            "status": {"required": False, "type": "string", "default": "active", "options": ["active", "inactive", "graduated", "withdrawn"]},
            "class_name": {"required": False, "type": "string"},  # references source.classes.name or current_class_id
        },
    },
    "admissions": {
        "natural_keys": ["application_number"],
        "fields": {
            "application_number": {"required": True, "type": "string"},
            "applicant_name": {"required": True, "type": "string"},
            "academic_year_label": {"required": True, "type": "string"},
            "department_code": {"required": False, "type": "string"},
            "applied_class_name": {"required": False, "type": "string"},
            "application_date": {"required": True, "type": "date"},
            "decision_date": {"required": False, "type": "date"},
            "status": {"required": False, "type": "string", "default": "applied", "options": ["applied", "under_review", "admitted", "rejected", "withdrawn", "enrolled"]},
            "decision_notes": {"required": False, "type": "string"},
            "student_number": {"required": False, "type": "string"},
        },
    },
    "student_academic_records": {
        "natural_keys": ["student_number", "academic_year_label"],
        "fields": {
            "student_number": {"required": True, "type": "string"},
            "academic_year_label": {"required": True, "type": "string"},
            "class_name": {"required": True, "type": "string"},
            "roll_number": {"required": False, "type": "string"},
            "enrollment_status": {"required": False, "type": "string", "default": "enrolled", "options": ["enrolled", "promoted", "repeated", "withdrawn", "graduated"]},
            "start_date": {"required": False, "type": "date"},
            "end_date": {"required": False, "type": "date"},
        },
    },
    "examinations": {
        "natural_keys": ["academic_year_label", "name"],
        "fields": {
            "academic_year_label": {"required": True, "type": "string"},
            "term_name": {"required": False, "type": "string"},
            "name": {"required": True, "type": "string"},
            "exam_type": {"required": False, "type": "string", "default": "term", "options": ["quiz", "midterm", "final", "term", "other"]},
        },
    },
    "exam_schedules": {
        "natural_keys": ["examination_name", "academic_year_label", "course_code", "class_name"],
        "fields": {
            "academic_year_label": {"required": True, "type": "string"},
            "examination_name": {"required": True, "type": "string"},
            "course_code": {"required": True, "type": "string"},
            "class_name": {"required": True, "type": "string"},
            "exam_date": {"required": True, "type": "date"},
            "max_marks": {"required": True, "type": "number", "min": 0.01},
            "passing_marks": {"required": True, "type": "number", "min": 0.0},
        },
    },
    "exam_results": {
        "natural_keys": ["academic_year_label", "examination_name", "course_code", "class_name", "student_number"],
        "fields": {
            "academic_year_label": {"required": True, "type": "string"},
            "examination_name": {"required": True, "type": "string"},
            "course_code": {"required": True, "type": "string"},
            "class_name": {"required": True, "type": "string"},
            "student_number": {"required": True, "type": "string"},
            "marks_obtained": {"required": False, "type": "number", "min": 0.0},
            "is_absent": {"required": False, "type": "boolean", "default": False},
            "remarks": {"required": False, "type": "string"},
        },
    },
    "attendances": {
        "natural_keys": ["student_number", "class_name", "attendance_date", "session_no"],
        "fields": {
            "student_number": {"required": True, "type": "string"},
            "class_name": {"required": True, "type": "string"},
            "attendance_date": {"required": True, "type": "date"},
            "session_no": {"required": False, "type": "integer", "default": 1, "min": 1},
            "status": {"required": True, "type": "string", "options": ["present", "absent", "late"]},
            "remarks": {"required": False, "type": "string"},
        },
    },
    "fee_invoices": {
        "natural_keys": ["invoice_number"],
        "fields": {
            "invoice_number": {"required": True, "type": "string"},
            "student_number": {"required": True, "type": "string"},
            "academic_year_label": {"required": True, "type": "string"},
            "class_name": {"required": False, "type": "string"},
            "fee_type_code": {"required": True, "type": "string"},
            "billing_period": {"required": True, "type": "date"},  # normalized to 1st of month
            "issue_date": {"required": True, "type": "date"},
            "due_date": {"required": True, "type": "date"},
            "amount_due": {"required": True, "type": "number", "min": 0.0},
            "status": {"required": False, "type": "string", "default": "unpaid", "options": ["unpaid", "partial", "paid", "cancelled"]},
        },
    },
    "fee_payments": {
        "natural_keys": ["transaction_reference"],
        "fields": {
            "transaction_reference": {"required": True, "type": "string"},
            "invoice_number": {"required": True, "type": "string"},
            "payment_date": {"required": True, "type": "date"},
            "amount_paid": {"required": True, "type": "number", "min": 0.01},
            "payment_method": {"required": True, "type": "string", "options": ["cash", "bank_transfer", "cheque", "card", "online", "other"]},
        },
    },
}

# Common column header aliases for intelligent auto-mapping
HEADER_ALIASES: dict[str, list[str]] = {
    # General
    "code": ["code", "dept_code", "department_code", "course_code", "fee_type_code", "type_code"],
    "name": ["name", "title", "dept_name", "department_name", "class_name", "course_name", "exam_name"],
    "is_active": ["is_active", "active", "enabled", "status_active"],
    
    # Academic Year & Term
    "academic_year_label": ["academic_year", "academic_year_label", "year", "session", "academic_session", "ay_label", "year_label"],
    "label": ["label", "academic_year", "year_label", "ay_label", "session"],
    "start_date": ["start_date", "start", "from_date", "session_start", "term_start"],
    "end_date": ["end_date", "end", "to_date", "session_end", "term_end"],
    "is_current": ["is_current", "current", "current_year", "active_year"],
    "term_name": ["term_name", "term", "semester"],
    
    # Department & Class
    "department_code": ["department_code", "dept_code", "dept", "department"],
    "grade_level": ["grade_level", "grade", "class_level", "standard", "year_level"],
    "section": ["section", "sec", "division"],
    "class_name": ["class_name", "class", "grade_and_section", "class_room", "classroom"],
    
    # Courses
    "credit_hours": ["credit_hours", "credits", "credit", "cr_hrs"],
    "course_code": ["course_code", "subject_code", "course", "subject"],
    
    # Students
    "student_number": ["student_number", "student_no", "student_id", "reg_no", "registration_no", "admission_no", "roll_no", "student_code"],
    "first_name": ["first_name", "firstname", "given_name", "f_name"],
    "last_name": ["last_name", "lastname", "surname", "family_name", "l_name"],
    "gender": ["gender", "sex"],
    "date_of_birth": ["date_of_birth", "dob", "birth_date", "birthdate"],
    "guardian_name": ["guardian_name", "parent_name", "father_name", "mother_name", "guardian"],
    "guardian_phone": ["guardian_phone", "parent_phone", "phone", "contact_number", "mobile", "guardian_contact"],
    "address": ["address", "residential_address", "home_address"],
    "admission_date": ["admission_date", "enrollment_date", "admitted_on", "date_of_admission"],
    "status": ["status", "student_status", "enrollment_status", "invoice_status", "admission_status"],
    
    # Admissions
    "application_number": ["application_number", "app_no", "application_no", "app_id", "applicant_id"],
    "applicant_name": ["applicant_name", "candidate_name", "name", "student_name"],
    "applied_class_name": ["applied_class_name", "applied_class", "target_class"],
    "application_date": ["application_date", "applied_date", "applied_on"],
    "decision_date": ["decision_date", "decided_on", "outcome_date"],
    "decision_notes": ["decision_notes", "remarks", "notes", "decision_comment"],
    
    # Academics & Exams
    "examination_name": ["examination_name", "exam_name", "exam", "exam_title"],
    "exam_type": ["exam_type", "type", "examination_type"],
    "exam_date": ["exam_date", "date_of_exam", "test_date"],
    "max_marks": ["max_marks", "maximum_marks", "total_marks", "out_of"],
    "passing_marks": ["passing_marks", "pass_marks", "minimum_marks", "cut_off"],
    "marks_obtained": ["marks_obtained", "marks", "score", "obtained_marks", "result"],
    "is_absent": ["is_absent", "absent", "was_absent"],
    "roll_number": ["roll_number", "roll_no", "roll"],
    
    # Attendance
    "attendance_date": ["attendance_date", "date", "session_date"],
    "session_no": ["session_no", "session", "period", "session_number"],
    
    # Fees
    "fee_type_code": ["fee_type_code", "fee_code", "fee_type", "type_code"],
    "invoice_number": ["invoice_number", "invoice_no", "bill_no", "inv_no", "invoice_id"],
    "billing_period": ["billing_period", "month", "billing_month", "period"],
    "issue_date": ["issue_date", "issued_on", "bill_date", "date_of_issue"],
    "due_date": ["due_date", "payment_due_date", "deadline"],
    "amount_due": ["amount_due", "invoice_amount", "amount", "fee_amount", "total_due"],
    "transaction_reference": ["transaction_reference", "reference_no", "txn_ref", "transaction_id", "receipt_no", "ref_no"],
    "payment_date": ["payment_date", "paid_on", "date_of_payment"],
    "amount_paid": ["amount_paid", "paid_amount", "payment_amount", "amount"],
    "payment_method": ["payment_method", "method", "mode_of_payment", "mode"],
}

