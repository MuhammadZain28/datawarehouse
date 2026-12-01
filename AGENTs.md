# AGENTS.md — School Data Warehouse & Business Intelligence System

## 1. Project Mission

Build a practical **School Data Warehouse and Business Intelligence (DWBI) system** that transforms school records into reliable, understandable, and actionable information.

The primary objective is:

- Data integration and ingestion.
- ETL pipeline development.
- Data validation and cleansing.
- Dimensional modelling.
- Data warehousing.
- OLAP and analytical processing.
- Interactive dashboards.
- Reporting and exports.
- Natural-language analytics through Ask the Data.
- Decision support for school management.

**Important:** Do not let authentication, authorization, or security infrastructure become the centre of this project. Implement sensible baseline protections, but prioritize the DWBI functionality and analytical value.

The initial school dataset is relatively small (fewer than 500 student records). Much of the data may originate from handwritten registers and manually maintained files.

Design for correctness, usability, traceability, and future growth without introducing unnecessary enterprise-scale complexity.

---

## 2. Technology Stack

Use the following technology stack unless the project owner explicitly changes it.

| Layer | Technology |
|---|---|
| Desktop frontend | React + TypeScript + Vite + Tauri 2 |
| Backend/API | Python + FastAPI |
| Database | PostgreSQL 14+ (schema verified on PostgreSQL 16) |
| ORM | SQLAlchemy 2.x |
| Database migrations | Alembic |
| Validation | Pydantic |
| Data processing | Python, pandas, SQL |
| Excel processing | openpyxl |
| Password hashing | Argon2id (for example `argon2-cffi`) |
| SQL validation for Ask the Data | SQLGlot |
| PDF reports | ReportLab |
| Scheduling (only when needed) | APScheduler |
| API communication | REST API |
| Charts | React-compatible charting library (Recharts) |

### Architecture

The application follows this architecture:

**Tauri Desktop Application → FastAPI Backend → PostgreSQL Database**

The frontend must communicate with FastAPI through APIs. It must not connect directly to PostgreSQL.

Keep database credentials and ETL implementation on the backend.

### Database prerequisites

- The schema requires the `citext` and `btree_gist` extensions (both ship in PostgreSQL contrib; the official `postgres` Docker image includes them). The installing role must be allowed to run `CREATE EXTENSION`.
- `gen_random_uuid()` is used for session IDs (built in from PostgreSQL 13).
- The backend uses **two database connections**, configured through environment variables or a secret store, never source code:
  - `dwh_app`: normal application and ETL access.
  - `dwh_readonly`: Ask the Data only.
- The schema creates both roles as `NOLOGIN`. Passwords and `LOGIN` are granted out-of-band by the deployer (`ALTER ROLE ... LOGIN PASSWORD ...`). Never put these passwords in `Schema.sql`, migrations, or the repository.

---

## 3. Database Schema Is the Contract

The project owner will maintain the PostgreSQL database schema in:

`Schema.sql`

This file will be located in the project root. (It is the same content as the design file `school_dwh_schema.sql`; if both exist, `Schema.sql` wins.)

### Mandatory instructions

1. Read `Schema.sql` before implementing any database-dependent feature.
2. Treat it as the current database contract and primary reference for table names, columns, keys, constraints, views, and data flow.
3. Do not casually rename, remove, or redesign existing database objects.
4. Do not invent tables or columns because they would be convenient. First check whether the supplied schema already supports the requirement.
5. If a required capability genuinely cannot be implemented with the current schema, explain the gap and propose the smallest justified schema change.
6. Do not silently modify `Schema.sql`.
7. When a schema change is approved, update the SQL file and create the corresponding Alembic migration. The first Alembic migration is the baseline that installs `Schema.sql` (executing the file or splitting it faithfully); later migrations must keep `Schema.sql` in sync.
8. Use parameterized SQL or ORM expressions. Never construct SQL by concatenating untrusted values.
9. Respect foreign keys, unique constraints, check constraints, generated columns, triggers, and declared fact-table grains.
10. Avoid duplicating business logic across frontend components, API endpoints, and SQL queries.
11. Never insert or update **generated columns**. They are computed by PostgreSQL:
    `attendance_facts.attendance_rate`, `academic_performance_facts.percentage`, `fee_invoice_facts.outstanding_balance`, `management.etl_job_runs.duration`, `management.etl_reconciliation.is_match`.
12. Any new analytical view that Ask the Data may use must, in the same migration, (a) be granted `SELECT` to `dwh_readonly` (the install script granted only the views that existed at install time) and (b) have its columns added to `management.nlq_approved_columns`.

### Database schema organization

The supplied schema contains four main schemas:

| Schema | Responsibility |
|---|---|
| `management` | Administrator account and sessions, audit log, settings, data sources, imports, ETL jobs/runs/errors/reconciliation, alert rules and alerts, report runs, and Ask the Data metadata and log |
| `source` | Operational school data: departments, academic years, terms, classes, students, admissions, student academic records, courses, attendance, examinations, exam schedules and results, grade scales, fee types, invoices, and payments |
| `staging` | `raw_records` (generic `jsonb` landing table) and `rejected_records` |
| `warehouse` | Dimensions, fact tables, and approved analytical views (`vw_*`) |

The SQL file is authoritative for exact definitions. This summary does not replace reading it.

### 3.1 Schema facts every implementation must respect

**Administrator roles**
- `management.admin_account` supports the fixed `data_admin` and `school_admin` roles. Deleting or truncating accounts is blocked by trigger, and `dwh_app` has no `DELETE`/`TRUNCATE` on the table. Deactivate accounts with `is_active`; never delete.
- Seed both role accounts through the backend bootstrap command using credentials configured outside source control (see section 4.1).

**Audit log**
- `management.audit_log` is append-only. Updates, deletes, and truncates are blocked by trigger and revoked from `dwh_app`. Never attempt to edit or clean it; handle retention outside the application database.
- Allowed `event_type` values: `login`, `login_failed`, `logout`, `password_change`, `data_upload`, `etl_run`, `report_export`, `data_access`, `nlq_query`, `config_change`.

**Natural keys used for idempotent upserts** (use these as `ON CONFLICT` targets)

