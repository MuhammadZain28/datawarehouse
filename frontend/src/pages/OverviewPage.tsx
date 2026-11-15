import React, { useState, useEffect, useMemo } from "react";
import {
  Users,
  CalendarCheck,
  GraduationCap,
  DollarSign,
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
import { api } from "../api/client";
import { ExecutiveOverview } from "../types";

const COLORS = [
  "var(--color-primary)", // vermilion #ea4c23, the brand colour
  "var(--chart-teal)",
  "var(--chart-amber)",
  "var(--chart-sky)",
  "var(--chart-violet)",
];
export const executiveOverview: ExecutiveOverview = {
  students: {
    total_students: 1450,
    active_students: 1180,
    inactive_students: 45,
    graduated_students: 175,
    withdrawn_students: 50,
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
  const [data, setData] = useState<ExecutiveOverview | null>(executiveOverview);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // useEffect(() => {
  //   loadOverview();
  // }, []);

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await api.getOverview();
      setData(res);
      console.log("Executive Overview Data:", res);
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
      <div className="p-5 bg-danger-bg text-danger rounded-sm">
        Failed to load overview: {error || "Unknown error"}
      </div>
    );
  };

  // Student status distribution for Pie Chart
  const studentStatusData = [
    { name: "Active", value: Number(data.students.active_students) },
    { name: "Inactive", value: Number(data.students.inactive_students) },
    { name: "Graduated", value: Number(data.students.graduated_students) },
    { name: "Withdrawn", value: Number(data.students.withdrawn_students) },
  ].filter((d) => d.value > 0);

  // Financial comparison for Bar Chart
  const financialData = [
    { category: "Invoiced", amount: Number(data.finance.total_invoiced) },
    { category: "Collected", amount: Number(data.finance.total_collected) },
    { category: "Outstanding", amount: Number(data.finance.total_outstanding) },
  ];

  const coloredData = useMemo(
    () =>
      studentStatusData.map((d, i) => ({
        ...d,
        fill: COLORS[i % COLORS.length],
      })),
    [studentStatusData]
  );
  return (
    <>
      <h1 className="text-2xl font-bold">Welcome to the Admin Dashboard</h1>
      <div className="grid grid-cols-3 gap-6">

        {/* Student Status Distribution */}
        <div className="bg-bg-card rounded-lg p-4">
          <h3 className="font-bold mb-4">Student Status Distribution</h3>
          <div className="w-full h-65 bg-primary-light rounded-md p-2">
            {studentStatusData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={coloredData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                    cornerRadius={8}
                    dataKey="value"
                    stroke="none"
                    label={false}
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
        <div className="bg-bg-card rounded-lg p-4 grid grid-cols-2 gap-4">
          {/* 1. Student Population */}
          <div className="bg-linear-to-br from-primary/80 to-primary rounded-md p-4 flex flex-col items-start justify-between shadow-sm">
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
          <div className="bg-bg-muted rounded-md p-4 flex flex-col items-start justify-between shadow-sm">
            <div className="flex justify-between w-full">
              <span className="text-nowrap text-xs">Attendance</span>

              <div className="w-4 h-4">
                <CalendarCheck size={24} />
              </div>
            </div>
            <span className={`text-2xl font-bold ${Number(data.attendance.overall_attendance_rate) >= 75 ? "text-success" : "text-danger"}`}>
              {data.attendance.overall_attendance_rate}%
            </span>
            <span className="text-xs text-text-muted">
              Scheduled Sessions: {data.attendance.scheduled}
            </span>
          </div>

          {/* 3. Academic Pass Rate */}
          <div className="bg-bg-muted rounded-md p-4 flex flex-col items-start justify-between shadow-sm">
            <div className="flex justify-between w-full">
              <span className="text-nowrap text-xs">Exam Pass Rate</span>

              <div className="w-4 h-4-600 dark:bg-purple-900/30 dark:text-purple-400">
                <GraduationCap size={24} />
              </div>
            </div>
            <span className="text-2xl font-bold">{data.academics.overall_pass_rate}%</span>
            <span className="text-xs text-text-muted">
              Avg Score: {data.academics.avg_score}% ({data.academics.results_count} exams)
            </span>
          </div>

          {/* 4. Financial Collection */}
          <div className="bg-bg-muted rounded-md p-4 flex flex-col items-start justify-between shadow-sm">
            <div className="flex justify-between w-full">
              <span className="text-nowrap text-xs">Collected Fees</span>

              <div className="w-4 h-4">
                <DollarSign size={24} />
              </div>
            </div>
            <span className="text-2xl font-bold">${Number(data.finance.total_collected).toLocaleString()}</span>
            <span className="text-xs text-text-muted">
              Outstanding: ${Number(data.finance.total_outstanding).toLocaleString()}
            </span>
          </div>
        </div>


        {/* Monthly Fee Collections */}
        <div className="bg-bg-card rounded-lg p-4">
          <h3 className="font-bold mb-4">Monthly Fee Collections</h3>
          <div className="w-full h-65 bg-primary-light rounded-md p-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={financialData}
                margin={{ top: 10, right: 10, left: 10, bottom: 0 }}
                barCategoryGap="30%"
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border-color)"
                  strokeDasharray="3 3"
                />

                <XAxis
                  dataKey="category"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  dy={8}
                />

                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  tickFormatter={(v) => `$${v}`}
                />

                <Tooltip
                  cursor={{ fill: "var(--muted)", opacity: 0.25 }}
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--border-color)",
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
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 mt-6">
        {/* Data Quality Health Alert Card */}
        <div className="flex items-center justify-between bg-bg-main border-l-4 border-primary">
          <div className="flex items-center gap-4">
            <div className="w-10.5 h-10.5 rounded-full bg-primary-light text-primary flex items-center justify-center dark:bg-[var(--color-primary-muted)]/30">
              <ShieldCheck size={24} />
            </div>
            <div>
              <div className="font-bold text-base">Data Warehouse Integrity & Quality Health</div>
              <div className="text-text-muted text-sm">
                Total Staged Records: <strong>{data.data_quality.total_staged}</strong> | Successfully Loaded: <strong>{data.data_quality.total_loaded}</strong> | Unresolved Quality Errors: <strong>{data.data_quality.unresolved_errors}</strong>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <span className={`badge ${data.data_quality.unresolved_errors === 0 ? "badge-success" : "badge-warning"}`}>
              {data.data_quality.unresolved_errors === 0 ? "100% HEALTHY" : `${data.data_quality.unresolved_errors} ISSUES PENDING`}
            </span>
          </div>
        </div>

        {/* Monthly Fee Collections */}
        <div className="bg-bg-card rounded-lg p-4 col-span-2">
          <h3 className="font-bold mb-4">Monthly Fee Collections</h3>
          <div className="w-full h-65 bg-primary-light rounded-md p-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data.finance.monthly_fee_collections}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border-color)"
                  strokeDasharray="3 3"
                />

                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  dy={8}
                />

                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  tickFormatter={(v) => `Rs. ${v.toLocaleString()}`}
                />

                <Tooltip
                  cursor={{ stroke: "var(--border-color)", strokeDasharray: "3 3" }}
                  contentStyle={{
                    backgroundColor: "var(--color-bg-card)",
                    border: "1px solid var(--border-color)",
                    borderRadius: "10px",
                    boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                  }}
                  formatter={(value: number | string | undefined) => [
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
        </div>
      </div>
    </>
  );
};
