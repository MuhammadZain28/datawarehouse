import React, { useState, useEffect, useMemo } from "react";
import { Bell, RefreshCw, Check, CheckCheck, Sliders } from "lucide-react";
import { api } from "../../api/client";
import { SectionFilterBar, InlineSelect, InlineSearch } from "../Filters";
import { Pagination } from "../common/Pagination";
import { DetailSidePanel } from "../common/DetailSidePanel";

export const AlertsView: React.FC = () => {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [loading, setLoading] = useState(true);
  const [evaluating, setEvaluating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [selectedAlert, setSelectedAlert] = useState<any | null>(null);

  // Alerts Table Filters & Pagination
  const [alertSeverityFilter, setAlertSeverityFilter] = useState<string>("");
  const [alertRuleFilter, setAlertRuleFilter] = useState<string>("");
  const [alertSearch, setAlertSearch] = useState<string>("");
  const [alertPage, setAlertPage] = useState<number>(1);

  // Rules Table Filters & Pagination
  const [ruleCategoryFilter, setRuleCategoryFilter] = useState<string>("");
  const [rulePage, setRulePage] = useState<number>(1);

  const PAGE_SIZE = 20;

  // Threshold editing
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [newThreshold, setNewThreshold] = useState<number>(0);

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  useEffect(() => {
    setAlertPage(1);
  }, [statusFilter, alertSeverityFilter, alertRuleFilter, alertSearch]);

  useEffect(() => {
    setRulePage(1);
  }, [ruleCategoryFilter]);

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

  const availableAlertRules = useMemo(() => {
    const codes = Array.from(new Set(alerts.map((a) => a.rule_code).filter(Boolean)));
    return codes.sort();
  }, [alerts]);

  const availableRuleCategories = useMemo(() => {
    const cats = Array.from(new Set(rules.map((r) => r.category).filter(Boolean)));
    return cats.sort();
  }, [rules]);

  // Filtered & Paginated Alerts
  const filteredAlerts = useMemo(() => {
    return alerts.filter((al) => {
      if (alertSeverityFilter && al.severity?.toLowerCase() !== alertSeverityFilter.toLowerCase()) return false;
      if (alertRuleFilter && al.rule_code !== alertRuleFilter) return false;
      if (alertSearch.trim()) {
        const query = alertSearch.toLowerCase().trim();
        const matchMsg = al.message?.toLowerCase().includes(query);
        const matchEntity = `${al.entity_type} ${al.entity_key}`.toLowerCase().includes(query);
        const matchRule = al.rule_code?.toLowerCase().includes(query);
        if (!matchMsg && !matchEntity && !matchRule) return false;
      }
      return true;
    });
  }, [alerts, alertSeverityFilter, alertRuleFilter, alertSearch]);

  const paginatedAlerts = useMemo(() => {
    const start = (alertPage - 1) * PAGE_SIZE;
    return filteredAlerts.slice(start, start + PAGE_SIZE);
  }, [filteredAlerts, alertPage]);

  // Filtered & Paginated Rules
  const filteredRules = useMemo(() => {
    return rules.filter((r) => {
      if (ruleCategoryFilter && r.category !== ruleCategoryFilter) return false;
      return true;
    });
  }, [rules, ruleCategoryFilter]);

  const paginatedRules = useMemo(() => {
    const start = (rulePage - 1) * PAGE_SIZE;
    return filteredRules.slice(start, start + PAGE_SIZE);
  }, [filteredRules, rulePage]);

  return (
    <div className="flex flex-col gap-6">
      {/* Action Bar */}
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div className="flex flex-wrap gap-2">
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
        <div className="px-4 py-3 bg-bg-muted rounded-lg border-l-4 border-primary text-sm font-medium">
          {feedback}
        </div>
      )}

      {/* Active Alerts Table */}
      <div className="card p-3">
        <h3 className="font-bold mb-1">
          {statusFilter ? `${statusFilter.toUpperCase()} System Alerts` : "All System Alerts"}
        </h3>
        <p className="text-text-muted text-xs mb-3">Audited threshold breaches, critical flags, and exception notifications.</p>

        <SectionFilterBar
          title="Filter System Alerts"
          scopeLabel="TABLE FILTER"
          onReset={() => {
            setAlertSeverityFilter("");
            setAlertRuleFilter("");
            setAlertSearch("");
          }}
        >
          <InlineSelect
            label="Severity"
            value={alertSeverityFilter}
            options={[
              { label: "Critical", value: "critical" },
              { label: "Warning", value: "warning" },
              { label: "Info", value: "info" },
            ]}
            onChange={setAlertSeverityFilter}
            placeholder="All Severities"
          />

          {availableAlertRules.length > 0 && (
            <InlineSelect
              label="Rule Code"
              value={alertRuleFilter}
              options={availableAlertRules.map((c) => ({ label: c, value: c }))}
              onChange={setAlertRuleFilter}
              placeholder="All Rules"
            />
          )}

          <InlineSearch
            value={alertSearch}
            onChange={setAlertSearch}
            placeholder="Search alert message..."
          />
        </SectionFilterBar>

        {loading ? (
          <div className="py-8 text-center text-text-muted">Loading alerts...</div>
        ) : filteredAlerts.length === 0 ? (
          <div className="p-6 text-center text-text-muted">
            {alerts.length === 0
              ? `No ${statusFilter || ""} alerts found. The warehouse data is within expected operating limits.`
              : "No alerts match the selected filters."}
          </div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>Alert</th>
                    <th>Severity</th>
                    <th>Measured / Threshold</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedAlerts.map((al) => (
                    <tr
                      key={al.alert_id}
                      tabIndex={0}
                      aria-label={`View details for ${al.rule_code} alert`}
                      className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
                      onClick={() => setSelectedAlert(al)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedAlert(al);
                        }
                      }}
                    >
                      <td><strong>{al.rule_code}</strong><div className="text-xs text-text-muted">{al.entity_type} ({al.entity_key})</div></td>
                      <td>
                        <span className={`badge ${al.severity === "critical" ? "badge-danger" : al.severity === "warning" ? "badge-warning" : "badge-info"}`}>
                          {al.severity.toUpperCase()}
                        </span>
                      </td>
                      <td><strong>{Number(al.measured_value).toFixed(1)}</strong> / {Number(al.threshold_value).toFixed(1)}</td>
                      <td><span className="badge badge-secondary">{al.status}</span></td>
                      <td>
                        <div className="flex gap-1.5">
                          {al.status === "open" && (
                            <button
                              className="btn btn-secondary px-2 py-1 text-xs"
                              title="Acknowledge alert"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleAcknowledge(al.alert_id);
                              }}
                            >
                              <Check size={13} /> Ack
                            </button>
                          )}
                          {al.status !== "resolved" && (
                            <button
                              className="btn btn-primary px-2 py-1 text-xs"
                              title="Resolve alert"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleResolve(al.alert_id);
                              }}
                            >
                              <CheckCheck size={13} /> Resolve
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              currentPage={alertPage}
              totalItems={filteredAlerts.length}
              pageSize={PAGE_SIZE}
              onPageChange={setAlertPage}
            />
          </div>
        )}
      </div>

      {/* Alert Rules & Thresholds Config Table */}
      <div className="card p-3">
        <div className="flex items-center gap-2 mb-1">
          <Sliders size={18} className="text-primary" />
          <h3 className="font-bold">Analytical Alert Rules & Sensitivity Thresholds</h3>
        </div>
        <p className="text-text-muted text-xs mb-3">Adjust rule criteria and evaluation thresholds for the automated exception detector.</p>

        <SectionFilterBar
          title="Filter Alert Rules"
          scopeLabel="TABLE FILTER"
          onReset={() => setRuleCategoryFilter("")}
        >
          {availableRuleCategories.length > 0 && (
            <InlineSelect
              label="Category"
              value={ruleCategoryFilter}
              options={availableRuleCategories.map((c) => ({ label: c.toUpperCase(), value: c }))}
              onChange={setRuleCategoryFilter}
              placeholder="All Categories"
            />
          )}
        </SectionFilterBar>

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
              {paginatedRules.map((r) => (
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

        <Pagination
          currentPage={rulePage}
          totalItems={filteredRules.length}
          pageSize={PAGE_SIZE}
          onPageChange={setRulePage}
        />
      </div>
      <DetailSidePanel
        title={selectedAlert?.rule_code || "Alert"}
        row={selectedAlert}
        onClose={() => setSelectedAlert(null)}
      />
    </div>
  );
};
