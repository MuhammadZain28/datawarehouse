import React, { useEffect, useState } from "react";
import {
  Users,
  CalendarCheck,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  CartesianGrid,
  LineChart,
  Line,
} from "recharts";
import { ExecutiveOverview } from "../types";
import { api } from "../api/client";
import { useDashboardFilters } from "../context/DashboardFilterContext";
import { PageFilterBar } from "../components/Filters";
import { ChartLegend } from "../components/common/ChartLegend";

const COLORS = [
  "var(--chart-primary)",
  "var(--chart-amber)",
  "var(--chart-sky)",
  "var(--chart-rose)",
  "var(--chart-emerald)",
];

export const executiveOverview: ExecutiveOverview = {
  students: {
    total_students: 1450,
    active_students: 1180,
    graduated_students: 175,
    withdrawn_students: 50,
    inactive_students: 45,
  },

  attendance: {
    scheduled: 24500,
    present: 21805,
    late: 920,
    absent: 1775,
    overall_attendance_rate: 92.76,
  },

  academics: {
    results_count: 1120,
    avg_score: 76.45,
    pass_count: 985,
    fail_count: 95,
    absent_count: 40,
    overall_pass_rate: 91.2,
  },

  finance: {
    total_invoiced: 12500000,
    total_collected: 10250000,
    total_outstanding: 2250000,
    overdue_invoices_count: 87,
    monthly_fee_collections: [
      { month: "January", amount_collected: 10000 },
      { month: "February", amount_collected: 20000 },
      { month: "March", amount_collected: 10000 },
      { month: "April", amount_collected: 20000 },
      { month: "May", amount_collected: 15000 },
      { month: "June", amount_collected: 12000 },
      { month: "Jul", amount_collected: 10000 },
      { month: "Aug", amount_collected: 20000 },
      { month: "Sep", amount_collected: 10000 },
      { month: "Oct", amount_collected: 20000 },
      { month: "Nov", amount_collected: 15000 },
      { month: "Dec", amount_collected: 12000 },
    ],
  },

  data_quality: {
    total_staged: 1520,
    total_loaded: 1450,
    total_duplicates: 28,
    total_rejected: 12,
    unresolved_errors: 5,
    failed_etl_runs: 2,
  },
};


