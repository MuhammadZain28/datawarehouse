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
import { api } from "../../api/client";
import { ExecutiveOverview } from "../../types";
import { useDashboardFilters } from "../../context/DashboardFilterContext";
import { PageFilterBar } from "../Filters";

const COLORS = ["var(--chart-primary)", "var(--chart-amber)", "var(--chart-secondary)", "var(--chart-secondary)", "var(--chart-sky)"];

export const ExecutiveOverviewView: React.FC = () => {
  const [data, setData] = useState<ExecutiveOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { filters } = useDashboardFilters();

  useEffect(() => {
    loadOverview(filters);
  }, [filters]);

  const loadOverview = async (activeFilters = filters) => {
    setLoading(true);
    try {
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
      <div className="p-5 bg-danger-bg text-danger rounded-sm">
        Failed to load overview: {error || "Unknown error"}
      </div>
    );
  }

  // Student status distribution for Pie Chart
  const studentStatusData = [
    { name: "Active", value: Number(data.students.active_students) },
    { name: "Inactive", value: Number(data.students.inactive_students) },
    { name: "Graduated", value: Number(data.students.graduated_students) },
    { name: "Withdrawn", value: Number(data.students.withdrawn_students) },
  ].filter((d) => d.value > 0);

  return (
    <div className="flex flex-col gap-6">
      <PageFilterBar
        title="Executive Overview Filters"
        description="Filter institutional KPIs and cross-sectional status distribution across the school."
        showDateRange={true}
      />
      {/* KPI Cards Grid */}
      <div className="kpi-grid">
        {/* 1. Student Population */}
        <div className="kpi-card">
          <div className="kpi-info">
            <span className="kpi-label">Active Students</span>
            <span className="kpi-val">{data.students.active_students}</span>
            <span className="text-sm text-text-muted">
              Total Records: {data.students.total_students}
            </span>
          </div>
          <div className="kpi-icon kpi-icon-primary">
            <Users size={24} />
          </div>
        </div>

        {/* 2. Attendance Rate */}
        <div className="kpi-card">
          <div className="kpi-info">
            <span className="kpi-label">Overall Attendance</span>
            <span className={`kpi-val ${Number(data.attendance.overall_attendance_rate) >= 75 ? "positive" : "negative"}`}>
              {data.attendance.overall_attendance_rate}%
            </span>
            <span className="text-sm text-text-muted">
              Scheduled Sessions: {data.attendance.scheduled}
            </span>
          </div>
          <div className="kpi-icon kpi-icon-success">
            <CalendarCheck size={24} />
          </div>
        </div>

        {/* 3. Academic Pass Rate */}
        <div className="kpi-card">
          <div className="kpi-info">
            <span className="kpi-label">Exam Pass Rate</span>
            <span className="kpi-val">{data.academics.overall_pass_rate}%</span>
            <span className="text-sm text-text-muted">
              Avg Score: {data.academics.avg_score}% ({data.academics.results_count} exams)
            </span>
          </div>
          <div className="kpi-icon kpi-icon-primary">
            <GraduationCap size={24} />
          </div>
        </div>

        {/* 4. Financial Collection */}
        <div className="kpi-card">
          <div className="kpi-info">
            <span className="kpi-label">Collected Fees</span>
            <span className="kpi-val">${Number(data.finance.total_collected).toLocaleString()}</span>
            <span className="text-sm text-text-muted">
              Overdue: ${Number(data.finance.total_outstanding).toLocaleString()}
            </span>
          </div>
          <div className="kpi-icon kpi-icon-warning">
            <DollarSign size={24} />
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(420px,1fr))] gap-6">
        {/* Monthly Fee Collections */}
        <div className="card">
          <h3 className="font-bold mb-4">Monthly Fee Collections</h3>
          <div className="w-full h-65">
            <ResponsiveContainer>
              <BarChart data={data.finance.monthly_fee_collections} margin={{ top: 10, right: 20, left: 20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--chart-grid)" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "var(--chart-axis)", fontSize: 12 }} tickFormatter={(v) => `$${v}`} />
                <Tooltip
                  cursor={{ fill: "var(--chart-hover)", opacity: 0.25 }}
                  contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }}
                  formatter={(value: any) => [`Rs. ${Number(value).toLocaleString()}`, "Amount"]}
                />
                <Bar dataKey="amount_collected" fill="var(--chart-primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Student Status Distribution */}
        <div className="card">
          <h3 className="font-bold mb-4">Student Status Distribution</h3>
          <div className="w-full h-65">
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
                  <Tooltip contentStyle={{ backgroundColor: "var(--chart-tooltip-bg)", border: "1px solid var(--chart-tooltip-border)", borderRadius: "10px", color: "var(--chart-tooltip-text)" }} />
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

      {/* Data Quality Health Alert Card */}
      <div className="card card-accent flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-10.5 h-10.5 rounded-full bg-primary-light text-primary flex items-center justify-center">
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
  );
};










