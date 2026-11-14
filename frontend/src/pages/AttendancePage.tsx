import React, { useState, useEffect } from "react";
import { ShieldAlert } from "lucide-react";
import { api } from "../api/client";

export const AttendancePage: React.FC = () => {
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
