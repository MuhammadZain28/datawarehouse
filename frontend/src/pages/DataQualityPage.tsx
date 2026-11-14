import React, { useState, useEffect } from "react";
import { Check } from "lucide-react";
import { api } from "../api/client";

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

  return (
    <div className="flex flex-col gap-6">
      {/* Rule Violations Frequency */}
      <div className="card">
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
      <div className="card">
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
