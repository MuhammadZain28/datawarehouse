import React, { useState, useEffect, useMemo } from "react";
import { api } from "../api/client";
import { useDashboardFilters } from "../context/DashboardFilterContext";
import { Bar, BarChart, CartesianGrid, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { GraduationCap, UserCheck, Users, UserMinus } from "lucide-react";
import { PageFilterBar, SectionFilterBar, InlineSelect, InlineSearch } from "../components/Filters";
import { Pagination } from "../components/common/Pagination";
import { ChartLegend } from "../components/common/ChartLegend";
import { DetailSidePanel } from "../components/common/DetailSidePanel";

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
    api.getStudentsAnalytics(filters)
      .then(setData)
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
    return totals;
  }, [data]);

  const studentStatusData = useMemo(() => [
    { name: "Active", value: studentKpis.active, fill: "var(--chart-primary)" },
    { name: "Graduated", value: studentKpis.graduated, fill: "var(--chart-emerald)" },
    { name: "Inactive", value: studentKpis.inactive, fill: "var(--chart-sky)" },
    { name: "Withdrawn", value: studentKpis.withdrawn, fill: "var(--chart-rose)" },
  ].filter((item) => item.value > 0), [studentKpis]);

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Global Page-Level Filter Bar */}
      <PageFilterBar
        title="Student Analytics Filters"
        description="Filter all student charts, population metrics, and tables across this page by academic year and department."
        availableYears={availableYears}
        availableDepts={availableDepts}
      />

      {/* 2. Visual Charts with Individual Chart Filters */}
      {data.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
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
                <BarChart data={Object.values(chartData)} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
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
                  ? [{ label: "Indigo: Total students", color: "var(--chart-primary)" }]
                  : []),
                ...(classChartMetric === "both" || classChartMetric === "active"
                  ? [{ label: "Charcoal: Active students", color: "var(--chart-secondary)" }]
                  : []),
              ]}
            />
          </div>

          {/* Student KPIs and status distribution (1 column) */}
          <div className="grid grid-cols-2 gap-3 bg-bg-card p-3 rounded-md shadow-md">
            <div className="bg-linear-to-br from-primary/80 to-primary rounded-md p-4 flex flex-col justify-between">
              <div className="flex justify-between w-full"><span className="text-xs text-text-inverse">Total Students</span><Users size={20} className="text-text-inverse" /></div>
              <span className="text-2xl font-bold text-text-inverse">{studentKpis.total.toLocaleString()}</span>
              <span className="text-xs text-text-inverse">Population records</span>
            </div>
            <div className="bg-bg-muted rounded-md p-4 flex flex-col justify-between">
              <div className="flex justify-between w-full"><span className="text-xs">Active</span><UserCheck size={20} /></div>
              <span className="text-2xl font-bold">{studentKpis.active.toLocaleString()}</span>
              <span className="text-xs text-text-muted">{studentKpis.total ? ((studentKpis.active / studentKpis.total) * 100).toFixed(1) : "0"}% of population</span>
            </div>
            <div className="bg-bg-muted rounded-md p-4 flex flex-col justify-between">
              <div className="flex justify-between w-full"><span className="text-xs">Graduated</span><GraduationCap size={20} /></div>
              <span className="text-2xl font-bold">{studentKpis.graduated.toLocaleString()}</span>
              <span className="text-xs text-text-muted">Graduated records</span>
            </div>
            <div className="bg-bg-muted rounded-md p-4 flex flex-col justify-between">
              <div className="flex justify-between w-full"><span className="text-xs">Withdrawn</span><UserMinus size={20} /></div>
              <span className="text-2xl font-bold">{studentKpis.withdrawn.toLocaleString()}</span>
              <span className="text-xs text-text-muted">Withdrawn records</span>
            </div>
          </div>

          <div className="card p-3 rounded-md shadow-md flex flex-col gap-3">
            <h3 className="font-bold text-sm mb-1">Student Status Distribution</h3>
            <p className="text-xs text-text-muted">Pie chart — Indigo is Active, Emerald is Graduated, Sky is Inactive, and Rose is Withdrawn.</p>
            <div className="h-full items-center justify-center bg-primary-light rounded-md p-2">
              {studentStatusData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={studentStatusData} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={4} cornerRadius={8} nameKey="name" dataKey="value" stroke="none" />
                    <Tooltip contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-text-muted">No student status records</div>
              )}
            </div>
            <ChartLegend
              items={[
                { label: "Indigo: Active", color: "var(--chart-primary)" },
                { label: "Emerald: Graduated", color: "var(--chart-emerald)" },
                { label: "Sky: Inactive", color: "var(--chart-sky)" },
                { label: "Rose: Withdrawn", color: "var(--chart-rose)" },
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
                <LineChart data={Object.values(annualData)} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} />
                  <Line type="monotone" dataKey="students" name="Students" stroke="var(--chart-primary)" strokeWidth={3} dot={{ r: 4, fill: "var(--chart-primary)", stroke: "var(--chart-tooltip-bg)", strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <ChartLegend
              className="mt-2"
              items={[{ label: "Indigo: Student population", color: "var(--chart-primary)" }]}
            />
          </div>

        </div>
      )}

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
                  <tr>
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
                      className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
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
