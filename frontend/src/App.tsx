import { useState, useEffect, useCallback, useRef, type ReactNode } from "react";
import { Routes, Route, Outlet, Navigate, useOutletContext } from "react-router-dom";

import { api } from "./api/client";
import { useTheme } from "./context/ThemeContext";

import { LoginPage } from "./components/Login";
import Header from "./components/layout/Header";
import Sidebar from "./components/layout/Sidebar";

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
import { DashboardFilterProvider, useDashboardFilters } from "./context/DashboardFilterContext";
import type { Administrator } from "./types";

type Admin = Administrator;

function DashboardFilterDefaults() {
  const { initializeDefaults, setAvailableFilterOptions } = useDashboardFilters();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    api.getStudentsAnalytics({})
      .then((students) => {
        const years = Array.from(new Set(students.map((row: any) => row.academic_year).filter(Boolean)));
        const latestYear = [...years].sort((a, b) => {
          const yearA = Number(String(a).match(/\d{4}/)?.[0] || 0);
          const yearB = Number(String(b).match(/\d{4}/)?.[0] || 0);
          return yearB - yearA || String(b).localeCompare(String(a), undefined, { numeric: true });
        })[0];
        const latestYearRows = students.filter((row: any) => row.academic_year === latestYear);
        const firstClass = Array.from(new Set(latestYearRows
          .map((row: any) => row.class_name)
          .filter(Boolean)))
          .sort((a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))[0];
        const defaultDepartment = Array.from(new Set(latestYearRows
          .filter((row: any) => row.class_name === firstClass)
          .map((row: any) => row.department_name)
          .filter(Boolean)))
          .sort((a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))[0];
        const depts = Array.from(new Set(students.map((row: any) => row.department_name).filter(Boolean)));

        setAvailableFilterOptions(years, depts, firstClass || "");
        initializeDefaults({
          academic_year: latestYear,
          department: defaultDepartment,
        });
      })
      .catch((err) => console.error("Could not load default dashboard filter options", err));
  }, [initializeDefaults, setAvailableFilterOptions]);

  return null;
}

/** Restores the session on startup and exposes login/logout handlers. */
function useSession() {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const checkSession = useCallback(async () => {
    try {
      if (api.getToken()) {
        setAdmin(await api.getMe());
      } else {
        setAdmin(null);
      }
    } catch {
      setAdmin(null);
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setAdmin(null); // always clear local state, even if the request fails
    }
  }, []);

  return { admin, checkingAuth, checkSession, handleLogout };
}

function Layout() {
  const { resolvedTheme, toggleTheme } = useTheme();
  const { admin, checkingAuth, checkSession, handleLogout } = useSession();

  if (checkingAuth) {
    return (
      <div className="flex h-screen items-center justify-center bg-bg-main text-text-muted dark:bg-bg-main dark:text-text-muted">
        Loading School DWBI System...
      </div>
    );
  }

  // Not signed in: show only the login modal, never mount the pages
  if (!admin) {
    return (
      <div className="min-h-screen bg-bg-main">
        {/* Adjust the prop name to match your LoginModal */}
        <LoginPage onLoginSuccess={checkSession} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg-main">
      <DashboardFilterDefaults />
      <Header admin={admin} onLogout={handleLogout} />
      <Sidebar
        admin={admin}
        onLogout={handleLogout}
        resolvedTheme={resolvedTheme}
        toggleTheme={toggleTheme}
      />
      <main className="w-[calc(100vw - 68px)] ml-17 px-3 py-5">
        <Outlet context={admin} />
      </main>
    </div>
  );
}

function DataAdminRoute({ children }: { children: ReactNode }) {
  const admin = useOutletContext<Admin>();
  return admin.role === "data_admin" ? <>{children}</> : <Navigate to="/" replace />;
}

function App() {
  return (
    <DashboardFilterProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<OverviewPage />} />
          <Route path="etl" element={<ETLPage />} />
          <Route path="students" element={<StudentsPage />} />
          <Route path="attendance" element={<AttendancePage />} />
          <Route path="academics" element={<AcademicsPage />} />
          <Route path="finance" element={<FinancePage />} />
          <Route path="data-quality" element={<DataAdminRoute><DataQualityPage /></DataAdminRoute>} />
          <Route path="reports" element={<ReportsView />} />
          <Route path="ask-data" element={<AskTheDataView />} />
          <Route path="alerts" element={<AlertsView />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </DashboardFilterProvider>
  );
}

export default App;