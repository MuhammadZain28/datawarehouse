```mermaid
erDiagram

    %% ============ SOURCE ============
    academic_years ||--o{ terms : "contains"
    academic_years ||--o{ classes : "has"
    departments ||--o{ classes : "owns"
    departments ||--o{ courses : "offers"
    classes ||--o{ students : "current_class"
    students ||--o{ admissions : "admitted as"
    academic_years ||--o{ admissions : "applied in"
    students ||--o{ student_academic_records : "history"
    academic_years ||--o{ student_academic_records : "in year"
    classes ||--o{ student_academic_records : "enrolled in"
    students ||--o{ attendances : "marks"
    classes ||--o{ attendances : "taken in"
    academic_years ||--o{ examinations : "held in"
    terms ||--o{ examinations : "part of"
    examinations ||--o{ exam_schedules : "schedules"
    courses ||--o{ exam_schedules : "for subject"
    classes ||--o{ exam_schedules : "for class"
    exam_schedules ||--o{ exam_results : "results"
    students ||--o{ exam_results : "earns"
    students ||--o{ fee_invoices : "billed"
    fee_types ||--o{ fee_invoices : "categorizes"
    fee_invoices ||--o{ fee_payments : "paid by"

    departments {
        int department_id PK
        text code
        text name
    }
    academic_years {
        int academic_year_id PK
        text label
        date start_date
        date end_date
        boolean is_current
    }
    terms {
        int term_id PK
        int academic_year_id FK
        text name
        date start_date
        date end_date
    }
    classes {
        int class_id PK
        int academic_year_id FK
        int department_id FK
        smallint grade_level
        text section
        text name
    }
    students {
        int student_id PK
        text student_number
        text first_name
        text last_name
        text gender
        date date_of_birth
        text status
        int current_class_id FK
    }
    admissions {
        int admission_id PK
        text application_number
        int student_id FK
        int academic_year_id FK
        int department_id FK
        int applied_class_id FK
        date application_date
        text status
    }
    student_academic_records {
        int record_id PK
        int student_id FK
        int academic_year_id FK
        int class_id FK
        text enrollment_status
    }
    courses {
        int course_id PK
        text code
        text name
        int department_id FK
        numeric credit_hours
    }
    attendances {
        bigint attendance_id PK
        int student_id FK
        int class_id FK
        date attendance_date
        smallint session_no
        text status
    }
    examinations {
        int examination_id PK
        int academic_year_id FK
        int term_id FK
        text name
        text exam_type
    }
    exam_schedules {
        int exam_schedule_id PK
        int examination_id FK
        int course_id FK
        int class_id FK
        date exam_date
        numeric max_marks
        numeric passing_marks
    }
    exam_results {
        bigint exam_result_id PK
        int exam_schedule_id FK
        int student_id FK
        numeric marks_obtained
        boolean is_absent
    }
    grade_scales {
        text grade PK
        numeric min_percentage
        numeric grade_points
    }
    fee_types {
        int fee_type_id PK
        text code
        text name
    }
    fee_invoices {
        bigint invoice_id PK
        text invoice_number
        int student_id FK
        int academic_year_id FK
        int class_id FK
        int fee_type_id FK
        date billing_period
        numeric amount_due
        text status
    }
    fee_payments {
        bigint payment_id PK
        text transaction_reference
        bigint invoice_id FK
        date payment_date
        numeric amount_paid
        text payment_method
    }
```