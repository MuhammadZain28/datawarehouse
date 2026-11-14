import React, { useState, useEffect } from "react";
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
  Cell,
  CartesianGrid,
} from "recharts";
import { api } from "../api/client";
import { ExecutiveOverview } from "../types";

const COLORS = ["#2563eb", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

export const OverviewPage: React.FC = () => {
  const [data, setData] = useState<ExecutiveOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadOverview();
  }, []);

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await api.getOverview();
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

  return (
    <>
    <h1 className="text-2xl font-bold">Welcome to the Admin Dashboard</h1>
    <div className="grid grid-cols-3 items-start gap-7">
      {/* Charts Section */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(420px,1fr))] gap-6">
        {/* Financial Flow */}
        <div className="card">
          <h3 className="font-bold mb-4">Fee Invoiced vs Collected vs Outstanding</h3>
          <div className="w-full h-65">
            <ResponsiveContainer>
              <BarChart data={financialData} margin={{ top: 10, right: 20, left: 20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
                <XAxis dataKey="category" />
                <YAxis tickFormatter={(v) => `$${v}`} />
                <Tooltip formatter={(value: any) => [`$${Number(value).toLocaleString()}`, "Amount"]} />
                <Bar dataKey="amount" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Student Status Distribution */}
        <div className="card">
          <h3 className="font-bold mb-4">Student Status Distribution</h3>
          <div className="w-full h-[260px]">
            {studentStatusData.length > 0 ? (
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={studentStatusData}
                    cx="50%"
                    cy="50%"
                    outerRadius={85}
                    dataKey="value"
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {studentStatusData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-text-muted">
                No student records imported yet
              </div>
            )}
          </div>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="bg-bg-card rounded-lg p-4 grid grid-cols-2 gap-4">
        {/* 1. Student Population */}
        <div className="bg-linear-to-br from-primary/80 to-primary rounded-md p-4 flex items-start justify-between shadow-sm">
          <div className="flex flex-col">
            <span className="text-nowrap text-xs text-text-inverse">Active Students</span>
            <span className="text-2xl font-bold py-4 text-text-inverse">{data.students.active_students}</span>
            <span className="text-xs text-text-inverse">
              Total Records: {data.students.total_students}
            </span>
          </div>
          <div className="w-4 h-4 text-text-inverse">
            <Users size={24} />
          </div>
        </div>

        {/* 2. Attendance Rate */}
        <div className="bg-bg-muted rounded-md p-4 flex items-start justify-between shadow-sm">
          <div className="flex flex-col">
            <span className="text-nowrap text-xs">Overall Attendance</span>
            <span className={`text-2xl font-bold py-4 ${Number(data.attendance.overall_attendance_rate) >= 75 ? "text-success" : "text-danger"}`}>
              {data.attendance.overall_attendance_rate}%
            </span>
            <span className="text-xs text-text-muted">
              Scheduled Sessions: {data.attendance.scheduled}
            </span>
          </div>
          <div className="w-4 h-4">
            <CalendarCheck size={24} />
          </div>
        </div>

        {/* 3. Academic Pass Rate */}
        <div className="bg-bg-muted rounded-md p-4 flex items-start justify-between shadow-sm">
          <div className="flex flex-col">
            <span className="text-nowrap text-xs">Exam Pass Rate</span>
            <span className="text-2xl font-bold py-4">{data.academics.overall_pass_rate}%</span>
            <span className="text-xs text-text-muted">
              Avg Score: {data.academics.avg_score}% ({data.academics.results_count} exams)
            </span>
          </div>
          <div className="w-4 h-4-600 dark:bg-purple-900/30 dark:text-purple-400">
            <GraduationCap size={24} />
          </div>
        </div>

        {/* 4. Financial Collection */}
        <div className="bg-bg-muted rounded-md p-4 flex items-start justify-between shadow-sm">
          <div className="flex flex-col">
            <span className="text-nowrap text-xs">Collected Fees</span>
            <span className="text-2xl font-bold py-4">${Number(data.finance.total_collected).toLocaleString()}</span>
            <span className="text-xs text-text-muted">
              Outstanding: ${Number(data.finance.total_outstanding).toLocaleString()}
            </span>
          </div>
          <div className="w-4 h-4">
            <DollarSign size={24} />
          </div>
        </div>
      </div>

      {/* Data Quality Health Alert Card */}
      <div className="card flex items-center justify-between bg-bg-main border-l-4 border-primary">
        <div className="flex items-center gap-4">
          <div className="w-[42px] h-[42px] rounded-full bg-indigo-100 text-primary flex items-center justify-center dark:bg-indigo-900/30">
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
    </div>
    </>
  );
};