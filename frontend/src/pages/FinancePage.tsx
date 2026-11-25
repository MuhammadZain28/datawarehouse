import React, { useState, useEffect, useMemo, useRef } from "react";
import { api } from "../api/client";
import { useDashboardFilters } from "../context/DashboardFilterContext";
import { CircleDollarSign, Landmark, ReceiptText, TriangleAlert } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { PageFilterBar, SectionFilterBar, InlineSelect, InlineSearch } from "../components/Filters";
import { Pagination } from "../components/common/Pagination";
import { ChartLegend } from "../components/common/ChartLegend";
import { DetailSidePanel } from "../components/common/DetailSidePanel";

const PIE_COLORS = {
  "Cash": "var(--chart-primary)",
  "Online": "var(--chart-secondary)",
  "Unknown": "var(--chart-amber)"
};

const METHODS = {
  "CASH": "Cash",
  "ONLINE": "Online",
  "BANK_TRANSFER": "Online",
  "CARD": "Online",
  "CHEQUE": "Cash",
  "UNKNOWN": "Unknown"
};

export const FinancePage: React.FC = () => {
  const [finance, setFinance] = useState<{ summary: any[]; monthly_collections: any[] }>({
    summary: [],
    monthly_collections: [],
  });
  const [loading, setLoading] = useState(true);
  const { filters } = useDashboardFilters();

  // Chart-specific states
  const [invoiceBarMetric, setInvoiceBarMetric] = useState<"both" | "invoiced" | "collected">("both");
  const [monthlyChartMethod, setMonthlyChartMethod] = useState<string>("");

  // Table 1: Fee Summary Table filter & pagination states
  const [summaryDept, setSummaryDept] = useState<string>("");
  const [summaryOverdueFilter, setSummaryOverdueFilter] = useState<string>("");
  const [summarySearch, setSummarySearch] = useState<string>("");
  const [summaryPage, setSummaryPage] = useState<number>(1);

  // Table 2: Monthly Collections Table filter & pagination states
  const [monthlyMonthFilter, setMonthlyMonthFilter] = useState<string>("");
  const [monthlyMethodFilter, setMonthlyMethodFilter] = useState<string>("");
  const [monthlyLateFilter, setMonthlyLateFilter] = useState<string>("");
  const [monthlySearch, setMonthlySearch] = useState<string>("");
  const [monthlyPage, setMonthlyPage] = useState<number>(1);
  const [selectedDetail, setSelectedDetail] = useState<{ title: string; row: Record<string, unknown> } | null>(null);
  const monthDefaultInitialized = useRef(false);

  const PAGE_SIZE = 20;

  useEffect(() => {
    setLoading(true);
    api.getFinanceAnalytics(filters)
      .then(setFinance)
      .finally(() => setLoading(false));
  }, [filters]);

  // Reset pagination on filter changes
  useEffect(() => {
    setSummaryPage(1);
  }, [filters, summaryDept, summaryOverdueFilter, summarySearch]);

  useEffect(() => {
    setMonthlyPage(1);
  }, [filters, monthlyMonthFilter, monthlyMethodFilter, monthlyLateFilter, monthlySearch]);

  // Unique options for filters
  const availableYears = useMemo(() => {
    const fromSummary = finance.summary.map((r) => r.academic_year);
    const fromMonthly = finance.monthly_collections.map((r) => r.academic_year);
    const years = Array.from(new Set([...fromSummary, ...fromMonthly].filter(Boolean)));
    return years.sort();
  }, [finance]);

  const availableDepts = useMemo(() => {
    const depts = Array.from(new Set(finance.summary.map((r) => r.department_name).filter(Boolean) as string[]));
    return depts.sort();
  }, [finance.summary]);

  const availableMethods = useMemo(() => {
    const methods = Array.from(new Set(finance.monthly_collections.map((r) => r.payment_method).filter(Boolean) as string[]));
    return methods.sort();
  }, [finance.monthly_collections]);

  const availableMonths = useMemo(() => {
    const monthNumbers: Record<string, number> = {
      january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
      july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
    };
    return Array.from(new Set(finance.monthly_collections
      .filter((row) => row.month_name && row.calendar_year)
      .map((row) => `${row.month_name} ${row.calendar_year}`)))
      .sort((a, b) => {
        const [monthA, yearA] = a.split(" ");
        const [monthB, yearB] = b.split(" ");
        return Number(yearB) - Number(yearA)
          || (monthNumbers[monthB.toLowerCase()] || 0) - (monthNumbers[monthA.toLowerCase()] || 0);
      });
  }, [finance.monthly_collections]);
  const latestMonth = availableMonths[0] || "";

  useEffect(() => {
    if (!availableMonths.length) return;
    if (!monthDefaultInitialized.current || (monthlyMonthFilter && !availableMonths.includes(monthlyMonthFilter))) {
      setMonthlyMonthFilter(latestMonth);
      monthDefaultInitialized.current = true;
    }
  }, [availableMonths, latestMonth, monthlyMonthFilter]);

  // 1. Chart 1 Data: Invoiced vs Collected
  const chartData = useMemo(() => {
    return finance.summary.map((row) => ({
      name: row.class_name || row.department_name || row.academic_year,
      invoiced: Number(row.total_invoiced) || 0,
      collected: Number(row.total_collected) || 0,
    }));
  }, [finance.summary]);

  // 2. Chart 2 Data: Monthly Collections (filtered by monthlyChartMethod)
  const monthlyData = useMemo(() => {
    const filteredSource = monthlyChartMethod
      ? finance.monthly_collections.filter(
        (r) => String(r.payment_method).toLowerCase() === monthlyChartMethod.toLowerCase()
      )
      : finance.monthly_collections;

    const aggregated = filteredSource.reduce<Record<string, { month: string; collected: number }>>((result, row) => {
      const month = `${row.month_name} ${row.calendar_year}`;
      result[month] = result[month] || { month, collected: 0 };
      result[month].collected += Number(row.amount_collected) || 0;
      return result;
    }, {});

    return Object.values(aggregated);
  }, [finance.monthly_collections, monthlyChartMethod]);

  // 3. Chart 3 Data: Payment Method Pie Chart
  const paymentMethodData = useMemo(() => {
    return Object.entries(
      finance.monthly_collections.reduce<
        Record<string, { name: string; value: number; fill: string }>
      >((result, row) => {
        const name = METHODS[String(row.payment_method || "Unknown").toUpperCase() as keyof typeof METHODS] || "Other";

        result[name] = result[name] || {
          name,
          value: 0,
          fill: PIE_COLORS[name as keyof typeof PIE_COLORS] ?? PIE_COLORS.Unknown,
        };

        result[name].value += Number(row.amount_collected) || 0;

        return result;
      }, {})
    ).map(([, entry]) => entry);
  }, [finance.monthly_collections]);

  const financeKpis = useMemo(() => {
    const summary = finance.summary.reduce(
      (totals, row) => {
        totals.invoiced += Number(row.total_invoiced) || 0;
        totals.collected += Number(row.total_collected) || 0;
        totals.outstanding += Number(row.total_outstanding) || 0;
        totals.overdue += Number(row.overdue_invoices) || 0;
        return totals;
      },
      { invoiced: 0, collected: 0, outstanding: 0, overdue: 0 }
    );
    return {
      ...summary,
      collectionRate: summary.invoiced ? (summary.collected / summary.invoiced) * 100 : 0,
    };
  }, [finance.summary]);

  // 4. Filtered & Paginated Fee Summary Table Data
  const filteredSummary = useMemo(() => {
    return finance.summary.filter((row) => {
      if (summaryDept && row.department_name !== summaryDept) return false;
      const overdue = Number(row.overdue_invoices || 0);
      const outstanding = Number(row.total_outstanding || 0);
      if (summaryOverdueFilter === "has_overdue" && overdue <= 0) return false;
      if (summaryOverdueFilter === "has_outstanding" && outstanding <= 0) return false;
      if (summarySearch.trim()) {
        const query = summarySearch.toLowerCase().trim();
        const matchClass = row.class_name?.toLowerCase().includes(query);
        const matchDept = row.department_name?.toLowerCase().includes(query);
        const matchYear = row.academic_year?.toLowerCase().includes(query);
        if (!matchClass && !matchDept && !matchYear) return false;
      }
      return true;
    });
  }, [finance.summary, summaryDept, summaryOverdueFilter, summarySearch]);

  const paginatedSummary = useMemo(() => {
    const start = (summaryPage - 1) * PAGE_SIZE;
    return filteredSummary.slice(start, start + PAGE_SIZE);
  }, [filteredSummary, summaryPage]);

  // 5. Filtered & Paginated Monthly Collections Table Data
  const filteredMonthly = useMemo(() => {
    return finance.monthly_collections.filter((row) => {
      if (monthlyMonthFilter && `${row.month_name} ${row.calendar_year}` !== monthlyMonthFilter) {
        return false;
      }
      if (monthlyMethodFilter && String(row.payment_method).toLowerCase() !== monthlyMethodFilter.toLowerCase()) {
        return false;
      }
      const late = Number(row.late_payments || 0);
      if (monthlyLateFilter === "late_only" && late <= 0) return false;
      if (monthlySearch.trim()) {
        const query = monthlySearch.toLowerCase().trim();
        const matchMonth = `${row.month_name} ${row.calendar_year}`.toLowerCase().includes(query);
        const matchYear = row.academic_year?.toLowerCase().includes(query);
        const matchMethod = row.payment_method?.toLowerCase().includes(query);
        if (!matchMonth && !matchYear && !matchMethod) return false;
      }
      return true;
    });
  }, [finance.monthly_collections, monthlyMonthFilter, monthlyMethodFilter, monthlyLateFilter, monthlySearch]);

  const paginatedMonthly = useMemo(() => {
    const start = (monthlyPage - 1) * PAGE_SIZE;
    return filteredMonthly.slice(start, start + PAGE_SIZE);
  }, [filteredMonthly, monthlyPage]);

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Global Page-Level Filter Bar */}
      <PageFilterBar
        title="Finance Analytics Filters"
        description="Filter invoice balances, revenue collections, and transaction streams across this page by academic year and department."
        availableYears={availableYears}
        availableDepts={availableDepts}
      />

      {/* 2. Visual Charts with Chart Filters */}
      {finance.summary.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">

          <div className="grid grid-cols-2 gap-3 p-4 bg-bg-card rounded-md shadow-md">
            <div className="bg-linear-to-br from-primary/80 to-primary rounded-md p-4 flex flex-col justify-between">
              <div className="flex justify-between w-full"><span className="text-xs text-text-inverse">Collected</span><CircleDollarSign size={20} className="text-text-inverse" /></div>
              <span className="text-2xl font-bold text-text-inverse">${financeKpis.collected.toLocaleString()}</span>
              <span className="text-xs text-text-inverse">{financeKpis.collectionRate.toFixed(1)}% collection</span>
            </div>
            <div className="bg-bg-muted rounded-md p-4 flex flex-col justify-between">
              <div className="flex justify-between w-full"><span className="text-xs">Invoiced</span><ReceiptText size={20} /></div>
              <span className="text-2xl font-bold">${financeKpis.invoiced.toLocaleString()}</span>
              <span className="text-xs text-text-muted">Total billing</span>
            </div>
            <div className="bg-bg-muted rounded-md p-4 flex flex-col justify-between">
              <div className="flex justify-between w-full"><span className="text-xs">Outstanding</span><Landmark size={20} /></div>
              <span className="text-2xl font-bold">${financeKpis.outstanding.toLocaleString()}</span>
              <span className="text-xs text-text-muted">Open balance</span>
            </div>
            <div className="bg-bg-muted rounded-md p-4 flex flex-col justify-between">
              <div className="flex justify-between w-full"><span className="text-xs">Overdue</span><TriangleAlert size={20} /></div>
              <span className="text-2xl font-bold text-danger">{financeKpis.overdue.toLocaleString()}</span>
              <span className="text-xs text-text-muted">Overdue invoices</span>
            </div>
          </div>
          <div className="card p-3 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-bold">Invoiced vs Collected</h3>
              <p className="w-full text-xs text-text-muted">Bar chart — compares invoiced amount with collected amount by department, class, or academic year.</p>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  CHART FILTER
                </span>
                <select
                  value={invoiceBarMetric}
                  onChange={(e) => setInvoiceBarMetric(e.target.value as any)}
                  className="h-7 text-xs rounded border border-border-color bg-bg-card px-2 text-text-main focus:outline-none"
                >
                  <option value="both">Invoiced & Collected</option>
                  <option value="invoiced">Invoiced Only</option>
                  <option value="collected">Collected Only</option>
                </select>
              </div>
            </div>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} tickFormatter={(value) => `$${Number(value).toLocaleString()}`} />
                  <Tooltip
                    cursor={{ fill: "var(--chart-hover)", opacity: 0.25 }}
                    contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }}
                    formatter={(value: any, name: any) => [`$${Number(value ?? 0).toLocaleString()}`, name]}
                  />
                  {(invoiceBarMetric === "both" || invoiceBarMetric === "invoiced") && (
                    <Bar dataKey="invoiced" name="Invoiced" fill="var(--chart-primary)" radius={[5, 5, 0, 0]} />
                  )}
                  {(invoiceBarMetric === "both" || invoiceBarMetric === "collected") && (
                    <Bar dataKey="collected" name="Collected" fill="var(--chart-secondary)" radius={[5, 5, 0, 0]} />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ChartLegend
              className="mt-2"
              items={[
                ...(invoiceBarMetric === "both" || invoiceBarMetric === "invoiced"
                  ? [{ label: "Indigo: Invoiced amount", color: "var(--chart-primary)" }]
                  : []),
                ...(invoiceBarMetric === "both" || invoiceBarMetric === "collected"
                  ? [{ label: "Charcoal: Collected amount", color: "var(--chart-secondary)" }]
                  : []),
              ]}
            />
          </div>

        </div>
      )}

      {finance.monthly_collections.length > 0 && (
        <div className="grid gap-6 grid-cols-3">
          {/* Monthly Trend Chart */}
          <div className="card p-3 col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-bold">Monthly Collection Trend</h3>
              <p className="w-full text-xs text-text-muted">Line chart — compares monthly collected fees (month vs. Rs. collected).</p>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  CHART FILTER
                </span>
                {availableMethods.length > 0 && (
                  <select
                    value={monthlyChartMethod}
                    onChange={(e) => setMonthlyChartMethod(e.target.value)}
                    className="h-7 text-xs rounded border border-border-color bg-bg-card px-2 text-text-main focus:outline-none"
                  >
                    <option value="">All Payment Methods</option>
                    {availableMethods.map((m) => (
                      <option key={m} value={m}>{m.toUpperCase()}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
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
            <ChartLegend
              className="mt-2"
              items={[{ label: "Indigo: Monthly collected amount", color: "var(--chart-primary)" }]}
            />
          </div>

          {/* Collections by Payment Method */}
          <div className="card p-3">
            <h3 className="font-bold mb-4">Collections by Payment Method</h3>
            <p className="text-xs text-text-muted mb-3">Pie chart — Indigo is Cash, Charcoal is Online/Bank/Card, and Amber is Unknown.</p>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentMethodData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                    cornerRadius={8}
                    nameKey="name"
                    dataKey="value"
                    stroke="none"
                    label={true}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--chart-tooltip-bg)",
                      border: "1px solid var(--chart-tooltip-border)",
                      borderRadius: "10px",
                      color: "var(--chart-tooltip-text)",
                    }}
                    formatter={(value: any, name: any) => [
                      `$${Number(value ?? 0).toLocaleString()}`,
                      name,
                    ]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ChartLegend
              className="mt-2"
              items={[
                { label: "Indigo: Cash", color: "var(--chart-primary)" },
                { label: "Charcoal: Online / bank / card", color: "var(--chart-secondary)" },
                { label: "Amber: Unknown method", color: "var(--chart-amber)" },
              ]}
            />
          </div>
        </div>
      )}

      {/* 3. Fee Summary Table */}
      <div className="card p-3">
        <h3 className="font-bold mb-1">Fee Invoiced vs Collected by Department & Class</h3>
        <p className="text-text-muted text-xs mb-4">Billing balances, receipts, and overdue tracking by class section.</p>

        {/* Table Filter Bar */}
        <SectionFilterBar
          title="Filter Fee Invoices"
          scopeLabel="TABLE FILTER"
          onReset={() => {
            setSummaryDept("");
            setSummaryOverdueFilter("");
            setSummarySearch("");
          }}
        >
          {availableDepts.length > 0 && (
            <InlineSelect
              label="Dept"
              value={summaryDept}
              options={availableDepts.map((d) => ({ label: d, value: d }))}
              onChange={setSummaryDept}
              placeholder="All Departments"
            />
          )}

          <InlineSelect
            label="Overdue / Overdue"
            value={summaryOverdueFilter}
            options={[
              { label: "With Overdue Invoices Only", value: "has_overdue" },
              { label: "With Overdue Balance Only", value: "has_outstanding" },
            ]}
            onChange={setSummaryOverdueFilter}
            placeholder="All Invoices"
          />

          <InlineSearch
            value={summarySearch}
            onChange={setSummarySearch}
            placeholder="Search class or dept..."
          />
        </SectionFilterBar>

        {loading ? (
          <div className="py-8 text-center text-text-muted">Loading financial analytics...</div>
        ) : filteredSummary.length === 0 ? (
          <div className="p-8 text-center text-text-muted">No fee summary records match the selected filters.</div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>Academic Year</th>
                    <th>Class</th>
                    <th>Invoiced</th>
                    <th>Collected</th>
                    <th>Outstanding</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedSummary.map((row, i) => (
                    <tr
                      key={i}
                      tabIndex={0}
                      aria-label={`View fee summary details for ${row.class_name || row.department_name}`}
                      className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
                      onClick={() => setSelectedDetail({ title: row.class_name || row.department_name || row.academic_year, row })}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedDetail({ title: row.class_name || row.department_name || row.academic_year, row });
                        }
                      }}
                    >
                      <td>{row.academic_year}</td>
                      <td><strong>{row.class_name}</strong></td>
                      <td>${Number(row.total_invoiced).toLocaleString()}</td>
                      <td><strong className="text-success">${Number(row.total_collected).toLocaleString()}</strong></td>
                      <td><strong className={Number(row.total_outstanding) > 0 ? "text-danger" : "text-text-main"}>${Number(row.total_outstanding).toLocaleString()}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Component (20 rows per page) */}
            <Pagination
              currentPage={summaryPage}
              totalItems={filteredSummary.length}
              pageSize={PAGE_SIZE}
              onPageChange={setSummaryPage}
            />
          </div>
        )}
      </div>

      {/* 4. Monthly Collections Table */}
      <div className="card p-3">
        <h3 className="font-bold mb-1">Monthly Collections by Payment Method</h3>
        <p className="text-text-muted text-xs mb-4">Historical receipt breakdown by payment channel and transaction timeliness.</p>

        {/* Table Filter Bar */}
        <SectionFilterBar
          title="Filter Payment Transactions"
          scopeLabel="TABLE FILTER"
          onReset={() => {
            setMonthlyMonthFilter(latestMonth);
            setMonthlyMethodFilter("");
            setMonthlyLateFilter("");
            setMonthlySearch("");
          }}
        >
          {availableMonths.length > 0 && (
            <InlineSelect
              label="Month"
              value={monthlyMonthFilter}
              options={availableMonths.map((month) => ({ label: month, value: month }))}
              onChange={setMonthlyMonthFilter}
              placeholder="All Months"
            />
          )}

          {availableMethods.length > 0 && (
            <InlineSelect
              label="Payment Method"
              value={monthlyMethodFilter}
              options={availableMethods.map((m) => ({ label: m.toUpperCase(), value: m }))}
              onChange={setMonthlyMethodFilter}
              placeholder="All Methods"
            />
          )}

          <InlineSelect
            label="Payment Status"
            value={monthlyLateFilter}
            options={[
              { label: "Late Payments Only", value: "late_only" },
            ]}
            onChange={setMonthlyLateFilter}
            placeholder="All Payments"
          />

          <InlineSearch
            value={monthlySearch}
            onChange={setMonthlySearch}
            placeholder="Search month or method..."
          />
        </SectionFilterBar>

        {loading ? (
          <div className="py-8 text-center text-text-muted">Loading financial analytics...</div>
        ) : filteredMonthly.length === 0 ? (
          <div className="p-8 text-center text-text-muted">No collection records match the selected filters.</div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Payment Method</th>
                    <th>Amount Collected</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedMonthly.map((m, i) => (
                    <tr
                      key={i}
                      tabIndex={0}
                      aria-label={`View collection details for ${m.month_name} ${m.calendar_year}`}
                      className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
                      onClick={() => setSelectedDetail({ title: `${m.month_name} ${m.calendar_year}`, row: m })}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedDetail({ title: `${m.month_name} ${m.calendar_year}`, row: m });
                        }
                      }}
                    >
                      <td><strong>{m.month_name} {m.calendar_year}</strong></td>
                      <td><span className="badge badge-info">{m.payment_method.toUpperCase()}</span></td>
                      <td><strong>${Number(m.amount_collected).toLocaleString()}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Component (20 rows per page) */}
            <Pagination
              currentPage={monthlyPage}
              totalItems={filteredMonthly.length}
              pageSize={PAGE_SIZE}
              onPageChange={setMonthlyPage}
            />
          </div>
        )}
      </div>
      <DetailSidePanel
        title={selectedDetail?.title || "Financial details"}
        row={selectedDetail?.row || null}
        onClose={() => setSelectedDetail(null)}
      />
    </div>
  );
};
