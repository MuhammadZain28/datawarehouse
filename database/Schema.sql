-- =============================================================================
-- School Data Warehouse and Business Intelligence System
-- PostgreSQL 14+ schema (source / staging / warehouse / management)
--
-- Run as a privileged owner role on an empty database:
--   psql -v ON_ERROR_STOP=1 -d school_dwh -f school_dwh_schema.sql
--
-- In the real project, split this into Alembic migrations. The order here is
-- the dependency order: extensions -> management -> source -> staging ->
-- warehouse -> views -> roles/grants -> seed data.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS citext;      -- case-insensitive username/email
CREATE EXTENSION IF NOT EXISTS btree_gist;  -- non-overlapping SCD2 date ranges

CREATE SCHEMA IF NOT EXISTS management;
CREATE SCHEMA IF NOT EXISTS source;
CREATE SCHEMA IF NOT EXISTS staging;
CREATE SCHEMA IF NOT EXISTS warehouse;

COMMENT ON SCHEMA management IS 'Admin credentials, ETL monitoring, settings, alerts, audit, NLQ log';
COMMENT ON SCHEMA source     IS 'Cleaned operational data (system of record for the warehouse)';
COMMENT ON SCHEMA staging    IS 'Raw imports, validation status and rejected records';
COMMENT ON SCHEMA warehouse  IS 'Dimensional model (dims, facts) and approved analytical views';

-- -----------------------------------------------------------------------------
-- Shared trigger functions
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION management.set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION management.forbid_modification() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% on %.% is not permitted', TG_OP, TG_TABLE_SCHEMA, TG_TABLE_NAME
        USING ERRCODE = 'insufficient_privilege';
END $$;

-- =============================================================================
-- 1. MANAGEMENT SCHEMA
-- =============================================================================

-- 1.1 Single administrator ---------------------------------------------------
-- "singleton" + UNIQUE + CHECK guarantees at most one row; the delete trigger
-- stops the account from being removed (deactivate with is_active instead).
CREATE TABLE management.admin_account (
    admin_id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    singleton             boolean     NOT NULL DEFAULT true,
    username              citext      NOT NULL UNIQUE,
    email                 citext      NOT NULL UNIQUE,
    password_hash         text        NOT NULL,              -- Argon2id encoded hash
    is_active             boolean     NOT NULL DEFAULT true,
    failed_login_count    smallint    NOT NULL DEFAULT 0,
    locked_until          timestamptz,
    password_changed_at   timestamptz NOT NULL DEFAULT now(),
    last_login_at         timestamptz,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT admin_account_singleton CHECK (singleton),
    CONSTRAINT admin_account_one_row   UNIQUE (singleton)
);
CREATE TRIGGER trg_admin_updated BEFORE UPDATE ON management.admin_account
    FOR EACH ROW EXECUTE FUNCTION management.set_updated_at();
CREATE TRIGGER trg_admin_no_delete BEFORE DELETE OR TRUNCATE ON management.admin_account
    FOR EACH STATEMENT EXECUTE FUNCTION management.forbid_modification();

CREATE TABLE management.admin_sessions (
    session_id   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_id     integer     NOT NULL REFERENCES management.admin_account(admin_id),
    token_hash   text        NOT NULL UNIQUE,                -- hash of refresh/session token
    issued_at    timestamptz NOT NULL DEFAULT now(),
    expires_at   timestamptz NOT NULL,
    revoked_at   timestamptz,
    ip_address   inet,
    user_agent   text,
    CONSTRAINT session_expiry_after_issue CHECK (expires_at > issued_at)
);
CREATE INDEX ix_admin_sessions_active ON management.admin_sessions (admin_id, expires_at)
    WHERE revoked_at IS NULL;

