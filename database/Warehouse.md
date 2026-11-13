```mermaid
erDiagram

    %% ============ WAREHOUSE ============
    dim_academic_year ||--o{ dim_term : "contains"
    dim_academic_year ||--o{ dim_class : "has"
    dim_department ||--o{ dim_class : "owns"
    dim_department ||--o{ dim_subject : "offers"
    dim_academic_year ||--o{ dim_examination : "held in"
    dim_term ||--o{ dim_examination : "part of"
    dim_students }o--o| dim_class : "SCD2 class"
    dim_students }o--o| dim_department : "SCD2 dept"
    dim_students ||--o{ student_facts : "measured"
    dim_students ||--o{ admission_facts : "applicant"
    dim_students ||--o{ attendance_facts : "attends"
    dim_students ||--o{ academic_performance_facts : "scores"
    dim_students ||--o{ fee_invoice_facts : "billed"
    dim_students ||--o{ fee_payment_facts : "pays"
    dim_date ||--o{ attendance_facts : "date"
    dim_date ||--o{ academic_performance_facts : "exam_date"
    dim_date ||--o{ fee_invoice_facts : "dates"
    dim_date ||--o{ fee_payment_facts : "payment_date"
    dim_date ||--o{ admission_facts : "app/decision date"
    fee_invoice_facts ||--o{ fee_payment_facts : "settles"

    dim_date {
        int date_key PK
        date full_date
        smallint calendar_year
        smallint month_number
        boolean is_weekend
    }
    dim_academic_year {
        int academic_year_key PK
        int academic_year_id
        text label
        boolean is_current
    }
    dim_term {
        int term_key PK
        int term_id
        int academic_year_key FK
        text name
    }
    dim_department {
        int department_key PK
        int department_id
        text code
        text name
    }
    dim_class {
        int class_key PK
        int class_id
        int academic_year_key FK
        int department_key FK
        text class_name
        smallint grade_level
    }
    dim_subject {
        int subject_key PK
        int course_id
        text code
        text name
        int department_key FK
    }
    dim_examination {
        int examination_key PK
        int examination_id
        int academic_year_key FK
        int term_key FK
        text name
        text exam_type
    }
    dim_fee_type {
        int fee_type_key PK
        int fee_type_id
        text code
        text name
    }
    dim_students {
        int student_key PK
        int student_id
        text student_number
        text full_name
        text status
        int class_key FK
        int department_key FK
        date effective_from
        date effective_to
        boolean is_current
    }
    student_facts {
        bigint student_fact_id PK
        int student_key FK
        int academic_year_key FK
        int term_key FK
        int snapshot_date_key FK
        int class_key FK
        int department_key FK
        numeric gpa
    }
    admission_facts {
        bigint admission_fact_id PK
        int admission_id
        int academic_year_key FK
        int department_key FK
        int class_key FK
        int student_key FK
        int application_date_key FK
        text admission_status
        int days_to_decision
    }
    attendance_facts {
        bigint attendance_fact_id PK
        int student_key FK
        int class_key FK
        int department_key FK
        int academic_year_key FK
        int date_key FK
        smallint session_no
        smallint sessions_present
        smallint sessions_absent
        numeric attendance_rate
    }
    academic_performance_facts {
        bigint performance_fact_id PK
        int exam_schedule_id
        int student_key FK
        int examination_key FK
        int subject_key FK
        int class_key FK
        int academic_year_key FK
        numeric marks_obtained
        numeric percentage
        text grade
        boolean is_pass
    }
    fee_invoice_facts {
        bigint invoice_fact_id PK
        bigint invoice_id
        int student_key FK
        int fee_type_key FK
        int academic_year_key FK
        numeric amount_due
        numeric amount_collected
        text invoice_status
        int days_past_due
    }
    fee_payment_facts {
        bigint payment_fact_id PK
        bigint payment_id
        bigint invoice_id FK
        int student_key FK
        int fee_type_key FK
        int payment_date_key FK
        numeric amount_paid
        boolean is_late_payment
    }
```