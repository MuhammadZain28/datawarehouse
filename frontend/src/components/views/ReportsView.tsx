import React, { useState, useEffect, useMemo } from "react";
import { FileText, Download, RefreshCw, CheckCircle, AlertCircle } from "lucide-react";
import { api } from "../../api/client";
import { SectionFilterBar, InlineSelect, InlineSearch } from "../Filters";
import { Pagination } from "../common/Pagination";
import { DetailSidePanel } from "../common/DetailSidePanel";
import { useDashboardFilters } from "../../context/DashboardFilterContext";

export const ReportsView: React.FC = () => {
  const { filters: dashboardFilters, defaultClass } = useDashboardFilters();
  const [reportType, setReportType] = useState("student_roster");
  const [format, setFormat] = useState("pdf");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [feedback, setFeedback] = useState<{ success: boolean; msg: string } | null>(null);
  const [filters, setFilters] = useState({
    academic_year: "",
    department_name: "",
    class_name: "",
  });

  useEffect(() => {
    setFilters((current) => ({
      ...current,
      academic_year: current.academic_year || dashboardFilters.academic_year || "",
      department_name: current.department_name || dashboardFilters.department || "",
      class_name: current.class_name || defaultClass || "",
    }));
  }, [dashboardFilters.academic_year, dashboardFilters.department, defaultClass]);

  // Table filtering and pagination states
  const [historyTypeFilter, setHistoryTypeFilter] = useState<string>("");
  const [historyFormatFilter, setHistoryFormatFilter] = useState<string>("");
  const [historySearch, setHistorySearch] = useState<string>("");
  const [historyPage, setHistoryPage] = useState<number>(1);
  const PAGE_SIZE = 20;

  useEffect(() => {
    loadHistory();
  }, []);

  useEffect(() => {
    setHistoryPage(1);
  }, [historyTypeFilter, historyFormatFilter, historySearch]);

  const loadHistory = async () => {
    try {
      const runs = await api.getReportHistory(100);
      setHistory(runs);
    } catch (err: any) {
      console.error(err);
    }
  };

  const handleGenerate = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const activeFilters = Object.fromEntries(
        Object.entries(filters).filter(([, value]) => value.trim() !== "")
      );
      const res = await api.generateReport(reportType, format, activeFilters);
      setFeedback({
        success: true,
        msg: `Report '${res.filename}' generated successfully (${res.row_count} rows)!`,
      });
      loadHistory();
    } catch (err: any) {
      setFeedback({ success: false, msg: err.message });
    } finally {
      setLoading(false);
    }
  };

  const availableReportTypes = useMemo(() => {
    const types = Array.from(new Set(history.map((h) => h.report_type).filter(Boolean)));
    return types.sort();
  }, [history]);

  const filteredHistory = useMemo(() => {
    return history.filter((run) => {
      if (historyTypeFilter && run.report_type !== historyTypeFilter) return false;
      if (historyFormatFilter && run.format?.toLowerCase() !== historyFormatFilter.toLowerCase()) return false;
      if (historySearch.trim()) {
        const query = historySearch.toLowerCase().trim();
        const matchName = run.filename?.toLowerCase().includes(query);
        const matchType = run.report_type?.toLowerCase().includes(query);
        if (!matchName && !matchType) return false;
      }
      return true;
    });
  }, [history, historyTypeFilter, historyFormatFilter, historySearch]);

  const paginatedHistory = useMemo(() => {
    const start = (historyPage - 1) * PAGE_SIZE;
    return filteredHistory.slice(start, start + PAGE_SIZE);
  }, [filteredHistory, historyPage]);

  return (
    <div className="flex flex-col gap-6">
      {/* Report Generator Card */}
      <div className="card p-3">
        <div className="flex items-center gap-2.5 mb-4">
          <FileText size={22} className="text-primary" />
          <h3 className="font-bold">Generate School Analytical Report</h3>
        </div>

        {feedback && (
          <div className={`px-4 py-3 rounded-sm flex items-center gap-2.5 mb-4 ${feedback.success ? "bg-success-bg text-success" : "bg-danger-bg text-danger"}`}>
            {feedback.success ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
            <span>{feedback.msg}</span>
          </div>
        )}

        <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-3 mb-5">
          <div>
            <label className="block font-semibold text-sm mb-1.5">
              Report Type
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="w-full px-3 py-2 rounded-sm border border-border-color bg-white"
            >
              <option value="student_roster">Student Directory & Current Roster</option>
              <option value="low_attendance">At-Risk Low Attendance Report (&lt; 75%)</option>
              <option value="exam_performance">Examination Performance & Pass Rates</option>
              <option value="fee_summary">Fee Invoicing, Collections & Overdue</option>
              <option value="etl_summary">ETL Job Runs & Data Quality Reconciliation</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-sm mb-1.5">
              Export Format
            </label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="w-full px-3 py-2 rounded-sm border border-border-color bg-white"
            >
              <option value="pdf">PDF Document (Formatted for Printing)</option>
              <option value="csv">CSV Spreadsheet (UTF-8)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4 mb-5">
          {(["academic_year", "department_name", "class_name"] as const).map((key) => (
            <label key={key} className="text-sm">
              <span className="block font-semibold mb-1.5">
                {key.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())}
              </span>
              <input
                value={filters[key]}
                onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
                placeholder="All"
                className="w-full px-3 py-2 rounded-sm border border-border-color"
              />
            </label>
          ))}
        </div>

        <button className="btn btn-primary p-2" onClick={handleGenerate} disabled={loading}>
          {loading ? <RefreshCw className="animate-spin" size={16} /> : <FileText size={16} />}
          Generate & Export Report
        </button>
      </div>

      {/* Generated Reports History */}
      <div className="card p-3">
        <h3 className="font-bold mb-1">Report Generation History</h3>
        <p className="text-text-muted text-xs mb-3">Audit trail and downloads for generated analytical reports.</p>

        <SectionFilterBar
          title="Filter Report Runs"
          scopeLabel="TABLE FILTER"
          onReset={() => {
            setHistoryTypeFilter("");
            setHistoryFormatFilter("");
            setHistorySearch("");
          }}
        >
          {availableReportTypes.length > 0 && (
            <InlineSelect
              label="Type"
              value={historyTypeFilter}
              options={availableReportTypes.map((t) => ({ label: t, value: t }))}
              onChange={setHistoryTypeFilter}
              placeholder="All Types"
            />
          )}

          <InlineSelect
            label="Format"
            value={historyFormatFilter}
            options={[
              { label: "PDF", value: "pdf" },
              { label: "CSV", value: "csv" },
            ]}
            onChange={setHistoryFormatFilter}
            placeholder="All Formats"
          />

          <InlineSearch
            value={historySearch}
            onChange={setHistorySearch}
            placeholder="Search report filename..."
          />
        </SectionFilterBar>

        {history.length === 0 ? (
          <div className="p-3 text-text-muted text-center">No reports generated yet.</div>
        ) : filteredHistory.length === 0 ? (
          <div className="p-3 text-text-muted text-center">No reports match the selected filters.</div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>Report Type</th>
                    <th>Format</th>
                    <th>Filename</th>
                    <th>Download</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedHistory.map((run) => (
                    <tr
                      key={run.report_run_id}
                      tabIndex={0}
                      aria-label={`View details for ${run.report_type} report`}
                      className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
                      onClick={() => setSelectedReport(run)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedReport(run);
                        }
                      }}
                    >
                      <td><strong>{run.report_type}</strong></td>
                      <td><span className="badge badge-info">{run.format.toUpperCase()}</span></td>
                      <td>{run.filename}</td>
                      <td>
                        <a
                          href={api.getReportDownloadUrl(run.report_run_id)}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary px-2.5 py-1 text-xs"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <Download size={14} /> Download
                        </a>
                      </td>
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
        )}
      </div>
      <DetailSidePanel
        title={selectedReport?.report_type || "Generated report"}
        row={selectedReport}
        onClose={() => setSelectedReport(null)}
      />
    </div>
  );
};
