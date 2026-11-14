import React, { useState, useEffect } from "react";
import { FileText, Download, RefreshCw, CheckCircle, AlertCircle } from "lucide-react";
import { api } from "../../api/client";

export const ReportsView: React.FC = () => {
  const [reportType, setReportType] = useState("student_roster");
  const [format, setFormat] = useState("pdf");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [feedback, setFeedback] = useState<{ success: boolean; msg: string } | null>(null);
  const [filters, setFilters] = useState({
    academic_year: "",
    department_name: "",
    class_name: "",
  });

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      const runs = await api.getReportHistory(30);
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

  return (
    <div className="flex flex-col gap-6">
      {/* Report Generator Card */}
      <div className="card">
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

        <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-5 mb-5">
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
              <option value="fee_summary">Fee Invoicing, Collections & Outstanding</option>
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

        <button className="btn btn-primary" onClick={handleGenerate} disabled={loading}>
          {loading ? <RefreshCw className="animate-spin" size={16} /> : <FileText size={16} />}
          Generate & Export Report
        </button>
      </div>

      {/* Generated Reports History */}
      <div className="card">
        <h3 className="font-bold mb-4">Report Generation History</h3>
        {history.length === 0 ? (
          <div className="p-5 text-text-muted text-center">No reports generated yet.</div>
        ) : (
          <div className="table-container">
            <table className="dwbi-table">
              <thead>
                <tr>
                  <th>Run ID</th>
                  <th>Report Type</th>
                  <th>Format</th>
                  <th>Filename</th>
                  <th>Generated Time</th>
                  <th>Download</th>
                </tr>
              </thead>
              <tbody>
                {history.map((run) => (
                  <tr key={run.report_run_id}>
                    <td>#{run.report_run_id}</td>
                    <td><strong>{run.report_type}</strong></td>
                    <td><span className="badge badge-info">{run.format.toUpperCase()}</span></td>
                    <td>{run.filename}</td>
                    <td>{new Date(run.generated_at).toLocaleString()}</td>
                    <td>
                      <a
                        href={api.getReportDownloadUrl(run.report_run_id)}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary px-2.5 py-1 text-xs"
                      >
                        <Download size={14} /> Download
                      </a>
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