| Table | Natural key |
|---|---|
| `source.departments` | `code` (also `name` is unique) |
| `source.academic_years` | `label` |
| `source.terms` | `(academic_year_id, name)` |
| `source.classes` | `(academic_year_id, department_id, grade_level, section)` |
| `source.students` | `student_number` |
| `source.admissions` | `application_number` |
| `source.student_academic_records` | `(student_id, academic_year_id)` |
| `source.courses` | `code` |
| `source.attendances` | `(student_id, class_id, attendance_date, session_no)` |
| `source.examinations` | `(academic_year_id, name)` |
| `source.exam_schedules` | `(examination_id, course_id, class_id)` |
| `source.exam_results` | `(exam_schedule_id, student_id)` |
| `source.fee_types` | `code` |
| `source.fee_invoices` | `invoice_number`, and also `(student_id, billing_period, fee_type_id)` |
| `source.fee_payments` | `transaction_reference` |
| `management.import_files` | `(target_entity, file_sha256)` |

Warehouse business keys: every dimension keeps the source ID as a unique business key (`academic_year_id`, `term_id`, `department_id`, `class_id`, `course_id`, `examination_id`, `fee_type_id`). `dim_students` is the exception (see section 6.3). Facts carry business keys as degenerate dimensions (`admission_id`, `exam_schedule_id`, `invoice_id`, `payment_id`, `transaction_reference`).

**Source-load dependency order** (parents before children):

`departments` → `academic_years` → `terms` → `classes` → `fee_types` → `courses` → `students` → `admissions` → `student_academic_records` → `examinations` → `exam_schedules` → `exam_results` → `attendances` → `fee_invoices` → `fee_payments`

**Constraints that ETL validation must pre-check** (so users get rejection reasons instead of database errors):

- `students`: gender in `male|female|other`; status in `active|inactive|graduated|withdrawn`; `date_of_birth` not in the future; `admission_date` not before birth date.
- `admissions`: `decision_date` not before `application_date`; status in `applied|under_review|admitted|rejected|withdrawn|enrolled`; `student_id` stays `NULL` until the applicant is admitted.
- `attendances`: status only `present|absent|late` (there is no `excused`); `session_no` defaults to 1 for daily attendance.
- `exam_schedules`: `max_marks > 0`; `passing_marks <= max_marks`.
- `exam_results`: either `is_absent` with `NULL` marks, or not absent with marks; marks must not exceed the schedule's `max_marks` (enforced by trigger `check_marks_within_max`).
- `fee_invoices`: `billing_period` must be the first day of a month; `due_date >= issue_date`; `amount_due >= 0`.
- `fee_payments`: `amount_paid > 0`; payment method in `cash|bank_transfer|cheque|card|online|other`.
- **Overpayment:** the warehouse enforces `amount_collected <= amount_due` on `fee_invoice_facts`. The source layer does not. ETL must therefore validate payments against the invoice's outstanding balance and reject offenders with a rule code, or the warehouse load will fail. Confirm the policy with the project owner (see section 17).

**Warehouse integrity**
- `dim_students` is SCD Type 2. Tracked attributes: `status`, `class_key`, `department_key` (compared through `row_hash`). `effective_to = 9999-12-31` marks the current row, and the `is_current` flag must agree with it (`scd_current_flag` check).
- A GiST exclusion constraint forbids overlapping validity ranges for the same `student_id`, and a partial unique index allows only one current row per student.
- `dim_date` is pre-populated for 2015-01-01 through 2045-12-31. Facts reference it by `date_key` (`yyyymmdd`). Do not regenerate it.
- `student_facts.student_count` and `admission_facts.application_count` are constrained to `1`.
- `fee_payment_facts.invoice_id` is a foreign key to `fee_invoice_facts(invoice_id)`: **invoice facts must be loaded before payment facts**.
- `attendance_facts` requires non-null `class_key` and `department_key`; `academic_performance_facts` requires non-null `class_key`, `department_key`, `subject_key`, and `examination_key`. Source rows that cannot be resolved to those dimensions must be rejected with a reason, not loaded with placeholders.

### 3.2 Known gaps between the requirements and the current schema

The current schema deliberately does not cover the items below. Do not work around them by inventing tables or columns. Raise each gap with the project owner when the related feature is being built, and propose the smallest change.

| Gap | Current behaviour / suggested handling |
|---|---|
| **Column mappings are not persisted.** | Import step 4 (Map) keeps the mapping in the request/session only. If saved mapping templates are wanted, propose a small `management` table. |
| **No `records_unchanged` column** on `management.etl_job_runs`. | Show unchanged counts by deriving `loaded_count - inserted - updated` from `management.etl_reconciliation`, or propose the column. |
| **No import progress column.** | Report progress by polling `management.etl_job_runs` (`status`, record counts) and `management.import_files.status`. |
| **`management.report_runs.format` allows only `csv` and `pdf`.** | XLSX exports cannot be recorded in `report_runs` without a schema change. Either record only CSV/PDF reports or propose adding `xlsx`. |
| **Attendance facts have no `term_key`.** | Term-wise attendance is derived by joining `dim_date.full_date` to `dim_term` start/end dates. Propose a `term_key` only if that proves too slow or ambiguous. |
| **`vw_fee_collection_monthly` has no fee-type column.** | Collection by fee type must aggregate `fee_payment_facts` joined to `dim_fee_type`, or a new approved view is added (with its grants and catalog rows). |
| **Enrollment outcomes (promoted, repeated, withdrawn, graduated) exist only in `source.student_academic_records.enrollment_status`.** | Progression and retention analytics read the source table or a new view; they are not in the warehouse yet. |
| **`late_counts_as_present` is stored in `management.system_settings`, but the attendance views and the `attendance_rate` generated column hard-code "late counts as attended".** | Treat the current behaviour as the policy. Changing the setting alone does not change results. Do not recompute attendance in Python to honour a different value. Propose a schema change if the policy must become configurable. |
| **No column marks views or columns as containing personal student data.** | Use the `description` text in `management.nlq_approved_columns` and the privacy rules in section 9.2. Propose a sensitivity flag only if needed. |
| **Cancelled invoices** are excluded by `vw_fee_summary` but included in `vw_fee_invoice_detail`. | Confirm the intended financial KPI treatment (section 17) and keep all KPIs consistent with it. |

---

## 4. Product Scope and Functional Priorities

Implement the application around these functional areas, in the following order:

1. Data import and ETL pipeline.
2. Data validation, cleansing, and quality monitoring.
3. Warehouse loading and dimensional-model integrity.
4. Core dashboards and analytical exploration.
5. Academic, attendance, admission, and financial reporting.
6. Ask the Data (natural-language analytical queries).
7. Alerts and exception monitoring.
8. ETL monitoring, exports, and operational settings.

### Administrator model

The application has two fixed administrator roles: **Data Admin** and **School Admin**.

