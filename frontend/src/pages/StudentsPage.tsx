import React, { useState, useEffect, useMemo } from "react";
import { api } from "../api/client";
import { useDashboardFilters } from "../context/DashboardFilterContext";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { GraduationCap, UserCheck, Users, UserMinus } from "lucide-react";
import { PageFilterBar, SectionFilterBar, InlineSelect, InlineSearch } from "../components/Filters";
import { Pagination } from "../components/common/Pagination";
import { ChartLegend } from "../components/common/ChartLegend";
import { DetailSidePanel } from "../components/common/DetailSidePanel";
import { AnalyticsKpi } from "../components/common/AnalyticsKpi";
import { AnalyticsPieChart } from "../components/common/AnalyticsPieChart";

interface StudentPopulationRow {
  academic_year: string;
  department_name: string | null;
  class_name: string | null;
  status: string;
  student_count: number;
}

export const StudentsPage: React.FC = () => {
  const [data, setData] = useState<StudentPopulationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { filters } = useDashboardFilters();

  // Chart-specific filter states
  const [classChartMetric, setClassChartMetric] = useState<"both" | "total" | "active">("both");
  const [annualChartStatus, setAnnualChartStatus] = useState<string>("");

  // Table-specific filter and pagination states
  const [tableStatus, setTableStatus] = useState<string>("");
  const [tableDept, setTableDept] = useState<string>("");
  const [tableSearch, setTableSearch] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedRow, setSelectedRow] = useState<StudentPopulationRow | null>(null);
  const PAGE_SIZE = 20;

  useEffect(() => {
    setLoading(true);
    setError(null);
    api.getStudentsAnalytics(filters)
      .then(setData)
      .catch((err) => {
        setData([]);
        setError(err.message || "Student analytics could not be loaded.");
      })
      .finally(() => setLoading(false));
  }, [filters]);

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [filters, tableStatus, tableDept, tableSearch]);

  // Extract unique options for filters
  const availableYears = useMemo(() => {
    const years = Array.from(new Set(data.map((r) => r.academic_year).filter(Boolean)));
    return years.sort();
  }, [data]);

  const availableDepts = useMemo(() => {
    const depts = Array.from(new Set(data.map((r) => r.department_name).filter(Boolean) as string[]));
    return depts.sort();
  }, [data]);

  // 1. Process Chart 1: Population by Class (affected by classChartMetric)
  const chartData = useMemo(() => {
    return data.reduce<Record<string, { name: string; students: number; active: number }>>((result, row) => {
      const name = row.class_name || row.department_name || row.academic_year;
      result[name] = result[name] || { name, students: 0, active: 0 };
      result[name].students += Number(row.student_count) || 0;
      if (row.status === "active") {
        result[name].active += Number(row.student_count) || 0;
      }
      return result;
    }, {});
  }, [data]);

  // 2. Process Chart 2: Annual Trend (affected by annualChartStatus)
  const annualData = useMemo(() => {
    const filteredForAnnual = annualChartStatus
      ? data.filter((r) => r.status.toLowerCase() === annualChartStatus.toLowerCase())
      : data;

    return filteredForAnnual.reduce<Record<string, { year: string; students: number }>>((result, row) => {
      const year = String(row.academic_year || "Unknown");
      result[year] = result[year] || { year, students: 0 };
      result[year].students += Number(row.student_count) || 0;
      return result;
    }, {});
  }, [data, annualChartStatus]);

  // 3. Process Table Data (affected by tableStatus, tableDept, tableSearch)
  const filteredTableData = useMemo(() => {
    return data.filter((row) => {
      if (tableStatus && row.status.toLowerCase() !== tableStatus.toLowerCase()) {
        return false;
      }
      if (tableDept && row.department_name !== tableDept) {
        return false;
      }
      if (tableSearch.trim()) {
        const query = tableSearch.toLowerCase().trim();
        const matchYear = row.academic_year?.toLowerCase().includes(query);
        const matchDept = row.department_name?.toLowerCase().includes(query);
        const matchClass = row.class_name?.toLowerCase().includes(query);
        const matchStatus = row.status?.toLowerCase().includes(query);
        if (!matchYear && !matchDept && !matchClass && !matchStatus) {
          return false;
        }
      }
      return true;
    });
  }, [data, tableStatus, tableDept, tableSearch]);

  const paginatedTableData = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredTableData.slice(start, start + PAGE_SIZE);
  }, [filteredTableData, currentPage]);

  const studentKpis = useMemo(() => {
    const totals = data.reduce(
      (result, row) => {
        const count = Number(row.student_count) || 0;
        result.total += count;
        const status = String(row.status || "").toLowerCase();
        if (status === "active") result.active += count;
        if (status === "graduated") result.graduated += count;
        if (status === "withdrawn") result.withdrawn += count;
        if (status === "inactive") result.inactive += count;
        return result;
      },
      { total: 0, active: 0, graduated: 0, withdrawn: 0, inactive: 0 }
    );
    return {
      ...totals,
      activeRate: totals.total ? (totals.active / totals.total) * 100 : 0,
      classes: new Set(data.map((row) => row.class_name).filter(Boolean)).size,
    };
  }, [data]);

  const studentStatusData = useMemo(() => [
    { name: "Active", value: studentKpis.active, fill: "var(--chart-primary)" },
    { name: "Graduated", value: studentKpis.graduated, fill: "var(--chart-emerald)" },
    { name: "Inactive", value: studentKpis.inactive, fill: "var(--chart-sky)" },
    { name: "Withdrawn", value: studentKpis.withdrawn, fill: "var(--chart-rose)" },
  ].filter((item) => item.value > 0), [studentKpis]);

  return (
    <div className="flex flex-col gap-6">
      <PageFilterBar
        title="Student Analytics Filters"
        description="These filters apply to the population charts, status metrics, and summary table."
        fields={["academic_year", "department", "class_name", "status"]}
        availableYears={availableYears}
        availableDepts={availableDepts}
        options={{
          class_name: Array.from(new Set(data.map((row) => row.class_name).filter(Boolean) as string[])),
          status: Array.from(new Set(data.map((row) => row.status).filter(Boolean))),
        }}
      />
      {error && <div role="alert" className="rounded-lg border border-danger-border bg-danger-bg p-3 text-sm text-danger">{error}</div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="analytics-kpi-panel lg:col-span-1">
          <AnalyticsKpi label="Students" value={studentKpis.total.toLocaleString()} detail="In the selected population" icon={<Users size={20} />} featured loading={loading} />
          <AnalyticsKpi label="Active" value={studentKpis.active.toLocaleString()} detail={`${studentKpis.activeRate.toFixed(1)}% of selected students`} icon={<UserCheck size={20} />} tone="success" loading={loading} />
          <AnalyticsKpi label="Classes" value={studentKpis.classes.toLocaleString()} detail="Represented in this view" icon={<GraduationCap size={20} />} tone="info" loading={loading} />
          <AnalyticsKpi label="Withdrawn" value={studentKpis.withdrawn.toLocaleString()} detail={`${studentKpis.graduated.toLocaleString()} graduated`} icon={<UserMinus size={20} />} tone={studentKpis.withdrawn ? "warning" : "primary"} loading={loading} />
        </div>

        {data.length > 0 && (
          <>
          {/* Chart 1: Population by Class (2 columns) */}
          <div className="card p-3 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-bold">Student Population by Class</h3>
              <p className="w-full text-xs text-text-muted">Bar chart — compares total students with active students for each class or department.</p>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  CHART FILTER
                </span>
                <select
                  value={classChartMetric}
                  onChange={(e) => setClassChartMetric(e.target.value as any)}
                  className="h-7 text-xs rounded border border-border-color bg-bg-card px-2 text-text-main focus:outline-none"
                >
                  <option value="both">All (Total & Active)</option>
                  <option value="total">Total Students Only</option>
                  <option value="active">Active Students Only</option>
                </select>
              </div>
            </div>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={Object.values(chartData)} margin={{ top: 8, right: 0, left: 0, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <Tooltip cursor={{ fill: "var(--chart-hover)", opacity: 0.25 }} contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} />
                  {(classChartMetric === "both" || classChartMetric === "total") && (
                    <Bar dataKey="students" name="Total students" fill="var(--chart-primary)" radius={[5, 5, 0, 0]} />
                  )}
                  {(classChartMetric === "both" || classChartMetric === "active") && (
                    <Bar dataKey="active" name="Active students" fill="var(--chart-secondary)" radius={[5, 5, 0, 0]} />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ChartLegend
              className="mt-2"
              items={[
                ...(classChartMetric === "both" || classChartMetric === "total"
                  ? [{ label: "Total students", color: "var(--chart-primary)" }]
                  : []),
                ...(classChartMetric === "both" || classChartMetric === "active"
                  ? [{ label: "Active students", color: "var(--chart-secondary)" }]
                  : []),
              ]}
            />
          </div>

          <div className="card p-3 rounded-md shadow-md flex flex-col gap-3">
            <h3 className="font-bold text-sm mb-1">Student Status Distribution</h3>
            <p className="text-xs text-text-muted">Student count by current status. Hover to view each count and share.</p>
            <AnalyticsPieChart data={studentStatusData} />
            <ChartLegend
              items={[
                { label: "Active", color: "var(--chart-primary)" },
                { label: "Graduated", color: "var(--chart-emerald)" },
                { label: "Inactive", color: "var(--chart-sky)" },
                { label: "Withdrawn", color: "var(--chart-rose)" },
              ]}
            />
          </div>
          {/* Chart 2: Annual Trend (2 columns) */}
          <div className="card p-3 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-bold">Annual Student Population</h3>
              <p className="w-full text-xs text-text-muted">Line chart — compares student population (values) across academic years (this year vs. previous years).</p>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  CHART FILTER
                </span>
                <select
                  value={annualChartStatus}
                  onChange={(e) => setAnnualChartStatus(e.target.value)}
                  className="h-7 text-xs rounded border border-border-color bg-bg-card px-2 text-text-main focus:outline-none"
                >
                  <option value="">All Statuses</option>
                  <option value="active">Active Only</option>
                  <option value="graduated">Graduated Only</option>
                  <option value="withdrawn">Withdrawn Only</option>
                </select>
              </div>
            </div>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={Object.values(annualData)} margin={{ top: 8, right: 12, left: 12, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <YAxis width={64} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} />
                  <Line type="monotone" dataKey="students" name="Students" stroke="var(--chart-primary)" strokeWidth={3} dot={{ r: 4, fill: "var(--chart-primary)", stroke: "var(--chart-tooltip-bg)", strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <ChartLegend
              className="mt-2"
              items={[{ label: "Student population", color: "var(--chart-primary)" }]}
            />
          </div>

          </>
        )}
      </div>

      {/* 3. Student Table with Local Table Filter Bar & Pagination */}
      <div className="card p-3">
        <div className="flex justify-between items-center mb-2">
          <div>
            <h3 className="font-bold">Student Population by Academic Year, Department & Class</h3>
            <p className="text-text-muted text-xs">Drill down and paginate through student enrolment records.</p>
          </div>
        </div>

        {/* Local Table Filter Bar */}
        <SectionFilterBar
          title="Filter Table Records"
          scopeLabel="TABLE FILTER"
          onReset={() => {
            setTableStatus("");
            setTableDept("");
            setTableSearch("");
          }}
        >
          <InlineSelect
            label="Status"
            value={tableStatus}
            options={[
              { label: "Active", value: "active" },
              { label: "Inactive", value: "inactive" },
              { label: "Graduated", value: "graduated" },
              { label: "Withdrawn", value: "withdrawn" },
            ]}
            onChange={setTableStatus}
            placeholder="All Statuses"
          />

          {availableDepts.length > 0 && (
            <InlineSelect
              label="Dept"
              value={tableDept}
              options={availableDepts.map((d) => ({ label: d, value: d }))}
              onChange={setTableDept}
              placeholder="All Departments"
            />
          )}

          <InlineSearch
            value={tableSearch}
            onChange={setTableSearch}
            placeholder="Search class or dept..."
          />
        </SectionFilterBar>

        {loading ? (
          <div className="py-8 text-center text-text-muted">Loading student analytics...</div>
        ) : filteredTableData.length === 0 ? (
          <div className="p-8 text-center text-text-muted">
            {data.length === 0
              ? "No student population data imported yet. Use the ETL Wizard to import students and classes."
              : "No records match the selected table filters."}
          </div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr className="bg-primary text-xs font-semibold uppercase tracking-wide text-text-inverse rounded-2xl">
                    <th>Academic Year</th>
                    <th>Group</th>
                    <th>Status</th>
                    <th>Students</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedTableData.map((r, i) => (
                    <tr
                      key={i}
                      tabIndex={0}
                      aria-label={`View details for ${r.class_name || r.department_name || r.academic_year}`}
                      className="cursor-pointer rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
                      onClick={() => setSelectedRow(r)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedRow(r);
                        }
                      }}
                    >
                      <td><strong>{r.academic_year}</strong></td>
                      <td>{r.class_name || r.department_name || "-"}</td>
                      <td>
                        <span className={`badge ${r.status === "active" ? "badge-success" :
                            r.status === "graduated" ? "badge-info" :
                              r.status === "withdrawn" ? "badge-danger" : "badge-secondary"
                          }`}>
                          {r.status}
                        </span>
                      </td>
                      <td><strong>{r.student_count}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Component (20 rows per page) */}
            <Pagination
              currentPage={currentPage}
              totalItems={filteredTableData.length}
              pageSize={PAGE_SIZE}
              onPageChange={setCurrentPage}
            />
          </div>
        )}
      </div>
      <DetailSidePanel
        title={selectedRow?.class_name || selectedRow?.department_name || "Student population"}
        row={selectedRow}
        onClose={() => setSelectedRow(null)}
      />
    </div>
  );
};
