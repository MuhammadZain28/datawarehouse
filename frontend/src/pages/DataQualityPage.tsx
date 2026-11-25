import React, { useState, useEffect, useMemo } from "react";
import { Check, CheckCircle, CircleAlert, Pencil, ShieldCheck, X } from "lucide-react";
import { api } from "../api/client";
import { Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useDashboardFilters } from "../context/DashboardFilterContext";
import { PageFilterBar, SectionFilterBar, InlineSelect, InlineSearch } from "../components/Filters";
import { Pagination } from "../components/common/Pagination";
import { ChartLegend } from "../components/common/ChartLegend";
import { DetailSidePanel } from "../components/common/DetailSidePanel";

const QUALITY_COLORS = ["var(--chart-secondary)", "var(--color-primary)"];

export const DataQualityPage: React.FC = () => {
  const [data, setData] = useState<{ rule_breakdown: any[]; unresolved_rejections: any[] }>({
    rule_breakdown: [],
    unresolved_rejections: [],
  });
  const [loading, setLoading] = useState(true);
  const [repairing, setRepairing] = useState<any | null>(null);
  const [selectedRejection, setSelectedRejection] = useState<any | null>(null);
  const [repairPayload, setRepairPayload] = useState("");
  const [repairResult, setRepairResult] = useState<any | null>(null);
  const [repairError, setRepairError] = useState<string | null>(null);
  const [repairLoading, setRepairLoading] = useState(false);
  const { filters } = useDashboardFilters();

  // Rule Breakdown Table filter & pagination states
  const [ruleStatusFilter, setRuleStatusFilter] = useState<string>("");
  const [ruleSearch, setRuleSearch] = useState<string>("");
  const [rulePage, setRulePage] = useState<number>(1);

  // Unresolved Rejections Table filter & pagination states
  const [rejectionEntity, setRejectionEntity] = useState<string>("");
  const [rejectionRule, setRejectionRule] = useState<string>("");
  const [rejectionSearch, setRejectionSearch] = useState<string>("");
  const [rejectionPage, setRejectionPage] = useState<number>(1);

  const PAGE_SIZE = 20;

  useEffect(() => {
    loadData();
  }, [filters]);

  const loadData = () => {
    setLoading(true);
    api.getDataQualityReport(filters)
      .then(setData)
      .finally(() => setLoading(false));
  };

  // Reset pagination on filter changes
  useEffect(() => {
    setRulePage(1);
  }, [ruleStatusFilter, ruleSearch]);

  useEffect(() => {
    setRejectionPage(1);
  }, [rejectionEntity, rejectionRule, rejectionSearch]);

  // Options for filters
  const availableEntities = useMemo(() => {
    const entities = Array.from(new Set(data.unresolved_rejections.map((r) => r.entity).filter(Boolean)));
    return entities.sort();
  }, [data.unresolved_rejections]);

  const availableRules = useMemo(() => {
    const fromBreakdown = data.rule_breakdown.map((r) => r.rule_code);
    const fromRejections = data.unresolved_rejections.map((r) => r.rule_code);
    const rules = Array.from(new Set([...fromBreakdown, ...fromRejections].filter(Boolean)));
    return rules.sort();
  }, [data]);

  const openRepair = (rejection: any) => {
    setRepairing(rejection);
    setRepairPayload(JSON.stringify(rejection.payload, null, 2));
    setRepairResult(null);
    setRepairError(null);
  };

  const closeRepair = () => {
    if (repairLoading) return;
    setRepairing(null);
    setRepairResult(null);
    setRepairError(null);
  };

  const tryRepair = async (apply: boolean) => {
    if (!repairing) return;
    setRepairLoading(true);
    setRepairError(null);
    try {
      let payload: Record<string, unknown>;
      try {
        payload = JSON.parse(repairPayload);
      } catch {
        throw new Error("Enter a valid JSON object before checking the correction.");
      }
      if (!payload || Array.isArray(payload) || typeof payload !== "object") {
        throw new Error("The corrected value must be a JSON object.");
      }
      const result = await api.repairRejection(repairing.rejected_id, payload, apply);
      setRepairResult(result);
      if (result.applied) {
        loadData();
        setRepairing(null);
      }
    } catch (err: any) {
      setRepairError(err.message || "The correction could not be processed.");
    } finally {
      setRepairLoading(false);
    }
  };

  // 1. Chart: Quality Status Distribution
  const qualityStatus = useMemo(() => {
    return [
      {
        name: "Resolved",
        value: data.rule_breakdown.reduce((total, row) => total + Math.max(Number(row.count || 0) - Number(row.unresolved_count || 0), 0), 0),
        fill: QUALITY_COLORS[0]
      },
      {
        name: "Pending",
        value: data.rule_breakdown.reduce((total, row) => total + Number(row.unresolved_count || 0), 0),
        fill: QUALITY_COLORS[1]
      }
    ].filter((item) => item.value > 0);
  }, [data.rule_breakdown]);

  // 2. Filtered & Paginated Rule Violations
  const filteredRules = useMemo(() => {
    return data.rule_breakdown.filter((r) => {
      const unresolved = Number(r.unresolved_count || 0);
      if (ruleStatusFilter === "pending" && unresolved === 0) return false;
      if (ruleStatusFilter === "resolved" && unresolved > 0) return false;
      if (ruleSearch.trim()) {
        const query = ruleSearch.toLowerCase().trim();
        if (!r.rule_code?.toLowerCase().includes(query)) return false;
      }
      return true;
    });
  }, [data.rule_breakdown, ruleStatusFilter, ruleSearch]);

  const paginatedRules = useMemo(() => {
    const start = (rulePage - 1) * PAGE_SIZE;
    return filteredRules.slice(start, start + PAGE_SIZE);
  }, [filteredRules, rulePage]);

  // 3. Filtered & Paginated Unresolved Rejections
  const filteredRejections = useMemo(() => {
    return data.unresolved_rejections.filter((rej) => {
      if (rejectionEntity && rej.entity !== rejectionEntity) return false;
      if (rejectionRule && rej.rule_code !== rejectionRule) return false;
      if (rejectionSearch.trim()) {
        const query = rejectionSearch.toLowerCase().trim();
        const matchRule = rej.rule_code?.toLowerCase().includes(query);
        const matchReason = rej.reason?.toLowerCase().includes(query);
        const matchPayload = JSON.stringify(rej.payload || "").toLowerCase().includes(query);
        if (!matchRule && !matchReason && !matchPayload) return false;
      }
      return true;
    });
  }, [data.unresolved_rejections, rejectionEntity, rejectionRule, rejectionSearch]);

  const paginatedRejections = useMemo(() => {
    const start = (rejectionPage - 1) * PAGE_SIZE;
    return filteredRejections.slice(start, start + PAGE_SIZE);
  }, [filteredRejections, rejectionPage]);

  const qualityKpis = useMemo(() => {
    const resolved = qualityStatus.find((item) => item.name === "Resolved")?.value || 0;
    const pending = qualityStatus.find((item) => item.name === "Pending")?.value || 0;
    const total = resolved + pending;
    return {
      total,
      resolved,
      pending,
      health: total ? (resolved / total) * 100 : 100,
    };
  }, [qualityStatus]);

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Global Page-Level Filter Bar */}
      <PageFilterBar
        title="Data Quality & Integrity Filters"
        description="Filter rejection audits and staging exception logs across the system by academic year and department."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Quality Issues by Status (Pie Chart) */}
        {qualityStatus.length > 0 && (
          <>
          
            <div className="grid grid-cols-2 gap-3 col-span-2 bg-bg-card p-3 shadow-md rounded-lg">
              <div className="bg-linear-to-br from-primary/80 to-primary rounded-md p-4 flex flex-col justify-between">
                <div className="flex justify-between w-full"><span className="text-xs text-text-inverse">Health Score</span><ShieldCheck size={20} className="text-text-inverse" /></div>
                <span className="text-2xl font-bold text-text-inverse">{qualityKpis.health.toFixed(1)}%</span>
                <span className="text-xs text-text-inverse">{qualityKpis.resolved} resolved</span>
              </div>
              <div className="bg-bg-muted rounded-md p-4 flex flex-col justify-between">
                <div className="flex justify-between w-full"><span className="text-xs">Total Issues</span><CircleAlert size={20} /></div>
                <span className="text-2xl font-bold">{qualityKpis.total.toLocaleString()}</span>
                <span className="text-xs text-text-muted">Rule violations</span>
              </div>
              <div className="bg-bg-muted rounded-md p-4 flex flex-col justify-between">
                <div className="flex justify-between w-full"><span className="text-xs">Resolved</span><CheckCircle size={20} /></div>
                <span className="text-2xl font-bold text-success">{qualityKpis.resolved.toLocaleString()}</span>
                <span className="text-xs text-text-muted">Cleared records</span>
              </div>
              <div className="bg-bg-muted rounded-md p-4 flex flex-col justify-between">
                <div className="flex justify-between w-full"><span className="text-xs">Pending</span><CircleAlert size={20} /></div>
                <span className="text-2xl font-bold text-danger">{qualityKpis.pending.toLocaleString()}</span>
                <span className="text-xs text-text-muted">Needs attention</span>
              </div>
            </div>
            <div className="card p-3">
              <h3 className="font-bold mb-4">Quality Issues by Status</h3>
              <p className="text-xs text-text-muted mb-2">Pie chart — Indigo represents Pending violations and Charcoal represents Resolved violations.</p>
              <div className="flex justify-between items-center text-xs mb-2">
                <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-(--chart-secondary)"></span><span>Resolved</span></div>
                <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-primary"></span><span>Pending</span></div>
              </div>
              <div className="analytics-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={qualityStatus}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={85}
                      paddingAngle={4}
                      cornerRadius={8}
                      nameKey="name"
                      dataKey="value"
                      stroke="none"
                      label={true}
                    />
                    <Tooltip contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ChartLegend
                className="mt-2"
                items={[
                  { label: "Charcoal: Resolved violations", color: "var(--chart-secondary)" },
                  { label: "Indigo: Pending violations", color: "var(--color-primary)" },
                ]}
              />
            </div>
          </>
        )}

        {/* Rule Violations Frequency Table */}
        <div className={`card p-3 col-span-3`}>
          <h3 className="font-bold mb-1">Data Quality Rule Violations Summary</h3>
          <p className="text-text-muted text-xs mb-3">Audited business rule violations across historical ETL batches.</p>

          <SectionFilterBar
            title="Filter Rule Violations"
            scopeLabel="TABLE FILTER"
            onReset={() => {
              setRuleStatusFilter("");
              setRuleSearch("");
            }}
          >
            <InlineSelect
              label="Status"
              value={ruleStatusFilter}
              options={[
                { label: "Pending Attention Only", value: "pending" },
                { label: "Fully Resolved Only", value: "resolved" },
              ]}
              onChange={setRuleStatusFilter}
              placeholder="All Rules"
            />
            <InlineSearch
              value={ruleSearch}
              onChange={setRuleSearch}
              placeholder="Search rule code..."
            />
          </SectionFilterBar>

          {loading ? (
            <div className="py-6 text-center text-text-muted">Loading quality audit data...</div>
          ) : filteredRules.length === 0 ? (
            <div className="p-6 text-center text-text-muted">No rule violations match the selected filter.</div>
          ) : (
            <div>
              <div className="table-container">
                <table className="dwbi-table">
                  <thead>
                    <tr>
                      <th>Rule Code</th>
                      <th>Total Violations</th>
                      <th>Unresolved Count</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedRules.map((r, i) => (
                      <tr key={i}>
                        <td><code>{r.rule_code}</code></td>
                        <td><strong>{r.count}</strong></td>
                        <td>{r.unresolved_count}</td>
                        <td>
                          <span className={`badge ${r.unresolved_count === 0 ? "badge-success" : "badge-danger"}`}>
                            {r.unresolved_count === 0 ? "Resolved" : "Pending Attention"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination (20 rows per page) */}
              <Pagination
                currentPage={rulePage}
                totalItems={filteredRules.length}
                pageSize={PAGE_SIZE}
                onPageChange={setRulePage}
              />
            </div>
          )}
        </div>
      </div>

      {/* Unresolved Records Table */}
      <div className="card p-3">
        <h3 className="font-bold mb-1">Unresolved Rejected Records</h3>
        <p className="text-text-muted text-xs mb-3">Click a row to inspect the full rejected payload, or use Try fix to correct it.</p>

        <SectionFilterBar
          title="Filter Rejected Records"
          scopeLabel="TABLE FILTER"
          onReset={() => {
            setRejectionEntity("");
            setRejectionRule("");
            setRejectionSearch("");
          }}
        >
          {availableEntities.length > 0 && (
            <InlineSelect
              label="Entity"
              value={rejectionEntity}
              options={availableEntities.map((e) => ({ label: e, value: e }))}
              onChange={setRejectionEntity}
              placeholder="All Entities"
            />
          )}

          {availableRules.length > 0 && (
            <InlineSelect
              label="Rule Code"
              value={rejectionRule}
              options={availableRules.map((r) => ({ label: r, value: r }))}
              onChange={setRejectionRule}
              placeholder="All Rules"
            />
          )}

          <InlineSearch
            value={rejectionSearch}
            onChange={setRejectionSearch}
            placeholder="Search reason or payload..."
          />
        </SectionFilterBar>

        {data.unresolved_rejections.length === 0 ? (
          <div className="p-3 bg-success-bg text-success rounded-lg font-medium text-sm">
            Zero unresolved errors! All data quality exceptions have been audited and resolved.
          </div>
        ) : filteredRejections.length === 0 ? (
          <div className="p-8 text-center text-text-muted">No unresolved records match the selected filters.</div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Target Entity</th>
                    <th>Row #</th>
                    <th>Rule Code</th>
                    <th>Reason</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRejections.map((rej) => (
                    <tr
                      key={rej.rejected_id}
                      tabIndex={0}
                      aria-label={`View details for rejected ${rej.entity} record ${rej.row_number}`}
                      className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
                      onClick={() => setSelectedRejection(rej)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedRejection(rej);
                        }
                      }}
                    >
                      <td>#{rej.rejected_id}</td>
                      <td><strong>{rej.entity}</strong></td>
                      <td>{rej.row_number}</td>
                      <td><span className="badge badge-danger">{rej.rule_code}</span></td>
                      <td>{rej.reason}</td>
                      <td>
                        <button
                          className="btn btn-secondary px-2 py-1 text-xs"
                          onClick={(event) => {
                            event.stopPropagation();
                            openRepair(rej);
                          }}
                        >
                          <Pencil size={14} /> Try fix
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Component (20 rows per page) */}
            <Pagination
              currentPage={rejectionPage}
              totalItems={filteredRejections.length}
              pageSize={PAGE_SIZE}
              onPageChange={setRejectionPage}
            />
          </div>
        )}
      </div>

      {repairing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-xl border border-border-color bg-bg-card p-3 shadow-lg">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">Try fixing rejected record #{repairing.rejected_id}</h2>
                <p className="text-sm text-text-muted">
                  Correct the JSON payload for <strong>{repairing.entity}</strong>, validate it, then apply it to the source and warehouse.
                </p>
              </div>
              <button type="button" className="btn btn-secondary px-2 py-1" onClick={closeRepair} aria-label="Close repair dialog">
                <X size={16} />
              </button>
            </div>

            <label className="block text-xs font-semibold uppercase tracking-wide text-text-muted">
              Corrected record JSON
              <textarea
                value={repairPayload}
                onChange={(event) => {
                  setRepairPayload(event.target.value);
                  setRepairResult(null);
                  setRepairError(null);
                }}
                className="mt-2 min-h-64 w-full rounded-lg border border-border-input bg-bg-inset p-3 font-mono text-sm text-text-main focus:border-border-focus focus:outline-none"
                spellCheck={false}
              />
            </label>

            {repairError && <div className="mt-3 rounded-lg bg-danger-bg p-3 text-sm text-danger">{repairError}</div>}
            {repairResult?.valid === false && (
              <div className="mt-3 rounded-lg bg-danger-bg p-3 text-sm text-danger">
                <strong>Correction still has validation errors:</strong>
                <ul className="mt-2 list-disc">
                  {repairResult.errors?.map((error: any, index: number) => (
                    <li key={`${error.rule_code}-${index}`}>{error.rule_code}: {error.reason}</li>
                  ))}
                </ul>
              </div>
            )}
            {repairResult?.valid && !repairResult.applied && (
              <div className="mt-3 flex items-center gap-2 rounded-lg bg-success-bg p-3 text-sm text-success">
                <CheckCircle size={16} />
                {repairResult.message}
              </div>
            )}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" className="btn btn-secondary px-3 py-2 text-sm" onClick={closeRepair} disabled={repairLoading}>
                Cancel
              </button>
              <button type="button" className="btn btn-secondary px-3 py-2 text-sm" onClick={() => tryRepair(false)} disabled={repairLoading}>
                Check correction
              </button>
              <button type="button" className="btn btn-primary px-3 py-2 text-sm" onClick={() => tryRepair(true)} disabled={repairLoading || repairResult?.valid !== true}>
                <Check size={15} /> Apply & load
              </button>
            </div>
          </div>
        </div>
      )}
      <DetailSidePanel
        title={`Rejected ${selectedRejection?.entity || "record"} #${selectedRejection?.row_number ?? ""}`}
        row={selectedRejection}
        onClose={() => setSelectedRejection(null)}
      />
    </div>
  );
};
