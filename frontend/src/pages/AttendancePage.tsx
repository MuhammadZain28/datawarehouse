import React, { useState, useEffect, useMemo, useRef } from "react";
import { CalendarCheck, Clock3, ShieldAlert, Users } from "lucide-react";
import { api } from "../api/client";
import { useDashboardFilters } from "../context/DashboardFilterContext";
import { CartesianGrid, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageFilterBar, SectionFilterBar, InlineSelect, InlineSearch } from "../components/Filters";
import { Pagination } from "../components/common/Pagination";
import { ChartLegend } from "../components/common/ChartLegend";
import { DetailSidePanel } from "../components/common/DetailSidePanel";

export const AttendancePage: React.FC = () => {
  const [attendance, setAttendance] = useState<{ monthly_trends: any[]; at_risk_students: any[] }>({
    monthly_trends: [],
    at_risk_students: [],
  });
  const [loading, setLoading] = useState(true);
  const { filters } = useDashboardFilters();

  // Chart-specific state
  const [chartMetric, setChartMetric] = useState<"rate" | "attended" | "scheduled">("rate");

  // At-Risk Table filter & pagination states
  const [riskThreshold, setRiskThreshold] = useState<number>(75);
  const [riskDept, setRiskDept] = useState<string>("");
  const [riskSearch, setRiskSearch] = useState<string>("");
  const [riskPage, setRiskPage] = useState<number>(1);

  // Monthly Trends Table filter & pagination states
  const [trendMonth, setTrendMonth] = useState<string>("");
  const [trendDept, setTrendDept] = useState<string>("");
  const [trendRateFilter, setTrendRateFilter] = useState<string>("");
  const [trendSearch, setTrendSearch] = useState<string>("");
  const [trendPage, setTrendPage] = useState<number>(1);
  const [selectedDetail, setSelectedDetail] = useState<{ title: string; row: Record<string, unknown> } | null>(null);
  const monthDefaultInitialized = useRef(false);

  const PAGE_SIZE = 20;

  useEffect(() => {
    setLoading(true);
    api.getAttendanceAnalytics(filters)
      .then(setAttendance)
      .finally(() => setLoading(false));
  }, [filters]);

  // Reset pagination on filter changes
  useEffect(() => {
    setRiskPage(1);
  }, [filters, riskThreshold, riskDept, riskSearch]);

  useEffect(() => {
    setTrendPage(1);
  }, [filters, trendMonth, trendDept, trendRateFilter, trendSearch]);

  // Extract available years and departments for page-level filter
  const availableYears = useMemo(() => {
    const years = Array.from(new Set(attendance.monthly_trends.map((r) => r.academic_year).filter(Boolean)));
    return years.sort();
  }, [attendance.monthly_trends]);

  const availableDepts = useMemo(() => {
    const fromTrends = attendance.monthly_trends.map((r) => r.department_name);
    const fromRisk = attendance.at_risk_students.map((r) => r.department_name);
    const depts = Array.from(new Set([...fromTrends, ...fromRisk].filter(Boolean)));
    return depts.sort();
  }, [attendance]);

  const availableMonths = useMemo(() => {
    const monthNumbers: Record<string, number> = {
      january: 1, february: 2, march: 3, april: 4, may: 5, june: 6,
      july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
    };
    return Array.from(new Set(attendance.monthly_trends
      .filter((r) => r.month_name && r.calendar_year)
      .map((r) => `${r.month_name} ${r.calendar_year}`)))
      .sort((a, b) => {
        const [monthA, yearA] = a.split(" ");
        const [monthB, yearB] = b.split(" ");
        return Number(yearB) - Number(yearA)
          || (monthNumbers[monthB.toLowerCase()] || 0) - (monthNumbers[monthA.toLowerCase()] || 0);
      });
  }, [attendance.monthly_trends]);

  const latestMonth = availableMonths[0] || "";
  useEffect(() => {
    if (!monthDefaultInitialized.current && latestMonth) {
      setTrendMonth(latestMonth);
      monthDefaultInitialized.current = true;
    }
  }, [latestMonth]);

  // 1. Chart Data
  const chartData = useMemo(() => {
    const dataByMonth = attendance.monthly_trends.reduce<Record<string, { month: string; attended: number; scheduled: number }>>((result, row) => {
      const month = `${row.month_name} ${row.calendar_year}`;
      const current = result[month] || { month, attended: 0, scheduled: 0 };
      current.attended += Number(row.sessions_present || 0) + Number(row.sessions_late || 0);
      current.scheduled += Number(row.sessions_scheduled || 0);
      result[month] = current;
      return result;
    }, {});

    return Object.values(dataByMonth).map((row) => ({
      ...row,
      rate: row.scheduled ? Number(((row.attended / row.scheduled) * 100).toFixed(1)) : 0,
    }));
  }, [attendance.monthly_trends]);

  // 2. Filtered & Paginated At-Risk Students
  const filteredRiskStudents = useMemo(() => {
    return attendance.at_risk_students.filter((st) => {
      const rate = Number(st.attendance_rate || 0);
      if (rate > riskThreshold) return false;
      if (riskDept && st.department_name !== riskDept) return false;
      if (riskSearch.trim()) {
        const query = riskSearch.toLowerCase().trim();
        const matchNum = st.student_number?.toLowerCase().includes(query);
        const matchName = st.student_name?.toLowerCase().includes(query);
        const matchClass = st.class_name?.toLowerCase().includes(query);
        if (!matchNum && !matchName && !matchClass) return false;
      }
      return true;
    });
  }, [attendance.at_risk_students, riskThreshold, riskDept, riskSearch]);

  const paginatedRiskStudents = useMemo(() => {
    const start = (riskPage - 1) * PAGE_SIZE;
    return filteredRiskStudents.slice(start, start + PAGE_SIZE);
  }, [filteredRiskStudents, riskPage]);

  // 3. Filtered & Paginated Monthly Trends
  const filteredTrends = useMemo(() => {
    return attendance.monthly_trends.filter((m) => {
      const monthStr = `${m.month_name} ${m.calendar_year}`;
      if (trendMonth && monthStr !== trendMonth) return false;
      if (trendDept && m.department_name !== trendDept) return false;
      const rate = Number(m.attendance_rate || 0);
      if (trendRateFilter === "below_75" && rate >= 75) return false;
      if (trendRateFilter === "above_75" && rate < 75) return false;
      if (trendSearch.trim()) {
        const query = trendSearch.toLowerCase().trim();
        const matchClass = m.class_name?.toLowerCase().includes(query);
        const matchDept = m.department_name?.toLowerCase().includes(query);
        if (!matchClass && !matchDept) return false;
      }
      return true;
    });
  }, [attendance.monthly_trends, trendMonth, trendDept, trendRateFilter, trendSearch]);

  const paginatedTrends = useMemo(() => {
    const start = (trendPage - 1) * PAGE_SIZE;
    return filteredTrends.slice(start, start + PAGE_SIZE);
  }, [filteredTrends, trendPage]);

  const attendanceKpis = useMemo(() => {
    const totals = attendance.monthly_trends.reduce(
      (result, row) => {
        result.scheduled += Number(row.sessions_scheduled) || 0;
        result.present += Number(row.sessions_present) || 0;
        result.late += Number(row.sessions_late) || 0;
        result.absent += Number(row.sessions_absent) || 0;
        return result;
      },
      { scheduled: 0, present: 0, late: 0, absent: 0 }
    );
    const attended = totals.present + totals.late;
    return {
      ...totals,
      attended,
      rate: totals.scheduled ? (attended / totals.scheduled) * 100 : 0,
      atRisk: attendance.at_risk_students.filter((student) => Number(student.attendance_rate) < riskThreshold).length,
    };
  }, [attendance, riskThreshold]);

  const attendanceStatusData = useMemo(() => [
    { name: "Present", value: attendanceKpis.present, fill: "var(--chart-emerald)" },
    { name: "Late", value: attendanceKpis.late, fill: "var(--chart-amber)" },
    { name: "Absent", value: attendanceKpis.absent, fill: "var(--chart-rose)" },
  ].filter((item) => item.value > 0), [attendanceKpis]);

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Global Page-Level Filter Bar */}
      <PageFilterBar
        title="Attendance Filters"
        description="Filter all attendance trends, at-risk alerts, and classroom session records by academic year and department."
        availableYears={availableYears}
        availableDepts={availableDepts}
      />

      {/* 2. Monthly Trend Chart with Chart Filter */}
      {attendance.monthly_trends.length > 0 && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="card p-3 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-bold">Monthly Attendance Trend</h3>
              <p className="w-full text-xs text-text-muted">Line chart — compares attendance rate or session counts across months (month vs. selected value).</p>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  CHART FILTER
                </span>
                <select
                  value={chartMetric}
                  onChange={(e) => setChartMetric(e.target.value as any)}
                  className="h-7 text-xs rounded border border-border-color bg-bg-card px-2 text-text-main focus:outline-none"
                >
                  <option value="rate">Attendance Rate (%)</option>
                  <option value="attended">Sessions Attended</option>
                  <option value="scheduled">Sessions Scheduled</option>
                </select>
              </div>
            </div>
            <div className="analytics-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 11 }} />
                  <YAxis
                    domain={chartMetric === "rate" ? [0, 100] : ["auto", "auto"]}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--chart-axis)", fontSize: 11 }}
                    tickFormatter={(val) => (chartMetric === "rate" ? `${val}%` : String(val))}
                  />
                  <Tooltip
                    cursor={{ stroke: "var(--chart-grid)", strokeDasharray: "3 3" }}
                    contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }}
                    formatter={(value: any) => [
                      chartMetric === "rate" ? `${Number(value ?? 0).toFixed(1)}%` : Number(value).toLocaleString(),
                      chartMetric === "rate" ? "Attendance Rate" : chartMetric === "attended" ? "Attended Sessions" : "Scheduled Sessions",
                    ]}
                  />
                  <Line type="monotone" dataKey={chartMetric} name="Attendance" stroke="var(--chart-primary)" strokeWidth={3} dot={{ r: 4, fill: "var(--chart-primary)", stroke: "var(--chart-tooltip-bg)", strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <ChartLegend
              items={[
                { label: "Emerald: Present", color: "var(--chart-emerald)" },
                { label: "Amber: Late", color: "var(--chart-amber)" },
                { label: "Rose: Absent", color: "var(--chart-rose)" },
              ]}
            />
            <ChartLegend
              className="mt-2"
              items={[{
                label: chartMetric === "rate"
                  ? "Indigo: Attendance rate (%)"
                  : chartMetric === "attended"
                    ? "Indigo: Attended sessions"
                    : "Indigo: Scheduled sessions",
                color: "var(--chart-primary)",
              }]}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-linear-to-br from-primary/80 to-primary rounded-md p-4 flex flex-col justify-between shadow-sm">
              <div className="flex justify-between w-full"><span className="text-xs text-text-inverse">Attendance</span><CalendarCheck size={20} className="text-text-inverse" /></div>
              <span className="text-2xl font-bold text-text-inverse">{attendanceKpis.rate.toFixed(1)}%</span>
              <span className="text-xs text-text-inverse">{attendanceKpis.attended.toLocaleString()} attended</span>
            </div>
            <div className="bg-bg-muted rounded-md p-4 flex flex-col justify-between shadow-sm">
              <div className="flex justify-between w-full"><span className="text-xs">Scheduled</span><Clock3 size={20} /></div>
              <span className="text-2xl font-bold">{attendanceKpis.scheduled.toLocaleString()}</span>
              <span className="text-xs text-text-muted">Total sessions</span>
            </div>
            <div className="bg-bg-muted rounded-md p-4 flex flex-col justify-between shadow-sm">
              <div className="flex justify-between w-full"><span className="text-xs">Absent</span><Users size={20} /></div>
              <span className="text-2xl font-bold text-danger">{attendanceKpis.absent.toLocaleString()}</span>
              <span className="text-xs text-text-muted">Missed sessions</span>
            </div>
            <div className="bg-bg-muted rounded-md p-4 flex flex-col justify-between shadow-sm">
              <div className="flex justify-between w-full"><span className="text-xs">At Risk</span><ShieldAlert size={20} /></div>
              <span className="text-2xl font-bold text-danger">{attendanceKpis.atRisk.toLocaleString()}</span>
              <span className="text-xs text-text-muted">Below {riskThreshold}%</span>
            </div>
            <div className="col-span-2 card p-3">
              <h3 className="font-bold text-sm mb-1">Present, Late &amp; Absent</h3>
              <p className="text-xs text-text-muted mb-1">Pie chart — Emerald is Present, Amber is Late, and Rose is Absent.</p>
              <div className="h-32">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={attendanceStatusData} cx="50%" cy="50%" innerRadius={38} outerRadius={58} paddingAngle={4} cornerRadius={6} nameKey="name" dataKey="value" stroke="none" />
                    <Tooltip contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. At-Risk Students Table */}
      <div className="card border-l-4 border-danger p-3">
        <div className="flex items-center gap-2.5 mb-2">
          <ShieldAlert size={20} className="text-danger" />
          <h3 className="font-bold text-danger">At-Risk Students (Attendance &lt; {riskThreshold}%)</h3>
        </div>
        <p className="text-text-muted text-xs mb-4">
          Students below attendance thresholds requiring immediate counselor or administrative intervention.
        </p>

        {/* Table Filter Bar */}
        <SectionFilterBar
          title="Filter At-Risk Students"
          scopeLabel="TABLE FILTER"
          onReset={() => {
            setRiskThreshold(75);
            setRiskDept("");
            setRiskSearch("");
          }}
        >
          <InlineSelect
            label="Threshold"
            value={String(riskThreshold)}
            options={[
              { label: "< 60% Critical", value: "60" },
              { label: "< 70% Severe", value: "70" },
              { label: "< 75% Standard (Default)", value: "75" },
              { label: "< 80% Warning", value: "80" },
              { label: "< 85% Moderate", value: "85" },
            ]}
            onChange={(val) => setRiskThreshold(Number(val))}
          />

          {availableDepts.length > 0 && (
            <InlineSelect
              label="Dept"
              value={riskDept}
              options={availableDepts.map((d) => ({ label: d, value: d }))}
              onChange={setRiskDept}
              placeholder="All Departments"
            />
          )}

          <InlineSearch
            value={riskSearch}
            onChange={setRiskSearch}
            placeholder="Search student or ID..."
          />
        </SectionFilterBar>

        {loading ? (
          <div className="py-8 text-center text-text-muted">Loading attendance data...</div>
        ) : filteredRiskStudents.length === 0 ? (
          <div className="p-4 bg-success-bg text-success rounded-lg text-xs font-medium">
            No students found matching the selected filters with attendance below {riskThreshold}%!
          </div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Class</th>
                    <th>Attendance Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRiskStudents.map((st, i) => (
                    <tr
                      key={i}
                      tabIndex={0}
                      aria-label={`View attendance details for ${st.student_name}`}
                      className="cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-border-focus"
                      onClick={() => setSelectedDetail({ title: st.student_name || st.student_number, row: st })}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedDetail({ title: st.student_name || st.student_number, row: st });
                        }
                      }}
                    >
                      <td><strong>{st.student_name}</strong><span className="ml-2 text-xs text-text-muted">{st.student_number}</span></td>
                      <td>{st.class_name}</td>
                      <td><span className="badge badge-danger">{st.attendance_rate}%</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Component (20 rows per page) */}
            <Pagination
              currentPage={riskPage}
              totalItems={filteredRiskStudents.length}
              pageSize={PAGE_SIZE}
              onPageChange={setRiskPage}
            />
          </div>
        )}
      </div>

      {/* 4. Monthly Attendance by Class & Department Table */}
      <div className="card p-3">
        <h3 className="font-bold mb-1">Monthly Attendance by Class & Department</h3>
        <p className="text-text-muted text-xs mb-4">Detailed attendance aggregates across academic departments and class levels.</p>

        {/* Table Filter Bar */}
        <SectionFilterBar
          title="Filter Monthly Attendance"
          scopeLabel="TABLE FILTER"
          onReset={() => {
            setTrendMonth(latestMonth);
            setTrendDept("");
            setTrendRateFilter("");
            setTrendSearch("");
          }}
        >
          {availableMonths.length > 0 && (
            <InlineSelect
              label="Month"
              value={trendMonth}
              options={availableMonths.map((m) => ({ label: m, value: m }))}
              onChange={setTrendMonth}
              placeholder="All Months"
            />
          )}

          {availableDepts.length > 0 && (
            <InlineSelect
              label="Dept"
              value={trendDept}
              options={availableDepts.map((d) => ({ label: d, value: d }))}
              onChange={setTrendDept}
              placeholder="All Departments"
            />
          )}

          <InlineSelect
            label="Rate Filter"
            value={trendRateFilter}
            options={[
              { label: "Below 75% Only", value: "below_75" },
              { label: "75% & Above Only", value: "above_75" },
            ]}
            onChange={setTrendRateFilter}
            placeholder="All Rates"
          />

          <InlineSearch
            value={trendSearch}
            onChange={setTrendSearch}
            placeholder="Search class or dept..."
          />
        </SectionFilterBar>

        {loading ? (
          <div className="py-8 text-center text-text-muted">Loading attendance data...</div>
        ) : filteredTrends.length === 0 ? (
          <div className="p-8 text-center text-text-muted">No monthly attendance records match the selected filters.</div>
        ) : (
          <div>
            <div className="table-container">
              <table className="dwbi-table">
                <thead>
                  <tr>
                    <th>Period</th>
                    <th>Class</th>
                    <th>Attendance Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedTrends.map((m, i) => (
                    <tr
                      key={i}
                      tabIndex={0}
                      aria-label={`View attendance details for ${m.month_name} ${m.calendar_year}, ${m.class_name || m.department_name}`}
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
                      <td>{m.class_name}</td>
                      <td>
                        <span className={`badge ${Number(m.attendance_rate) >= 75 ? "badge-success" : "badge-danger"}`}>
                          {m.attendance_rate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Component (20 rows per page) */}
            <Pagination
              currentPage={trendPage}
              totalItems={filteredTrends.length}
              pageSize={PAGE_SIZE}
              onPageChange={setTrendPage}
            />
          </div>
        )}
      </div>
      <DetailSidePanel
        title={selectedDetail?.title || "Attendance"}
        row={selectedDetail?.row || null}
        onClose={() => setSelectedDetail(null)}
      />
    </div>
  );
};
