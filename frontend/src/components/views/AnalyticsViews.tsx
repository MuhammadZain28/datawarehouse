import React, { useEffect, useState } from "react";
import { Check, ShieldAlert } from "lucide-react";
import { api } from "../../api/client";
import { useDashboardFilters } from "../../context/DashboardFilterContext";
import { FilterBar } from "../Filters";

const AnalyticsFilterBar: React.FC = () => {
  const { filters, applyFilters, clearFilters } = useDashboardFilters();
  return <FilterBar filters={filters} onApply={applyFilters} onClear={clearFilters} />;
};

export const StudentsAnalyticsView: React.FC = () => {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    setLoading(true);
    api.getStudentsAnalytics(filters).then(setData).finally(() => setLoading(false));
  }, [filters]);

  return (
    <div className="flex flex-col gap-4">
      <AnalyticsFilterBar />
      <div className="card">
        <h3 className="mb-4 font-bold">Student Population by Academic Year & Department</h3>
        {loading ? <div>Loading student analytics...</div> : data.length === 0 ? (
          <div className="p-8 text-center text-text-muted">No student population data available.</div>
        ) : (
          <div className="table-container">
            <table className="dwbi-table">
              <thead><tr><th>Academic Year</th><th>Department</th><th>Class</th><th>Grade</th><th>Section</th><th>Active</th><th>Total</th></tr></thead>
              <tbody>{data.map((row, index) => (
                <tr key={`${row.academic_year}-${row.class_name}-${index}`}>
                  <td><strong>{row.academic_year}</strong></td>
                  <td>{row.department_name}</td>
                  <td>{row.class_name}</td>
                  <td>{row.grade_level}</td>
                  <td>{row.section}</td>
                  <td><span className="badge badge-success">{row.active_students}</span></td>
                  <td><strong>{row.total_students}</strong></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const AttendanceAnalyticsView: React.FC = () => {
  const [attendance, setAttendance] = useState<{ monthly_trends: any[]; at_risk_students: any[] }>({ monthly_trends: [], at_risk_students: [] });
  const [loading, setLoading] = useState(true);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    setLoading(true);
    api.getAttendanceAnalytics(filters).then(setAttendance).finally(() => setLoading(false));
  }, [filters]);

  return (
    <div className="flex flex-col gap-6">
      <AnalyticsFilterBar />
      <div className="card border-l-4 border-danger">
        <div className="mb-3 flex items-center gap-2.5">
          <ShieldAlert size={20} className="text-danger" />
          <h3 className="font-bold text-danger">At-Risk Students (Attendance &lt; 75%)</h3>
        </div>
        {loading ? <div>Loading attendance data...</div> : attendance.at_risk_students.length === 0 ? (
          <div className="rounded-sm bg-success-bg p-4 text-success">No students currently below the threshold.</div>
        ) : (
          <div className="table-container">
            <table className="dwbi-table">
              <thead><tr><th>Student</th><th>Name</th><th>Department</th><th>Class</th><th>Scheduled</th><th>Attended</th><th>Rate</th></tr></thead>
              <tbody>{attendance.at_risk_students.map((row, index) => (
                <tr key={`${row.student_number}-${index}`}>
                  <td><code>{row.student_number}</code></td><td><strong>{row.student_name}</strong></td>
                  <td>{row.department_name}</td><td>{row.class_name}</td>
                  <td>{row.sessions_scheduled}</td><td>{row.sessions_attended}</td>
                  <td><span className="badge badge-danger">{row.attendance_rate}%</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
      <div className="card">
        <h3 className="mb-4 font-bold">Monthly Attendance by Class & Department</h3>
        <div className="table-container">
          <table className="dwbi-table">
            <thead><tr><th>Academic Year</th><th>Month</th><th>Department</th><th>Class</th><th>Scheduled</th><th>Present</th><th>Late</th><th>Absent</th><th>Rate</th></tr></thead>
            <tbody>{attendance.monthly_trends.map((row, index) => (
              <tr key={`${row.academic_year}-${row.calendar_year}-${row.month_name}-${index}`}>
                <td>{row.academic_year}</td><td>{row.month_name} {row.calendar_year}</td><td>{row.department_name}</td><td>{row.class_name}</td>
                <td>{row.sessions_scheduled}</td><td>{row.sessions_present}</td><td>{row.sessions_late}</td><td>{row.sessions_absent}</td>
                <td>{row.attendance_rate}%</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export const AcademicsAnalyticsView: React.FC = () => {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    setLoading(true);
    api.getAcademicsAnalytics(filters).then(setData).finally(() => setLoading(false));
  }, [filters]);

  return (
    <div className="flex flex-col gap-4">
      <AnalyticsFilterBar />
      <div className="card">
        <h3 className="mb-4 font-bold">Examination & Subject Performance</h3>
        {loading ? <div>Loading academic analytics...</div> : data.length === 0 ? (
          <div className="p-8 text-center text-text-muted">No academic performance data available.</div>
        ) : (
          <div className="table-container">
            <table className="dwbi-table">
              <thead><tr><th>Academic Year</th><th>Exam</th><th>Subject</th><th>Department</th><th>Class</th><th>Results</th><th>Average</th><th>Pass Rate</th></tr></thead>
              <tbody>{data.map((row, index) => (
                <tr key={`${row.examination_name}-${row.subject_name}-${index}`}>
                  <td>{row.academic_year}</td><td><strong>{row.examination_name}</strong></td><td>{row.subject_name}</td>
                  <td>{row.department_name}</td><td>{row.class_name}</td><td>{row.results_count}</td>
                  <td>{row.avg_percentage}%</td><td><span className="badge badge-success">{row.pass_rate}%</span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const FinanceAnalyticsView: React.FC = () => {
  const [finance, setFinance] = useState<{ summary: any[]; monthly_collections: any[] }>({ summary: [], monthly_collections: [] });
  const [loading, setLoading] = useState(true);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    setLoading(true);
    api.getFinanceAnalytics(filters).then(setFinance).finally(() => setLoading(false));
  }, [filters]);

  return (
    <div className="flex flex-col gap-4">
      <AnalyticsFilterBar />
      <div className="card">
        <h3 className="mb-4 font-bold">Fee Invoiced vs Collected</h3>
        {loading ? <div>Loading financial analytics...</div> : finance.summary.length === 0 ? (
          <div className="p-8 text-center text-text-muted">No financial data available.</div>
        ) : (
          <div className="table-container">
            <table className="dwbi-table">
              <thead><tr><th>Academic Year</th><th>Department</th><th>Class</th><th>Invoices</th><th>Invoiced</th><th>Collected</th><th>Outstanding</th></tr></thead>
              <tbody>{finance.summary.map((row, index) => (
                <tr key={`${row.academic_year}-${row.class_name}-${index}`}>
                  <td>{row.academic_year}</td><td>{row.department_name}</td><td><strong>{row.class_name}</strong></td><td>{row.invoice_count}</td>
                  <td>{Number(row.total_invoiced).toLocaleString()}</td><td className="text-success">{Number(row.total_collected).toLocaleString()}</td>
                  <td className="text-danger">{Number(row.total_outstanding).toLocaleString()}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export const DataQualityAnalyticsView: React.FC = () => {
  const [data, setData] = useState<{ rule_breakdown: any[]; unresolved_rejections: any[] }>({ rule_breakdown: [], unresolved_rejections: [] });
  const [loading, setLoading] = useState(true);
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

  return (
    <div className="flex flex-col gap-4">
      <div className="card">
        <h3 className="mb-4 font-bold">Data Quality Rule Violations</h3>
        {loading ? <div>Loading quality data...</div> : (
          <div className="table-container">
            <table className="dwbi-table">
              <thead><tr><th>Rule Code</th><th>Total</th><th>Unresolved</th><th>Action</th></tr></thead>
              <tbody>{data.rule_breakdown.map((row, index) => (
                <tr key={`${row.rule_code}-${index}`}><td><code>{row.rule_code}</code></td><td>{row.count}</td><td>{row.unresolved_count}</td><td>{row.unresolved_count === 0 ? <Check size={16} className="text-success" /> : "Review rejected records"}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
      <div className="card">
        <h3 className="mb-4 font-bold">Unresolved Rejected Records</h3>
        {data.unresolved_rejections.map((row) => (
          <div key={row.rejected_id} className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-color p-3 text-sm">
            <span>#{row.rejected_id} <strong>{row.rule_code}</strong> — {row.reason}</span>
            <button type="button" className="btn btn-secondary px-2 py-1 text-xs" onClick={() => resolve(row.rejected_id)}>Mark resolved</button>
          </div>
        ))}
      </div>
    </div>
  );
};
