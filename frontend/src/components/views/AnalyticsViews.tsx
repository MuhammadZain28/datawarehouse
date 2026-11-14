import React, { useState, useEffect } from "react";
import { Check, ShieldAlert } from "lucide-react";
import { api } from "../../api/client";

// --- 1. STUDENTS ANALYTICS VIEW ---
export const StudentsAnalyticsView: React.FC = () => {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getStudentsAnalytics()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="card">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="font-bold">Student Population by Academic Year & Department</h3>
          <p className="text-text-muted text-sm">Aggregated from warehouse view: <code>vw_student_population_by_year</code></p>
        </div>
      </div>

      {loading ? (
        <div>Loading student analytics...</div>
      ) : data.length === 0 ? (
        <div className="p-8 text-center text-text-muted">No student population data imported yet. Use the ETL Wizard to import students and classes.</div>
      ) : (
        <div className="table-container">
          <table className="dwbi-table">
            <thead>
              <tr>
                <th>Academic Year</th>
                <th>Department</th>
                <th>Class Name</th>
                <th>Grade Level</th>
                <th>Section</th>
                <th>Active Students</th>
                <th>Total Students</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r, i) => (
                <tr key={i}>
                  <td><strong>{r.academic_year}</strong></td>
                  <td>{r.department_name}</td>
                  <td>{r.class_name}</td>
                  <td>Grade {r.grade_level}</td>
                  <td>{r.section}</td>
                  <td><span className="badge badge-success">{r.active_students}</span></td>
                  <td><strong>{r.total_students}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// --- 2. ATTENDANCE ANALYTICS VIEW ---
export const AttendanceAnalyticsView: React.FC = () => {
  const [attendance, setAttendance] = useState<{ monthly_trends: any[]; at_risk_students: any[] }>({
    monthly_trends: [],
    at_risk_students: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getAttendanceAnalytics()
      .then(setAttendance)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="flex flex-col gap-6">
      {/* At-Risk Low Attendance Alert List */}
      <div className="card border-l-4 border-danger">
        <div className="flex items-center gap-2.5 mb-3">
          <ShieldAlert size={20} className="text-danger" />
          <h3 className="font-bold text-danger">At-Risk Students (Attendance &lt; 75%)</h3>
        </div>
        <p className="text-text-muted text-sm mb-4">
          Flagged according to school system policy (threshold: 75%). Early intervention required.
        </p>

        {loading ? (
          <div>Loading attendance data...</div>
        ) : attendance.at_risk_students.length === 0 ? (
          <div className="p-4 bg-success-bg text-success rounded-sm">
            No students currently below the 75% attendance threshold!
          </div>
        ) : (
          <div className="table-container">
            <table className="dwbi-table">
              <thead>
                <tr>
                  <th>Student Number</th>
                  <th>Student Name</th>
                  <th>Department</th>
                  <th>Class</th>
                  <th>Scheduled Sessions</th>
                  <th>Attended Sessions</th>
                  <th>Absences</th>
                  <th>Attendance Rate</th>
                </tr>
              </thead>
              <tbody>
                {attendance.at_risk_students.map((st, i) => (
                  <tr key={i}>
                    <td><code>{st.student_number}</code></td>
                    <td><strong>{st.student_name}</strong></td>
                    <td>{st.department_name}</td>
                    <td>{st.class_name}</td>
                    <td>{st.sessions_scheduled}</td>
                    <td>{st.sessions_attended}</td>
                    <td><span className="badge badge-danger">{st.sessions_absent}</span></td>
                    <td><span className="badge badge-danger">{st.attendance_rate}%</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Monthly Attendance Trends */}
      <div className="card">
        <h3 className="font-bold mb-4">Monthly Attendance by Class & Department</h3>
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
                <th>Attendance Rate</th>
              </tr>
            </thead>
            <tbody>
              {attendance.monthly_trends.map((m, i) => (
                <tr key={i}>
                  <td>{m.academic_year}</td>
                  <td><strong>{m.month_name} {m.calendar_year}</strong></td>
                  <td>{m.department_name}</td>
                  <td>{m.class_name}</td>
                  <td>{m.sessions_scheduled}</td>
                  <td>{m.sessions_present}</td>
                  <td>{m.sessions_late}</td>
                  <td>{m.sessions_absent}</td>
                  <td>
                    <span className={`badge ${Number(m.attendance_rate) >= 75 ? "badge-success" : "badge-danger"}`}>
                      {m.attendance_rate}%
                    </span>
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

// --- 3. ACADEMICS ANALYTICS VIEW ---
export const AcademicsAnalyticsView: React.FC = () => {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getAcademicsAnalytics()
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="card">
      <div className="mb-4">
        <h3 className="font-bold">Examination & Subject Performance Summary</h3>
        <p className="text-text-muted text-sm">
          Aggregated pass rates, score averages, and result counts (from <code>vw_exam_performance_summary</code>)
        </p>
      </div>

      {loading ? (
        <div>Loading academic analytics...</div>
      ) : data.length === 0 ? (
        <div className="p-8 text-center text-text-muted">No exam results imported yet.</div>
      ) : (
        <div className="table-container">
          <table className="dwbi-table">
            <thead>
              <tr>
                <th>Academic Year</th>
                <th>Exam Name</th>
                <th>Subject</th>
                <th>Department</th>
                <th>Class</th>
                <th>Results Count</th>
                <th>Average Score</th>
                <th>Pass Count</th>
                <th>Fail Count</th>
                <th>Pass Rate</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r, i) => (
                <tr key={i}>
                  <td>{r.academic_year}</td>
                  <td><strong>{r.examination_name}</strong></td>
                  <td>{r.subject_name}</td>
                  <td>{r.department_name}</td>
                  <td>{r.class_name}</td>
                  <td>{r.results_count}</td>
                  <td><strong>{r.avg_percentage}%</strong></td>
                  <td><span className="badge badge-success">{r.pass_count}</span></td>
                  <td><span className="badge badge-danger">{r.fail_count}</span></td>
                  <td>
                    <span className={`badge ${Number(r.pass_rate) >= 60 ? "badge-success" : "badge-warning"}`}>
                      {r.pass_rate}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

// --- 4. FINANCE ANALYTICS VIEW ---
export const FinanceAnalyticsView: React.FC = () => {
  const [finance, setFinance] = useState<{ summary: any[]; monthly_collections: any[] }>({
    summary: [],
    monthly_collections: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getFinanceAnalytics()
      .then(setFinance)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="flex flex-col gap-6">
      {/* Fee Summary */}
      <div className="card">
        <h3 className="font-bold mb-4">Fee Invoiced vs Collected by Department & Class</h3>
        {loading ? (
          <div>Loading financial analytics...</div>
        ) : (
          <div className="table-container">
            <table className="dwbi-table">
              <thead>
                <tr>
                  <th>Academic Year</th>
                  <th>Department</th>
                  <th>Class</th>
                  <th>Invoices</th>
                  <th>Total Invoiced</th>
                  <th>Total Collected</th>
                  <th>Outstanding Balance</th>
                  <th>Overdue Invoices</th>
                </tr>
              </thead>
              <tbody>
                {finance.summary.map((row, i) => (
                  <tr key={i}>
                    <td>{row.academic_year}</td>
                    <td>{row.department_name}</td>
                    <td><strong>{row.class_name}</strong></td>
                    <td>{row.invoice_count}</td>
                    <td>${Number(row.total_invoiced).toLocaleString()}</td>
                    <td><strong className="text-success">${Number(row.total_collected).toLocaleString()}</strong></td>
                    <td><strong className={Number(row.total_outstanding) > 0 ? "text-danger" : "text-text-main"}>${Number(row.total_outstanding).toLocaleString()}</strong></td>
                    <td>
                      {row.overdue_invoices > 0 ? (
                        <span className="badge badge-danger">{row.overdue_invoices} Overdue</span>
                      ) : (
                        <span className="badge badge-success">0</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Monthly Collections */}
      <div className="card">
        <h3 className="font-bold mb-4">Monthly Collections by Payment Method</h3>
        <div className="table-container">
          <table className="dwbi-table">
            <thead>
              <tr>
                <th>Month</th>
                <th>Academic Year</th>
                <th>Payment Method</th>
                <th>Transactions</th>
                <th>Amount Collected</th>
                <th>Late Payments</th>
              </tr>
            </thead>
            <tbody>
              {finance.monthly_collections.map((m, i) => (
                <tr key={i}>
                  <td><strong>{m.month_name} {m.calendar_year}</strong></td>
                  <td>{m.academic_year}</td>
                  <td><span className="badge badge-info">{m.payment_method.toUpperCase()}</span></td>
                  <td>{m.payment_count}</td>
                  <td><strong>${Number(m.amount_collected).toLocaleString()}</strong></td>
                  <td>
                    {m.late_payments > 0 ? (
                      <span className="badge badge-warning">{m.late_payments} Late</span>
                    ) : (
                      <span className="badge badge-success">0</span>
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

// --- 5. DATA QUALITY & AUDIT VIEW ---
export const DataQualityAnalyticsView: React.FC = () => {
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
