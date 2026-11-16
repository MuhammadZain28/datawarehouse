import React, { useState, useEffect } from "react";
import { Check } from "lucide-react";
import { api } from "../api/client";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

const QUALITY_COLORS = ["var(--chart-teal)", "var(--chart-amber)"];

export const DataQualityPage: React.FC = () => {
  const [data, setData] = useState<{ rule_breakdown: any[]; unresolved_rejections: any[] }>({
    rule_breakdown: [],
    unresolved_rejections: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = () => {
    setLoading(true);
    api.getDataQualityReport()
      .then(setData)
      .finally(() => setLoading(false));
  };

  const handleResolve = async (id: number) => {
    try {
      await api.resolveRejection(id);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };
  const qualityStatus = [
    { name: "Resolved", value: data.rule_breakdown.reduce((total, row) => total + Math.max(Number(row.count || 0) - Number(row.unresolved_count || 0), 0), 0) },
    { name: "Pending", value: data.rule_breakdown.reduce((total, row) => total + Number(row.unresolved_count || 0), 0) },
  ].filter((item) => item.value > 0);

  return (
    <div className="flex flex-col gap-6">
      {qualityStatus.length > 0 && (
        <div className="card p-5">
          <h3 className="font-bold mb-4">Quality Issues by Status</h3>
          <div className="analytics-chart">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={qualityStatus} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={4} stroke="none">
                  {qualityStatus.map((entry, index) => <Cell key={entry.name} fill={QUALITY_COLORS[index]} />)}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      {/* Rule Violations Frequency */}
      <div className="card p-5">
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
      <div className="card p-5">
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
                      <button className="btn btn-secondary px-2 py-1 text-xs" onClick={() => handleResolve(rej.rejected_id)}>
                        <Check size={14} /> Resolve
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