Data Admin has access to all application functionality. School Admin can use school analytics and imports but cannot access data-quality reports or metrics, rejection details, reconciliation results, ETL quality reports, or data-quality alerts. Enforce this boundary in backend APIs as well as frontend navigation and routes.

Do not implement:

- Dynamic role assignment or permission matrices.
- Staff accounts.
- Public registration.
- Complex user-management modules.
- **Multi-factor authentication (MFA/TOTP).** MFA has been removed from the requirements. The schema has no MFA columns, and the UI must have no MFA setup or verification screens.

A straightforward administrator sign-in with a role returned by the authenticated session is sufficient.

Do not spend significant development time on authorization infrastructure. This is a school analytics system with two fixed admin roles, not a multi-tenant SaaS platform.

### 4.1 Administrator authentication baseline

Keep this small, but implement it correctly:

- Sign in with username or email (both are `citext`, so matching is case-insensitive) plus password.
- Store only an Argon2id hash in `management.admin_account.password_hash`. Never log or return it.
- Provide: login, logout, change password, and "who am I". There is **no** registration or password-reset-by-email endpoint.
- Sessions use `management.admin_sessions`. Store only a hash of the session or refresh token (`token_hash`), set `expires_at` from the `session_timeout_minutes` setting, and honour `revoked_at`. Logout revokes the session.
- Lockout uses `failed_login_count` and `locked_until`, with the limit taken from the `max_failed_logins` setting. Reset the counter on success and update `last_login_at`.
- Reject sign-in when `is_active` is false.
- All API routes except login (and a health check) require a valid session. Enforce this on the backend, not only in the UI.
- Create the two role accounts through `python -m app.cli seed-admins`, reading credentials from backend environment variables and hashing passwords before insert. The command must not overwrite existing matching accounts. `python -m app.cli create-admin --role ...` may create one account interactively. Do not expose account creation through the API.
- Write `management.audit_log` entries for `login`, `login_failed`, `logout`, and `password_change`. Put no passwords, tokens, or hashes in `details`.
- Do not add JWT claims for roles or permissions.

### 4.2 Audit logging for other actions

Write `audit_log` events for imports (`data_upload`), ETL runs (`etl_run`), report exports (`report_export`), settings changes (`config_change`), and each Ask the Data execution (`nlq_query`). Use `data_access` for deliberate student-level or financial detail exports. Failed actions should be logged with `success = false`.

---

## 5. Data Ingestion and ETL

Data ingestion and ETL are among the most important parts of this project.

The system should accept school data from:

- CSV files.
- Excel workbooks (`.xlsx`).
- PostgreSQL databases.
- MySQL databases.
- Microsoft SQL Server databases, when a real source connection is available.

The initial implementation may rely mostly on manually entered or transcribed records from paper registers.

Do not assume that a school ERP or clean operational database already exists.

### 5.1 Required import workflow

Implement imports as explicit and observable stages:

1. **Upload / Connect:** Accept a file or configured data-source connection.
2. **Identify:** Determine the target entity and expected columns.
3. **Preview:** Show a sample of incoming records and detected column mappings.
4. **Map:** Allow the administrator to map source headers to expected fields when needed.
5. **Validate:** Check required values, types, formats, references, duplicates, dates, and business rules.
6. **Review:** Show valid rows, rejected rows, and clear rejection reasons.
7. **Approve:** Require explicit confirmation before writing accepted records to operational tables.
8. **Load:** Insert or update source records using deterministic, idempotent logic.
9. **Transform:** Populate or update warehouse dimensions and facts.
10. **Reconcile:** Compare source, rejected, and loaded record counts.
11. **Report:** Display a run summary and allow rejected rows and errors to be inspected.

Use the following existing tables as intended:

- `management.data_sources`
- `management.import_files`
- `management.etl_jobs`
- `management.etl_job_runs`
- `management.etl_run_errors`
- `management.etl_reconciliation`
- `staging.raw_records`
- `staging.rejected_records`

#### How the stages map onto the schema

- **Identify:** `import_files.target_entity` must be one of the 15 loadable entities (`departments`, `academic_years`, `terms`, `classes`, `students`, `admissions`, `student_academic_records`, `courses`, `attendances`, `examinations`, `exam_schedules`, `exam_results`, `fee_types`, `fee_invoices`, `fee_payments`).
- **Upload:** compute `file_sha256` and `size_bytes`, store the file in controlled storage (`stored_path`), and create the `import_files` row with status `uploaded`.
- **Duplicate files:** `(target_entity, file_sha256)` is unique. When the same file is uploaded again, do not surface a raw database error: find the existing record and tell the administrator it was already imported (with its status and outcome). Allow reprocessing only for files whose status is `failed` or `rejected`, through an explicit user action.
- **Import status lifecycle** (`import_files.status`): `uploaded` → `validating` → `validated` → `approved` → `loading` → `loaded`, with `failed` and `rejected` as terminal outcomes. Set `approved_at` on approval, `processed_at` on completion, and the `rows_total`, `rows_valid`, `rows_rejected`, `error_message` columns.
- **Run record:** every import or scheduled job creates an `etl_job_runs` row (`triggered_by` is `manual` or `schedule`; `status` is `running`, `succeeded`, `partial`, or `failed`). Use `partial` when some rows were rejected but the batch loaded. Fill `records_read`, `records_inserted`, `records_updated`, `records_rejected`, `error_summary`, and `finished_at`.
- **Staging:** write every incoming row to `staging.raw_records` with its original values in `payload` (`jsonb`), a `row_hash` (SHA-256 of the normalised payload), and its `row_number`. Row status is `pending`, `valid`, `rejected`, `duplicate`, or `loaded`. `row_number` is for traceability only, never an identity.
- **Rejections:** write each rejected row to `staging.rejected_records` with `rule_code`, a readable `reason`, and the original `payload`. Resolved items are flagged with `is_resolved`; do not delete rejected rows.
- **Errors:** write step-level failures to `etl_run_errors`. The `step` column accepts only `extract`, `stage`, `validate`, `transform`, `load`, `reconcile`.
- **Reconciliation:** write one `etl_reconciliation` row per run and entity. `expected_count` is records read minus rejected; `loaded_count` is inserted plus updated plus unchanged. `is_match` is generated, so do not set it.

### 5.2 ETL engineering rules

