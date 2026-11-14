import React, { useState, useEffect } from "react";
import { api } from "../api/client";

export const AcademicsPage: React.FC = () => {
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
