import React, { useState, useEffect } from "react";
import { api } from "../api/client";

export const FinancePage: React.FC = () => {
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
