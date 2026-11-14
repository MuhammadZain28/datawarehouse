import React, { useState, useEffect } from "react";
import {
  LayoutDashboard,
  UploadCloud,
  Users,
  CalendarCheck,
  GraduationCap,
  CircleDollarSign,
  ShieldCheck,
  FileText,
  Bell,
  Sparkles,
  LogOut,
  School,
  Sun,
  Moon,
} from "lucide-react";
import { api } from "./api/client";
import { LoginModal } from "./components/LoginModal";
import { useTheme } from "./context/ThemeContext";
import { OverviewPage } from "./pages/OverviewPage";
import { ETLPage } from "./pages/ETLPage";
import { StudentsPage } from "./pages/StudentsPage";
import { AttendancePage } from "./pages/AttendancePage";
import { AcademicsPage } from "./pages/AcademicsPage";
import { FinancePage } from "./pages/FinancePage";
import { DataQualityPage } from "./pages/DataQualityPage";
import { ReportsView } from "./components/views/ReportsView";
import { AlertsView } from "./components/views/AlertsView";
import { AskTheDataView } from "./components/views/AskTheDataView";

export const App: React.FC = () => {
  const [admin, setAdmin] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<
    | "overview" | "etl" | "students" | "attendance" | "academics" | "finance" | "data_quality"
    | "reports" | "ask_data" | "alerts"
  >("overview");
  const [checkingAuth, setCheckingAuth] = useState(true);
  const { resolvedTheme, toggleTheme } = useTheme();

  useEffect(() => {
    checkSession();
  }, []);

  const checkSession = async () => {
    try {
      if (api.getToken()) {
        const profile = await api.getMe();
        setAdmin(profile);
      }
    } catch {
      setAdmin(null);
    } finally {
      setCheckingAuth(false);
    }
  };

  const handleLogout = async () => {
    await api.logout();
    setAdmin(null);
  };

  if (checkingAuth) {
    return (
      <div className="flex h-screen items-center justify-center">
        Loading School DWBI System...
      </div>
    );
  }

  return (
    <div className="app-container">
      {!admin && <LoginModal onSuccess={setAdmin} />}

      {/* Sidebar Navigation */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="logo-badge">
            <School size={20} color="#fff" />
          </div>
          <div>
            <div className="system-title">School DWBI</div>
            <div className="system-sub">Data Warehouse & Analytics</div>
          </div>
        </div>

        <ul className="nav-list">
          <li
            className={`nav-item ${activeTab === "overview" ? "active" : ""}`}
            onClick={() => setActiveTab("overview")}
          >
            <LayoutDashboard size={18} />
            <span>Executive Overview</span>
          </li>
          <li
            className={`nav-item ${activeTab === "etl" ? "active" : ""}`}
            onClick={() => setActiveTab("etl")}
          >
            <UploadCloud size={18} />
            <span>ETL Import & Cleaning</span>
          </li>
          <li
            className={`nav-item ${activeTab === "students" ? "active" : ""}`}
            onClick={() => setActiveTab("students")}
          >
            <Users size={18} />
            <span>Student Population</span>
          </li>
          <li
            className={`nav-item ${activeTab === "attendance" ? "active" : ""}`}
            onClick={() => setActiveTab("attendance")}
          >
            <CalendarCheck size={18} />
            <span>Attendance & At-Risk</span>
          </li>
          <li
            className={`nav-item ${activeTab === "academics" ? "active" : ""}`}
            onClick={() => setActiveTab("academics")}
          >
            <GraduationCap size={18} />
            <span>Exam Performance</span>
          </li>
          <li
            className={`nav-item ${activeTab === "finance" ? "active" : ""}`}
            onClick={() => setActiveTab("finance")}
          >
            <CircleDollarSign size={18} />
            <span>Fee Collections</span>
          </li>
          <li
            className={`nav-item ${activeTab === "data_quality" ? "active" : ""}`}
            onClick={() => setActiveTab("data_quality")}
          >
            <ShieldCheck size={18} />
            <span>Data Quality & Audit</span>
          </li>
          <li
            className={`nav-item ${activeTab === "reports" ? "active" : ""}`}
            onClick={() => setActiveTab("reports")}
          >
            <FileText size={18} />
            <span>Reports & Exports</span>
          </li>
          <li
            className={`nav-item ${activeTab === "ask_data" ? "active" : ""}`}
            onClick={() => setActiveTab("ask_data")}
          >
            <Sparkles size={18} />
            <span>Ask the Data</span>
          </li>
          <li
            className={`nav-item ${activeTab === "alerts" ? "active" : ""}`}
            onClick={() => setActiveTab("alerts")}
          >
            <Bell size={18} />
            <span>Alerts</span>
          </li>
        </ul>

        {admin && (
          <div className="sidebar-footer">
            <div className="user-info">
              <span className="user-name">{admin.username}</span>
              <span className="user-role">Administrator</span>
            </div>
            <button
              onClick={handleLogout}
              className="text-slate-400 hover:text-white cursor-pointer p-1 transition-colors"
              title="Sign Out"
            >
              <LogOut size={18} />
            </button>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <main className="main-wrapper">
        <header className="top-bar bg-white dark:bg-bg-card">
          <h1 className="page-heading">
            {activeTab === "overview" && "Executive Management Overview"}
            {activeTab === "etl" && "Data Ingestion & ETL Cleaning Pipeline"}
            {activeTab === "students" && "Student Demographics & Population"}
            {activeTab === "attendance" && "Attendance Analytics & Threshold Alerts"}
            {activeTab === "academics" && "Academic Performance & Examination Pass Rates"}
            {activeTab === "finance" && "Financial Analytics & Fee Collections"}
            {activeTab === "data_quality" && "Data Quality Monitoring & Reconciliation"}
            {activeTab === "reports" && "Reports & Exports"}
            {activeTab === "ask_data" && "Ask the Data"}
            {activeTab === "alerts" && "Alerts & Exception Monitoring"}
          </h1>
          <div className="flex items-center gap-2.5">
            <span className="badge badge-success">Backend Connected</span>
            <button
              onClick={toggleTheme}
              className="btn btn-secondary p-1.5 hover:bg-slate-200 dark:hover:bg-bg-muted"
              title={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
              aria-label={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
            >
              {resolvedTheme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
              <span className="sr-only">{resolvedTheme === "dark" ? "Light mode" : "Dark mode"}</span>
            </button>
            <span className="text-xs text-text-muted hidden sm:inline">
              {resolvedTheme === "dark" ? "Dark" : "Light"}
            </span>
          </div>
        </header>

        <div className="page-content">
          {activeTab === "overview" && <OverviewPage />}
          {activeTab === "etl" && <ETLPage />}
          {activeTab === "students" && <StudentsPage />}
          {activeTab === "attendance" && <AttendancePage />}
          {activeTab === "academics" && <AcademicsPage />}
          {activeTab === "finance" && <FinancePage />}
          {activeTab === "data_quality" && <DataQualityPage />}
          {activeTab === "reports" && <ReportsView />}
          {activeTab === "ask_data" && <AskTheDataView />}
          {activeTab === "alerts" && <AlertsView />}
        </div>
      </main>
    </div>
  );
};

export default App;
