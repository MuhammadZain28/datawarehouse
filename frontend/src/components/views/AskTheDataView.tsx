import React, { useState, useMemo, useEffect } from "react";
import { Send, Code, Clock, ShieldCheck, AlertCircle, Sparkles } from "lucide-react";
import { api } from "../../api/client";
import { SectionFilterBar, InlineSearch } from "../Filters";
import { Pagination } from "../common/Pagination";

const SUGGESTED_QUESTIONS = [
  "Which classes had attendance below 75%?",
  "Which students have the highest outstanding fee balances?",
  "Show monthly fee collections breakdown by payment method",
  "Compare examination performance and pass rates by department",
  "How many students are enrolled across academic years?",
  "Show student directory with current enrollment status",
];

export const AskTheDataView: React.FC = () => {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [showSql, setShowSql] = useState(false);
  const [response, setResponse] = useState<any | null>(null);

  // Table filter & pagination states
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 20;

  useEffect(() => {
    setCurrentPage(1);
  }, [response, searchQuery]);

  const handleAsk = async (qText?: string) => {
    const q = qText || question;
    if (!q.trim()) return;
    setLoading(true);
    setResponse(null);
    setSearchQuery("");
    try {
      const res = await api.queryNLQ(q);
      setResponse(res);
      if (qText) setQuestion(qText);
    } catch (err: any) {
      setResponse({ success: false, error: err.message, question: q });
    } finally {
      setLoading(false);
    }
  };

  const filteredRows = useMemo(() => {
    if (!response?.rows) return [];
    if (!searchQuery.trim()) return response.rows;
    const q = searchQuery.toLowerCase().trim();
    return response.rows.filter((row: any) => {
      return Object.values(row).some((val) =>
        String(val ?? "").toLowerCase().includes(q)
      );
    });
  }, [response, searchQuery]);

  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, currentPage]);

  return (
    <div className="flex flex-col gap-6">
      {/* Search & Prompt Card */}
      <div className="card p-3">
        <div className="flex items-center gap-2.5 mb-4">
          <Sparkles size={22} className="text-primary" />
          <h3 className="font-bold">Ask the Data (Natural Language School Analytics)</h3>
        </div>
        <p className="text-text-muted text-sm mb-5">
          Ask analytical questions in plain English. Queries are verified using SQLGlot against approved warehouse views (<code>warehouse.vw_*</code>) and executed in a read-only environment.
        </p>

        {/* Suggested Queries Pills */}
        <div className="mb-4">
          <div className="text-xs font-semibold text-text-muted mb-2">
            Suggested Queries:
          </div>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((sq, i) => (
              <button
                key={i}
                type="button"
                className="btn btn-secondary px-3 py-1 text-xs rounded-full hover:border-primary transition-colors"
                onClick={() => handleAsk(sq)}
              >
                {sq}
              </button>
            ))}
          </div>
        </div>

        {/* Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          className="flex gap-2.5"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. Which classes had attendance below 75%?"
            className="flex-1 px-4 py-3 rounded-full border border-border-color text-sm bg-bg-card text-text-main focus:outline-none focus:border-border-focus"
          />
          <button type="submit" className="btn btn-primary px-6 py-2" disabled={loading}>
            {loading ? <Clock className="animate-spin" size={18} /> : <Send size={18} />}
            Ask
          </button>
        </form>
      </div>

      {/* Response Section */}
      {response && (
        <div className="card p-3">
          {response.success ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap justify-between items-start gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <ShieldCheck size={18} className="text-success" />
                    <span className="badge badge-success">SQLGlot Validated (Read-Only)</span>
                    <span className="text-xs text-text-muted">
                      Duration: {response.duration_ms} ms | Total Rows: {response.row_count}
                    </span>
                  </div>
                  <h3 className="font-bold">{response.explanation}</h3>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary px-3 py-1 text-xs"
                  onClick={() => setShowSql(!showSql)}
                >
                  <Code size={14} /> {showSql ? "Hide SQL" : "Inspect SQL"}
                </button>
              </div>

              {/* Expandable SQL Preview */}
              {showSql && (
                <div className="bg-bg-muted text-text-muted p-3.5 rounded-lg font-mono text-xs overflow-x-auto border border-border-color">
                  <pre>{response.generated_sql}</pre>
                </div>
              )}

              {/* Table Filter Bar */}
              {response.rows && response.rows.length > 0 && (
                <SectionFilterBar
                  title="Filter Result Rows"
                  scopeLabel="TABLE FILTER"
                  onReset={() => setSearchQuery("")}
                >
                  <InlineSearch
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Search in query results..."
                  />
                </SectionFilterBar>
              )}

              {/* Table of Results */}
              {response.rows && response.rows.length > 0 ? (
                filteredRows.length === 0 ? (
                  <div className="p-3 text-center text-text-muted">
                    No results match &quot;{searchQuery}&quot;.
                  </div>
                ) : (
                  <div>
                    <div className="table-container">
                      <table className="dwbi-table">
                        <thead>
                          <tr>
                            {response.columns?.map((c: string) => (
                              <th key={c}>{c.replace(/_/g, " ").toUpperCase()}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedRows.map((row: any, idx: number) => (
                            <tr key={idx}>
                              {response.columns?.map((c: string) => (
                                <td key={c}>
                                  {row[c] !== null && row[c] !== undefined ? String(row[c]) : "-"}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Pagination (20 rows per page) */}
                    <Pagination
                      currentPage={currentPage}
                      totalItems={filteredRows.length}
                      pageSize={PAGE_SIZE}
                      onPageChange={setCurrentPage}
                    />
                  </div>
                )
              ) : (
                <div className="p-3 text-center text-text-muted">
                  Zero rows returned. No matching records found for this query.
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2.5 text-danger">
              <AlertCircle size={20} />
              <div>
                <strong>Query Rejected:</strong> {response.error}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
