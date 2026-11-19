import React, { useState, useEffect } from "react";
import { Check, CheckCircle, Pencil, X } from "lucide-react";
import { api } from "../api/client";
import { Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useDashboardFilters } from "../context/DashboardFilterContext";

const QUALITY_COLORS = ["var(--chart-teal)", "var(--color-primary)"];

export const DataQualityPage: React.FC = () => {
  const [data, setData] = useState<{ rule_breakdown: any[]; unresolved_rejections: any[] }>({
    rule_breakdown: [],
    unresolved_rejections: [],
  });
  const [loading, setLoading] = useState(true);
  const [repairing, setRepairing] = useState<any | null>(null);
  const [repairPayload, setRepairPayload] = useState("");
  const [repairResult, setRepairResult] = useState<any | null>(null);
  const [repairError, setRepairError] = useState<string | null>(null);
  const [repairLoading, setRepairLoading] = useState(false);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    loadData();
  }, [filters]);

  const loadData = () => {
    setLoading(true);
    api.getDataQualityReport(filters)
      .then(setData)
      .finally(() => setLoading(false));
  };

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
  const qualityStatus = [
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

  return (
    <div className="grid grid-cols-3 gap-6">
      {qualityStatus.length > 0 && (
        <div className="card p-5">
          <h3 className="font-bold mb-4">Quality Issues by Status</h3>
          <div className="flex justify-between items-center text-xs mb-2">
            <div className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-(--chart-teal)"></span><span>Resolved</span></div>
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
                  dataKey="value"
                  stroke="none"
                  label={true}
                />
                <Tooltip contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      {/* Rule Violations Frequency */}
      <div className="card p-5 col-span-2">
        <h3 className="font-bold mb-4">Data Quality Rule Violations Summary</h3>
        {loading ? (
          <div>Loading quality audit data...</div>
        ) : (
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
                {data.rule_breakdown.map((r, i) => (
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
        )}
      </div>

      {/* Unresolved Records Table */}
      <div className="card p-5 col-span-3">
        <h3 className="font-bold mb-4">Unresolved Rejected Records</h3>
        {data.unresolved_rejections.length === 0 ? (
          <div className="p-5 bg-success-bg text-success rounded-sm">
            Zero unresolved errors! All data quality exceptions have been audited and resolved.
          </div>
        ) : (
          <div className="table-container">
            <table className="dwbi-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Target Entity</th>
                  <th>Row #</th>
                  <th>Rule Code</th>
                  <th>Reason</th>
                  <th>Payload</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.unresolved_rejections.map((rej) => (
                  <tr key={rej.rejected_id}>
                    <td>#{rej.rejected_id}</td>
                    <td><strong>{rej.entity}</strong></td>
                    <td>{rej.row_number}</td>
                    <td><span className="badge badge-danger">{rej.rule_code}</span></td>
                    <td>{rej.reason}</td>
                    <td><code>{JSON.stringify(rej.payload)}</code></td>
                    <td>
                      <button className="btn btn-secondary px-2 py-1 text-xs" onClick={() => openRepair(rej)}>
                        <Pencil size={14} /> Try fix
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {repairing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-xl border border-border-color bg-bg-card p-5 shadow-lg">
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
    </div>
  );
};