- Make imports idempotent.
- Re-running the same file must not create duplicate students, invoices, payments, attendance rows, or fact rows.
- Use stable business keys such as student number, application number, invoice number, transaction reference, and source IDs where appropriate (see the natural-key table in section 3.1).
- Normalize whitespace, date formats, phone formats, casing, and common spreadsheet inconsistencies before loading.
- Never silently discard invalid records.
- Store rejected rows, rule codes, and human-readable rejection reasons.
- Preserve enough source information to investigate import problems.
- Use database transactions at appropriate batch boundaries.
- A failed batch must not leave the database in an unexplained partial state.
- Avoid loading the same logical record twice when it appears in multiple files.
- Do not assume spreadsheet row order is a stable identifier.
- Log records read, inserted, updated, rejected, and unchanged where possible (see section 3.2 for how unchanged counts are derived).
- Provide useful progress and error feedback in the UI.
- Support manual ETL runs first.
- Add scheduled/nightly runs only when the deployment environment and source-update process require them. The schema already supports them (`etl_jobs.schedule_cron`, the `etl_nightly_cron` setting).
- Do not build a complicated distributed orchestration platform for this dataset.
- Database credentials for external sources (`management.data_sources`) are never stored in the database. `connection_config` holds host, port, database, and user; the password is referenced through `secret_ref` and resolved from the environment or secret store.
- Create a parent `etl_job_runs` row before writing any staging, rejected, error, or fact rows, because they reference it.

### 5.3 Data quality validation

Create reusable validation rules for:

- Missing required fields.
- Duplicate student numbers.
- Duplicate application numbers.
- Duplicate invoice numbers.
- Duplicate transaction references.
- Invalid date sequences.
- Unknown department, class, academic year, course, or fee type references.
- Invalid attendance values.
- Marks greater than maximum marks.
- Negative or invalid monetary values.
- Inconsistent student/class/academic-year relationships.
- Invalid or unmapped spreadsheet columns.
- Other entity-specific business rules (see the pre-check list in section 3.1).

Give every rule a stable `rule_code` (for example `DUP_STUDENT_NUMBER`, `MARKS_OUT_OF_RANGE`, `UNKNOWN_CLASS`) so rejections can be grouped and reported.

Show data-quality indicators such as:

- Total records.
- Valid records.
- Rejected records.
- Duplicate records (`staging.raw_records` rows with status `duplicate`).
- Rejection rate.
- Unresolved errors (`staging.rejected_records` where `is_resolved` is false).

The warehouse enforces that collected fees cannot exceed the invoiced amount. Validate payments against the outstanding balance explicitly and report violations with a rule code. Do not silently assume the policy; confirm it with the project owner (section 17).

---

## 6. Data Warehouse and Dimensional Modelling

Use the star-schema approach already represented in the `warehouse` schema.

### 6.1 Dimensions

The current schema includes:

- `dim_date`
- `dim_academic_year`
- `dim_term`
- `dim_department`
- `dim_class`
- `dim_subject`
- `dim_examination`
- `dim_fee_type`
- `dim_students`

`dim_class` belongs to exactly one academic year, so class history is naturally preserved. Only `dim_students` is SCD Type 2. There is no payment-method dimension; payment method is an attribute on `fee_payment_facts`.

### 6.2 Fact tables and their grains

Preserve the intended grain of each fact table.

| Fact table | Intended grain |
|---|---|
| `student_facts` | One student per academic year and snapshot date, with optional term (unique on `student_key`, `academic_year_key`, `snapshot_date_key`, `COALESCE(term_key, 0)`) |
| `admission_facts` | One admission application (`admission_id` is unique) |
| `attendance_facts` | One student per class, date, and session |
| `academic_performance_facts` | One student per exam schedule (unique on `student_key`, `exam_schedule_id`) |
| `fee_invoice_facts` | One row per invoice, with current-state collection attributes (`invoice_id` is unique) |
| `fee_payment_facts` | One row per payment transaction (`payment_id` and `transaction_reference` are unique) |

Never change a fact table's grain merely to make a dashboard or query easier.

`fee_invoice_facts` is a periodic snapshot of invoice state: `amount_collected`, `invoice_status`, `days_past_due`, and `snapshot_date` must be refreshed on every ETL run, while `amount_due` is never inflated by partial payments. `outstanding_balance` is generated.

### 6.3 Warehouse loading rules

