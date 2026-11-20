import React, { useState, useEffect, useMemo } from "react";
import { api } from "../api/client";
import { useDashboardFilters } from "../context/DashboardFilterContext";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageFilterBar, SectionFilterBar, InlineSelect, InlineSearch } from "../components/Filters";
import { Pagination } from "../components/common/Pagination";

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
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {/* Chart 1: Population by Class */}
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-bold">Student Population by Class</h3>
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
          </div>

          {/* Chart 2: Annual Trend */}
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-bold">Annual Student Population</h3>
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
          </div>
        </div>
      )}

      {/* 3. Student Table with Local Table Filter Bar & Pagination */}
      <div className="card p-5">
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
                    <th>Department</th>
                    <th>Class Name</th>
                    <th>Status</th>
                    <th>Students</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedTableData.map((r, i) => (
                    <tr key={i}>
                      <td><strong>{r.academic_year}</strong></td>
                      <td>{r.department_name || "-"}</td>
                      <td>{r.class_name || "-"}</td>
                      <td>
                        <span className={`badge ${
                          r.status === "active" ? "badge-success" :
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
    </div>
  );
};
