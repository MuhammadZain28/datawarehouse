import { useState, useEffect, useCallback } from "react";
import { Routes, Route, Outlet, Navigate } from "react-router-dom";

import { api } from "./api/client";
import { useTheme } from "./context/ThemeContext";

import { LoginPage } from "./components/LoginModal";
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
import { DashboardFilterProvider } from "./context/DashboardFilterContext";

interface Admin {
  username: string;
  [key: string]: unknown;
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
      <Header admin={admin} onLogout={handleLogout} />
      <div className="flex h-[calc(100vh-64px)] overflow-hidden">
      <Sidebar
        admin={admin}
        onLogout={handleLogout}
        resolvedTheme={resolvedTheme}
        toggleTheme={toggleTheme}
      />
      <main className="flex-1 overflow-x-hidden p-6">
        <Outlet />
      </main>
      </div>
    </div>
  );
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
          <Route path="data-quality" element={<DataQualityPage />} />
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