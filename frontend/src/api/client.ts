import {
  EntitiesResponse,
  UploadResponse,
  ValidationSummaryResponse,
  ApproveResponse,
  ExecutiveOverview,
  DashboardFilters,
} from "../types";

const API_BASE_URL = "http://localhost:8765/api/v1";

class ApiClient {
  private token: string | null = null;

  constructor() {
    this.token = localStorage.getItem("dwbi_session_token");
  }

  setToken(token: string | null) {
    this.token = token;
    if (token) {
      localStorage.setItem("dwbi_session_token", token);
    } else {
      localStorage.removeItem("dwbi_session_token");
    }
  }

  getToken(): string | null {
    return this.token;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>),
    };

    if (this.token) {
      headers["Authorization"] = `Bearer ${this.token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (response.status === 401) {
      this.setToken(null);
      throw new Error("Unauthorized: Session expired or invalid");
    }

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.detail || `Request failed with status ${response.status}`);
    }

    return response.json();
  }

  // --- Auth ---
  async login(username_or_email: string, password: string) {
    const res = await this.request<{
      access_token: string;
      token_type: string;
      admin: { admin_id: number; username: string; email: string };
    }>("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username_or_email, password }),
    });
    this.setToken(res.access_token);
    return res;
  }

  async logout() {
    try {
      await this.request("/auth/logout", { method: "POST" });
    } finally {
      this.setToken(null);
    }
  }

  async getMe() {
    return this.request<{ admin_id: number; username: string; email: string }>("/auth/me");
  }

  // --- ETL ---
  async getEntities(): Promise<EntitiesResponse> {
    return this.request<EntitiesResponse>("/etl/entities");
  }

  async uploadFile(targetEntity: string, file: File): Promise<UploadResponse> {
    const formData = new FormData();
    formData.append("target_entity", targetEntity);
    formData.append("file", file);

    return this.request<UploadResponse>("/etl/upload", {
      method: "POST",
      body: formData,
    });
  }

  async validateImport(importFileId: number, columnMapping?: Record<string, string>): Promise<ValidationSummaryResponse> {
    return this.request<ValidationSummaryResponse>("/etl/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ import_file_id: importFileId, column_mapping: columnMapping }),
    });
  }

  async approveImport(importFileId: number, runId: number): Promise<ApproveResponse> {
    return this.request<ApproveResponse>("/etl/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ import_file_id: importFileId, run_id: runId }),
    });
  }

  async getImportHistory(limit = 20) {
    return this.request<any[]>(`/etl/history?limit=${limit}`);
  }

  async getETLRuns(limit = 20) {
    return this.request<any[]>(`/etl/runs?limit=${limit}`);
  }

  async getRunRejections(runId: number) {
    return this.request<any[]>(`/etl/runs/${runId}/rejections`);
  }

  async resolveRejection(rejectedId: number) {
    return this.request(`/etl/rejections/${rejectedId}/resolve`, { method: "POST" });
  }

  async repairRejection(rejectedId: number, payload: Record<string, unknown>, apply = false) {
    return this.request<{
      success: boolean;
      valid: boolean;
      applied: boolean;
      rejected_id: number;
      target_entity: string;
      normalized_payload?: Record<string, unknown>;
      errors?: Array<{ rule_code: string; reason: string }>;
      message?: string;
      run_id?: number;
    }>(`/etl/rejections/${rejectedId}/repair`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload, apply }),
    });
  }

  async getReconciliation(limit = 20) {
    return this.request<any[]>(`/etl/reconciliation?limit=${limit}`);
  }

  // --- Dashboards & Analytics ---
  private query(filters: DashboardFilters = {}) {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    const query = params.toString();
    return query ? `?${query}` : "";
  }

  async getOverview(filters: DashboardFilters = {}): Promise<ExecutiveOverview> {
    return this.request<ExecutiveOverview>(`/dashboard/overview${this.query(filters)}`);
  }

  async getStudentsAnalytics(filters: DashboardFilters = {}) {
    return this.request<any[]>(`/dashboard/students${this.query(filters)}`);
  }

  async getAttendanceAnalytics(filters: DashboardFilters = {}, riskThreshold?: number) {
    const query = this.query(filters);
    const thresholdQuery = riskThreshold == null
      ? ""
      : `${query ? "&" : "?"}risk_threshold=${encodeURIComponent(riskThreshold)}`;
    return this.request<{ monthly_trends: any[]; at_risk_students: any[] }>(`/dashboard/attendance${query}${thresholdQuery}`)
      .then((data) => {
        if (Array.isArray(data)) {
          return { monthly_trends: data, at_risk_students: [] };
        }
        return {
          monthly_trends: Array.isArray(data?.monthly_trends) ? data.monthly_trends : [],
          at_risk_students: Array.isArray(data?.at_risk_students) ? data.at_risk_students : [],
        };
      });
  }

  async getAcademicsAnalytics(filters: DashboardFilters = {}) {
    return this.request<any[]>(`/dashboard/academics${this.query(filters)}`);
  }

  async getFinanceAnalytics(filters: DashboardFilters = {}) {
    return this.request<{ summary: any[]; monthly_collections: any[] }>(`/dashboard/finance${this.query(filters)}`);
  }

  async getDataQualityReport(filters: DashboardFilters = {}) {
    return this.request<{ rule_breakdown: any[]; unresolved_rejections: any[] }>(`/dashboard/data-quality${this.query(filters)}`)
      .then((data) => ({
        rule_breakdown: Array.isArray(data?.rule_breakdown) ? data.rule_breakdown : [],
        unresolved_rejections: Array.isArray(data?.unresolved_rejections) ? data.unresolved_rejections : [],
      }));
  }

  async getSubjects(filters?: Record<string, any>) {
    const q = filters
      ? `?${Array.from(new URLSearchParams(
        Object.entries(filters).filter(([, v]) => v != null && v !== "") as [string, string][],
      ).entries()).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`
      : "";
    return this.request<{ subjects: string[] }>(`/dashboard/subjects${q}`);
  }

  // --- Reports ---
  async generateReport(report_type: string, format: string, filters?: Record<string, any>) {
    return this.request<{ report_run_id: number; filename: string; row_count: number; generated_at: string }>("/reports/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ report_type, format, filters }),
    });
  }

  async getReportHistory(limit = 50) {
    return this.request<any[]>(`/reports/history?limit=${limit}`);
  }

  getReportDownloadUrl(reportRunId: number): string {
    return `${API_BASE_URL}/reports/download/${reportRunId}`;
  }

  // --- Alerts ---
  async getAlerts(status?: string, limit = 50) {
    const q = status ? `?status=${encodeURIComponent(status)}&limit=${limit}` : `?limit=${limit}`;
    return this.request<any[]>(`/alerts${q}`);
  }

  async evaluateAlerts() {
    return this.request<{ rules_evaluated: number; new_alerts_count: number; alerts: any[] }>("/alerts/evaluate", {
      method: "POST",
    });
  }

  async acknowledgeAlert(alertId: number) {
    return this.request(`/alerts/${alertId}/acknowledge`, { method: "POST" });
  }

  async resolveAlert(alertId: number) {
    return this.request(`/alerts/${alertId}/resolve`, { method: "POST" });
  }

  async getAlertRules() {
    return this.request<any[]>("/alerts/rules");
  }

  async updateRuleThreshold(ruleId: number, threshold: number) {
    return this.request(`/alerts/rules/${ruleId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ threshold }),
    });
  }

  // --- Ask the Data (NLQ) ---
  async queryNLQ(question: string) {
    return this.request<{
      success: boolean;
      question: string;
      explanation?: string;
      generated_sql?: string;
      columns?: string[];
      rows?: any[];
      row_count?: number;
      duration_ms?: number;
      error?: string;
    }>("/ask-data/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
  }

  async getNLQCatalog() {
    return this.request<any[]>("/ask-data/catalog");
  }

  async getNLQHistory() {
    return this.request<any[]>("/ask-data/history");
  }
}

export const api = new ApiClient();
