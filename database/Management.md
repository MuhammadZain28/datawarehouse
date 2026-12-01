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
```