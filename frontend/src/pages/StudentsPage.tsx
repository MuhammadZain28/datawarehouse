import React, { useState, useEffect } from "react";
import { api } from "../api/client";
import { useDashboardFilters } from "../context/DashboardFilterContext";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const StudentsPage: React.FC = () => {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    setLoading(true);
    api.getStudentsAnalytics(filters)
      .then(setData)
      .finally(() => setLoading(false));
  }, [filters]);

  const chartData = data.map((row) => ({
    name: row.class_name || row.department_name || row.academic_year,
    students: Number(row.total_students) || 0,
    active: Number(row.active_students) || 0,
  }));
  const annualData = data.reduce<Record<string, { year: string; students: number }>>((result, row) => {
    const year = String(row.academic_year || "Unknown");
    result[year] = result[year] || { year, students: 0 };
    result[year].students += Number(row.total_students) || 0;
    return result;
  }, {});

  return (
    <div className="flex flex-col gap-6">
      {data.length > 0 && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="card p-5">
            <h3 className="font-bold mb-4">Student Population by Class</h3>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <Tooltip cursor={{ fill: "var(--chart-hover)", opacity: 0.25 }} contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} />
                  <Bar dataKey="students" name="Total students" fill="var(--chart-primary)" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="active" name="Active students" fill="var(--chart-teal)" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card p-5">
            <h3 className="font-bold mb-4">Annual Student Population</h3>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={Object.values(annualData)} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} />
                  <Line type="monotone" dataKey="students" name="Students" stroke="var(--chart-primary)" strokeWidth={3} dot={{ r: 4, fill: "var(--chart-primary)", stroke: "var(--chart-tooltip-bg)", strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
      <div className="card p-5">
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
    </div>
  );
};
