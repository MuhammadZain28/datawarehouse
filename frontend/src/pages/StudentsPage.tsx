import React, { useState, useEffect } from "react";
import { api } from "../api/client";

export const StudentsPage: React.FC = () => {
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
