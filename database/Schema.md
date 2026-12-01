```mermaid
erDiagram
    %% ============ MANAGEMENT ============
    admin_account ||--o{ admin_sessions : "has"
    data_sources ||--o{ import_files : "produces"
    data_sources ||--o{ etl_jobs : "feeds"
    etl_jobs ||--o{ etl_job_runs : "executes"
    import_files ||--o{ etl_job_runs : "loaded by"
    etl_job_runs ||--o{ etl_run_errors : "logs"
    etl_job_runs ||--o{ etl_reconciliation : "reconciled by"
    alert_rules ||--o{ alerts : "raises"

    admin_account {
        int admin_id PK
        citext username
        citext email
        text password_hash
        text role
        boolean is_active
        timestamptz locked_until
    }
    admin_sessions {
        uuid session_id PK
        int admin_id FK
        text token_hash
        timestamptz expires_at
    }
    audit_log {
        bigint audit_id PK
        text event_type
        boolean success
        jsonb details
    }
    system_settings {
        text setting_key PK
        jsonb value
    }
    data_sources {
        int data_source_id PK
        text name
        text source_type
        jsonb connection_config
    }
    import_files {
        bigint import_file_id PK
        int data_source_id FK
        text target_entity
        char file_sha256
        text status
    }
    etl_jobs {
        int job_id PK
        text name
        int data_source_id FK
        text schedule_cron
    }
    etl_job_runs {
        bigint run_id PK
        int job_id FK
        bigint import_file_id FK
        text status
        int records_read
        int records_inserted
        int records_updated
        int records_rejected
    }
    etl_run_errors {
        bigint error_id PK
        bigint run_id FK
        text step
        text message
    }
    etl_reconciliation {
        bigint reconciliation_id PK
        bigint run_id FK
        text entity
        int expected_count
        int loaded_count
        boolean is_match
    }
    alert_rules {
        int rule_id PK
        text code
        text category
        text metric
        numeric threshold
    }
    alerts {
        bigint alert_id PK
        int rule_id FK
        text entity_type
        text entity_key
        numeric measured_value
        text status
    }
    report_runs {
        bigint report_run_id PK
        text report_type
        text format
    }
    nlq_approved_columns {
        text view_name PK
        text column_name PK
        text data_type
    }
    nlq_query_log {
        bigint nlq_id PK
        text question
        text generated_sql
        int row_count
    }

    %% ============ STAGING ============
    etl_job_runs ||--o{ raw_records : "stages rows"
    raw_records ||--o{ rejected_records : "rejected"

    raw_records {
        bigint raw_record_id PK
        bigint etl_run_id FK
        bigint import_file_id FK
        text entity
        int row_number
        jsonb payload
        char row_hash
        text status
    }
    rejected_records {
        bigint rejected_id PK
        bigint etl_run_id FK
        bigint raw_record_id FK
        text entity
        text rule_code
        text reason
        boolean is_resolved
    }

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