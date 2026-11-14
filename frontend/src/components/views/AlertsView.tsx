import React, { useState, useEffect } from "react";
import { Bell, RefreshCw, Check, CheckCheck, Sliders } from "lucide-react";
import { api } from "../../api/client";

export const AlertsView: React.FC = () => {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Threshold editing
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [newThreshold, setNewThreshold] = useState<number>(0);

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [alertList, ruleList] = await Promise.all([
        api.getAlerts(statusFilter || undefined),
        api.getAlertRules(),
      ]);
      setAlerts(alertList);
      setRules(ruleList);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleEvaluate = async () => {
    setEvaluating(true);
    setFeedback(null);
    try {
      const res = await api.evaluateAlerts();
      setFeedback(`Evaluated ${res.rules_evaluated} rules: ${res.new_alerts_count} new alerts detected.`);
      loadData();
    } catch (err: any) {
      setFeedback(`Evaluation error: ${err.message}`);
    } finally {
      setEvaluating(false);
    }
  };

  const handleAcknowledge = async (id: number) => {
    try {
      await api.acknowledgeAlert(id);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleResolve = async (id: number) => {
    try {
      await api.resolveAlert(id);
      loadData();
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveThreshold = async (ruleId: number) => {
    try {
      await api.updateRuleThreshold(ruleId, newThreshold);
      setEditingRuleId(null);
      loadData();
    } catch (err: any) {
      alert(`Error updating threshold: ${err.message}`);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Action Bar */}
      <div className="flex justify-between items-center">
        <div className="flex gap-2.5">
          <button
            className={`btn ${statusFilter === "open" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setStatusFilter("open")}
          >
            Open Alerts ({alerts.filter((a) => a.status === "open").length})
          </button>
          <button
            className={`btn ${statusFilter === "acknowledged" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setStatusFilter("acknowledged")}
          >
            Acknowledged
          </button>
          <button
            className={`btn ${statusFilter === "resolved" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setStatusFilter("resolved")}
          >
            Resolved History
          </button>
          <button
            className={`btn ${statusFilter === "" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setStatusFilter("")}
          >
            All Alerts
          </button>
        </div>

        <button className="btn btn-primary" onClick={handleEvaluate} disabled={evaluating}>
          {evaluating ? <RefreshCw className="animate-spin" size={16} /> : <Bell size={16} />}
          Evaluate Analytical Rules Now
        </button>
      </div>

      {feedback && (
        <div className="px-4 py-3 bg-bg-muted rounded-sm border-l-4 border-primary mb-4">
          {feedback}
        </div>
      )}

      {/* Active Alerts Table */}
      <div className="card">
        <h3 className="font-bold mb-4">
          {statusFilter ? `${statusFilter.toUpperCase()} System Alerts` : "All System Alerts"}
        </h3>

        {loading ? (
          <div>Loading alerts...</div>
        ) : alerts.length === 0 ? (
          <div className="p-6 text-center text-text-muted">
            No {statusFilter} alerts found. The warehouse data is within expected operating limits.
          </div>
        ) : (
          <div className="table-container">
            <table className="dwbi-table">
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Rule Code</th>
                  <th>Target Entity</th>
                  <th>Message</th>
                  <th>Measured / Threshold</th>
                  <th>Status</th>
                  <th>Detected At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {alerts.map((al) => (
                  <tr key={al.alert_id}>
                    <td>
                      <span className={`badge ${al.severity === "critical" ? "badge-danger" : al.severity === "warning" ? "badge-warning" : "badge-info"}`}>
                        {al.severity.toUpperCase()}
                      </span>
                    </td>
                    <td><code>{al.rule_code}</code></td>
                    <td><strong>{al.entity_type} ({al.entity_key})</strong></td>
                    <td className="max-w-[320px]">{al.message}</td>
                    <td><strong>{Number(al.measured_value).toFixed(1)}</strong> / {Number(al.threshold_value).toFixed(1)}</td>
                    <td>
                      <span className={`badge ${al.status === "open" ? "badge-danger" : al.status === "acknowledged" ? "badge-warning" : "badge-success"}`}>
                        {al.status}
                      </span>
                    </td>
                    <td>{new Date(al.detected_at).toLocaleString()}</td>
                    <td>
                      <div className="flex gap-1.5">
                        {al.status === "open" && (
                          <button
                            className="btn btn-secondary px-2 py-1 text-xs"
                            onClick={() => handleAcknowledge(al.alert_id)}
                            title="Acknowledge alert"
                          >
                            <Check size={12} /> Ack
                          </button>
                        )}
                        {al.status !== "resolved" && (
                          <button
                            className="btn btn-secondary px-2 py-1 text-xs"
                            onClick={() => handleResolve(al.alert_id)}
                            title="Mark as resolved"
                          >
                            <CheckCheck size={12} /> Resolve
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Configured Alert Rules */}
      <div className="card">
        <div className="flex items-center gap-2.5 mb-4">
          <Sliders size={20} className="text-primary" />
          <h3 className="font-bold">Analytical Alert Rules & Thresholds</h3>
        </div>

        <div className="table-container">
          <table className="dwbi-table">
            <thead>
              <tr>
                <th>Rule Code</th>
                <th>Name</th>
                <th>Category</th>
                <th>Metric & Comparison</th>
                <th>Current Threshold</th>
                <th>Severity</th>
                <th>Edit Threshold</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.rule_id}>
                  <td><code>{r.code}</code></td>
                  <td><strong>{r.name}</strong></td>
                  <td><span className="badge badge-info">{r.category}</span></td>
                  <td>{r.metric} ({r.comparison})</td>
                  <td>
                    {editingRuleId === r.rule_id ? (
                      <input
                        type="number"
                        value={newThreshold}
                        onChange={(e) => setNewThreshold(parseFloat(e.target.value))}
                        className="w-[90px] px-2 py-1 rounded-sm border border-border-color"
                      />
                    ) : (
                      <strong>{Number(r.threshold)}</strong>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${r.severity === "critical" ? "badge-danger" : r.severity === "warning" ? "badge-warning" : "badge-info"}`}>
                      {r.severity}
                    </span>
                  </td>
                  <td>
                    {editingRuleId === r.rule_id ? (
                      <div className="flex gap-1.5">
                        <button className="btn btn-primary px-2 py-1 text-xs" onClick={() => handleSaveThreshold(r.rule_id)}>
                          Save
                        </button>
                        <button className="btn btn-secondary px-2 py-1 text-xs" onClick={() => setEditingRuleId(null)}>
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        className="btn btn-secondary px-2 py-1 text-xs"
                        onClick={() => {
                          setEditingRuleId(r.rule_id);
                          setNewThreshold(parseFloat(r.threshold));
                        }}
                      >
                        Adjust
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

