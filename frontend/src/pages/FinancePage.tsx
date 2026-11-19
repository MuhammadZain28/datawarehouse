import React, { useState, useEffect } from "react";
import { api } from "../api/client";
import { useDashboardFilters } from "../context/DashboardFilterContext";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const PIE_COLORS = ["var(--chart-primary)", "var(--chart-teal)", "var(--chart-amber)", "var(--chart-violet)", "var(--chart-sky)"];

export const FinancePage: React.FC = () => {
  const [finance, setFinance] = useState<{ summary: any[]; monthly_collections: any[] }>({
    summary: [],
    monthly_collections: [],
  });
  const [loading, setLoading] = useState(true);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    setLoading(true);
    api.getFinanceAnalytics(filters)
      .then(setFinance)
      .finally(() => setLoading(false));
  }, [filters]);

  const chartData = finance.summary.map((row) => ({
    name: row.class_name || row.department_name || row.academic_year,
    invoiced: Number(row.total_invoiced) || 0,
    collected: Number(row.total_collected) || 0,
  }));
  const monthlyData = finance.monthly_collections.reduce<Record<string, { month: string; collected: number }>>((result, row) => {
    const month = `${row.month_name} ${row.calendar_year}`;
    result[month] = result[month] || { month, collected: 0 };
    result[month].collected += Number(row.amount_collected) || 0;
    return result;
  }, {});
  const paymentMethodData = finance.monthly_collections.reduce<Record<string, { name: string; value: number }>>((result, row) => {
    const name = String(row.payment_method || "Unknown").toUpperCase();
    result[name] = result[name] || { name, value: 0 };
    result[name].value += Number(row.amount_collected) || 0;
    return result;
  }, {});

  return (
    <div className="flex flex-col gap-6">
      {finance.summary.length > 0 && (
        <div className="card p-5">
          <h3 className="font-bold mb-4">Invoiced vs Collected</h3>
          <div className="analytics-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} tickFormatter={(value) => `$${Number(value).toLocaleString()}`} />
                <Tooltip
                  cursor={{ fill: "var(--chart-hover)", opacity: 0.25 }}
                  contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }}
                  formatter={(value: any) => [`$${Number(value ?? 0).toLocaleString()}`]}
                />
                <Bar dataKey="invoiced" name="Invoiced" fill="var(--chart-primary)" radius={[5, 5, 0, 0]} />
                <Bar dataKey="collected" name="Collected" fill="var(--chart-teal)" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      {finance.monthly_collections.length > 0 && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="card p-5">
            <h3 className="font-bold mb-4">Monthly Collection Trend</h3>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={Object.values(monthlyData)} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} tickFormatter={(value) => `$${Number(value).toLocaleString()}`} />
                  <Tooltip
                    cursor={{ stroke: "var(--chart-grid)", strokeDasharray: "3 3" }}
                    contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }}
                    formatter={(value: any) => [`$${Number(value ?? 0).toLocaleString()}`, "Collected"]}
                  />
                  <Line type="monotone" dataKey="collected" stroke="var(--chart-primary)" strokeWidth={3} dot={{ r: 4, fill: "var(--chart-primary)", stroke: "var(--chart-tooltip-bg)", strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card p-5">
            <h3 className="font-bold mb-4">Collections by Payment Method</h3>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={Object.values(paymentMethodData)} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={4} stroke="none">
                    {Object.values(paymentMethodData).map((entry, index) => (
                      <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }}
                    formatter={(value: any) => [`$${Number(value ?? 0).toLocaleString()}`, "Collected"]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
      {/* Fee Summary */}
      <div className="card p-5">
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
      <div className="card p-5">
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
