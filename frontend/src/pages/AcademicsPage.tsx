import React, { useState, useEffect, useMemo } from "react";
import { api } from "../api/client";
import { useDashboardFilters } from "../context/DashboardFilterContext";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageFilterBar, SectionFilterBar, InlineSelect, InlineSearch } from "../components/Filters";
import { Pagination } from "../components/common/Pagination";

export const AcademicsPage: React.FC = () => {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { filters } = useDashboardFilters();

  // Chart-specific states
  const [chartExamFilter, setChartExamFilter] = useState<string>("");
  const [barChartMetric, setBarChartMetric] = useState<"both" | "average" | "passRate">("both");
  const [trendMetric, setTrendMetric] = useState<"both" | "average" | "passRate">("both");

  // Table filter & pagination states
  const [tableExam, setTableExam] = useState<string>("");
  const [tableSubject, setTableSubject] = useState<string>("");
  const [tableDept, setTableDept] = useState<string>("");
  const [tableClass, setTableClass] = useState<string>("");
  const [tablePerformanceFilter, setTablePerformanceFilter] = useState<string>("");
  const [tableSearch, setTableSearch] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 20;

  useEffect(() => {
    setLoading(true);
    api.getAcademicsAnalytics(filters)
      .then(setData)
      .finally(() => setLoading(false));
  }, [filters]);

  // Reset pagination on filter change
  useEffect(() => {
    setCurrentPage(1);
  }, [filters, tableExam, tableSubject, tableDept, tableClass, tablePerformanceFilter, tableSearch]);

  // Available options
  const availableYears = useMemo(() => {
    const years = Array.from(new Set(data.map((r) => r.academic_year).filter(Boolean)));
    return years.sort();
  }, [data]);

  const availableDepts = useMemo(() => {
    const depts = Array.from(new Set(data.map((r) => r.department_name).filter(Boolean) as string[]));
    return depts.sort();
  }, [data]);

  const availableExams = useMemo(() => {
    const exams = Array.from(new Set(data.map((r) => r.examination_name).filter(Boolean) as string[]));
    return exams.sort();
  }, [data]);

  const availableSubjects = useMemo(() => {
    const subjects = Array.from(new Set(data.map((r) => r.subject_name).filter(Boolean) as string[]));
    return subjects.sort();
  }, [data]);

  const availableClasses = useMemo(() => {
    const classes = Array.from(new Set(data.map((r) => r.class_name).filter(Boolean) as string[]));
    return classes.sort();
  }, [data]);

  // 1. Chart 1 Data: Average Score & Pass Rate by Subject/Exam
  const chartData = useMemo(() => {
    const source = data.filter((row) => {
      if (chartExamFilter && row.examination_name !== chartExamFilter) return false;
      if (tableClass && row.class_name !== tableClass) return false;
      return true;
    });
    return source.map((row) => ({
      name: row.subject_name || row.examination_name,
      average: Number(row.avg_percentage) || 0,
      passRate: Number(row.pass_rate) || 0,
    }));
  }, [data, chartExamFilter, tableClass]);

  // 2. Chart 2 Data: Annual Academic Trend
  const annualPoints = useMemo(() => {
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

    return Object.values(annualData).map((row) => ({
      year: row.year,
      average: row.results ? Number((row.average / row.results).toFixed(1)) : 0,
      passRate: row.results ? Number(((row.passRate / row.results) * 100).toFixed(1)) : 0,
    }));
  }, [data]);

  // 3. Filtered & Paginated Table Data
  const filteredTableData = useMemo(() => {
    return data.filter((row) => {
      if (tableExam && row.examination_name !== tableExam) return false;
      if (tableSubject && row.subject_name !== tableSubject) return false;
      if (tableDept && row.department_name !== tableDept) return false;
      if (tableClass && row.class_name !== tableClass) return false;
      const passRate = Number(row.pass_rate || 0);
      if (tablePerformanceFilter === "pass_ge_60" && passRate < 60) return false;
      if (tablePerformanceFilter === "fail_lt_60" && passRate >= 60) return false;
      if (tableSearch.trim()) {
        const query = tableSearch.toLowerCase().trim();
        const matchExam = row.examination_name?.toLowerCase().includes(query);
        const matchSubject = row.subject_name?.toLowerCase().includes(query);
        const matchClass = row.class_name?.toLowerCase().includes(query);
        const matchDept = row.department_name?.toLowerCase().includes(query);
        if (!matchExam && !matchSubject && !matchClass && !matchDept) return false;
      }
      return true;
    });
  }, [data, tableExam, tableSubject, tableDept, tableClass, tablePerformanceFilter, tableSearch]);

  const paginatedTableData = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredTableData.slice(start, start + PAGE_SIZE);
  }, [filteredTableData, currentPage]);

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Global Page-Level Filter Bar */}
      <PageFilterBar
        title="Academics Analytics Filters"
        description="Filter all academic performance curves, subject pass rates, and exam summaries by academic year and department."
        availableYears={availableYears}
        availableDepts={availableDepts}
      />

      {/* 2. Visual Charts with Chart Filters */}
      {data.length > 0 && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {/* Chart 1: Average Score & Pass Rate */}
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-bold">Average Score and Pass Rate</h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  CHART FILTER
                </span>
                {availableExams.length > 0 && (
                  <select
                    value={chartExamFilter}
                    onChange={(e) => setChartExamFilter(e.target.value)}
                    className="h-7 text-xs rounded border border-border-color bg-bg-card px-2 text-text-main focus:outline-none"
                  >
                    <option value="">All Exams</option>
                    {availableExams.map((ex) => (
                      <option key={ex} value={ex}>{ex}</option>
                    ))}
                  </select>
                )}
                <select
                  value={barChartMetric}
                  onChange={(e) => setBarChartMetric(e.target.value as any)}
                  className="h-7 text-xs rounded border border-border-color bg-bg-card px-2 text-text-main focus:outline-none"
                >
                  <option value="both">Both Metrics</option>
                  <option value="average">Score Only</option>
                  <option value="passRate">Pass Rate Only</option>
                </select>
              </div>
            </div>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} tickFormatter={(value) => `${value}%`} />
                  <Tooltip cursor={{ fill: "var(--chart-hover)", opacity: 0.25 }} contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} formatter={(value: any) => [`${Number(value ?? 0).toFixed(1)}%`]} />
                  {(barChartMetric === "both" || barChartMetric === "average") && (
                    <Bar dataKey="average" name="Average score" fill="var(--chart-primary)" radius={[5, 5, 0, 0]} />
                  )}
                  {(barChartMetric === "both" || barChartMetric === "passRate") && (
                    <Bar dataKey="passRate" name="Pass rate" fill="var(--chart-secondary)" radius={[5, 5, 0, 0]} />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Chart 2: Annual Academic Trend */}
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-bold">Annual Academic Trend</h3>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  CHART FILTER
                </span>
                <select
                  value={trendMetric}
                  onChange={(e) => setTrendMetric(e.target.value as any)}
                  className="h-7 text-xs rounded border border-border-color bg-bg-card px-2 text-text-main focus:outline-none"
                >
                  <option value="both">Both Metrics</option>
                  <option value="average">Average Score Only</option>
                  <option value="passRate">Pass Rate Only</option>
                </select>
              </div>
            </div>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={annualPoints} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} tickFormatter={(value) => `${value}%`} />
                  <Tooltip contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} formatter={(value: any) => [`${Number(value ?? 0).toFixed(1)}%`]} />
                  {(trendMetric === "both" || trendMetric === "average") && (
                    <Line type="monotone" dataKey="average" name="Average score" stroke="var(--chart-primary)" strokeWidth={3} dot={{ r: 4, fill: "var(--chart-primary)", stroke: "var(--chart-tooltip-bg)", strokeWidth: 2 }} />
                  )}
                  {(trendMetric === "both" || trendMetric === "passRate") && (
                    <Line type="monotone" dataKey="passRate" name="Pass rate" stroke="var(--chart-secondary)" strokeWidth={3} dot={{ r: 4, fill: "var(--chart-secondary)", stroke: "var(--chart-tooltip-bg)", strokeWidth: 2 }} />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* 3. Academic Summary Table */}
      <div className="card p-5">
        <div className="mb-2">
          <h3 className="font-bold">Examination & Subject Performance Summary</h3>
          <p className="text-text-muted text-xs">
            Aggregated pass rates, score averages, and result counts (from <code>vw_exam_performance_summary</code>)
          </p>
        </div>

        {/* Table Filter Bar */}
        <SectionFilterBar
          title="Filter Academic Records"
          scopeLabel="TABLE FILTER"
          onReset={() => {
            setTableExam("");
            setTableSubject("");
            setTableDept("");
            setTableClass("");
            setTablePerformanceFilter("");
            setTableSearch("");
          }}
        >
          {availableExams.length > 0 && (
            <InlineSelect
              label="Exam"
              value={tableExam}
              options={availableExams.map((e) => ({ label: e, value: e }))}
              onChange={setTableExam}
              placeholder="All Exams"
            />
          )}

          {availableSubjects.length > 0 && (
            <InlineSelect
              label="Subject"
              value={tableSubject}
              options={availableSubjects.map((s) => ({ label: s, value: s }))}
              onChange={setTableSubject}
              placeholder="All Subjects"
            />
          )}

          {availableDepts.length > 0 && (
            <InlineSelect
              label="Dept"
              value={tableDept}
              options={availableDepts.map((d) => ({ label: d, value: d }))}
              onChange={setTableDept}
              placeholder="All Departments"
            />
          )}

          {availableClasses.length > 0 && (
            <InlineSelect
              label="Class"
              value={tableClass}
              options={availableClasses.map((c) => ({ label: c, value: c }))}
              onChange={setTableClass}
              placeholder="All Classes"
            />
          )}

          <InlineSelect
            label="Pass Rate"
            value={tablePerformanceFilter}
            options={[
              { label: "Passing (>= 60%)", value: "pass_ge_60" },
              { label: "Needs Help (< 60%)", value: "fail_lt_60" },
            ]}
            onChange={setTablePerformanceFilter}
            placeholder="All Results"
          />

          <InlineSearch
            value={tableSearch}
            onChange={setTableSearch}
            placeholder="Search subject or class..."
          />
        </SectionFilterBar>

        {loading ? (
          <div className="py-8 text-center text-text-muted">Loading academic analytics...</div>
        ) : filteredTableData.length === 0 ? (
          <div className="p-8 text-center text-text-muted">
            {data.length === 0 ? "No exam results imported yet." : "No examination records match the selected filters."}
          </div>
        ) : (
          <div>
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
                  {paginatedTableData.map((r, i) => (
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