-- 1.2 Audit log (append-only) ----------------------------------------------
CREATE TABLE management.audit_log (
    audit_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_time   timestamptz NOT NULL DEFAULT now(),
    event_type   text        NOT NULL CHECK (event_type IN (
                    'login','login_failed','logout','password_change',
                    'data_upload','etl_run','report_export','data_access',
                    'nlq_query','config_change')),
    success      boolean     NOT NULL DEFAULT true,
    actor        text        NOT NULL DEFAULT 'admin',
    entity_type  text,
    entity_id    text,
    ip_address   inet,
    details      jsonb       NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX ix_audit_time ON management.audit_log (event_time DESC);
CREATE INDEX ix_audit_type ON management.audit_log (event_type, event_time DESC);
CREATE TRIGGER trg_audit_immutable BEFORE UPDATE OR DELETE ON management.audit_log
    FOR EACH ROW EXECUTE FUNCTION management.forbid_modification();
CREATE TRIGGER trg_audit_no_truncate BEFORE TRUNCATE ON management.audit_log
    FOR EACH STATEMENT EXECUTE FUNCTION management.forbid_modification();

-- 1.3 System settings ---------------------------------------------------------
CREATE TABLE management.system_settings (
    setting_key  text        PRIMARY KEY,
    value        jsonb       NOT NULL,
    description  text,
    updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_settings_updated BEFORE UPDATE ON management.system_settings
    FOR EACH ROW EXECUTE FUNCTION management.set_updated_at();

-- 1.4 Data sources, uploads, ETL jobs and runs --------------------------------
CREATE TABLE management.data_sources (
    data_source_id    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name              text    NOT NULL UNIQUE,
    source_type       text    NOT NULL CHECK (source_type IN ('csv','xlsx','postgresql','mysql','mssql')),
    connection_config jsonb   NOT NULL DEFAULT '{}'::jsonb,  -- host, port, db, user. NO passwords.
    secret_ref        text,                                  -- env var / secret-store key for the password
    is_active         boolean NOT NULL DEFAULT true,
    created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE management.import_files (
    import_file_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    data_source_id    integer REFERENCES management.data_sources(data_source_id),
    target_entity     text    NOT NULL CHECK (target_entity IN (
                         'departments','academic_years','terms','classes','students','admissions',
                         'student_academic_records','courses','attendances','examinations',
                         'exam_schedules','exam_results','fee_types','fee_invoices','fee_payments')),
    original_filename text    NOT NULL,
    stored_path       text    NOT NULL,
    file_sha256       char(64) NOT NULL,
    size_bytes        bigint  NOT NULL CHECK (size_bytes >= 0),
    status            text    NOT NULL DEFAULT 'uploaded' CHECK (status IN (
                         'uploaded','validating','validated','approved','loading','loaded','failed','rejected')),
    rows_total        integer,
    rows_valid        integer,
    rows_rejected     integer,
    error_message     text,
    uploaded_at       timestamptz NOT NULL DEFAULT now(),
    approved_at       timestamptz,
    processed_at      timestamptz,
    -- Same file for the same entity cannot be processed twice (FR-02 idempotency)
    CONSTRAINT uq_import_file_content UNIQUE (target_entity, file_sha256)
);
CREATE INDEX ix_import_files_status ON management.import_files (status, uploaded_at DESC);

CREATE TABLE management.etl_jobs (
    job_id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name           text    NOT NULL UNIQUE,
    data_source_id integer REFERENCES management.data_sources(data_source_id),
    target_entity  text,
    schedule_cron  text,                       -- e.g. '0 2 * * *' (nightly); NULL = manual only
    is_enabled     boolean NOT NULL DEFAULT true,
    created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE management.etl_job_runs (
    run_id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    job_id            integer REFERENCES management.etl_jobs(job_id),
    import_file_id    bigint  REFERENCES management.import_files(import_file_id),
    source_name       text    NOT NULL,
    triggered_by      text    NOT NULL CHECK (triggered_by IN ('schedule','manual')),
    status            text    NOT NULL DEFAULT 'running'
                              CHECK (status IN ('running','succeeded','partial','failed')),
    started_at        timestamptz NOT NULL DEFAULT now(),
    finished_at       timestamptz,
    records_read      integer NOT NULL DEFAULT 0 CHECK (records_read     >= 0),
    records_inserted  integer NOT NULL DEFAULT 0 CHECK (records_inserted >= 0),
    records_updated   integer NOT NULL DEFAULT 0 CHECK (records_updated  >= 0),
    records_rejected  integer NOT NULL DEFAULT 0 CHECK (records_rejected >= 0),
    error_summary     text,
    duration          interval GENERATED ALWAYS AS (finished_at - started_at) STORED,
    CONSTRAINT etl_run_finish_order CHECK (finished_at IS NULL OR finished_at >= started_at)
);
CREATE INDEX ix_etl_runs_started ON management.etl_job_runs (started_at DESC);
CREATE INDEX ix_etl_runs_status  ON management.etl_job_runs (status, started_at DESC);

CREATE TABLE management.etl_run_errors (
    error_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id      bigint NOT NULL REFERENCES management.etl_job_runs(run_id) ON DELETE CASCADE,
    step        text   NOT NULL CHECK (step IN ('extract','stage','validate','transform','load','reconcile')),
    message     text   NOT NULL,
    detail      jsonb,
    occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_etl_errors_run ON management.etl_run_errors (run_id);

-- Source-vs-destination reconciliation (step 10 of the ETL workflow)
CREATE TABLE management.etl_reconciliation (
    reconciliation_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id            bigint NOT NULL REFERENCES management.etl_job_runs(run_id) ON DELETE CASCADE,
    entity            text   NOT NULL,
    expected_count    integer NOT NULL,        -- read - rejected
    loaded_count      integer NOT NULL,        -- inserted + updated + unchanged
    is_match          boolean GENERATED ALWAYS AS (expected_count = loaded_count) STORED,
    UNIQUE (run_id, entity)
);

-- 1.5 Alerts ------------------------------------------------------------------
CREATE TABLE management.alert_rules (
    rule_id     integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        text    NOT NULL UNIQUE,
    name        text    NOT NULL,
    category    text    NOT NULL CHECK (category IN ('attendance','finance','academic','students','data_quality')),
    metric      text    NOT NULL,
    comparison  text    NOT NULL CHECK (comparison IN ('<','<=','>','>=','pct_change_lt','pct_change_gt','abs_pct_change_gt')),
    threshold   numeric(14,4) NOT NULL,
    severity    text    NOT NULL DEFAULT 'warning' CHECK (severity IN ('info','warning','critical')),
    params      jsonb   NOT NULL DEFAULT '{}'::jsonb,
    is_enabled  boolean NOT NULL DEFAULT true
);

CREATE TABLE management.alerts (
    alert_id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    rule_id         integer NOT NULL REFERENCES management.alert_rules(rule_id),
    entity_type     text    NOT NULL,              -- 'student','class','department','etl_run',...
    entity_key      text    NOT NULL,
    measured_value  numeric(14,4) NOT NULL,
    threshold_value numeric(14,4) NOT NULL,
    message         text,
    status          text    NOT NULL DEFAULT 'open' CHECK (status IN ('open','acknowledged','resolved')),
    detected_at     timestamptz NOT NULL DEFAULT now(),
    acknowledged_at timestamptz,
    resolved_at     timestamptz
);
-- Do not raise the same open alert repeatedly
CREATE UNIQUE INDEX uq_alert_open ON management.alerts (rule_id, entity_type, entity_key)
    WHERE status = 'open';
CREATE INDEX ix_alerts_status ON management.alerts (status, detected_at DESC);

-- 1.6 Reports -------------------------------------------------------------------
CREATE TABLE management.report_runs (
    report_run_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    report_type   text  NOT NULL,
    filters       jsonb NOT NULL DEFAULT '{}'::jsonb,
    format        text  NOT NULL CHECK (format IN ('csv','pdf')),
    file_path     text,
    generated_at  timestamptz NOT NULL DEFAULT now()
);

-- 1.7 Ask the Data -------------------------------------------------------------
-- Approved objects/columns that may be shown to the LLM and used in generated SQL.
CREATE TABLE management.nlq_approved_columns (
    view_name    text NOT NULL,
    column_name  text NOT NULL,
    data_type    text NOT NULL,
    description  text,                           -- business meaning, fed to the LLM prompt
    is_enabled   boolean NOT NULL DEFAULT true,
    PRIMARY KEY (view_name, column_name)
);

CREATE TABLE management.nlq_query_log (
    nlq_id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    question         text    NOT NULL,
    llm_provider     text,
    generated_sql    text,
    was_validated    boolean NOT NULL DEFAULT false,
    rejection_reason text,
    row_count        integer,
    duration_ms      integer,
    executed_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_nlq_log_time ON management.nlq_query_log (executed_at DESC);

-- =============================================================================
-- 2. SOURCE SCHEMA (operational)
-- =============================================================================

CREATE TABLE source.departments (
    department_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code          text    NOT NULL UNIQUE,
    name          text    NOT NULL UNIQUE,
    is_active     boolean NOT NULL DEFAULT true
);

CREATE TABLE source.academic_years (
    academic_year_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    label            text    NOT NULL UNIQUE,            -- '2025-2026'
    start_date       date    NOT NULL,
    end_date         date    NOT NULL,
    is_current       boolean NOT NULL DEFAULT false,
    CONSTRAINT ay_dates CHECK (end_date > start_date),
    CONSTRAINT ay_no_overlap EXCLUDE USING gist (daterange(start_date, end_date, '[]') WITH &&)
);
CREATE UNIQUE INDEX uq_one_current_year ON source.academic_years (is_current) WHERE is_current;

CREATE TABLE source.terms (
    term_id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    academic_year_id integer NOT NULL REFERENCES source.academic_years(academic_year_id),
    name             text    NOT NULL,                   -- 'Term 1', 'Midterm', ...
    start_date       date    NOT NULL,
    end_date         date    NOT NULL,
    CONSTRAINT term_dates CHECK (end_date > start_date),
    UNIQUE (academic_year_id, name)
);

CREATE TABLE source.classes (
    class_id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    academic_year_id integer  NOT NULL REFERENCES source.academic_years(academic_year_id),
    department_id    integer  NOT NULL REFERENCES source.departments(department_id),
    grade_level      smallint NOT NULL CHECK (grade_level BETWEEN 0 AND 16),
    section          text     NOT NULL DEFAULT 'A',
    name             text     NOT NULL,
    CONSTRAINT uq_class UNIQUE (academic_year_id, department_id, grade_level, section)
);
CREATE INDEX ix_classes_dept ON source.classes (department_id);

CREATE TABLE source.students (
    student_id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_number   text    NOT NULL UNIQUE,
    first_name       text    NOT NULL,
    last_name        text    NOT NULL,
    gender           text    NOT NULL CHECK (gender IN ('male','female','other')),
    date_of_birth    date    NOT NULL CHECK (date_of_birth <= CURRENT_DATE),
    guardian_name    text,
    guardian_phone   text,
    address          text,
    admission_date   date,
    status           text    NOT NULL DEFAULT 'active'
                             CHECK (status IN ('active','inactive','graduated','withdrawn')),
    current_class_id integer REFERENCES source.classes(class_id),
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT admission_after_birth CHECK (admission_date IS NULL OR admission_date >= date_of_birth)
);
CREATE INDEX ix_students_class  ON source.students (current_class_id);
CREATE INDEX ix_students_status ON source.students (status);
CREATE TRIGGER trg_students_updated BEFORE UPDATE ON source.students
    FOR EACH ROW EXECUTE FUNCTION management.set_updated_at();

-- Admission lifecycle. student_id is NULL until an applicant is admitted.
CREATE TABLE source.admissions (
    admission_id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    application_number text    NOT NULL UNIQUE,
    student_id         integer REFERENCES source.students(student_id),
    applicant_name     text    NOT NULL,
    academic_year_id   integer NOT NULL REFERENCES source.academic_years(academic_year_id),
    department_id      integer REFERENCES source.departments(department_id),
    applied_class_id   integer REFERENCES source.classes(class_id),
    application_date   date    NOT NULL,
    decision_date      date,
    status             text    NOT NULL DEFAULT 'applied'
                               CHECK (status IN ('applied','under_review','admitted','rejected','withdrawn','enrolled')),
    decision_notes     text,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT decision_after_application CHECK (decision_date IS NULL OR decision_date >= application_date)
);
CREATE INDEX ix_admissions_year   ON source.admissions (academic_year_id, application_date);
CREATE INDEX ix_admissions_status ON source.admissions (status);
CREATE TRIGGER trg_admissions_updated BEFORE UPDATE ON source.admissions
    FOR EACH ROW EXECUTE FUNCTION management.set_updated_at();

-- Student progression per academic year (history that students.current_class_id loses)
CREATE TABLE source.student_academic_records (
    record_id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id        integer NOT NULL REFERENCES source.students(student_id),
    academic_year_id  integer NOT NULL REFERENCES source.academic_years(academic_year_id),
    class_id          integer NOT NULL REFERENCES source.classes(class_id),
    roll_number       text,
    enrollment_status text    NOT NULL DEFAULT 'enrolled'
                              CHECK (enrollment_status IN ('enrolled','promoted','repeated','withdrawn','graduated')),
    start_date        date,
    end_date          date,
    CONSTRAINT uq_student_year UNIQUE (student_id, academic_year_id),
    CONSTRAINT sar_dates CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)
);
CREATE INDEX ix_sar_class ON source.student_academic_records (class_id);

CREATE TABLE source.courses (
    course_id     integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code          text    NOT NULL UNIQUE,
    name          text    NOT NULL,
    department_id integer REFERENCES source.departments(department_id),
    credit_hours  numeric(3,1) CHECK (credit_hours IS NULL OR credit_hours > 0),
    is_active     boolean NOT NULL DEFAULT true
);

CREATE TABLE source.attendances (
    attendance_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id      integer  NOT NULL REFERENCES source.students(student_id),
    class_id        integer  NOT NULL REFERENCES source.classes(class_id),
    attendance_date date     NOT NULL,
    session_no      smallint NOT NULL DEFAULT 1 CHECK (session_no > 0),   -- 1 = daily attendance
    status          text     NOT NULL CHECK (status IN ('present','absent','late')),
    remarks         text,
    CONSTRAINT uq_attendance UNIQUE (student_id, class_id, attendance_date, session_no)
);
CREATE INDEX ix_attendance_date  ON source.attendances (attendance_date);
CREATE INDEX ix_attendance_class ON source.attendances (class_id, attendance_date);

CREATE TABLE source.examinations (
    examination_id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    academic_year_id integer NOT NULL REFERENCES source.academic_years(academic_year_id),
    term_id          integer REFERENCES source.terms(term_id),
    name             text    NOT NULL,                   -- 'Midterm 2026'
    exam_type        text    NOT NULL DEFAULT 'term' CHECK (exam_type IN ('quiz','midterm','final','term','other')),
    UNIQUE (academic_year_id, name)
);

CREATE TABLE source.exam_schedules (
    exam_schedule_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    examination_id   integer NOT NULL REFERENCES source.examinations(examination_id),
    course_id        integer NOT NULL REFERENCES source.courses(course_id),
    class_id         integer NOT NULL REFERENCES source.classes(class_id),
    exam_date        date    NOT NULL,
    max_marks        numeric(6,2) NOT NULL CHECK (max_marks > 0),
    passing_marks    numeric(6,2) NOT NULL CHECK (passing_marks >= 0),
    CONSTRAINT passing_le_max CHECK (passing_marks <= max_marks),
    CONSTRAINT uq_exam_schedule UNIQUE (examination_id, course_id, class_id)
);
CREATE INDEX ix_exam_sched_class ON source.exam_schedules (class_id);

CREATE TABLE source.exam_results (
    exam_result_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    exam_schedule_id integer NOT NULL REFERENCES source.exam_schedules(exam_schedule_id),
    student_id       integer NOT NULL REFERENCES source.students(student_id),
    marks_obtained   numeric(6,2) CHECK (marks_obtained >= 0),
    is_absent        boolean NOT NULL DEFAULT false,
    remarks          text,
    CONSTRAINT uq_exam_result UNIQUE (exam_schedule_id, student_id),
    CONSTRAINT marks_or_absent CHECK ((is_absent AND marks_obtained IS NULL) OR (NOT is_absent AND marks_obtained IS NOT NULL))
);
CREATE INDEX ix_exam_results_student ON source.exam_results (student_id);

-- marks_obtained <= max_marks needs a cross-table rule, so use a trigger
CREATE OR REPLACE FUNCTION source.check_marks_within_max() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_max numeric(6,2);
BEGIN
    IF NEW.marks_obtained IS NOT NULL THEN
        SELECT max_marks INTO v_max FROM source.exam_schedules WHERE exam_schedule_id = NEW.exam_schedule_id;
        IF NEW.marks_obtained > v_max THEN
            RAISE EXCEPTION 'marks_obtained (%) exceeds max_marks (%) for exam_schedule %',
                NEW.marks_obtained, v_max, NEW.exam_schedule_id USING ERRCODE = 'check_violation';
        END IF;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER trg_marks_within_max BEFORE INSERT OR UPDATE ON source.exam_results
    FOR EACH ROW EXECUTE FUNCTION source.check_marks_within_max();

-- Grade scale used by ETL to derive grade and grade points (edit to match the school)
CREATE TABLE source.grade_scales (
    grade          text PRIMARY KEY,
    min_percentage numeric(5,2) NOT NULL UNIQUE CHECK (min_percentage BETWEEN 0 AND 100),
    grade_points   numeric(3,2) NOT NULL CHECK (grade_points >= 0)
);

CREATE TABLE source.fee_types (
    fee_type_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        text NOT NULL UNIQUE,
    name        text NOT NULL
);

CREATE TABLE source.fee_invoices (
    invoice_id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    invoice_number   text    NOT NULL UNIQUE,
    student_id       integer NOT NULL REFERENCES source.students(student_id),
    academic_year_id integer NOT NULL REFERENCES source.academic_years(academic_year_id),
    class_id         integer REFERENCES source.classes(class_id),
    fee_type_id      integer NOT NULL REFERENCES source.fee_types(fee_type_id),
    billing_period   date    NOT NULL CHECK (billing_period = date_trunc('month', billing_period)::date),
    issue_date       date    NOT NULL,
    due_date         date    NOT NULL,
    amount_due       numeric(12,2) NOT NULL CHECK (amount_due >= 0),
    status           text    NOT NULL DEFAULT 'unpaid'
                             CHECK (status IN ('unpaid','partial','paid','cancelled')),
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT due_after_issue CHECK (due_date >= issue_date),
    CONSTRAINT uq_invoice_student_period_type UNIQUE (student_id, billing_period, fee_type_id)
);
CREATE INDEX ix_invoices_year   ON source.fee_invoices (academic_year_id, billing_period);
CREATE INDEX ix_invoices_status ON source.fee_invoices (status, due_date);
CREATE TRIGGER trg_invoices_updated BEFORE UPDATE ON source.fee_invoices
    FOR EACH ROW EXECUTE FUNCTION management.set_updated_at();

CREATE TABLE source.fee_payments (
    payment_id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    transaction_reference text    NOT NULL UNIQUE,
    invoice_id            bigint  NOT NULL REFERENCES source.fee_invoices(invoice_id),
    payment_date          date    NOT NULL,
    amount_paid           numeric(12,2) NOT NULL CHECK (amount_paid > 0),
    payment_method        text    NOT NULL CHECK (payment_method IN ('cash','bank_transfer','cheque','card','online','other'))
);
CREATE INDEX ix_payments_invoice ON source.fee_payments (invoice_id);
CREATE INDEX ix_payments_date    ON source.fee_payments (payment_date);

-- =============================================================================
-- 3. STAGING SCHEMA
-- =============================================================================
-- One generic landing table (payload as jsonb) handles every entity and every
-- source type, so a new template does not need a new staging table.

CREATE TABLE staging.raw_records (
    raw_record_id  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    etl_run_id     bigint NOT NULL REFERENCES management.etl_job_runs(run_id) ON DELETE CASCADE,
    import_file_id bigint REFERENCES management.import_files(import_file_id) ON DELETE SET NULL,
    entity         text   NOT NULL,
    row_number     integer NOT NULL CHECK (row_number > 0),
    payload        jsonb  NOT NULL,
    row_hash       char(64) NOT NULL,                 -- sha256 of normalized payload (duplicate detection)
    status         text   NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending','valid','rejected','duplicate','loaded')),
    created_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_raw_row UNIQUE (etl_run_id, entity, row_number)
);
CREATE INDEX ix_raw_entity_status ON staging.raw_records (entity, status);
CREATE INDEX ix_raw_hash          ON staging.raw_records (entity, row_hash);

CREATE TABLE staging.rejected_records (
    rejected_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    etl_run_id     bigint NOT NULL REFERENCES management.etl_job_runs(run_id) ON DELETE CASCADE,
    import_file_id bigint REFERENCES management.import_files(import_file_id) ON DELETE SET NULL,
    raw_record_id  bigint REFERENCES staging.raw_records(raw_record_id) ON DELETE SET NULL,
    entity         text   NOT NULL,
    row_number     integer,
    rule_code      text   NOT NULL,                   -- e.g. 'DUP_STUDENT_NUMBER', 'MARKS_OUT_OF_RANGE'
    reason         text   NOT NULL,
    payload        jsonb  NOT NULL,
    is_resolved    boolean NOT NULL DEFAULT false,
    rejected_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_rejected_run  ON staging.rejected_records (etl_run_id);
CREATE INDEX ix_rejected_rule ON staging.rejected_records (rule_code) WHERE NOT is_resolved;

-- =============================================================================
-- 4. WAREHOUSE SCHEMA
-- =============================================================================
-- Conventions: surrogate keys end in _key; source ids are kept as business keys
-- (BK). Every fact row carries etl_run_id for traceability.

-- 4.1 Dimensions -------------------------------------------------------------
CREATE TABLE warehouse.dim_date (
    date_key         integer  PRIMARY KEY,               -- yyyymmdd
    full_date        date     NOT NULL UNIQUE,
    day_of_month     smallint NOT NULL,
    day_name         text     NOT NULL,
    iso_day_of_week  smallint NOT NULL,
    iso_week         smallint NOT NULL,
    month_number     smallint NOT NULL,
    month_name       text     NOT NULL,
    month_start_date date     NOT NULL,
    quarter          smallint NOT NULL,
    calendar_year    smallint NOT NULL,
    is_weekend       boolean  NOT NULL
);

CREATE TABLE warehouse.dim_academic_year (
    academic_year_key integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    academic_year_id  integer NOT NULL UNIQUE,           -- BK
    label             text    NOT NULL,
    start_date        date    NOT NULL,
    end_date          date    NOT NULL,
    is_current        boolean NOT NULL DEFAULT false
);

CREATE TABLE warehouse.dim_term (
    term_key          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    term_id           integer NOT NULL UNIQUE,           -- BK
    academic_year_key integer NOT NULL REFERENCES warehouse.dim_academic_year(academic_year_key),
    name              text    NOT NULL,
    start_date        date    NOT NULL,
    end_date          date    NOT NULL
);

CREATE TABLE warehouse.dim_department (
    department_key integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    department_id  integer NOT NULL UNIQUE,              -- BK
    code           text    NOT NULL,
    name           text    NOT NULL,
    is_active      boolean NOT NULL DEFAULT true
);

-- Classes belong to one academic year, so this dimension is naturally historical
CREATE TABLE warehouse.dim_class (
    class_key         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    class_id          integer NOT NULL UNIQUE,           -- BK
    academic_year_key integer NOT NULL REFERENCES warehouse.dim_academic_year(academic_year_key),
    department_key    integer NOT NULL REFERENCES warehouse.dim_department(department_key),
    class_name        text    NOT NULL,
    grade_level       smallint NOT NULL,
    section           text    NOT NULL
);
CREATE INDEX ix_dim_class_year_dept ON warehouse.dim_class (academic_year_key, department_key);

CREATE TABLE warehouse.dim_subject (
    subject_key    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    course_id      integer NOT NULL UNIQUE,              -- BK
    code           text    NOT NULL,
    name           text    NOT NULL,
    department_key integer REFERENCES warehouse.dim_department(department_key),
    credit_hours   numeric(3,1)
);

CREATE TABLE warehouse.dim_examination (
    examination_key   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    examination_id    integer NOT NULL UNIQUE,           -- BK
    academic_year_key integer NOT NULL REFERENCES warehouse.dim_academic_year(academic_year_key),
    term_key          integer REFERENCES warehouse.dim_term(term_key),
    name              text    NOT NULL,
    exam_type         text    NOT NULL
);

CREATE TABLE warehouse.dim_fee_type (
    fee_type_key integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fee_type_id  integer NOT NULL UNIQUE,                -- BK
    code         text    NOT NULL,
    name         text    NOT NULL
);

-- dim_students: SCD Type 2. Class, department and status are tracked attributes;
-- a change closes the current row (effective_to, is_current = false) and inserts a new one.
CREATE TABLE warehouse.dim_students (
    student_key    integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id     integer NOT NULL,                     -- BK (not unique: one row per version)
    student_number text    NOT NULL,
    full_name      text    NOT NULL,
    gender         text    NOT NULL,
    date_of_birth  date    NOT NULL,
    status         text    NOT NULL,                     -- Type 2
    class_key      integer REFERENCES warehouse.dim_class(class_key),        -- Type 2
    department_key integer REFERENCES warehouse.dim_department(department_key), -- Type 2
    effective_from date    NOT NULL,
    effective_to   date    NOT NULL DEFAULT DATE '9999-12-31',
    is_current     boolean NOT NULL DEFAULT true,
    row_hash       char(64) NOT NULL,                    -- hash of tracked attributes to detect change
    CONSTRAINT scd_range_valid CHECK (effective_to > effective_from),
    CONSTRAINT scd_current_flag CHECK (is_current = (effective_to = DATE '9999-12-31')),
    CONSTRAINT uq_student_version UNIQUE (student_id, effective_from),
    CONSTRAINT scd_no_overlap EXCLUDE USING gist (
        student_id WITH =, daterange(effective_from, effective_to) WITH &&)
);
CREATE UNIQUE INDEX uq_student_current ON warehouse.dim_students (student_id) WHERE is_current;
CREATE INDEX ix_dim_students_number ON warehouse.dim_students (student_number);
CREATE INDEX ix_dim_students_class  ON warehouse.dim_students (class_key);

-- 4.2 Fact tables ----------------------------------------------------------------

-- A. student_facts. Grain: one student per academic year (and optional term) per snapshot date.
CREATE TABLE warehouse.student_facts (
    student_fact_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_key       integer NOT NULL REFERENCES warehouse.dim_students(student_key),
    academic_year_key integer NOT NULL REFERENCES warehouse.dim_academic_year(academic_year_key),
    term_key          integer REFERENCES warehouse.dim_term(term_key),
    snapshot_date_key integer NOT NULL REFERENCES warehouse.dim_date(date_key),
    class_key         integer REFERENCES warehouse.dim_class(class_key),
    department_key    integer REFERENCES warehouse.dim_department(department_key),
    gpa               numeric(3,2) CHECK (gpa BETWEEN 0 AND 4.5),
    credits_earned    numeric(5,1) CHECK (credits_earned >= 0),
    class_rank        integer CHECK (class_rank > 0),
    student_count     smallint NOT NULL DEFAULT 1 CHECK (student_count = 1),
    is_active         boolean NOT NULL DEFAULT true,
    etl_run_id        bigint  REFERENCES management.etl_job_runs(run_id)
);
CREATE UNIQUE INDEX uq_student_facts_grain ON warehouse.student_facts
    (student_key, academic_year_key, snapshot_date_key, COALESCE(term_key, 0));
CREATE INDEX ix_sf_year_dept ON warehouse.student_facts (academic_year_key, department_key, class_key);

-- A2. admission_facts. Grain: one admission application. (Added so FR-03 admissions analytics has a fact.)
CREATE TABLE warehouse.admission_facts (
    admission_fact_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    admission_id          integer NOT NULL UNIQUE,       -- BK / degenerate dimension
    application_number    text    NOT NULL,
    academic_year_key     integer NOT NULL REFERENCES warehouse.dim_academic_year(academic_year_key),
    department_key        integer REFERENCES warehouse.dim_department(department_key),
    class_key             integer REFERENCES warehouse.dim_class(class_key),
    student_key           integer REFERENCES warehouse.dim_students(student_key),
    application_date_key  integer NOT NULL REFERENCES warehouse.dim_date(date_key),
    decision_date_key     integer REFERENCES warehouse.dim_date(date_key),
    admission_status      text    NOT NULL,
    application_count     smallint NOT NULL DEFAULT 1 CHECK (application_count = 1),
    days_to_decision      integer CHECK (days_to_decision >= 0),
    etl_run_id            bigint  REFERENCES management.etl_job_runs(run_id)
);
CREATE INDEX ix_af_year_status ON warehouse.admission_facts (academic_year_key, admission_status);

-- B. attendance_facts. Grain: one student per class, date and session.
-- attendance_rate counts "late" as attended (see settings: late_counts_as_present).
CREATE TABLE warehouse.attendance_facts (
    attendance_fact_id  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_key         integer  NOT NULL REFERENCES warehouse.dim_students(student_key),
    class_key           integer  NOT NULL REFERENCES warehouse.dim_class(class_key),
    department_key      integer  NOT NULL REFERENCES warehouse.dim_department(department_key),
    academic_year_key   integer  NOT NULL REFERENCES warehouse.dim_academic_year(academic_year_key),
    date_key            integer  NOT NULL REFERENCES warehouse.dim_date(date_key),
    session_no          smallint NOT NULL DEFAULT 1,
    sessions_scheduled  smallint NOT NULL DEFAULT 1 CHECK (sessions_scheduled >= 0),
    sessions_present    smallint NOT NULL DEFAULT 0 CHECK (sessions_present  >= 0),
    sessions_absent     smallint NOT NULL DEFAULT 0 CHECK (sessions_absent   >= 0),
    sessions_late       smallint NOT NULL DEFAULT 0 CHECK (sessions_late     >= 0),
    attendance_rate     numeric(5,2) GENERATED ALWAYS AS (
        CASE WHEN sessions_scheduled > 0
             THEN round(((sessions_present + sessions_late)::numeric * 100) / sessions_scheduled, 2)
        END) STORED,
    etl_run_id          bigint REFERENCES management.etl_job_runs(run_id),
    CONSTRAINT attendance_sums_valid
        CHECK (sessions_present + sessions_absent + sessions_late <= sessions_scheduled),
    CONSTRAINT uq_attendance_fact UNIQUE (student_key, class_key, date_key, session_no)
);
CREATE INDEX ix_atf_date_class  ON warehouse.attendance_facts (date_key, class_key);
CREATE INDEX ix_atf_year_dept   ON warehouse.attendance_facts (academic_year_key, department_key);
CREATE INDEX ix_atf_student     ON warehouse.attendance_facts (student_key, academic_year_key);

-- C. academic_performance_facts. Grain: one student per exam schedule (exam + subject + class).
CREATE TABLE warehouse.academic_performance_facts (
    performance_fact_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    exam_schedule_id    integer NOT NULL,                -- degenerate dimension (BK)
    student_key         integer NOT NULL REFERENCES warehouse.dim_students(student_key),
    examination_key     integer NOT NULL REFERENCES warehouse.dim_examination(examination_key),
    subject_key         integer NOT NULL REFERENCES warehouse.dim_subject(subject_key),
    class_key           integer NOT NULL REFERENCES warehouse.dim_class(class_key),
    department_key      integer NOT NULL REFERENCES warehouse.dim_department(department_key),
    academic_year_key   integer NOT NULL REFERENCES warehouse.dim_academic_year(academic_year_key),
    term_key            integer REFERENCES warehouse.dim_term(term_key),
    exam_date_key       integer NOT NULL REFERENCES warehouse.dim_date(date_key),
    marks_obtained      numeric(6,2) CHECK (marks_obtained >= 0),
    max_marks           numeric(6,2) NOT NULL CHECK (max_marks > 0),
    passing_marks       numeric(6,2) NOT NULL CHECK (passing_marks >= 0),
    percentage          numeric(5,2) GENERATED ALWAYS AS (
        CASE WHEN marks_obtained IS NOT NULL THEN round(marks_obtained * 100 / max_marks, 2) END) STORED,
    grade               text,
    grade_points        numeric(3,2),
    is_absent           boolean NOT NULL DEFAULT false,
    is_pass             boolean,
    etl_run_id          bigint REFERENCES management.etl_job_runs(run_id),
    CONSTRAINT perf_marks_within_max CHECK (marks_obtained IS NULL OR marks_obtained <= max_marks),
    CONSTRAINT perf_passing_le_max   CHECK (passing_marks <= max_marks),
    CONSTRAINT uq_performance_grain  UNIQUE (student_key, exam_schedule_id)
);
CREATE INDEX ix_apf_exam    ON warehouse.academic_performance_facts (examination_key, subject_key);
CREATE INDEX ix_apf_class   ON warehouse.academic_performance_facts (class_key, academic_year_key);
CREATE INDEX ix_apf_student ON warehouse.academic_performance_facts (student_key);

-- D. fee_invoice_facts. Grain: one row per invoice.
-- amount_collected, days_past_due and invoice_status are refreshed on each ETL run
-- (periodic snapshot of current state), so partial payments never inflate amount_due.
CREATE TABLE warehouse.fee_invoice_facts (
    invoice_fact_id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    invoice_id             bigint  NOT NULL UNIQUE,      -- BK / degenerate dimension
    invoice_number         text    NOT NULL,
    student_key            integer NOT NULL REFERENCES warehouse.dim_students(student_key),
    class_key              integer REFERENCES warehouse.dim_class(class_key),
    department_key         integer REFERENCES warehouse.dim_department(department_key),
    academic_year_key      integer NOT NULL REFERENCES warehouse.dim_academic_year(academic_year_key),
    fee_type_key           integer NOT NULL REFERENCES warehouse.dim_fee_type(fee_type_key),
    billing_period_date_key integer NOT NULL REFERENCES warehouse.dim_date(date_key),
    issue_date_key         integer NOT NULL REFERENCES warehouse.dim_date(date_key),
    due_date_key           integer NOT NULL REFERENCES warehouse.dim_date(date_key),
    amount_due             numeric(12,2) NOT NULL CHECK (amount_due >= 0),
    amount_collected       numeric(12,2) NOT NULL DEFAULT 0 CHECK (amount_collected >= 0),
    outstanding_balance    numeric(12,2) GENERATED ALWAYS AS (amount_due - amount_collected) STORED,
    invoice_status         text    NOT NULL CHECK (invoice_status IN ('unpaid','partial','paid','cancelled')),
    days_past_due          integer NOT NULL DEFAULT 0 CHECK (days_past_due >= 0),
    snapshot_date          date    NOT NULL DEFAULT CURRENT_DATE,
    etl_run_id             bigint  REFERENCES management.etl_job_runs(run_id),
    CONSTRAINT collected_le_due CHECK (amount_collected <= amount_due)
);
CREATE INDEX ix_fif_year_dept ON warehouse.fee_invoice_facts (academic_year_key, department_key, class_key);
CREATE INDEX ix_fif_student   ON warehouse.fee_invoice_facts (student_key);
CREATE INDEX ix_fif_status    ON warehouse.fee_invoice_facts (invoice_status, due_date_key);

-- E. fee_payment_facts. Grain: one row per payment transaction.
CREATE TABLE warehouse.fee_payment_facts (
    payment_fact_id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    payment_id            bigint  NOT NULL UNIQUE,       -- BK
    transaction_reference text    NOT NULL UNIQUE,
    invoice_id            bigint  NOT NULL REFERENCES warehouse.fee_invoice_facts(invoice_id),
    student_key           integer NOT NULL REFERENCES warehouse.dim_students(student_key),
    class_key             integer REFERENCES warehouse.dim_class(class_key),
    department_key        integer REFERENCES warehouse.dim_department(department_key),
    academic_year_key     integer NOT NULL REFERENCES warehouse.dim_academic_year(academic_year_key),
    fee_type_key          integer NOT NULL REFERENCES warehouse.dim_fee_type(fee_type_key),
    payment_date_key      integer NOT NULL REFERENCES warehouse.dim_date(date_key),
    amount_paid           numeric(12,2) NOT NULL CHECK (amount_paid > 0),
    payment_method        text    NOT NULL CHECK (payment_method IN ('cash','bank_transfer','cheque','card','online','other')),
    is_late_payment       boolean NOT NULL DEFAULT false,
    etl_run_id            bigint  REFERENCES management.etl_job_runs(run_id)
);
CREATE INDEX ix_fpf_date    ON warehouse.fee_payment_facts (payment_date_key);
CREATE INDEX ix_fpf_year    ON warehouse.fee_payment_facts (academic_year_key, department_key, class_key);
CREATE INDEX ix_fpf_invoice ON warehouse.fee_payment_facts (invoice_id);

-- 4.3 dim_date population (2015-2045) --------------------------------------------
INSERT INTO warehouse.dim_date
SELECT to_char(d, 'YYYYMMDD')::int,
       d::date,
       extract(day     FROM d)::smallint,
       trim(to_char(d, 'Day')),
       extract(isodow  FROM d)::smallint,
       extract(week    FROM d)::smallint,
       extract(month   FROM d)::smallint,
       trim(to_char(d, 'Month')),
       date_trunc('month', d)::date,
       extract(quarter FROM d)::smallint,
       extract(year    FROM d)::smallint,
       extract(isodow  FROM d) IN (6, 7)
FROM generate_series(DATE '2015-01-01', DATE '2045-12-31', INTERVAL '1 day') AS g(d)
ON CONFLICT (date_key) DO NOTHING;

-- =============================================================================
-- 5. ANALYTICAL VIEWS (the only objects Ask the Data may query)
-- =============================================================================

CREATE VIEW warehouse.vw_student_current AS
SELECT s.student_key, s.student_number, s.full_name, s.gender, s.date_of_birth, s.status,
       c.class_name, c.grade_level, c.section,
       d.name AS department_name,
       ay.label AS academic_year
FROM warehouse.dim_students s
LEFT JOIN warehouse.dim_class c          ON c.class_key = s.class_key
LEFT JOIN warehouse.dim_department d     ON d.department_key = s.department_key
LEFT JOIN warehouse.dim_academic_year ay ON ay.academic_year_key = c.academic_year_key
WHERE s.is_current;

CREATE VIEW warehouse.vw_student_population_by_year AS
SELECT ay.label AS academic_year, d.name AS department_name, c.class_name,
       c.grade_level, c.section,
       count(DISTINCT f.student_key) FILTER (WHERE f.is_active) AS active_students,
       count(DISTINCT f.student_key)                            AS total_students
FROM warehouse.student_facts f
JOIN warehouse.dim_academic_year ay ON ay.academic_year_key = f.academic_year_key
LEFT JOIN warehouse.dim_department d ON d.department_key = f.department_key
LEFT JOIN warehouse.dim_class c      ON c.class_key = f.class_key
GROUP BY ay.label, d.name, c.class_name, c.grade_level, c.section;

CREATE VIEW warehouse.vw_attendance_detail AS
SELECT dd.full_date AS attendance_date, dd.month_name, dd.calendar_year,
       ay.label AS academic_year, d.name AS department_name, c.class_name,
       s.student_number, s.full_name AS student_name,
       f.session_no, f.sessions_scheduled, f.sessions_present, f.sessions_absent,
       f.sessions_late, f.attendance_rate
FROM warehouse.attendance_facts f
JOIN warehouse.dim_students s        ON s.student_key = f.student_key
JOIN warehouse.dim_class c           ON c.class_key = f.class_key
JOIN warehouse.dim_department d      ON d.department_key = f.department_key
JOIN warehouse.dim_academic_year ay  ON ay.academic_year_key = f.academic_year_key
JOIN warehouse.dim_date dd           ON dd.date_key = f.date_key;

CREATE VIEW warehouse.vw_attendance_monthly AS
SELECT ay.label AS academic_year, d.name AS department_name, c.class_name,
       dd.calendar_year, dd.month_number, dd.month_name,
       sum(f.sessions_scheduled) AS sessions_scheduled,
       sum(f.sessions_present)   AS sessions_present,
       sum(f.sessions_absent)    AS sessions_absent,
       sum(f.sessions_late)      AS sessions_late,
       round(sum(f.sessions_present + f.sessions_late) * 100.0
             / NULLIF(sum(f.sessions_scheduled), 0), 2) AS attendance_rate
FROM warehouse.attendance_facts f
JOIN warehouse.dim_class c          ON c.class_key = f.class_key
JOIN warehouse.dim_department d     ON d.department_key = f.department_key
JOIN warehouse.dim_academic_year ay ON ay.academic_year_key = f.academic_year_key
JOIN warehouse.dim_date dd          ON dd.date_key = f.date_key
GROUP BY ay.label, d.name, c.class_name, dd.calendar_year, dd.month_number, dd.month_name;

-- Filter by attendance_rate at query time, e.g. WHERE attendance_rate < 75
CREATE VIEW warehouse.vw_student_attendance_summary AS
SELECT ay.label AS academic_year, s.student_number, s.full_name AS student_name,
       d.name AS department_name, c.class_name,
       sum(f.sessions_scheduled) AS sessions_scheduled,
       sum(f.sessions_present + f.sessions_late) AS sessions_attended,
       sum(f.sessions_absent)    AS sessions_absent,
       round(sum(f.sessions_present + f.sessions_late) * 100.0
             / NULLIF(sum(f.sessions_scheduled), 0), 2) AS attendance_rate
FROM warehouse.attendance_facts f
JOIN warehouse.dim_students s       ON s.student_key = f.student_key
JOIN warehouse.dim_class c          ON c.class_key = f.class_key
JOIN warehouse.dim_department d     ON d.department_key = f.department_key
JOIN warehouse.dim_academic_year ay ON ay.academic_year_key = f.academic_year_key
GROUP BY ay.label, s.student_number, s.full_name, d.name, c.class_name;

CREATE VIEW warehouse.vw_exam_results_detail AS
SELECT ay.label AS academic_year, t.name AS term_name, e.name AS examination_name,
       d.name AS department_name, c.class_name, sub.name AS subject_name,
       s.student_number, s.full_name AS student_name,
       f.marks_obtained, f.max_marks, f.passing_marks, f.percentage,
       f.grade, f.grade_points, f.is_absent, f.is_pass
FROM warehouse.academic_performance_facts f
JOIN warehouse.dim_students s       ON s.student_key = f.student_key
JOIN warehouse.dim_examination e    ON e.examination_key = f.examination_key
JOIN warehouse.dim_subject sub      ON sub.subject_key = f.subject_key
JOIN warehouse.dim_class c          ON c.class_key = f.class_key
JOIN warehouse.dim_department d     ON d.department_key = f.department_key
JOIN warehouse.dim_academic_year ay ON ay.academic_year_key = f.academic_year_key
LEFT JOIN warehouse.dim_term t      ON t.term_key = f.term_key;

CREATE VIEW warehouse.vw_exam_performance_summary AS
SELECT ay.label AS academic_year, t.name AS term_name, e.name AS examination_name,
       d.name AS department_name, c.class_name, sub.name AS subject_name,
       count(*)                                          AS results_count,
       round(avg(f.percentage), 2)                       AS avg_percentage,
       round(100.0 * count(*) FILTER (WHERE f.is_pass) / NULLIF(count(*) FILTER (WHERE NOT f.is_absent), 0), 2)
                                                         AS pass_rate,
       count(*) FILTER (WHERE f.is_pass)                 AS pass_count,
       count(*) FILTER (WHERE f.is_pass = false)         AS fail_count
FROM warehouse.academic_performance_facts f
JOIN warehouse.dim_examination e    ON e.examination_key = f.examination_key
JOIN warehouse.dim_subject sub      ON sub.subject_key = f.subject_key
JOIN warehouse.dim_class c          ON c.class_key = f.class_key
JOIN warehouse.dim_department d     ON d.department_key = f.department_key
JOIN warehouse.dim_academic_year ay ON ay.academic_year_key = f.academic_year_key
LEFT JOIN warehouse.dim_term t      ON t.term_key = f.term_key
GROUP BY ay.label, t.name, e.name, d.name, c.class_name, sub.name;

CREATE VIEW warehouse.vw_fee_invoice_detail AS
SELECT f.invoice_number, ay.label AS academic_year, d.name AS department_name, c.class_name,
       s.student_number, s.full_name AS student_name, ft.name AS fee_type,
       bp.full_date AS billing_period, iss.full_date AS issue_date, due.full_date AS due_date,
       f.amount_due, f.amount_collected, f.outstanding_balance,
       f.invoice_status, f.days_past_due
FROM warehouse.fee_invoice_facts f
JOIN warehouse.dim_students s       ON s.student_key = f.student_key
JOIN warehouse.dim_fee_type ft      ON ft.fee_type_key = f.fee_type_key
JOIN warehouse.dim_academic_year ay ON ay.academic_year_key = f.academic_year_key
JOIN warehouse.dim_date bp          ON bp.date_key = f.billing_period_date_key
JOIN warehouse.dim_date iss         ON iss.date_key = f.issue_date_key
JOIN warehouse.dim_date due         ON due.date_key = f.due_date_key
LEFT JOIN warehouse.dim_class c      ON c.class_key = f.class_key
LEFT JOIN warehouse.dim_department d ON d.department_key = f.department_key;

CREATE VIEW warehouse.vw_fee_summary AS
SELECT ay.label AS academic_year, d.name AS department_name, c.class_name,
       count(*)                       AS invoice_count,
       sum(f.amount_due)              AS total_invoiced,
       sum(f.amount_collected)        AS total_collected,
       sum(f.outstanding_balance)     AS total_outstanding,
       count(*) FILTER (WHERE f.invoice_status IN ('unpaid','partial') AND f.days_past_due > 0) AS overdue_invoices
FROM warehouse.fee_invoice_facts f
JOIN warehouse.dim_academic_year ay  ON ay.academic_year_key = f.academic_year_key
LEFT JOIN warehouse.dim_class c      ON c.class_key = f.class_key
LEFT JOIN warehouse.dim_department d ON d.department_key = f.department_key
WHERE f.invoice_status <> 'cancelled'
GROUP BY ay.label, d.name, c.class_name;

CREATE VIEW warehouse.vw_fee_collection_monthly AS
SELECT ay.label AS academic_year, d.name AS department_name, c.class_name,
       dd.calendar_year, dd.month_number, dd.month_name, f.payment_method,
       count(*)           AS payment_count,
       sum(f.amount_paid) AS amount_collected,
       count(*) FILTER (WHERE f.is_late_payment) AS late_payments
FROM warehouse.fee_payment_facts f
JOIN warehouse.dim_academic_year ay  ON ay.academic_year_key = f.academic_year_key
JOIN warehouse.dim_date dd           ON dd.date_key = f.payment_date_key
LEFT JOIN warehouse.dim_class c      ON c.class_key = f.class_key
LEFT JOIN warehouse.dim_department d ON d.department_key = f.department_key
GROUP BY ay.label, d.name, c.class_name, dd.calendar_year, dd.month_number, dd.month_name, f.payment_method;

CREATE VIEW warehouse.vw_admissions_monthly AS
SELECT ay.label AS academic_year, d.name AS department_name, f.admission_status,
       dd.calendar_year, dd.month_number, dd.month_name,
       count(*) AS applications,
       round(avg(f.days_to_decision), 1) AS avg_days_to_decision
FROM warehouse.admission_facts f
JOIN warehouse.dim_academic_year ay  ON ay.academic_year_key = f.academic_year_key
JOIN warehouse.dim_date dd           ON dd.date_key = f.application_date_key
LEFT JOIN warehouse.dim_department d ON d.department_key = f.department_key
GROUP BY ay.label, d.name, f.admission_status, dd.calendar_year, dd.month_number, dd.month_name;

-- =============================================================================
-- 6. ROLES AND PRIVILEGES
-- =============================================================================
-- Roles are created NOLOGIN. Give them passwords out-of-band (never in this file):
--   ALTER ROLE dwh_app      LOGIN PASSWORD '...';   -- from env/secret store
--   ALTER ROLE dwh_readonly LOGIN PASSWORD '...';
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'dwh_app') THEN
        CREATE ROLE dwh_app NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'dwh_readonly') THEN
        CREATE ROLE dwh_readonly NOLOGIN;
    END IF;
END $$;

-- Application role (FastAPI + ETL)
GRANT USAGE ON SCHEMA management, source, staging, warehouse TO dwh_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA management, source, staging, warehouse TO dwh_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA management, source, staging, warehouse TO dwh_app;
REVOKE UPDATE, DELETE, TRUNCATE ON management.audit_log FROM dwh_app;       -- append-only
REVOKE DELETE, TRUNCATE ON management.admin_account FROM dwh_app;           -- single admin is permanent
ALTER DEFAULT PRIVILEGES IN SCHEMA source, staging, warehouse, management
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO dwh_app;

-- Ask the Data role: SELECT on analytical views only, no table access
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA warehouse TO dwh_readonly;
DO $$
DECLARE v record;
BEGIN
    FOR v IN SELECT viewname FROM pg_views WHERE schemaname = 'warehouse' AND viewname LIKE 'vw\_%' LOOP
        EXECUTE format('GRANT SELECT ON warehouse.%I TO dwh_readonly', v.viewname);
    END LOOP;
END $$;
ALTER ROLE dwh_readonly SET default_transaction_read_only = on;
ALTER ROLE dwh_readonly SET statement_timeout = '5s';
ALTER ROLE dwh_readonly SET search_path = warehouse, pg_catalog;

-- =============================================================================
-- 7. SEED DATA
-- =============================================================================

-- Grade scale (placeholder values: adjust to the school's grading policy)
INSERT INTO source.grade_scales (grade, min_percentage, grade_points) VALUES
    ('A+', 90, 4.00), ('A', 80, 4.00), ('B', 70, 3.00),
    ('C',  60, 2.00), ('D', 50, 1.00), ('F',  0, 0.00);

INSERT INTO management.system_settings (setting_key, value, description) VALUES
    ('attendance_threshold_pct',   '75',        'Students below this attendance rate are flagged'),
    ('late_counts_as_present',     'true',      'Late sessions count toward attendance rate'),
    ('session_timeout_minutes',    '30',        'Administrator session expiry'),
    ('max_failed_logins',          '5',         'Failed logins before temporary lock'),
    ('etl_nightly_cron',           '"0 2 * * *"', 'Default nightly ETL schedule'),
    ('nlq_row_limit',              '1000',      'Maximum rows returned by Ask the Data'),
    ('nlq_timeout_seconds',        '5',         'Maximum query execution time for Ask the Data'),
    ('report_retention_days',      '365',       'Retention for generated report files');

INSERT INTO management.alert_rules (code, name, category, metric, comparison, threshold, severity) VALUES
    ('LOW_ATTENDANCE',       'Attendance below threshold',          'attendance',   'attendance_rate',              '<',                 75,    'warning'),
    ('FEE_COLLECTION_DROP',  'Sudden drop in monthly fee collection','finance',     'monthly_collection_change_pct','pct_change_lt',    -20,    'warning'),
    ('HIGH_OUTSTANDING',     'High outstanding balance',            'finance',      'outstanding_balance',          '>',              50000,    'warning'),
    ('EXAM_PERFORMANCE_DROP','Unusual drop in exam performance',    'academic',     'avg_percentage_change_pct',    'pct_change_lt',    -15,    'warning'),
    ('STUDENT_COUNT_CHANGE', 'Unexpected change in student count',  'students',     'student_count_change_pct',     'abs_pct_change_gt', 10,    'info'),
    ('ETL_REJECT_RATIO',     'High ETL rejection ratio',            'data_quality', 'rejected_ratio',               '>',               0.10,    'critical');

-- Seed the NLQ column catalog from the approved views (add business descriptions later)
INSERT INTO management.nlq_approved_columns (view_name, column_name, data_type)
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'warehouse' AND table_name LIKE 'vw\_%'
ON CONFLICT DO NOTHING;

-- The administrator row is NOT seeded here. The installer/backend creates it once
-- with an Argon2id hash:  INSERT INTO management.admin_account (username, email, password_hash) ...

COMMIT;