export const OverviewPage: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ExecutiveOverview | null>(null);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    loadOverview(filters);
  }, [filters]);

  const loadOverview = async (activeFilters = filters) => {
    try {
      setLoading(true);
      const res = await api.getOverview(activeFilters);
      setData(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="p-10 text-center">Loading Executive Overview...</div>;
  }

  if (error || !data) {
    return (
      <div className="p-3 bg-danger-bg text-danger rounded-sm">
        Failed to load overview: {error || "Unknown error"}
      </div>
    );
  };

  // Student status distribution for Pie Chart
  const studentStatusData = [
    { name: "Active", value: Number(data.students.active_students) },
    { name: "Graduated", value: Number(data.students.graduated_students) },
    { name: "Inactive", value: Number(data.students.inactive_students) },
    { name: "Withdrawn", value: Number(data.students.withdrawn_students) },
  ].filter((d) => d.value > 0);

  // Financial comparison for Bar Chart
  const financialData = [
    { category: "Invoiced", amount: Number(data.finance.total_invoiced) },
    { category: "Collected", amount: Number(data.finance.total_collected) },
    { category: "Overdue", amount: Number(data.finance.total_outstanding) },
  ];

  const coloredData = studentStatusData.map((d, i) => ({
        ...d,
        fill: COLORS[i % COLORS.length],
      }));


  const quality = data.data_quality;

  const processedRecords =
    quality.total_loaded +
    quality.total_duplicates +
    quality.total_rejected;

  const unprocessedRecords = Math.max(
    0,
    quality.total_staged - processedRecords
  );

  const errorRecords = quality.total_rejected + unprocessedRecords;

  const chartData = [
    {
      name: "Records",
      loaded: quality.total_loaded,
      duplicates: quality.total_duplicates,
      errors: errorRecords,
    },
  ];

  const total = quality.total_staged;

  return (
    <>
      <div className="grid grid-cols-1 gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold">Executive Overview Dashboard</h1>
          <p className="text-xs text-text-muted">High-level institutional KPIs, academic results, and financial trends.</p>
        </div>

        <PageFilterBar
          title="Executive Overview Filters"
          description="Filter all high-level KPI summary cards and distribution charts across this dashboard."
          />
        </div>
      <div className="grid grid-cols-3 gap-4">

        {/* Student Status Distribution */}
        <div className="bg-bg-card rounded-lg p-3 shadow-md">
          <h3 className="font-bold mb-4">Student Status Distribution</h3>
          <ChartLegend
            className="mb-2"
            items={[
              { label: "Active", color: "var(--chart-primary)" },
              { label: "Graduated", color: "var(--chart-amber)" },
              { label: "Inactive", color: "var(--chart-sky)" },
              { label: "Withdrawn", color: "var(--chart-rose)" },
            ]}
          />
          <div className="w-full h-75 bg-primary-light rounded-md p-2">
            {studentStatusData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={coloredData}
                    cx="50%"
                    cy="50%"
                    innerRadius={65}
                    outerRadius={90}
                    paddingAngle={4}
                    cornerRadius={8}
                    nameKey="name"
                    dataKey="value"
                    stroke="none"
                    label={true}
                  />

                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--color-bg-card)",
                      border: "1px solid var(--color-border-color)",
                      borderRadius: "8px",
                      fontSize: "12px",
                      color: "var(--color-text-main)",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-text-muted">
                No student records imported yet
              </div>
            )}
          </div>
        </div>

        {/* KPI Cards Grid */}
        <div className="bg-bg-card rounded-lg p-3 shadow-md grid grid-cols-2 gap-2">
          {/* 1. Student Population */}
          <div className="bg-linear-to-br from-primary/80 to-primary rounded-md p-3 flex flex-col items-start justify-between shadow-sm">
            <div className="flex justify-between w-full">
              <span className="text-nowrap text-xs text-text-inverse">Active Students</span>
              <div className="w-4 h-4 text-text-inverse">
                <Users size={24} />
              </div>
            </div>
            <span className="text-2xl font-bold text-text-inverse">{data.students.active_students}</span>
            <span className="text-xs text-text-inverse">
              Total Records: {data.students.total_students}
            </span>
          </div>

          {/* 2. Attendance Rate */}
          <div className="bg-bg-muted rounded-md p-3 flex flex-col items-start justify-between shadow-sm">
            <div className="flex justify-between w-full">
              <span className="text-nowrap text-xs">Attendance</span>

              <div className="w-4 h-4">
                <CalendarCheck size={24} />
              </div>
            </div>
            <span className={`text-2xl font-bold ${Number(data.attendance.overall_attendance_rate) >= 75 ? "text-(--chart-secondary)" : "text-primary"}`}>
              {data.attendance.overall_attendance_rate}%
            </span>
            <span className="text-xs text-text-muted">
              Total Sessions: {data.attendance.scheduled}
            </span>
          </div>

          {/* 3. Academic Pass Rate */}
          <div className="bg-bg-muted rounded-md p-3 flex flex-col items-start justify-between shadow-sm">
            <div className="flex justify-between w-full">
              <span className="text-nowrap text-xs">Exam Pass Rate</span>

              <div className="w-4 h-4">
                <GraduationCap size={24} />
              </div>
            </div>
            <span className="text-2xl font-bold">{data.academics.overall_pass_rate.toFixed(2)}%</span>
            <span className="text-xs text-text-muted">
              Avg Score: {data.academics.avg_score.toFixed(2)}%
            </span>
          </div>

          {/* 4. Financial Collection */}
          <div className="bg-bg-muted rounded-md p-3 flex flex-col items-start justify-between shadow-sm">
            <div className="flex justify-between w-full">
              <span className="text-nowrap text-xs">Collected Fees</span>

              <div className="w-4 h-4">
                <span>Rs</span>
              </div>
            </div>
            <span className="text-2xl font-bold">{Number(data.finance.total_collected).toLocaleString()}</span>
            <span className="text-xs text-text-muted">
              Overdue: Rs. {Number(data.finance.total_outstanding).toLocaleString()}
            </span>
          </div>
        </div>

        <div className="bg-bg-card rounded-lg p-3 shadow-md">
          <h3 className="font-bold">Total Fee Collections</h3>
          <span className="text-xs text-text-muted mb-4">
            Total Invoiced, Collected, and Outstanding values
          </span>
          <div className="w-full h-65 bg-primary-light rounded-md p-2 my-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={financialData}
                margin={{ top: 10, right: 10, left: 10, bottom: 0 }}
                barCategoryGap="30%"
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--chart-grid)"
                  strokeDasharray="3 3"
                />

                <XAxis
                  dataKey="category"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--chart-axis)", fontSize: 12 }}
                  dy={8}
                />

                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--chart-axis)", fontSize: 12 }}
                  tickFormatter={(v) => `$${v}`}
                />

                <Tooltip
                  cursor={{ fill: "var(--chart-hover)", opacity: 0.25 }}
                  contentStyle={{
                    backgroundColor: "var(--chart-tooltip-bg)",
                    border: "1px solid var(--chart-tooltip-border)",
                    borderRadius: "10px",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                  }}
                  formatter={(value: any) => [
                    `$${Number(value).toLocaleString()}`,
                    "Amount",
                  ]}
                />

                <Bar
                  dataKey="amount"
                  fill="var(--color-primary)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="flex justify-between gap-2 text-xs">
            <span className="text-xs text-text-muted flex flex-col">Invoiced: <strong>Rs. {data.finance.total_invoiced}</strong></span>
            <span className="text-xs text-text-muted flex flex-col">Collected: <strong>Rs. {data.finance.total_collected}</strong></span>
            <span className="text-xs text-text-muted flex flex-col">Overdue: <strong>Rs. {data.finance.total_outstanding}</strong></span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 mt-6">
        <div className="flex flex-col justify-between gap-3 bg-bg-card rounded-lg p-3 shadow-md">
          <div className="flex flex-col gap-4">
            <div className="flex justify-start items-center gap-2 mb-4">
              <div className="w-10.5 h-10.5 rounded-full bg-primary-light text-primary flex items-center justify-center dark:bg-primary-muted/30">
                <ShieldCheck size={24} />
              </div>
              <div>
                <h3>
                  Data Integrity & Quality Health
                </h3>
                <span className="text-xs text-text-muted">
                  Ensure your data is accurate and reliable
                </span>
              </div>
            </div>

            <span className={`grid place-self-end badge ${data.data_quality.unresolved_errors === 0 ? "badge-success" : "badge-warning"}`}>
              {data.data_quality.unresolved_errors === 0
                ? "100% HEALTHY"
                : `${data.data_quality.unresolved_errors} Issues Pending`}
            </span>
          </div>

          {/* Loading Progress */}
          <div className="flex flex-col gap-3 rounded-md p-3 bg-bg-muted">

            <div className="text-xs">
              Total Staged Records : <strong>{data.data_quality.total_staged}</strong>
            </div>
            <div className="w-full h-6 flex overflow-hidden rounded-full bg-bg-muted">
              <div
                className="h-full bg-(--chart-primary) rounded-l-full"
                style={{
                  width: `${(chartData[0].loaded / total) * 100}%`,
                }}
              />

              <div
                className="h-full bg-(--chart-amber)"
                style={{
                  width: `${(chartData[0].duplicates / total) * 100}%`,
                }}
              />

              <div
                className="h-full bg-danger rounded-r-full"
                style={{
                  width: `${(chartData[0].errors / total) * 100}%`,
                }}
              />
            </div>


            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs mb-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-(--chart-primary)" />
                Loaded: <strong>{chartData[0].loaded}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-(--chart-amber)" />
                Duplicates: <strong>{chartData[0].duplicates}</strong>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-danger" />
                Errors: <strong>{chartData[0].errors}</strong>
              </span>
            </div>
          </div>
          {/* Quality Indicators */}
          <div className="grid grid-cols-2 gap-3 p-2 bg-bg-muted rounded-md text-text-main text-xs">
            <div>
              <div className="text-xs">Unresolved Errors</div>
              <div className="font-bold text-lg">{data.data_quality.unresolved_errors}</div>
            </div>
            <div>
              <div className="text-xs">Failed ETL Runs</div>
              <div className="font-bold text-lg">{data.data_quality.failed_etl_runs}</div>
            </div>
          </div>
        </div>

        <div className="bg-bg-card rounded-lg p-3 shadow-md col-span-2">
          <h3 className="font-bold">Monthly Fee Collections</h3>
          <span className="text-xs text-text-muted text-center">
            Compares collected fees month by month.
          </span>
          <div className="w-full h-65 bg-primary-light rounded-md p-2 my-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data.finance.monthly_fee_collections}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--chart-grid)"
                  strokeDasharray="3 3"
                />

                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--chart-axis)", fontSize: 12 }}
                  dy={8}
                />

                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--chart-axis)", fontSize: 12 }}
                  tickFormatter={(v) => `Rs. ${v.toLocaleString()}`}
                />

                <Tooltip
                  cursor={{ stroke: "var(--chart-grid)", strokeDasharray: "3 3" }}
                  contentStyle={{
                    backgroundColor: "var(--chart-tooltip-bg)",
                    border: "1px solid var(--chart-tooltip-border)",
                    borderRadius: "10px",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                  }}
                  formatter={(value: any) => [
                    `Rs. ${Number(value ?? 0).toLocaleString()}`,
                    "Collected",
                  ]}
                />

                <Line
                  type="monotone"
                  dataKey="amount_collected"
                  stroke="var(--color-primary)"
                  strokeWidth={3}
                  dot={{
                    r: 4,
                    fill: "var(--color-primary)",
                    stroke: "var(--color-bg-card)",
                    strokeWidth: 2,
                  }}
                  activeDot={{
                    r: 6,
                    fill: "var(--color-primary)",
                    stroke: "var(--color-bg-card)",
                    strokeWidth: 2,
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <span className="text-xs text-text-muted text-center block">
            Month vs Fee Collections
          </span>
        </div>
      </div>
    </>
  );
};
