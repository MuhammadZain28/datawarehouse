import React, { useState, useEffect } from "react";
import {
  Upload,
  CheckCircle,
  AlertTriangle,
  FileSpreadsheet,
  Database,
  RefreshCw,
  Check,
  ShieldCheck,
} from "lucide-react";
import { api } from "../../api/client";
import { EntityInfo, UploadResponse, ValidationSummaryResponse, ApproveResponse } from "../../types";
import { SectionFilterBar, InlineSelect, InlineSearch } from "../Filters";
import { Pagination } from "../common/Pagination";

export const ETLPipelineView: React.FC = () => {
  const [entities, setEntities] = useState<EntityInfo[]>([]);
  const [selectedEntity, setSelectedEntity] = useState<string>("departments");
  const [file, setFile] = useState<File | null>(null);
  
  // Pipeline State
  const [stage, setStage] = useState<"select" | "preview" | "validated" | "loaded">("select");
  const [uploadResult, setUploadResult] = useState<UploadResponse | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [validationResult, setValidationResult] = useState<ValidationSummaryResponse | null>(null);
  const [approveResult, setApproveResult] = useState<ApproveResponse | null>(null);
  
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // History & Reconciliation tab
  const [activeSubTab, setActiveSubTab] = useState<"wizard" | "history" | "reconciliation">("wizard");
  const [history, setHistory] = useState<any[]>([]);
  const [reconciliations, setReconciliations] = useState<any[]>([]);

  // History tab filtering & pagination
  const [historyEntity, setHistoryEntity] = useState<string>("");
  const [historyStatus, setHistoryStatus] = useState<string>("");
  const [historySearch, setHistorySearch] = useState<string>("");
  const [historyPage, setHistoryPage] = useState<number>(1);

  // Reconciliation tab filtering & pagination
  const [reconcileEntity, setReconcileEntity] = useState<string>("");
  const [reconcileMatch, setReconcileMatch] = useState<string>("");
  const [reconcileSearch, setReconcileSearch] = useState<string>("");
  const [reconcilePage, setReconcilePage] = useState<number>(1);

  const PAGE_SIZE = 20;

  useEffect(() => {
    setHistoryPage(1);
  }, [historyEntity, historyStatus, historySearch]);

  useEffect(() => {
    setReconcilePage(1);
  }, [reconcileEntity, reconcileMatch, reconcileSearch]);

  useEffect(() => {
    loadEntities();
    loadHistory();
    loadReconciliations();
  }, []);

  const loadEntities = async () => {
    try {
      const res = await api.getEntities();
      setEntities(res.entities);
      if (res.entities.length > 0) {
        setSelectedEntity(res.entities[0].name);
      }
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const loadHistory = async () => {
    try {
      const res = await api.getImportHistory(20);
      setHistory(res);
    } catch (err: any) {
      console.error(err);
    }
  };

  const loadReconciliations = async () => {
    try {
      const res = await api.getReconciliation(20);
      setReconciliations(res);
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.uploadFile(selectedEntity, file);
      setUploadResult(res);
      setMapping(res.suggested_mapping || {});
      setStage("preview");
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleValidate = async () => {
    if (!uploadResult) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.validateImport(uploadResult.import_file_id, mapping);
      setValidationResult(res);
      setStage("validated");
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleApproveAndLoad = async () => {
    if (!uploadResult || !validationResult) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.approveImport(uploadResult.import_file_id, validationResult.run_id);
      setApproveResult(res);
      setStage("loaded");
      loadHistory();
      loadReconciliations();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const resetWizard = () => {
    setFile(null);
    setUploadResult(null);
    setValidationResult(null);
    setApproveResult(null);
    setStage("select");
    setErrorMsg(null);
  };

  const currentEntityDef = entities.find((e) => e.name === selectedEntity);

  return (
    <div className="flex flex-col gap-6">
      {/* Sub Tabs */}
      <div className="flex gap-3 border-b border-border-color pb-3">
        <button
          className={`btn ${activeSubTab === "wizard" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setActiveSubTab("wizard")}
        >
          <Upload size={16} /> Import & Cleaning Wizard
        </button>
        <button
          className={`btn ${activeSubTab === "history" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setActiveSubTab("history")}
        >
          <Database size={16} /> Import Files History
        </button>
        <button
          className={`btn ${activeSubTab === "reconciliation" ? "btn-primary" : "btn-secondary"}`}
          onClick={() => setActiveSubTab("reconciliation")}
        >
          <ShieldCheck size={16} /> ETL Reconciliation Logs
        </button>
      </div>

      {errorMsg && (
        <div className="px-4 py-4.5 bg-danger-bg text-danger rounded-sm flex items-center gap-2.5">
          <AlertTriangle size={18} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* WIZARD TAB */}
      {activeSubTab === "wizard" && (
        <div className="card">
          {/* Wizard Step Indicator */}
          <div className="flex justify-between mb-8 relative">
            {[
              { id: "select", label: "1. Select & Upload" },
              { id: "preview", label: "2. Preview & Map" },
              { id: "validated", label: "3. Review & Validate" },
              { id: "loaded", label: "4. Load & Reconcile" },
            ].map((s, idx) => (
              <div key={s.id} className={`flex items-center gap-2 font-semibold ${stage === s.id ? "text-primary" : "text-text-muted"}`}>
                <span
                  className={`w-[28px] h-[28px] rounded-full flex items-center justify-center text-xs ${stage === s.id ? "bg-primary text-white" : "bg-bg-muted text-text-muted"}`}
                >
                  {idx + 1}
                </span>
                <span>{s.label}</span>
              </div>
            ))}
          </div>

          {/* STAGE 1: SELECT ENTITY & FILE */}
          {stage === "select" && (
            <div className="flex flex-col gap-6">
              <div>
                <label className="block font-semibold mb-2">Target Entity (in Dependency Order)</label>
                <select
                  value={selectedEntity}
                  onChange={(e) => setSelectedEntity(e.target.value)}
                  className="w-full max-w-[400px] px-3 py-2 rounded-sm border border-border-color bg-white text-sm"
                >
                  {entities.map((ent, idx) => (
                    <option key={ent.name} value={ent.name}>
                      {idx + 1}. {ent.name} (Keys: {ent.natural_keys.join(", ")})
                    </option>
                  ))}
                </select>
              </div>

              {currentEntityDef && (
                <div className="p-4 bg-bg-muted rounded-sm">
                  <div className="font-semibold mb-2 text-sm uppercase text-text-muted">Expected Schema Fields</div>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(currentEntityDef.fields).map(([fname, fspec]) => (
                      <span key={fname} className={`badge ${fspec.required ? "badge-warning" : "badge-info"}`}>
                        {fname} ({fspec.type}) {fspec.required && "*"}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-2 border-dashed border-border-color p-9 text-center rounded-md bg-[var(--color-bg-muted)]">
                <FileSpreadsheet size={40} className="mx-auto mb-3 text-primary" />
                <div className="font-semibold text-base mb-1.5">Select CSV or Excel (.xlsx) file</div>
                <div className="text-text-muted text-sm mb-4">Paper register transcriptions, attendance logs, student files, exams or invoices</div>
                <input type="file" accept=".csv, .xlsx, .xls" onChange={handleFileChange} />
              </div>

              {file && (
                <div className="flex justify-end">
                  <button className="btn btn-primary" onClick={handleUpload} disabled={loading}>
                    {loading ? <RefreshCw className="animate-spin" size={16} /> : <Upload size={16} />}
                    Upload & Inspect File
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STAGE 2: PREVIEW & MAP */}
          {stage === "preview" && uploadResult && (
            <div className="flex flex-col gap-6">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="font-bold">Inspect Headers & Field Mapping</h3>
                  <p className="text-text-muted text-sm">
                    File: <strong>{uploadResult.original_filename}</strong> ({uploadResult.size_bytes} bytes) | SHA-256: <code>{uploadResult.file_sha256.slice(0, 16)}...</code>
                  </p>
                </div>
                <button className="btn btn-secondary" onClick={resetWizard}>Cancel</button>
              </div>

              {uploadResult.is_duplicate && (
                <div className="p-3 bg-warning-bg text-warning rounded-sm">
                  Notice: This file was previously processed. Re-processing will verify idempotency.
                </div>
              )}

              <div>
                <h4 className="font-semibold mb-3">Detected Column Header Mapping</h4>
                <div className="table-container">
                  <table className="dwbi-table">
                    <thead>
                      <tr>
                        <th>Source Header in File</th>
                        <th>Mapped Target Field</th>
                        <th>Target Required?</th>
                      </tr>
                    </thead>
                    <tbody>
                      {uploadResult.headers?.map((hdr) => {
                        const targetField = mapping[hdr] || "";
                        const isReq = currentEntityDef?.fields[targetField]?.required;
                        return (
                          <tr key={hdr}>
                            <td><strong>{hdr}</strong></td>
                            <td>
                              <select
                                value={targetField}
                                onChange={(e) => setMapping({ ...mapping, [hdr]: e.target.value })}
                                className="px-2 py-2 rounded-sm border border-border-color bg-white"
                              >
                                <option value="">-- Ignore Column --</option>
                                {currentEntityDef &&
                                  Object.keys(currentEntityDef.fields).map((f) => (
                                    <option key={f} value={f}>
                                      {f} ({currentEntityDef.fields[f].type})
                                    </option>
                                  ))}
                              </select>
                            </td>
                            <td>{isReq ? <span className="badge badge-warning">Required</span> : <span className="badge badge-info">Optional</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {uploadResult.preview_sample && uploadResult.preview_sample.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-3">Raw Data Sample (First 5 Rows)</h4>
                  <div className="table-container">
                    <table className="dwbi-table">
                      <thead>
                        <tr>
                          {uploadResult.headers?.map((h) => <th key={h}>{h}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {uploadResult.preview_sample.map((row, i) => (
                          <tr key={i}>
                            {uploadResult.headers?.map((h) => <td key={h}>{String(row[h] ?? "")}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3">
                <button className="btn btn-primary" onClick={handleValidate} disabled={loading}>
                  {loading ? <RefreshCw className="animate-spin" size={16} /> : <CheckCircle size={16} />}
                  Validate Records & Business Rules
                </button>
              </div>
            </div>
          )}

          {/* STAGE 3: VALIDATION RESULTS & REVIEW */}
          {stage === "validated" && validationResult && (
            <div className="flex flex-col gap-6">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="font-bold">Data Quality & Validation Review</h3>
                  <p className="text-text-muted text-sm">
                    Run #{validationResult.run_id} for entity: <strong>{validationResult.target_entity}</strong>
                  </p>
                </div>
                <button className="btn btn-secondary" onClick={resetWizard}>Reset</button>
              </div>

              <div className="kpi-grid">
                <div className="kpi-card">
                  <div className="kpi-info">
                    <span className="kpi-label">Total Records</span>
                    <span className="kpi-val">{validationResult.total_records}</span>
                  </div>
                  <div className="kpi-icon bg-info-bg text-info">
                    <Database size={24} />
                  </div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-info">
                    <span className="kpi-label">Valid Records</span>
                    <span className="kpi-val text-success">{validationResult.valid_records}</span>
                  </div>
                  <div className="kpi-icon bg-success-bg text-success">
                    <CheckCircle size={24} />
                  </div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-info">
                    <span className="kpi-label">Rejected Records</span>
                    <span className={`kpi-val ${(validationResult.rejected_records ?? 0) > 0 ? "text-danger" : "text-text-muted"}`}>
                      {validationResult.rejected_records}
                    </span>
                  </div>
                  <div className="kpi-icon bg-danger-bg text-danger">
                    <AlertTriangle size={24} />
                  </div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-info">
                    <span className="kpi-label">Rejection Rate</span>
                    <span className="kpi-val">{((validationResult.rejection_rate ?? 0) * 100).toFixed(1)}%</span>
                  </div>
                  <div className="kpi-icon bg-bg-muted text-text-muted">
                    <ShieldCheck size={24} />
                  </div>
                </div>
              </div>

              {/* Rule Breakdown */}
              {Object.keys(validationResult.rule_breakdown ?? {}).length > 0 && (
                <div className="p-4 bg-bg-muted rounded-sm">
                  <h4 className="font-semibold mb-2">Validation Rule Violations</h4>
                  <div className="flex gap-2.5 flex-wrap">
                    {Object.entries(validationResult.rule_breakdown ?? {}).map(([code, count]) => (
                      <span key={code} className="badge badge-danger">
                        {code}: {count} rows
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Sample Rejections Table */}
              {(validationResult.sample_rejections ?? []).length > 0 && (
                <div>
                  <h4 className="font-semibold mb-3 text-danger">Rejected Records Sample</h4>
                  <div className="table-container">
                    <table className="dwbi-table">
                      <thead>
                        <tr>
                          <th>Row #</th>
                          <th>Rule Code</th>
                          <th>Rejection Reason</th>
                          <th>Row Payload</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(validationResult.sample_rejections ?? []).map((rej, idx) => (
                          <tr key={idx}>
                            <td>{rej.row_number}</td>
                            <td><span className="badge badge-danger">{rej.rule_code}</span></td>
                            <td>{rej.reason}</td>
                            <td><code>{JSON.stringify(rej.payload)}</code></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-3">
                <button
                  className="btn btn-success"
                  onClick={handleApproveAndLoad}
                  disabled={loading || validationResult.valid_records === 0}
                >
                  {loading ? <RefreshCw className="animate-spin" size={16} /> : <Check size={16} />}
                  Approve & Load {validationResult.valid_records} Valid Records
                </button>
              </div>
            </div>
          )}

          {/* STAGE 4: LOADED & RECONCILED */}
          {stage === "loaded" && approveResult && (
            <div className="text-center py-8">
              <div className="w-16 h-16 rounded-full bg-success-bg text-success flex items-center justify-center mx-auto mb-4">
                <CheckCircle size={36} />
              </div>
              <h2 className="font-bold mb-2">ETL Run & Transformation Succeeded!</h2>
              <p className="text-text-muted mb-6">{approveResult.message}</p>

              <div className="max-w-[550px] mx-auto text-left bg-bg-muted p-3 rounded-md mb-6">
                <div className="flex justify-between mb-2">
                  <span>Inserted Records:</span>
                  <strong>{approveResult.metrics.records_inserted}</strong>
                </div>
                <div className="flex justify-between mb-2">
                  <span>Updated Records:</span>
                  <strong>{approveResult.metrics.records_updated}</strong>
                </div>
                <div className="flex justify-between mb-2">
                  <span>Unchanged Records:</span>
                  <strong>{approveResult.metrics.records_unchanged}</strong>
                </div>
                <div className="flex justify-between mb-2">
                  <span>Rejected Records:</span>
                  <strong className="text-danger">{approveResult.metrics.records_rejected}</strong>
                </div>
                <hr className="my-3 border-border-color" />
                <div className="flex justify-between font-bold">
                  <span>Source-to-Warehouse Reconciliation:</span>
                  <span className={`badge ${approveResult.metrics.is_reconciled ? "badge-success" : "badge-danger"}`}>
                    {approveResult.metrics.is_reconciled ? "MATCH (100% RECONCILED)" : "MISMATCH"}
                  </span>
                </div>
              </div>

              <button className="btn btn-primary" onClick={resetWizard}>Import Another File</button>
            </div>
          )}
        </div>
      )}

      {/* HISTORY TAB */}
      {activeSubTab === "history" && (() => {
        const availableEntities = Array.from(new Set(history.map((h) => h.target_entity).filter(Boolean))).sort();
        const filteredHistory = history.filter((row) => {
          if (historyEntity && row.target_entity !== historyEntity) return false;
          if (historyStatus && row.status !== historyStatus) return false;
          if (historySearch.trim()) {
            const q = historySearch.toLowerCase().trim();
            const matchFile = row.original_filename?.toLowerCase().includes(q);
            const matchEntity = row.target_entity?.toLowerCase().includes(q);
            if (!matchFile && !matchEntity) return false;
          }
          return true;
        });
        const paginatedHistory = filteredHistory.slice((historyPage - 1) * PAGE_SIZE, historyPage * PAGE_SIZE);

        return (
          <div className="card p-3">
            <h3 className="font-bold mb-2">Import Files History</h3>
            <SectionFilterBar
              title="Filter History"
              scopeLabel="TABLE FILTER"
              onReset={() => {
                setHistoryEntity("");
                setHistoryStatus("");
                setHistorySearch("");
              }}
            >
              {availableEntities.length > 0 && (
                <InlineSelect
                  label="Entity"
                  value={historyEntity}
                  options={availableEntities.map((e) => ({ label: e, value: e }))}
                  onChange={setHistoryEntity}
                  placeholder="All Entities"
                />
              )}
              <InlineSelect
                label="Status"
                value={historyStatus}
                options={[
                  { label: "Loaded", value: "loaded" },
                  { label: "Failed", value: "failed" },
                  { label: "Validated", value: "validated" },
                  { label: "Rejected", value: "rejected" },
                  { label: "Uploaded", value: "uploaded" },
                ]}
                onChange={setHistoryStatus}
                placeholder="All Statuses"
              />
              <InlineSearch
                value={historySearch}
                onChange={setHistorySearch}
                placeholder="Search filename or entity..."
              />
            </SectionFilterBar>

            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Target Entity</th>
                    <th>Filename</th>
                    <th>Size</th>
                    <th>Status</th>
                    <th>Total / Valid / Rejected</th>
                    <th>Uploaded At</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-text-muted">
                        No import history matches the selected filters.
                      </td>
                    </tr>
                  ) : paginatedHistory.map((row) => (
                    <tr key={row.import_file_id}>
                      <td>#{row.import_file_id}</td>
                      <td><strong>{row.target_entity}</strong></td>
                      <td>{row.original_filename}</td>
                      <td>{(row.size_bytes / 1024).toFixed(1)} KB</td>
                      <td>
                        <span className={`badge ${row.status === "loaded" ? "badge-success" : row.status === "failed" ? "badge-danger" : "badge-info"}`}>
                          {row.status}
                        </span>
                      </td>
                      <td>{row.rows_total ?? "-"} / {row.rows_valid ?? "-"} / {row.rows_rejected ?? "-"}</td>
                      <td>{new Date(row.uploaded_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={historyPage}
              totalItems={filteredHistory.length}
              pageSize={PAGE_SIZE}
              onPageChange={setHistoryPage}
            />
          </div>
        );
      })()}

      {/* RECONCILIATION TAB */}
      {activeSubTab === "reconciliation" && (() => {
        const availableEntities = Array.from(new Set(reconciliations.map((r) => r.entity).filter(Boolean))).sort();
        const filteredReconcile = reconciliations.filter((row) => {
          if (reconcileEntity && row.entity !== reconcileEntity) return false;
          if (reconcileMatch === "match" && !row.is_match) return false;
          if (reconcileMatch === "mismatch" && row.is_match) return false;
          if (reconcileSearch.trim()) {
            const q = reconcileSearch.toLowerCase().trim();
            const matchSource = row.source_name?.toLowerCase().includes(q);
            const matchEntity = row.entity?.toLowerCase().includes(q);
            if (!matchSource && !matchEntity) return false;
          }
          return true;
        });
        const paginatedReconcile = filteredReconcile.slice((reconcilePage - 1) * PAGE_SIZE, reconcilePage * PAGE_SIZE);

        return (
          <div className="card p-3">
            <h3 className="font-bold mb-2">Source vs Destination Reconciliation Log</h3>
            <SectionFilterBar
              title="Filter Reconciliation"
              scopeLabel="TABLE FILTER"
              onReset={() => {
                setReconcileEntity("");
                setReconcileMatch("");
                setReconcileSearch("");
              }}
            >
              {availableEntities.length > 0 && (
                <InlineSelect
                  label="Entity"
                  value={reconcileEntity}
                  options={availableEntities.map((e) => ({ label: e, value: e }))}
                  onChange={setReconcileEntity}
                  placeholder="All Entities"
                />
              )}
              <InlineSelect
                label="Reconciled"
                value={reconcileMatch}
                options={[
                  { label: "Matches (100% OK)", value: "match" },
                  { label: "Discrepancies", value: "mismatch" },
                ]}
                onChange={setReconcileMatch}
                placeholder="All Outcomes"
              />
              <InlineSearch
                value={reconcileSearch}
                onChange={setReconcileSearch}
                placeholder="Search job or entity..."
              />
            </SectionFilterBar>

            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>Run ID</th>
                    <th>Source Job</th>
                    <th>Entity</th>
                    <th>Expected Count (Read - Rejected)</th>
                    <th>Loaded Count (Insert + Update + Unchanged)</th>
                    <th>Reconciled?</th>
                    <th>Execution Time</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReconcile.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-text-muted">
                        No reconciliation records match the selected filters.
                      </td>
                    </tr>
                  ) : paginatedReconcile.map((rec) => (
                    <tr key={rec.reconciliation_id}>
                      <td>#{rec.run_id}</td>
                      <td>{rec.source_name}</td>
                      <td><strong>{rec.entity}</strong></td>
                      <td>{rec.expected_count}</td>
                      <td>{rec.loaded_count}</td>
                      <td>
                        <span className={`badge ${rec.is_match ? "badge-success" : "badge-danger"}`}>
                          {rec.is_match ? "MATCH" : "MISMATCH"}
                        </span>
                      </td>
                      <td>{new Date(rec.started_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={reconcilePage}
              totalItems={filteredReconcile.length}
              pageSize={PAGE_SIZE}
              onPageChange={setReconcilePage}
            />
          </div>
        );
      })()}
    </div>
  );
};

