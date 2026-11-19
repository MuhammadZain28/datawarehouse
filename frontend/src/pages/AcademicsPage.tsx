import React, { useState, useEffect } from "react";
import { api } from "../api/client";
import { useDashboardFilters } from "../context/DashboardFilterContext";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export const AcademicsPage: React.FC = () => {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    setLoading(true);
    api.getAcademicsAnalytics(filters)
      .then(setData)
      .finally(() => setLoading(false));
  }, [filters]);

  const chartData = data.map((row) => ({
    name: row.subject_name || row.examination_name,
    average: Number(row.avg_percentage) || 0,
    passRate: Number(row.pass_rate) || 0,
  }));
  const annualData = data.reduce<Record<string, { year: string; average: number; passRate: number; results: number }>>((result, row) => {
    const year = String(row.academic_year || "Unknown");
    const results = Number(row.results_count) || 0;
    const current = result[year] || { year, average: 0, passRate: 0, results: 0 };
    current.average += (Number(row.avg_percentage) || 0) * results;
    current.passRate += (Number(row.pass_count) || 0);
    current.results += results;
    result[year] = current;
    return result;
  }, {});
  const annualPoints = Object.values(annualData).map((row) => ({
    year: row.year,
    average: row.results ? row.average / row.results : 0,
    passRate: row.results ? (row.passRate / row.results) * 100 : 0,
  }));

  return (
    <div className="flex flex-col gap-6">
      {data.length > 0 && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="card p-5">
            <h3 className="font-bold mb-4">Average Score and Pass Rate</h3>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} tickFormatter={(value) => `${value}%`} />
                  <Tooltip cursor={{ fill: "var(--chart-hover)", opacity: 0.25 }} contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} formatter={(value: any) => [`${Number(value ?? 0).toFixed(1)}%`]} />
                  <Bar dataKey="average" name="Average score" fill="var(--chart-primary)" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="passRate" name="Pass rate" fill="var(--chart-emerald)" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card p-5">
            <h3 className="font-bold mb-4">Annual Academic Trend</h3>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={annualPoints} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} tickFormatter={(value) => `${value}%`} />
                  <Tooltip contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} formatter={(value: any) => [`${Number(value ?? 0).toFixed(1)}%`]} />
                  <Line type="monotone" dataKey="average" name="Average score" stroke="var(--chart-primary)" strokeWidth={3} dot={{ r: 4, fill: "var(--chart-primary)", stroke: "var(--chart-tooltip-bg)", strokeWidth: 2 }} />
                  <Line type="monotone" dataKey="passRate" name="Pass rate" stroke="var(--chart-emerald)" strokeWidth={3} dot={{ r: 4, fill: "var(--chart-emerald)", stroke: "var(--chart-tooltip-bg)", strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
      <div className="card p-5">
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
    </div>
  );
};
