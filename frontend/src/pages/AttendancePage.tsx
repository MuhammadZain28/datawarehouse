import React, { useState, useEffect } from "react";
import { ShieldAlert } from "lucide-react";
import { api } from "../api/client";
import { useDashboardFilters } from "../context/DashboardFilterContext";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const AttendancePage: React.FC = () => {
  const [attendance, setAttendance] = useState<{ monthly_trends: any[]; at_risk_students: any[] }>({
    monthly_trends: [],
    at_risk_students: [],
  });
  const [loading, setLoading] = useState(true);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    setLoading(true);
    api.getAttendanceAnalytics(filters)
      .then(setAttendance)
      .finally(() => setLoading(false));
  }, [filters]);

  const chartData = attendance.monthly_trends.reduce<Record<string, { month: string; attended: number; scheduled: number }>>((result, row) => {
    const month = `${row.month_name} ${row.calendar_year}`;
    const current = result[month] || { month, attended: 0, scheduled: 0 };
    current.attended += Number(row.sessions_present || 0) + Number(row.sessions_late || 0);
    current.scheduled += Number(row.sessions_scheduled || 0);
    result[month] = current;
    return result;
  }, {});
  const chartPoints = Object.values(chartData).map((row) => ({
  ...row,
  rate: row.scheduled ? (row.attended / row.scheduled) * 100 : 0,
  }));

  return (
    <div className="flex flex-col gap-6">
      {attendance.monthly_trends.length > 0 && (
        <div className="card p-5">
          <h3 className="font-bold mb-4">Monthly Attendance Trend</h3>
          <div className="analytics-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartPoints} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} tickFormatter={(value) => `${value}%`} />
                <Tooltip
                  cursor={{ stroke: "var(--chart-grid)", strokeDasharray: "3 3" }}
                  contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }}
                  formatter={(value: any) => [`${Number(value ?? 0).toFixed(1)}%`, "Attendance"]}
                />
                <Line type="monotone" dataKey="rate" name="Attendance" stroke="var(--chart-primary)" strokeWidth={3} dot={{ r: 4, fill: "var(--chart-primary)", stroke: "var(--chart-tooltip-bg)", strokeWidth: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      {/* At-Risk Low Attendance Alert List */}
      <div className="card border-l-4 border-danger p-4">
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
      <div className="card p-5">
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