- Load dimensions before dependent facts.
- Resolve source business keys to warehouse surrogate keys.
- Populate `dim_date` using the supplied date dimension (already populated by `Schema.sql`; extend it by migration only if dates beyond 2045 or before 2015 are needed).
- Implement SCD Type 2 for `dim_students`.
- Close the previous student dimension version and insert a new version when tracked attributes (`status`, class, department) change. Close the old row by setting `effective_to` to the new row's `effective_from` and `is_current = false` in the **same statement**, and insert the new row in the same transaction, because the `scd_current_flag` check requires `is_current` to match the `9999-12-31` sentinel.
- Do not create a new student dimension version for attributes that are not intended to be tracked (name corrections, guardian details). Update those in place if they are stored on the dimension.
- Ensure fact foreign keys point to the correct dimension version and context: for dated facts, use the `dim_students` version whose validity range covers the fact date.
- Store `etl_run_id` on fact rows whenever available.
- Use upsert or controlled merge logic to make warehouse loads repeatable.
- Reconcile expected and loaded counts after each run.
- Recommended fact load order: `student_facts`, `admission_facts`, `attendance_facts`, `academic_performance_facts`, `fee_invoice_facts`, then `fee_payment_facts`.
- Derive `grade` and `grade_points` for `academic_performance_facts` from `source.grade_scales` (highest `min_percentage` not above the result's percentage). The seeded scale is a placeholder (see section 17). Set `is_pass` from `passing_marks` and leave it `NULL` for absent results.

### 6.4 Prevent incorrect analytical joins

Be particularly careful when joining multiple fact tables.

Joining attendance facts directly to fee payment facts, for example, may multiply rows and inflate totals.

Instead:

1. Aggregate each fact table to the required reporting grain.
2. Join the aggregated results using the appropriate dimensions.
3. Verify totals against independently calculated SQL queries.

Correct analytical results are more important than query convenience.

---

## 7. Analytical Metrics

Define important metrics once and reuse them across dashboards, reports, and Ask the Data.

Document:

- Numerator.
- Denominator.
- Filters.
- Time grain.
- Business interpretation.
- Special cases.

Prefer the approved `warehouse.vw_*` views over re-implementing a metric in Python or the frontend. If a metric needs different logic from the view, change the view through an approved migration so every consumer stays consistent.

### Examples

**Attendance rate**

Attended sessions divided by scheduled sessions. In the current schema, **late counts as attended**: `(sessions_present + sessions_late) / sessions_scheduled`. This is built into the `attendance_rate` generated column and into the attendance views. The `late_counts_as_present` setting is informational until the schema is changed (section 3.2).

**Pass rate**

Passed, non-absent examination results divided by non-absent examination results (`vw_exam_performance_summary.pass_rate`).

**Overdue balance**

Invoiced amount minus collected amount (`fee_invoice_facts.outstanding_balance`).

**Fee collection**

Sum of payment transactions (`fee_payment_facts.amount_paid`) within the selected reporting period, based on the payment date.

**Admission conversion**

Define the numerator and denominator explicitly and confirm with the owner. Suggested default: admitted-or-enrolled applications divided by decided applications (statuses `admitted`, `enrolled`, `rejected`). Applications still `applied` or `under_review`, and `withdrawn` ones, are excluded from the denominator.

**Active student population**

Use the appropriate academic-year snapshot (`student_facts.is_active`, `vw_student_population_by_year`). Do not simply use the current operational student count for historical reporting.

### Important calculation rule

Do not calculate totals by summing pre-aggregated percentages or ratios.

Recalculate rates using their underlying numerators and denominators. For example, to combine monthly attendance rates, sum `sessions_present + sessions_late` and `sessions_scheduled` first, then divide.

---

## 8. Dashboards and Analytics

Dashboards are a primary deliverable.

They must answer real school-management questions rather than merely display decorative charts.

### Analytical views available

Use these as the first source for dashboards, reports, and Ask the Data:

| View | Typical use |
|---|---|
| `vw_student_current` | Current student list with class, department, and status |
| `vw_student_population_by_year` | Student counts by academic year, department, class |
| `vw_attendance_detail` | Daily attendance rows with student, class, and date context |
| `vw_attendance_monthly` | Monthly attendance by academic year, department, and class |
| `vw_student_attendance_summary` | Per-student attendance rate by academic year (filter `attendance_rate` for low-attendance lists) |
| `vw_exam_results_detail` | Student-level results with grade and pass status |
| `vw_exam_performance_summary` | Averages and pass rates by exam, subject, class, department |
| `vw_fee_invoice_detail` | Invoice rows with collected, outstanding, status, days past due |
| `vw_fee_summary` | Invoiced, collected, outstanding totals by year, department, class (excludes cancelled invoices) |
| `vw_fee_collection_monthly` | Collections by month and payment method |
| `vw_admissions_monthly` | Applications by month and status, with average days to decision |

Anything these views do not provide (see section 3.2) needs a new approved view or a deliberate query against warehouse tables, never a shortcut that breaks fact grain.

ETL, data-quality, and alert dashboards read directly from `management.etl_job_runs`, `management.etl_reconciliation`, `management.etl_run_errors`, `staging.rejected_records`, `staging.raw_records`, and `management.alerts`.

### 8.1 Executive overview

Include:

- Current student population.
- Student count by academic year.
- Students by department and class.
- Student status distribution.
- Admission applications and outcomes.
- Overall attendance rate.
- Academic performance and pass rate.
- Total invoiced fees.
- Total collected fees.
- Overdue fee balance.
- Recent ETL status.
- Unresolved data-quality issues.
- Open alerts.

### 8.2 Student analytics

Include:

- Student population trends by academic year.
- Distribution by department, grade, class, section, and status.
- Admission trends and conversion.
- Student progression.
- Promotion, repetition, withdrawal, and graduation where source data supports them (`source.student_academic_records.enrollment_status`; see section 3.2).

### 8.3 Attendance analytics

Include:

- Daily attendance.
- Monthly attendance.
- Term-wise attendance (derived through `dim_term` date ranges; see section 3.2).
- Academic-year attendance.
- Attendance by department.
- Attendance by class.
- Attendance by student.
- Students below the configured attendance threshold (`attendance_threshold_pct` setting, default 75).
- Absence and lateness trends.
- Comparisons across classes and periods.

### 8.4 Academic performance analytics

Include:

- Examination averages.
- Subject averages.
- Pass/fail counts.
- Pass rates.
- Grade distribution.
- Student performance comparisons.
- Class performance comparisons.
- Performance trends across examinations.
- Academic-year comparisons.
- Students requiring attention, using transparent criteria.

### 8.5 Financial analytics

Include:

- Amount invoiced.
- Amount collected.
- Overdue balance.
- Monthly collection trends.
- Collection by academic year.
- Collection by department and class.
- Collection by fee type.
- Overdue invoices.
- Days past due.
- Payment methods.
- Transaction trends.
- Reconciliation between invoice balances and payment transactions (compare `fee_invoice_facts.amount_collected` with the sum of `fee_payment_facts.amount_paid` per invoice).

### 8.6 Dashboard interaction requirements

- Provide consistent filters for academic year, term, date range, department, class, examination, subject, fee type, and status where relevant.
- Make filter behaviour clear.
- Display selected filter context and reporting period.
- Provide sensible empty states.
- Include loading, error, and stale-data states.
- Provide drill-down from summaries to detailed records where useful.
- Make chart labels, units, legends, and tooltips understandable.
- Use tables for exact values and charts for patterns.
- Support CSV/XLSX export where appropriate.
- Add PDF export for formatted reports where useful.
- Do not fabricate production metrics.
- If demo data is used, label it clearly as demo data.

---

## 9. Ask the Data — Natural Language Analytics

Ask the Data allows the administrator to ask questions in ordinary language and receive answers based on approved warehouse analytics.

### Example questions

- Which classes had attendance below 75% last month?
- Compare average examination performance by department this academic year.
- Show monthly fee collections for the current academic year.
- Which students have the highest outstanding fee balances?
- How has student population changed over the last three academic years?

### 9.1 Query workflow

1. Read approved views and column descriptions from `management.nlq_approved_columns` (only rows with `is_enabled = true`).
2. Provide the LLM only relevant schema descriptions and business metric definitions.
3. Generate SQL limited to approved analytical views (`warehouse.vw_*`).
4. Parse and validate the SQL (SQLGlot) before execution.
5. Permit read-only SELECT queries only.
6. Reject DDL, DML, multiple statements, system catalog access, unapproved tables/views, and unsafe functions.
7. Execute through the dedicated read-only database connection (`dwh_readonly`).
8. Apply a short query timeout (setting `nlq_timeout_seconds`; the role also has a 5-second `statement_timeout`).
9. Apply a strict row limit (setting `nlq_row_limit`).
10. Return the results with a plain-language explanation.
11. Display an appropriate chart or table when useful.
12. Log the question, provider, generated SQL, validation outcome, rejection reason, row count, and duration in `management.nlq_query_log` (columns `question`, `llm_provider`, `generated_sql`, `was_validated`, `rejection_reason`, `row_count`, `duration_ms`). Also write an `nlq_query` audit event.

### 9.2 NLQ quality rules

- Never invent results when a query fails.
- Ask a concise clarification when a question is genuinely ambiguous.
- Explain metric definitions when results could be misunderstood.
- Show generated SQL in an optional expandable technical detail section.
- Distinguish zero results from query failure.
- Prefer aggregate answers for general questions.
- Do not expose personal student details unless the question requires them for a legitimate school-management purpose. The student-level views are `vw_student_current`, `vw_attendance_detail`, `vw_student_attendance_summary`, `vw_exam_results_detail`, and `vw_fee_invoice_detail`; prefer the aggregated views when they can answer the question.
- Do not allow the model to access arbitrary database objects outside the approved catalogue.

### 9.3 Catalogue setup

`management.nlq_approved_columns` was seeded from the view definitions with **empty descriptions**. Before relying on Ask the Data, write a clear business description for every enabled column (units, meaning, special cases such as "late counts as attended"). Keep the catalogue in sync when views change.

The `dwh_readonly` PostgreSQL role is a database-level safeguard for Ask the Data. It can select only from `warehouse.vw_*` views, has no access to tables or other schemas, is read-only by default, and uses `search_path = warehouse`. It is not application RBAC. The validator must still reject disallowed objects itself, instead of relying on database permission errors.

---

## 10. Alerts and Exception Monitoring

Use:

- `management.alert_rules`
- `management.alerts`

Implement analytical alerts for the six seeded rules:

| Rule code | Category | Seeded threshold (placeholder) |
|---|---|---|
| `LOW_ATTENDANCE` | attendance | attendance rate `< 75` |
| `FEE_COLLECTION_DROP` | finance | monthly collection change `pct_change_lt -20` |
| `HIGH_OUTSTANDING` | finance | outstanding balance `> 50000` |
| `EXAM_PERFORMANCE_DROP` | academic | average percentage change `pct_change_lt -15` |
| `STUDENT_COUNT_CHANGE` | students | student count change `abs_pct_change_gt 10` |
| `ETL_REJECT_RATIO` | data_quality | rejected ratio `> 0.10` |

Supported comparisons are `<`, `<=`, `>`, `>=`, `pct_change_lt`, `pct_change_gt`, and `abs_pct_change_gt`. The threshold values above are placeholders that the project owner must confirm.

### Alert requirements

- Calculate metrics using approved, well-defined queries.
- Store measured values and thresholds at detection time (`measured_value`, `threshold_value`).
- Avoid repeatedly creating the same open alert. A partial unique index covers `(rule_id, entity_type, entity_key)` while `status = 'open'`; use an `INSERT ... ON CONFLICT` that targets it, and treat a conflict as "already open".
- Support acknowledge (`acknowledged_at`) and resolve (`resolved_at`) actions. Status values are `open`, `acknowledged`, `resolved`.
- Display severity, category, affected entity, detection time, and explanation (`message`).
- Avoid noisy alerts when insufficient historical data exists.

Thresholds are read from `alert_rules` (and `system_settings` where relevant) and edited through Settings. They are never hard-coded across frontend components. Changing a rule writes a `config_change` audit event.

---

## 11. Reporting and Exports

Build practical reports for:

1. Student lists and population summaries.
2. Admissions.
3. Attendance summaries.
4. Low-attendance students.
5. Examination results.
6. Academic performance summaries.
7. Fee invoices.
8. Fee collections.
9. Overdue fee balances.
10. ETL run summaries.
11. Data-quality summaries.

Use analytical views as the default source for reports where they provide the required fields.

Use source tables for operational workflows and warehouse facts/views for historical and analytical reporting.

### Report requirements

Every report should include:

- Report title.
- Generation date.
- Selected filters.
- Reporting period.
- Clear column headings.
- Units.
- Valid totals.
- Empty-state indication when no records exist.

Store report metadata in `management.report_runs` (`report_type`, `filters`, `format`, `file_path`, `generated_at`). The `format` column currently accepts only `csv` and `pdf`; see section 3.2 for XLSX.

Store generated files in a controlled application storage location. Do not store large report contents in database JSON fields. Write a `report_export` audit event for every export. Respect the `report_retention_days` setting when cleaning up old files.

---

## 12. Backend Architecture

Organize FastAPI code by business capability rather than placing everything in one large route file.

Suggested structure:

```text
backend/
  app/
    main.py
    cli.py                    # bootstrap commands, e.g. create-admin
    core/
      config.py
      database.py             # two engines: dwh_app and dwh_readonly
      security.py             # Argon2id hashing, session token handling
      logging.py
    api/
      routers/
        auth.py
        dashboard.py
        students.py
        admissions.py
        attendance.py
        academics.py
        finance.py
        imports.py
        etl.py
        data_quality.py
        alerts.py
        reports.py
        ask_data.py
        settings.py
    models/
    schemas/
    repositories/
    services/
      auth/
      audit/
      ingestion/
      validation/
      etl/
      warehouse/
      analytics/
      nlq/
      reporting/
      alerts/
    tests/
  alembic/
```

Adapt this structure to the existing repository. Do not restructure a working codebase without a clear reason.

### Backend rules

- Keep API routers thin.
- Put business rules and analytical calculations in services or well-defined SQL views.
- Use Pydantic request and response schemas.
- Do not return raw ORM objects without deliberate serialization.
- Use SQLAlchemy sessions with clear transaction boundaries.
- Add pagination and filtering to detail endpoints.
- Use consistent response structures and meaningful HTTP status codes.
- Avoid N+1 query patterns.
- Use aggregate SQL queries for dashboards instead of loading all records into Python.
- Keep long-running ETL jobs separate from normal request/response processing.
- Return a job/run identifier (`etl_job_runs.run_id`) so the frontend can retrieve progress and results.
- Do not block API workers while processing large imports.
- Use structured logs and actionable error messages.
- Do not leak internal stack traces to the desktop UI.
- Use the `dwh_app` connection for everything except Ask the Data query execution, which uses `dwh_readonly` only.
- Read operational settings (thresholds, timeouts, row limits, session timeout) from `management.system_settings`, not from hard-coded constants. Settings are JSON values.
- Treat `management.audit_log` as write-only from the application.

---

## 13. Frontend Architecture

Organize the React application around the DWBI navigation and workflows.

### Suggested navigation

1. Overview
2. Students
3. Admissions
4. Attendance
5. Academics
6. Finance
7. Data Imports
8. ETL Monitoring
9. Data Quality
10. Ask the Data
11. Alerts
12. Reports
13. Settings (including change password)

A sign-in screen is shown before the application. It has no registration link, no password-reset-by-email flow, and no MFA step.

Do not create navigation items for:

- Roles.
- Permissions.
- Staff management.
- Public registration.
- MFA setup.

### Frontend rules

- Use TypeScript.
- Use reusable components.
- Separate API calls from page components.
- Keep filter state predictable.
- Share filter components across relevant analytics pages.
- Use typed API response models.
- Build reusable KPI cards, chart panels, filter bars, data tables, date-range controls, empty states, and export actions.
- Avoid excessive animations and decorative widgets.
- Prioritize readable data presentation and clear workflows.
- Make desktop layouts work well at expected application window sizes.
- Use Tauri APIs when native desktop functionality is actually needed, such as file selection or saving exports.
- Never expose database credentials in frontend code or bundled environment variables.
- Handle expired sessions by returning the user to the sign-in screen without losing unsaved import review state where practical.

---

## 14. Testing and Correctness

DWBI correctness is more important than visual polish.

### 14.1 Database testing

- Verify the schema installs on a clean supported PostgreSQL database (the current script creates 48 tables and 11 views and loads 11,323 `dim_date` rows).
- Test primary and foreign keys.
- Test important check and unique constraints.
- Test date-dimension coverage (2015-01-01 to 2045-12-31).
- Test SCD Type 2 overlap prevention.
- Test current-row uniqueness.
- Test that a second `admin_account` row cannot be inserted and that the admin row cannot be deleted.
- Test that `audit_log` rows cannot be updated, deleted, or truncated.
- Test the exam-marks trigger (marks above maximum are rejected).
- Test generated columns (`attendance_rate`, `percentage`, `outstanding_balance`) and the `collected_le_due` and `attendance_sums_valid` checks.
- Test `dwh_readonly`: it can select from approved views, and it cannot read tables, other schemas, or write anything.

### 14.2 ETL testing

Test:

- Valid file import.
- Invalid row rejection.
- Rejection reasons.
- Duplicate file handling (same `(target_entity, file_sha256)`).
- Duplicate business-key handling.
- Re-running the same import without duplicate results.
- Partial failure and recovery.
- Source-to-warehouse reconciliation.
- Correct inserted, updated, rejected, and unchanged counts.
- Overpayment rejection before the warehouse load.
- SCD Type 2 close-and-insert in one transaction.

### 14.3 Analytics testing

- Compare dashboard aggregates with independently calculated SQL for a small known dataset.
- Test date filters.
- Test academic-year filters.
- Test department filters.
- Test class filters.
- Test zero denominators and null values.
- Test that joining facts does not inflate totals.
- Test historical student class changes.
- Test SCD Type 2 joins.
- Test fee payments against invoice collection calculations.
- Test that combined attendance and pass rates are recomputed from numerators and denominators, not averaged.

### 14.4 Ask the Data testing

Test:

- Valid analytical SELECT queries.
- Unapproved view rejection.
- Unapproved column rejection.
- DML and DDL rejection.
- Multiple-statement rejection.
- Catalogue and `dim_*`/table access rejection.
- Timeout behaviour.
- Row-limit behaviour.
- Ambiguous question handling.
- Query error handling without fabricated answers.
- That every attempt is written to `nlq_query_log`.

### 14.5 Authentication testing

Keep this proportionate:

- Successful and failed login.
- Lockout after the configured number of failures.
- Inactive account rejection.
- Session expiry and logout revocation.
- Protected endpoints return 401 without a valid session.
- Password change (and that the old password stops working).
- The bootstrap command seeds both roles without overwriting existing accounts; School Admin is denied data-quality endpoints.

### 14.6 Frontend testing

Test:

- Loading states.
- Empty states.
- Error states.
- Populated states.
- Filter application and reset.
- Pagination and sorting.
- Import preview.
- Validation review.
- Import approval.
- Export flow.
- Sign-in, expired-session redirect, and change-password flow.

Use small, realistic test fixtures. Do not require hundreds of thousands of synthetic records to prove the core system works.

---

## 15. Development Workflow for the Agent

At the start of every task:

1. Inspect the existing repository.
2. Read `AGENTS.md`.
3. Read `Schema.sql`.
4. Check relevant existing code, tests, and migrations.
5. Identify the DWBI capability being implemented.
6. Understand its complete data flow.
7. Break the task into small, testable steps.

### While implementing

1. Trace features end-to-end:

   `UI → API → Service → Database/View → Response → UI`

2. Reuse existing components and services where appropriate.
3. Keep source, staging, warehouse, and management responsibilities separate.
4. Add or update tests for business logic and analytical calculations.
5. Handle empty datasets and incomplete historical data explicitly.
6. Keep documentation and configuration examples synchronized.
7. Do not add dependencies without a clear reason.
8. Avoid unrelated refactoring.
9. Do not implement unnecessary infrastructure just because it is technically possible.

### Before finishing

1. Run relevant backend tests.
2. Run frontend checks.
3. Run formatting and linting if configured.
4. Run type checks if configured.
5. Verify database queries against the actual schema.
6. Summarize files changed and functionality delivered.
7. Report tests run and their results honestly.
8. List unresolved assumptions and known limitations.
9. Mention any required manual setup (for example database role passwords and configured administrator seed credentials).

If a schema change is needed, explain why and wait for approval before changing `Schema.sql`.

---

## 16. Scope Discipline and Non-Goals

Do not spend time building these unless explicitly requested:

- Complex permission management.
- Multi-factor authentication.
- Multi-tenant architecture.
- Public user registration.
- Microservices.
- Kubernetes.
- Distributed infrastructure.
- Complex event-streaming platforms.
- Real-time analytics when daily or manual ETL is sufficient.
- Custom charting engines.
- Elaborate workflow engines.
- AI agents for tasks deterministic Python or SQL can perform more reliably.
- OCR for handwritten registers, predictive student models, online payment gateways, and parent or student mobile apps.

Do not over-engineer for the initial dataset size.

Keep the code modular enough to support additional academic years, classes, and records later.

---

## 17. Important Business Assumptions

When a business rule is not defined by `Schema.sql` or project documentation, identify it as an assumption and ask the project owner when it affects correctness.

Examples:

- The school's grading scale and grade-point policy. The seeded `source.grade_scales` (A+ 90, A 80, B 70, C 60, D 50, F 0, with placeholder grade points) is a placeholder.
- Whether late attendance counts as present. The schema currently treats late as attended.
- How admission conversion is defined (see section 7 for the suggested default).
- Whether fee overpayments are allowed. The warehouse currently rejects them.
- How cancelled invoices are treated in financial KPIs.
- Which student attributes trigger a new SCD Type 2 version. Current tracked attributes: status, class, department.
- How academic years and terms map to dates.
- Whether a student can have multiple class records in an academic year. The schema allows one `student_academic_records` row per student per academic year.
- Whether attendance is recorded daily or for multiple sessions per day. The schema supports both (`session_no`, default 1).
- What a "department" represents in this school (for example a wing, stream, or section group) and whether every class must belong to one.
- Alert thresholds, the attendance threshold (75%), session timeout, login lockout limit, Ask the Data row limit and timeout, and report retention period.
- The currency used for fee amounts and how it is displayed.

---

## 18. Definition of Success

The project is successful when the administrator can:

1. Import school data from supported files or sources.
2. Preview, map, validate, approve, and load records.
3. Investigate rejected records and ETL errors.
4. Track ETL runs and reconciliation results.
5. Maintain a consistent dimensional warehouse.
6. View accurate dashboards for students, admissions, attendance, academics, and finance.
7. Filter, drill down, and export meaningful reports.
8. Ask natural-language questions and receive validated answers from approved analytical views.
9. Receive useful alerts for important academic, attendance, financial, and data-quality conditions.
10. Understand where every important KPI comes from and how it is calculated.

---

## Final Guiding Principle

**Build a dependable school analytics product, not a complicated security platform.**

Prioritize:

1. Trustworthy data.
2. Correct ETL.
3. Consistent dimensional modelling.
4. Accurate analytical metrics.
5. Useful dashboards.
6. Meaningful reports.
7. Reliable Ask the Data functionality.
8. Simple, maintainable architecture.

Every development decision should contribute to the quality, accuracy, usability, or maintainability of the School Data Warehouse and Business Intelligence System.

---

## 19. Implementation Status & Progress Tracker

### Milestone 1: Backend Foundation, Data Cleaning & ETL Pipeline (Completed)

| Component | Status | Details |
|---|---|---|
| **Admin Authentication & CLI** | Completed | Single admin singleton enforced by schema and `python -m app.cli create-admin`; Argon2id hashing; session management via `management.admin_sessions`; append-only `management.audit_log`. |
| **Data Ingestion (CSV / XLSX)** | Completed | `app.etl.extractor`: reads CSV with automatic encoding/delimiter detection and XLSX (`openpyxl`), SHA-256 idempotency check on `(target_entity, file_sha256)`. |
| **Data Cleaning & Normalization** | Completed | `app.etl.cleaner`: multi-format date parser, currency & numeric coercion, status/gender lowercasing, header alias dictionary (`HEADER_ALIASES`), canonical JSON row hash. |
| **Data Quality Validation** | Completed | `app.etl.validator`: 15 entity schemas with rule codes (`MISSING_REQUIRED_FIELD`, `INVALID_FORMAT`, `INVALID_DATE`, `DATE_SEQUENCE_ERROR`, `DUP_NATURAL_KEY_IN_BATCH`, `OUT_OF_RANGE`, `MARKS_OUT_OF_RANGE`, `OVERPAYMENT_VIOLATION`, `UNKNOWN_REFERENCE`). |
| **Staging & Error Auditing** | Completed | `app.etl.staging_manager`: stages incoming rows in `staging.raw_records` with deterministic `row_hash`, logs rejections into `staging.rejected_records` with human-readable reasons and original payloads. |
| **Idempotent Source Loader** | Completed | `app.etl.loader`: natural-key upserts into `source` tables respecting dependency order, tracking inserted, updated, and unchanged counts. |
| **Warehouse Dimensional Sync** | Completed | `app.etl.transformer`: SCD Type 2 dimension management for `dim_students` (tracking status, class, department with effective date ranges and current flag), dimension syncs, fact table loaders with surrogate keys. |
| **Reconciliation & Run Reporting** | Completed | `app.etl.reconciler`: compares expected vs loaded counts in `management.etl_reconciliation`, updates parent `management.etl_job_runs`. |
| **REST APIs** | Completed | `app.api.v1.auth`, `app.api.v1.etl`, and `app.api.v1.dashboard` endpoints with full test coverage (7/7 unit & integration tests passing). |

---

### Milestone 2: Desktop Frontend, Visual Dashboards & ETL User Experience (Completed)

| Component | Status | Details |
|---|---|---|
| **Frontend Dependencies & Setup** | Completed | React 19 + TypeScript + Vite + Tauri 2; added `recharts` for visual analytics and `lucide-react` for enterprise UI iconography. |
| **API Client & Auth Session** | Completed | `frontend/src/api/client.ts`: centralized REST client with token management, error handling, and session persistence; `LoginModal.tsx` for admin authentication. |
| **Interactive ETL Wizard** | Completed | `ETLPipelineView.tsx`: complete visual workflow covering entity selection (15 entities in dependency order), file upload, header mapping, validation reviews with rule codes, one-click load/transformation, and reconciliation status. |
| **Executive DWBI Dashboard** | Completed | `ExecutiveOverviewView.tsx`: KPI cards for students, overall attendance, exam pass rates, fee collections, and data quality health with Recharts visualizations. |
| **Domain Analytics Views** | Completed | `AnalyticsViews.tsx`: individual analytical interfaces for Student Demographics, Attendance & At-Risk threshold monitoring (< 75%), Exam Performance summary, Fee Collections & Overdue invoices, and Data Quality rule audits. |
| **Production Build** | Completed | TypeScript and Vite production build verified (`npm run build`) with zero errors. |

---

### Milestone 3: Reporting, Ask the Data & Alerts (Next Priority)

- [ ] PDF & CSV report generation via ReportLab / backend endpoints (`management.report_runs`).
- [ ] Natural Language Analytics (*Ask the Data*) powered by SQLGlot query validation on approved analytical views (`warehouse.vw_*`) and `dwh_readonly` connection.
- [ ] Exception monitoring and automated alert rules (`management.alert_rules` and `management.alerts`).
- [ ] Scheduled / Nightly ETL jobs via APScheduler for external database connections.
