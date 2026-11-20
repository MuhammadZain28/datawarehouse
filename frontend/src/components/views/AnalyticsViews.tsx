import React, { useEffect, useState, useMemo } from "react";
import { Check, ShieldAlert } from "lucide-react";
import { api } from "../../api/client";
import { useDashboardFilters } from "../../context/DashboardFilterContext";
import { PageFilterBar, SectionFilterBar, InlineSearch } from "../Filters";
import { Pagination } from "../common/Pagination";

const PAGE_SIZE = 20;

export const StudentsAnalyticsView: React.FC = () => {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    setLoading(true);
    api.getStudentsAnalytics(filters).then(setData).finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => {
    setPage(1);
  }, [filters, search]);

  const filtered = useMemo(() => {
    if (!search.trim()) return data;
    const q = search.toLowerCase().trim();
    return data.filter(
      (r) =>
        r.academic_year?.toLowerCase().includes(q) ||
        r.department_name?.toLowerCase().includes(q) ||
        r.class_name?.toLowerCase().includes(q)
    );
  }, [data, search]);

  const paginated = useMemo(() => {
    return filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  }, [filtered, page]);

  return (
    <div className="flex flex-col gap-4">
      <PageFilterBar />
      <div className="card p-5">
        <h3 className="mb-2 font-bold">Student Population by Academic Year & Department</h3>
        <SectionFilterBar title="Filter Records" scopeLabel="TABLE FILTER" onReset={() => setSearch("")}>
          <InlineSearch value={search} onChange={setSearch} placeholder="Search student records..." />
        </SectionFilterBar>
        {loading ? (
          <div>Loading student analytics...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-text-muted">No student population data available.</div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>Academic Year</th>
                    <th>Department</th>
                    <th>Class</th>
                    <th>Grade</th>
                    <th>Section</th>
                    <th>Active</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((row, index) => (
                    <tr key={`${row.academic_year}-${row.class_name}-${index}`}>
                      <td><strong>{row.academic_year}</strong></td>
                      <td>{row.department_name}</td>
                      <td>{row.class_name}</td>
                      <td>{row.grade_level}</td>
                      <td>{row.section}</td>
                      <td><span className="badge badge-success">{row.active_students}</span></td>
                      <td><strong>{row.total_students}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination currentPage={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
          </div>
        )}
      </div>
    </div>
  );
};

export const AttendanceAnalyticsView: React.FC = () => {
  const [attendance, setAttendance] = useState<{ monthly_trends: any[]; at_risk_students: any[] }>({
    monthly_trends: [],
    at_risk_students: [],
  });
  const [loading, setLoading] = useState(true);
  const [riskPage, setRiskPage] = useState(1);
  const [trendPage, setTrendPage] = useState(1);
  const [riskSearch, setRiskSearch] = useState("");
  const [trendSearch, setTrendSearch] = useState("");
  const { filters } = useDashboardFilters();

  useEffect(() => {
    setLoading(true);
    api.getAttendanceAnalytics(filters).then(setAttendance).finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => {
    setRiskPage(1);
  }, [filters, riskSearch]);

  useEffect(() => {
    setTrendPage(1);
  }, [filters, trendSearch]);

  const filteredRisk = useMemo(() => {
    if (!riskSearch.trim()) return attendance.at_risk_students;
    const q = riskSearch.toLowerCase().trim();
    return attendance.at_risk_students.filter(
      (r) =>
        r.student_name?.toLowerCase().includes(q) ||
        r.student_number?.toLowerCase().includes(q) ||
        r.class_name?.toLowerCase().includes(q)
    );
  }, [attendance.at_risk_students, riskSearch]);

  const paginatedRisk = useMemo(() => {
    return filteredRisk.slice((riskPage - 1) * PAGE_SIZE, riskPage * PAGE_SIZE);
  }, [filteredRisk, riskPage]);

  const filteredTrends = useMemo(() => {
    if (!trendSearch.trim()) return attendance.monthly_trends;
    const q = trendSearch.toLowerCase().trim();
    return attendance.monthly_trends.filter(
      (r) =>
        r.class_name?.toLowerCase().includes(q) ||
        r.department_name?.toLowerCase().includes(q) ||
        r.month_name?.toLowerCase().includes(q)
    );
  }, [attendance.monthly_trends, trendSearch]);

  const paginatedTrends = useMemo(() => {
    return filteredTrends.slice((trendPage - 1) * PAGE_SIZE, trendPage * PAGE_SIZE);
  }, [filteredTrends, trendPage]);

  return (
    <div className="flex flex-col gap-6">
      <PageFilterBar showDateRange={true} />
      <div className="card border-l-4 border-danger p-5">
        <div className="mb-3 flex items-center gap-2.5">
          <ShieldAlert size={20} className="text-danger" />
          <h3 className="font-bold text-danger">At-Risk Students (Attendance &lt; 75%)</h3>
        </div>
        <SectionFilterBar title="Filter At-Risk Students" scopeLabel="TABLE FILTER" onReset={() => setRiskSearch("")}>
          <InlineSearch value={riskSearch} onChange={setRiskSearch} placeholder="Search student name or number..." />
        </SectionFilterBar>
        {loading ? (
          <div>Loading attendance data...</div>
        ) : filteredRisk.length === 0 ? (
          <div className="rounded-sm bg-success-bg p-4 text-success">No students currently below the threshold.</div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Name</th>
                    <th>Department</th>
                    <th>Class</th>
                    <th>Scheduled</th>
                    <th>Attended</th>
                    <th>Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRisk.map((row, index) => (
                    <tr key={`${row.student_number}-${index}`}>
                      <td><code>{row.student_number}</code></td>
                      <td><strong>{row.student_name}</strong></td>
                      <td>{row.department_name}</td>
                      <td>{row.class_name}</td>
                      <td>{row.sessions_scheduled}</td>
                      <td>{row.sessions_attended}</td>
                      <td><span className="badge badge-danger">{row.attendance_rate}%</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination currentPage={riskPage} totalItems={filteredRisk.length} pageSize={PAGE_SIZE} onPageChange={setRiskPage} />
          </div>
        )}
      </div>

      <div className="card p-5">
        <h3 className="mb-3 font-bold">Monthly Attendance by Class & Department</h3>
        <SectionFilterBar title="Filter Monthly Trends" scopeLabel="TABLE FILTER" onReset={() => setTrendSearch("")}>
          <InlineSearch value={trendSearch} onChange={setTrendSearch} placeholder="Search month, class, or department..." />
        </SectionFilterBar>
        <div className="table-container">
          <table className="dwbi-table">
            <thead>
              <tr>
                <th>Academic Year</th>
                <th>Month</th>
                <th>Department</th>
                <th>Class</th>
                <th>Scheduled</th>
                <th>Present</th>
                <th>Late</th>
                <th>Absent</th>
                <th>Rate</th>
              </tr>
            </thead>
            <tbody>
              {paginatedTrends.map((row, index) => (
                <tr key={`${row.academic_year}-${row.calendar_year}-${row.month_name}-${index}`}>
                  <td>{row.academic_year}</td>
                  <td>{row.month_name} {row.calendar_year}</td>
                  <td>{row.department_name}</td>
                  <td>{row.class_name}</td>
                  <td>{row.sessions_scheduled}</td>
                  <td>{row.sessions_present}</td>
                  <td>{row.sessions_late}</td>
                  <td>{row.sessions_absent}</td>
                  <td>{row.attendance_rate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pagination currentPage={trendPage} totalItems={filteredTrends.length} pageSize={PAGE_SIZE} onPageChange={setTrendPage} />
      </div>
    </div>
  );
};

export const AcademicsAnalyticsView: React.FC = () => {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    setLoading(true);
    api.getAcademicsAnalytics(filters).then(setData).finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => {
    setPage(1);
  }, [filters, search]);

  const filtered = useMemo(() => {
    if (!search.trim()) return data;
    const q = search.toLowerCase().trim();
    return data.filter(
      (r) =>
        r.examination_name?.toLowerCase().includes(q) ||
        r.subject_name?.toLowerCase().includes(q) ||
        r.class_name?.toLowerCase().includes(q)
    );
  }, [data, search]);

  const paginated = useMemo(() => {
    return filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  }, [filtered, page]);

  return (
    <div className="flex flex-col gap-4">
      <PageFilterBar />
      <div className="card p-5">
        <h3 className="mb-2 font-bold">Examination & Subject Performance</h3>
        <SectionFilterBar title="Filter Academic Results" scopeLabel="TABLE FILTER" onReset={() => setSearch("")}>
          <InlineSearch value={search} onChange={setSearch} placeholder="Search exam, subject, or class..." />
        </SectionFilterBar>
        {loading ? (
          <div>Loading academic analytics...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-text-muted">No academic performance data available.</div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>Academic Year</th>
                    <th>Exam</th>
                    <th>Subject</th>
                    <th>Department</th>
                    <th>Class</th>
                    <th>Results</th>
                    <th>Average</th>
                    <th>Pass Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {paginated.map((row, index) => (
                    <tr key={`${row.examination_name}-${row.subject_name}-${index}`}>
                      <td>{row.academic_year}</td>
                      <td><strong>{row.examination_name}</strong></td>
                      <td>{row.subject_name}</td>
                      <td>{row.department_name}</td>
                      <td>{row.class_name}</td>
                      <td>{row.results_count}</td>
                      <td>{row.avg_percentage}%</td>
                      <td><span className="badge badge-success">{row.pass_rate}%</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination currentPage={page} totalItems={filtered.length} pageSize={PAGE_SIZE} onPageChange={setPage} />
          </div>
        )}
      </div>
    </div>
  );
};

export const FinanceAnalyticsView: React.FC = () => {
  const [finance, setFinance] = useState<{ summary: any[]; monthly_collections: any[] }>({
    summary: [],
    monthly_collections: [],
  });
  const [loading, setLoading] = useState(true);
  const [summaryPage, setSummaryPage] = useState(1);
  const [summarySearch, setSummarySearch] = useState("");
  const { filters } = useDashboardFilters();

  useEffect(() => {
    setLoading(true);
    api.getFinanceAnalytics(filters).then(setFinance).finally(() => setLoading(false));
  }, [filters]);

  useEffect(() => {
    setSummaryPage(1);
  }, [filters, summarySearch]);

  const filteredSummary = useMemo(() => {
    if (!summarySearch.trim()) return finance.summary;
    const q = summarySearch.toLowerCase().trim();
    return finance.summary.filter(
      (r) =>
        r.class_name?.toLowerCase().includes(q) ||
        r.department_name?.toLowerCase().includes(q) ||
        r.academic_year?.toLowerCase().includes(q)
    );
  }, [finance.summary, summarySearch]);

  const paginatedSummary = useMemo(() => {
    return filteredSummary.slice((summaryPage - 1) * PAGE_SIZE, summaryPage * PAGE_SIZE);
  }, [filteredSummary, summaryPage]);

  return (
    <div className="flex flex-col gap-4">
      <PageFilterBar showDateRange={true} />
      <div className="card p-5">
        <h3 className="mb-2 font-bold">Fee Invoiced vs Collected</h3>
        <SectionFilterBar title="Filter Fee Summary" scopeLabel="TABLE FILTER" onReset={() => setSummarySearch("")}>
          <InlineSearch value={summarySearch} onChange={setSummarySearch} placeholder="Search class or department..." />
        </SectionFilterBar>
        {loading ? (
          <div>Loading financial analytics...</div>
        ) : filteredSummary.length === 0 ? (
          <div className="p-8 text-center text-text-muted">No financial data available.</div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>Academic Year</th>
                    <th>Department</th>
                    <th>Class</th>
                    <th>Invoices</th>
                    <th>Invoiced</th>
                    <th>Collected</th>
                    <th>Overdue</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedSummary.map((row, index) => (
                    <tr key={`${row.academic_year}-${row.class_name}-${index}`}>
                      <td>{row.academic_year}</td>
                      <td>{row.department_name}</td>
                      <td><strong>{row.class_name}</strong></td>
                      <td>{row.invoice_count}</td>
                      <td>${Number(row.total_invoiced).toLocaleString()}</td>
                      <td className="text-success">${Number(row.total_collected).toLocaleString()}</td>
                      <td className="text-danger">${Number(row.total_outstanding).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination currentPage={summaryPage} totalItems={filteredSummary.length} pageSize={PAGE_SIZE} onPageChange={setSummaryPage} />
          </div>
        )}
      </div>
    </div>
  );
};

export const DataQualityAnalyticsView: React.FC = () => {
  const [data, setData] = useState<{ rule_breakdown: any[]; unresolved_rejections: any[] }>({
    rule_breakdown: [],
    unresolved_rejections: [],
  });
  const [loading, setLoading] = useState(true);
  const [rulePage, setRulePage] = useState(1);
  const { filters } = useDashboardFilters();

  const loadData = () => {
    setLoading(true);
    api.getDataQualityReport(filters).then(setData).finally(() => setLoading(false));
  };

  useEffect(loadData, [filters]);

  const resolve = async (id: number) => {
    await api.resolveRejection(id);
    loadData();
  };

  const paginatedRules = useMemo(() => {
    return data.rule_breakdown.slice((rulePage - 1) * PAGE_SIZE, rulePage * PAGE_SIZE);
  }, [data.rule_breakdown, rulePage]);

  return (
    <div className="flex flex-col gap-4">
      <div className="card p-5">
        <h3 className="mb-4 font-bold">Data Quality Rule Violations</h3>
        {loading ? (
          <div>Loading quality data...</div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>Rule Code</th>
                    <th>Total</th>
                    <th>Unresolved</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRules.map((row, index) => (
                    <tr key={`${row.rule_code}-${index}`}>
                      <td><code>{row.rule_code}</code></td>
                      <td>{row.count}</td>
                      <td>{row.unresolved_count}</td>
                      <td>
                        {row.unresolved_count === 0 ? (
                          <Check size={16} className="text-success" />
                        ) : (
                          "Review rejected records"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination currentPage={rulePage} totalItems={data.rule_breakdown.length} pageSize={PAGE_SIZE} onPageChange={setRulePage} />
          </div>
        )}
      </div>
      <div className="card p-5">
        <h3 className="mb-4 font-bold">Unresolved Rejected Records</h3>
        {data.unresolved_rejections.map((row) => (
          <div key={row.rejected_id} className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-color p-3 text-sm">
            <span>#{row.rejected_id} <strong>{row.rule_code}</strong> — {row.reason}</span>
            <button type="button" className="btn btn-secondary px-2 py-1 text-xs" onClick={() => resolve(row.rejected_id)}>
              Mark resolved
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
