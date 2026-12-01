import React, { useState, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Upload,
  CheckCircle,
  AlertTriangle,
  FileSpreadsheet,
  Database,
  RefreshCw,
  Check,
  ShieldCheck,
  Clock3,
  ListChecks,
} from "lucide-react";
import { api } from "../api/client";
import { EntityInfo, UploadResponse, ValidationSummaryResponse, ApproveResponse } from "../types";
import { SectionFilterBar, InlineSelect, InlineSearch } from "../components/Filters";
import { Pagination } from "../components/common/Pagination";
import { Administrator } from "../types";

export const ETLPage: React.FC = () => {
  const admin = useOutletContext<Administrator>();
  const isDataAdmin = admin.role === "data_admin";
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

  // History tab table filtering & pagination
  const [historyEntity, setHistoryEntity] = useState<string>("");
  const [historyStatus, setHistoryStatus] = useState<string>("");
  const [historySearch, setHistorySearch] = useState<string>("");
  const [historyPage, setHistoryPage] = useState<number>(1);

  // Reconciliation tab table filtering & pagination
  const [reconcileEntity, setReconcileEntity] = useState<string>("");
  const [reconcileMatch, setReconcileMatch] = useState<string>("");
  const [reconcileSearch, setReconcileSearch] = useState<string>("");
  const [reconcilePage, setReconcilePage] = useState<number>(1);

  // Wizard Step 3 Rejections table filtering & pagination
  const [wizardRejectRule, setWizardRejectRule] = useState<string>("");
  const [wizardRejectSearch, setWizardRejectSearch] = useState<string>("");
  const [wizardRejectPage, setWizardRejectPage] = useState<number>(1);

  const PAGE_SIZE = 20;

  useEffect(() => {
    setHistoryPage(1);
  }, [historyEntity, historyStatus, historySearch]);

  useEffect(() => {
    setReconcilePage(1);
  }, [reconcileEntity, reconcileMatch, reconcileSearch]);

  useEffect(() => {
    setWizardRejectPage(1);
  }, [wizardRejectRule, wizardRejectSearch, validationResult]);

  const currentEntityDef = entities.find((e) => e.name === selectedEntity);
  const activeStage = stage === "select" ? 1 : stage === "preview" ? 2 : stage === "validated" ? 3 : 4;
  const tabs: Array<"wizard" | "history" | "reconciliation"> = isDataAdmin
    ? ["wizard", "history", "reconciliation"]
    : ["wizard", "history"];

  useEffect(() => {
    loadEntities();
    loadHistory();
    if (isDataAdmin) loadReconciliations();
  }, [isDataAdmin]);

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
    if (!isDataAdmin) return;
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
      if (!validationResult.run_id) {
        throw new Error("Cannot approve this import because its ETL run was not created. Validate the file again.");
      }
      const res = await api.approveImport(uploadResult.import_file_id, validationResult.run_id);
      setApproveResult(res);
      setStage("loaded");
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  const resetWizard = () => {
    setStage("select");
    setUploadResult(null);
    setMapping({});
    setValidationResult(null);
    setApproveResult(null);
    setFile(null);
    setErrorMsg(null);
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 pb-8">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="mb-1">ETL Import & Cleaning</h1>
            <p className="text-sm text-text-muted">
              {isDataAdmin
                ? "Import, validate, approve, and reconcile school records before they enter the warehouse."
                : "Import, validate, and load school records into the warehouse."}
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-success/30 bg-success-bg px-3 py-1.5 text-xs font-semibold text-success">
            <span className="h-2 w-2 rounded-full bg-success" />
            Pipeline ready
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-3 rounded-lg border border-danger/20 bg-danger-bg p-4 text-sm text-danger" role="alert">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap gap-2 rounded-full border border-border-color bg-bg-card p-2 shadow-sm" role="tablist" aria-label="ETL sections">
        {tabs.map((tab) => (
          <button
            key={tab}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              activeSubTab === tab
                ? "bg-dark-accent text-text-inverse shadow-sm dark:bg-primary dark:text-text-inverse"
                : "text-text-muted hover:bg-bg-muted hover:text-text-main"
            }`}
            onClick={() => setActiveSubTab(tab)}
            role="tab"
            aria-selected={activeSubTab === tab}
          >
            {tab === "wizard" ? "New Import" : tab === "history" ? "Import History" : "Reconciliation"}
          </button>
        ))}
      </div>

      {activeSubTab === "wizard" && (
        <>
          <div className="flex items-center justify-between gap-4 overflow-x-auto rounded-xl border border-border-color bg-bg-card px-4 py-3 shadow-sm">
            {["Choose file", "Inspect & map", "Validate", "Load"].map((label, index) => {
              const step = index + 1;
              return (
                <React.Fragment key={label}>
                  <div className={`flex shrink-0 items-center gap-2 text-sm ${step <= activeStage ? "font-semibold text-text-main" : "text-text-muted"}`}>
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                      step < activeStage
                        ? "bg-success text-text-inverse"
                        : step === activeStage
                          ? "bg-primary text-text-inverse"
                          : "bg-bg-muted text-text-muted"
                    }`}>
                      {step < activeStage ? <Check size={14} /> : step}
                    </span>
                    {label}
                  </div>
                  {step < 4 && <div className="h-px min-w-8 flex-1 bg-border-color" />}
                </React.Fragment>
              );
            })}
          </div>

          {/* STAGE 1: SELECT ENTITY & FILE */}
          {stage === "select" && (
            <div className="flex flex-col gap-6">
              <section className="rounded-xl border border-border-color bg-bg-card p-3 shadow-sm">
                <div className="mb-4 flex items-start gap-3">
                  <div className="rounded-lg bg-info-bg p-2 text-info"><Database size={20} /></div>
                  <div>
                    <h2 className="mb-1 text-lg">Choose an import source</h2>
                    <p className="text-sm text-text-muted">Start with the entity that matches the records in your file.</p>
                  </div>
                </div>
                <label htmlFor="target-entity">Target entity <span className="font-normal text-text-muted">(dependency order)</span></label>
            <select
              id="target-entity"
              value={selectedEntity}
              onChange={(e) => setSelectedEntity(e.target.value)}
              className="w-full max-w-[440px] rounded-lg border border-border-color bg-bg-card px-3 py-2.5 text-sm text-text-main outline-none transition focus:border-border-focus focus:ring-2 focus:ring-primary-muted"
            >
              {entities.map((ent, idx) => (
                <option key={idx} value={ent.name}>
                  {ent.name}
                </option>
              ))}
            </select>
              </section>

              <section className="rounded-xl border-2 border-dashed border-border-color bg-bg-card p-8 text-center transition-colors hover:border-primary hover:bg-primary-light">
                <FileSpreadsheet size={40} className="mx-auto mb-3 text-primary" />
                <div className="mb-1.5 text-base font-semibold">Select a CSV or Excel file</div>
                <div className="mx-auto mb-4 max-w-xl text-sm text-text-muted">Paper register transcriptions, attendance logs, student files, exams, or invoices.</div>
                <input
                  type="file"
                  accept=".csv, .xlsx, .xls"
                  onChange={handleFileChange}
                  className="mx-auto block max-w-full text-sm text-text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-primary file:px-4 file:py-2 file:font-semibold file:text-text-inverse hover:file:bg-primary-hover"
                />
              </section>

              {file && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary-muted bg-primary-light px-4 py-3">
                  <div className="flex items-center gap-2 text-sm"><FileSpreadsheet size={18} className="text-primary" /><strong>{file.name}</strong><span className="text-text-muted">({(file.size / 1024).toFixed(1)} KB)</span></div>
                  <button className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-text-inverse transition hover:bg-primary-hover disabled:opacity-60" onClick={handleUpload} disabled={loading}>
                    {loading ? <RefreshCw className="animate-spin" size={16} /> : <Upload size={16} />}
                    Upload & Inspect File
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STAGE 2: PREVIEW & MAP */}
          {stage === "preview" && uploadResult && (
        <div className="flex flex-col gap-6 rounded-xl border border-border-color bg-bg-card p-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="mb-1 text-lg">Inspect headers & field mapping</h2>
              <p className="text-text-muted text-sm">
                File: <strong>{uploadResult.original_filename || "Uploaded file"}</strong> ({uploadResult.size_bytes || 0} bytes) | SHA-256: <code>{(uploadResult.file_sha256 || "unavailable").slice(0, 16)}...</code>
              </p>
            </div>
            <button className="rounded-lg border border-border-color px-4 py-2 text-sm font-semibold text-text-main transition hover:bg-bg-muted" onClick={resetWizard}>Cancel</button>
          </div>

          {uploadResult.is_duplicate && (
            <div className="flex items-start gap-2 rounded-lg border border-warning/20 bg-warning-bg p-3 text-sm text-warning">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              Notice: This file was previously processed. Re-processing will verify idempotency.
            </div>
          )}

          <div>
            <h4 className="font-semibold mb-3">Detected Column Header Mapping</h4>
            <div className="overflow-x-auto rounded-lg border border-border-color">
              <table className="w-full min-w-[640px] text-left text-sm [&_td]:border-b [&_td]:border-border-color [&_td]:px-4 [&_td]:py-3 [&_th]:bg-bg-muted [&_th]:border-b [&_th]:border-border-color [&_th]:px-4 [&_th]:py-3 [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-text-muted">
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
                            className="rounded-lg border border-border-color bg-bg-card px-2 py-2 text-text-main outline-none focus:border-border-focus"
                          >
                            <option value="">(unmapped)</option>
                            {Object.keys(currentEntityDef?.fields || {}).map((field) => (
                              <option key={field} value={field}>
                                {field} {isReq ? "*" : ""}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>{isReq ? <span className="rounded-full border border-warning/30 bg-warning-bg px-2.5 py-1 text-xs font-semibold text-warning">Yes</span> : <span className="rounded-full border border-info/30 bg-info-bg px-2.5 py-1 text-xs font-semibold text-info">No</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="font-semibold mb-3">Expected Schema Fields</h4>
            <div className="flex flex-wrap gap-2">
              {Object.entries(currentEntityDef?.fields || {}).map(([fname, fspec]) => (
                <span key={fname} className={`rounded-full border px-2.5 py-1 text-xs font-medium ${fspec.required ? "border-warning/30 bg-warning-bg text-warning" : "border-info/30 bg-info-bg text-info"}`}>
                  {fname}{fspec.required ? " *" : ""}
                </span>
              ))}
            </div>
          </div>

          <div>
            <h4 className="font-semibold mb-3">Raw Data Sample (First 5 Rows)</h4>
            <div className="overflow-x-auto rounded-lg border border-border-color">
              <table className="w-full min-w-[640px] text-left text-sm [&_td]:border-b [&_td]:border-border-color [&_td]:px-4 [&_td]:py-3 [&_th]:bg-bg-muted [&_th]:border-b [&_th]:border-border-color [&_th]:px-4 [&_th]:py-3 [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-text-muted">
                <thead>
                  <tr>
                    {uploadResult.headers?.map((h) => <th key={h}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {(uploadResult.preview_sample || []).map((row, i) => (
                    <tr key={i}>
                      {uploadResult.headers?.map((h) => <td key={h}>{String(row[h] ?? "")}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-text-inverse transition hover:bg-primary-hover disabled:opacity-60" onClick={handleValidate} disabled={loading}>
              {loading ? <RefreshCw className="animate-spin" size={16} /> : <CheckCircle size={16} />}
              Validate Records & Business Rules
            </button>
          </div>
        </div>
      )}

      {/* STAGE 3: VALIDATION RESULTS & REVIEW */}
      {stage === "validated" && validationResult && (
        <div className="flex flex-col gap-6 rounded-xl border border-border-color bg-bg-card p-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="mb-1 text-lg">{isDataAdmin ? "Data quality & validation review" : "Validation complete"}</h2>
              <p className="text-text-muted text-sm">
                Run #{validationResult.run_id} for entity: <strong>{validationResult.target_entity}</strong>
              </p>
            </div>
            <button className="rounded-lg border border-border-color px-4 py-2 text-sm font-semibold text-text-main transition hover:bg-bg-muted" onClick={resetWizard}>Reset</button>
          </div>

          {isDataAdmin && (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border border-border-color bg-bg-muted p-4">
              <div className="flex items-center justify-between gap-3">
                <div><span className="block text-xs font-semibold uppercase tracking-wide text-text-muted">Total records</span><span className="mt-2 block text-2xl font-bold">{validationResult.total_records}</span></div>
              <div className="rounded-lg bg-info-bg p-2 text-info">
                <Database size={24} />
              </div>
              </div>
            </div>
            <div className="rounded-lg border border-border-color bg-bg-muted p-4">
              <div className="flex items-center justify-between gap-3">
                <div><span className="block text-xs font-semibold uppercase tracking-wide text-text-muted">Valid records</span><span className="mt-2 block text-2xl font-bold text-success">{validationResult.valid_records}</span></div>
              <div className="rounded-lg bg-success-bg p-2 text-success">
                <CheckCircle size={24} />
              </div>
              </div>
            </div>
            <div className="rounded-lg border border-border-color bg-bg-muted p-4">
              <div className="flex items-center justify-between gap-3">
                <div><span className="block text-xs font-semibold uppercase tracking-wide text-text-muted">Rejected records</span><span className={`mt-2 block text-2xl font-bold ${(validationResult.rejected_records ?? 0) > 0 ? "text-danger" : "text-text-muted"}`}>{validationResult.rejected_records}</span></div>
              <div className="rounded-lg bg-danger-bg p-2 text-danger">
                <AlertTriangle size={24} />
              </div>
              </div>
            </div>
            <div className="rounded-lg border border-border-color bg-bg-muted p-4">
              <div className="flex items-center justify-between gap-3">
                <div><span className="block text-xs font-semibold uppercase tracking-wide text-text-muted">Rejection rate</span><span className="mt-2 block text-2xl font-bold">{((validationResult.rejection_rate ?? 0) * 100).toFixed(1)}%</span></div>
              <div className="rounded-lg bg-bg-card p-2 text-text-muted">
                <ShieldCheck size={24} />
              </div>
              </div>
            </div>
          </div>
          )}

          {/* Rule Breakdown */}
          {isDataAdmin && Object.keys(validationResult.rule_breakdown ?? {}).length > 0 && (
            <div className="rounded-lg border border-border-color bg-bg-muted p-4">
              <h4 className="font-semibold mb-2">Validation Rule Violations</h4>
              <div className="flex gap-2.5 flex-wrap">
                {Object.entries(validationResult.rule_breakdown ?? {}).map(([code, count]) => (
                  <span key={code} className="rounded-full border border-danger/30 bg-danger-bg px-2.5 py-1 text-xs font-medium text-danger">
                    {code}: {count} rows
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Sample Rejections Table */}
          {isDataAdmin && (validationResult.sample_rejections ?? []).length > 0 && (() => {
            const sampleRejections = validationResult.sample_rejections ?? [];
            const availableRuleCodes = Array.from(new Set(sampleRejections.map((r) => r.rule_code).filter(Boolean))).sort();
            const filteredRejections = sampleRejections.filter((rej) => {
              if (wizardRejectRule && rej.rule_code !== wizardRejectRule) return false;
              if (wizardRejectSearch.trim()) {
                const q = wizardRejectSearch.toLowerCase().trim();
                const matchCode = rej.rule_code?.toLowerCase().includes(q);
                const matchReason = rej.reason?.toLowerCase().includes(q);
                const matchPayload = JSON.stringify(rej.payload || "").toLowerCase().includes(q);
                if (!matchCode && !matchReason && !matchPayload) return false;
              }
              return true;
            });
            const paginatedRejections = filteredRejections.slice((wizardRejectPage - 1) * PAGE_SIZE, wizardRejectPage * PAGE_SIZE);

            return (
              <div>
                <h4 className="font-semibold mb-2 text-danger">Rejected Records Sample ({filteredRejections.length} rows)</h4>
                
                <SectionFilterBar
                  title="Filter Rejected Rows"
                  scopeLabel="TABLE FILTER"
                  onReset={() => {
                    setWizardRejectRule("");
                    setWizardRejectSearch("");
                  }}
                >
                  {availableRuleCodes.length > 0 && (
                    <InlineSelect
                      label="Rule Code"
                      value={wizardRejectRule}
                      options={availableRuleCodes.map((c) => ({ label: c, value: c }))}
                      onChange={setWizardRejectRule}
                      placeholder="All Rules"
                    />
                  )}
                  <InlineSearch
                    value={wizardRejectSearch}
                    onChange={setWizardRejectSearch}
                    placeholder="Search reason or payload..."
                  />
                </SectionFilterBar>

                <div className="overflow-x-auto rounded-lg border border-border-color">
                  <table className="w-full min-w-[760px] text-left text-sm [&_td]:border-b [&_td]:border-border-color [&_td]:px-4 [&_td]:py-3 [&_th]:bg-bg-muted [&_th]:border-b [&_th]:border-border-color [&_th]:px-4 [&_th]:py-3 [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-text-muted">
                    <thead>
                      <tr>
                        <th>Row #</th>
                        <th>Rule Code</th>
                        <th>Reason</th>
                        <th>Payload</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRejections.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-8 text-center text-text-muted">
                            No rejected records match the selected filter.
                          </td>
                        </tr>
                      ) : paginatedRejections.map((rej, i) => (
                        <tr key={i}>
                          <td>{rej.row_number ?? i + 1}</td>
                          <td><span className="rounded-full border border-danger/30 bg-danger-bg px-2.5 py-1 text-xs font-semibold text-danger">{rej.rule_code}</span></td>
                          <td>{rej.reason}</td>
                          <td><code>{JSON.stringify(rej.payload)}</code></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  currentPage={wizardRejectPage}
                  totalItems={filteredRejections.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={setWizardRejectPage}
                />
              </div>
            );
          })()}

          <div className="flex justify-end gap-3">
            <button
              className="inline-flex items-center gap-2 rounded-lg bg-success px-4 py-2.5 text-sm font-semibold text-text-inverse transition hover:opacity-90 disabled:opacity-60"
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
        <div className="rounded-xl border border-border-color bg-bg-card p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-success-bg text-success">
            <CheckCircle size={36} />
          </div>
          <h2 className="mb-2 text-xl">ETL run & transformation succeeded!</h2>
          <p className="text-text-muted mb-6">{approveResult.message}</p>

          <div className="mx-auto mb-6 max-w-[550px] rounded-lg border border-border-color bg-bg-muted p-3 text-left">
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
            {isDataAdmin && <div className="flex justify-between mb-2">
              <span>Rejected Records:</span>
              <strong className="text-danger">{approveResult.metrics.records_rejected}</strong>
            </div>}
            {isDataAdmin && <>
            <hr className="my-3 border-border-color" />
            <div className="flex justify-between font-bold">
              <span>Source-to-Warehouse Reconciliation:</span>
              <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${approveResult.metrics.is_reconciled ? "border-success/30 bg-success-bg text-success" : "border-danger/30 bg-danger-bg text-danger"}`}>
                {approveResult.metrics.is_reconciled ? "MATCH (100% RECONCILED)" : "MISMATCH"}
              </span>
            </div>
            </>}
          </div>

          <button className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-text-inverse transition hover:bg-primary-hover" onClick={resetWizard}>Import Another File</button>
        </div>
      )}
        </>
      )}

      {/* HISTORY TAB */}
      {activeSubTab === "history" && (() => {
        const availableHistoryEntities = Array.from(new Set(history.map((h) => h.target_entity).filter(Boolean))).sort();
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
          <section className="rounded-xl border border-border-color bg-bg-card p-3 shadow-sm">
            <div className="mb-4 flex items-start gap-3">
              <div className="rounded-lg bg-info-bg p-2 text-info"><Clock3 size={20} /></div>
              <div>
                <h2 className="mb-1 text-lg font-bold">Import files history</h2>
                <p className="text-sm text-text-muted">Review recent uploads and their processing outcomes.</p>
              </div>
            </div>

            <SectionFilterBar
              title="Filter Import History"
              scopeLabel="TABLE FILTER"
              onReset={() => {
                setHistoryEntity("");
                setHistoryStatus("");
                setHistorySearch("");
              }}
            >
              {availableHistoryEntities.length > 0 && (
                <InlineSelect
                  label="Entity"
                  value={historyEntity}
                  options={availableHistoryEntities.map((e) => ({ label: e, value: e }))}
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

            <div className="overflow-x-auto rounded-lg border border-border-color">
              <table className="w-full min-w-[820px] text-left text-sm [&_td]:border-b [&_td]:border-border-color [&_td]:px-4 [&_td]:py-3 [&_th]:bg-bg-muted [&_th]:border-b [&_th]:border-border-color [&_th]:px-4 [&_th]:py-3 [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-text-muted">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Target Entity</th>
                    <th>Filename</th>
                    <th>Size</th>
                    <th>Status</th>
                    {isDataAdmin && <th>Total / Valid / Rejected</th>}
                    <th>Uploaded At</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.length === 0 ? (
                    <tr><td colSpan={isDataAdmin ? 7 : 6} className="px-4 py-10 text-center text-text-muted">No import history matches the selected filters.</td></tr>
                  ) : paginatedHistory.map((row) => (
                    <tr key={row.import_file_id}>
                      <td>#{row.import_file_id}</td>
                      <td><strong>{row.target_entity}</strong></td>
                      <td>{row.original_filename}</td>
                      <td>{(row.size_bytes / 1024).toFixed(1)} KB</td>
                      <td>
                        <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${row.status === "loaded" ? "border-success/30 bg-success-bg text-success" : row.status === "failed" ? "border-danger/30 bg-danger-bg text-danger" : "border-info/30 bg-info-bg text-info"}`}>
                          {row.status}
                        </span>
                      </td>
                      {isDataAdmin && <td>{row.rows_total ?? "-"} / {row.rows_valid ?? "-"} / {row.rows_rejected ?? "-"}</td>}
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
          </section>
        );
      })()}

      {/* RECONCILIATION TAB */}
      {isDataAdmin && activeSubTab === "reconciliation" && (() => {
        const availableReconcileEntities = Array.from(new Set(reconciliations.map((r) => r.entity).filter(Boolean))).sort();
        const filteredReconciliations = reconciliations.filter((row) => {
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
        const paginatedReconciliations = filteredReconciliations.slice((reconcilePage - 1) * PAGE_SIZE, reconcilePage * PAGE_SIZE);

        return (
          <section className="rounded-xl border border-border-color bg-bg-card p-3 shadow-sm">
            <div className="mb-4 flex items-start gap-3">
              <div className="rounded-lg bg-success-bg p-2 text-success"><ListChecks size={20} /></div>
              <div>
                <h2 className="mb-1 text-lg font-bold">Source vs destination reconciliation</h2>
                <p className="text-sm text-text-muted">Confirm that records read, rejected, and loaded remain traceable.</p>
              </div>
            </div>

            <SectionFilterBar
              title="Filter Reconciliation Audit"
              scopeLabel="TABLE FILTER"
              onReset={() => {
                setReconcileEntity("");
                setReconcileMatch("");
                setReconcileSearch("");
              }}
            >
              {availableReconcileEntities.length > 0 && (
                <InlineSelect
                  label="Entity"
                  value={reconcileEntity}
                  options={availableReconcileEntities.map((e) => ({ label: e, value: e }))}
                  onChange={setReconcileEntity}
                  placeholder="All Entities"
                />
              )}
              <InlineSelect
                label="Reconciliation Status"
                value={reconcileMatch}
                options={[
                  { label: "Matches (100% OK)", value: "match" },
                  { label: "Discrepancies (Mismatches)", value: "mismatch" },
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

            <div className="overflow-x-auto rounded-lg border border-border-color">
              <table className="w-full min-w-[900px] text-left text-sm [&_td]:border-b [&_td]:border-border-color [&_td]:px-4 [&_td]:py-3 [&_th]:bg-bg-muted [&_th]:border-b [&_th]:border-border-color [&_th]:px-4 [&_th]:py-3 [&_th]:text-xs [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-text-muted">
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
                  {filteredReconciliations.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-10 text-center text-text-muted">No reconciliation records match the selected filters.</td></tr>
                  ) : paginatedReconciliations.map((rec) => (
                    <tr key={rec.reconciliation_id}>
                      <td>#{rec.run_id}</td>
                      <td>{rec.source_name}</td>
                      <td><strong>{rec.entity}</strong></td>
                      <td>{rec.expected_count}</td>
                      <td>{rec.loaded_count}</td>
                      <td>
                        <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${rec.is_match ? "border-success/30 bg-success-bg text-success" : "border-danger/30 bg-danger-bg text-danger"}`}>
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
              totalItems={filteredReconciliations.length}
              pageSize={PAGE_SIZE}
              onPageChange={setReconcilePage}
            />
          </section>
        );
      })()}
    </div>
  );
};