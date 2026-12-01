export interface EntityField {
  required: boolean;
  type: string;
  default?: any;
  options?: string[];
  min?: number;
  max?: number;
}

export interface EntityInfo {
  name: string;
  natural_keys: string[];
  fields: Record<string, EntityField>;
}

export interface EntitiesResponse {
  dependency_order: string[];
  entities: EntityInfo[];
}

export type AdminRole = "data_admin" | "school_admin";

export interface Administrator {
  admin_id: number;
  username: string;
  email: string;
  role: AdminRole;
}

export interface UploadResponse {
  is_duplicate: boolean;
  message?: string;
  import_file_id: number;
  target_entity: string;
  original_filename: string;
  file_sha256: string;
  size_bytes: number;
  status: string;
  headers?: string[];
  suggested_mapping?: Record<string, string>;
  preview_sample?: Record<string, any>[];
  rows_total?: number;
  rows_valid?: number;
  rows_rejected?: number;
}

export interface RejectionError {
  row_number: number;
  rule_code: string;
  reason: string;
  payload: Record<string, any>;
}

export interface ValidationSummaryResponse {
  run_id: number;
  import_file_id: number;
  target_entity: string;
  valid_records: number;
  total_records?: number;
  rejected_records?: number;
  duplicate_records?: number;
  rejection_rate?: number;
  rule_breakdown?: Record<string, number>;
  column_mapping: Record<string, string>;
  sample_rejections?: RejectionError[];
  sample_valid?: Record<string, any>[];
}

export interface ApproveResponse {
  success: boolean;
  message: string;
  import_file_id: number;
  run_id: number;
  target_entity: string;
  metrics: {
    records_inserted: number;
    records_updated: number;
    records_unchanged: number;
    records_rejected?: number;
    expected_count?: number;
    loaded_count?: number;
    is_reconciled?: boolean;
  };
}

export interface ExecutiveOverview {
  students: {
    total_students: number;
    active_students: number;
    inactive_students: number;
    graduated_students: number;
    withdrawn_students: number;
  };
  attendance: {
    scheduled: number;
    present: number;
    late: number;
    absent: number;
    overall_attendance_rate: number;
  };
  academics: {
    results_count: number;
    avg_score: number;
    pass_count: number;
    fail_count: number;
    absent_count: number;
    overall_pass_rate: number;
  };
  finance: {
    total_invoiced: number;
    total_collected: number;
    total_outstanding: number;
    overdue_invoices_count: number;
    monthly_fee_collections: {
      month: string;
      amount_collected: number;
    }[];
  };
  data_quality?: {
    total_staged: number;
    total_loaded: number;
    total_duplicates: number;
    total_rejected: number;
    unresolved_errors: number;
    failed_etl_runs: number;
  };
}

export interface DashboardFilters {
  academic_year?: string;
  department?: string;
  class_name?: string;
  term?: string;
  subject?: string;
  status?: string;
  payment_method?: string;
  date_from?: string;
  date_to?: string;
}

export interface DashboardFilterField {
  label: string;
  placeholder?: string;
  type?: string;
  options?: string[];
  entityKey?: string;
  allowedEntities?: string[];
}

export interface AppliedFilter {
  key: string;
  label: string;
  value: string;
  clear: () => void;
}

