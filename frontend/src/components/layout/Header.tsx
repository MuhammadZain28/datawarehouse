// components/layout/Header.tsx
import { useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import { Bell, ChevronDown, User, LogOut, School, StarsIcon } from "lucide-react";
import type { AdminRole } from "../../types";

interface HeaderProps {
  admin?: { username: string; email?: string; role: AdminRole } | null;
  onLogout?: () => void;
}

// Top-bar shortcuts to the main sections; edit freely
const NAV_LINKS = [
  { to: "/", label: "Overview", end: true },
  { to: "/attendance", label: "Attendance" },
  { to: "/academics", label: "Academics" },
  { to: "/finance", label: "Finance" },
  { to: "/data-quality", label: "Data Quality" },
  { to: "/reports", label: "Reports" },
];

const iconBtn =
  "w-10 h-10 rounded-full border border-border-color bg-bg-card flex items-center justify-center text-text-muted hover:text-text-main hover:border-border-focus transition-all shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus";

export default function Header({ admin, onLogout }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close the profile menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 w-full px-3 py-3.5 flex items-center justify-between bg-linear-to-b from-bg-main from-40% to-100% to-transparent">
      {/* Left: Brand & Navigation */}
      <div className="flex items-center space-x-8 min-w-0">
        <NavLink to="/" className="flex items-center space-x-2.5 bg-bg-card shrink-0 rounded-full p-1 shadow-md">
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-text-inverse shadow-sm">
            <School className="w-4 h-4" />
          </div>
          <span className="font-semibold text-md text-text-main tracking-tight mr-3">
            Data Warehouse BI
          </span>
        </NavLink>

        <nav className="hidden lg:flex items-center space-x-1 bg-bg-card rounded-full p-1 shadow-md" aria-label="Sections">
          {NAV_LINKS
            .filter(({ to }) => to !== "/data-quality" || admin?.role === "data_admin")
            .map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `px-4 py-2 text-sm font-medium rounded-full text-text-inverse transition-all ${
                  isActive
                    ? "bg-bg-inverse text-2xl text-text-inverse shadow-md"
                    : "text-text-main hover:bg-bg-muted"
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Right: Actions & User */}
      <div className="flex items-center space-x-3">
        <NavLink to="/alerts" aria-label="Alerts" title="Alerts" className={iconBtn}>
          <Bell className="w-4 h-4" />
        </NavLink>

        <NavLink to="/ask-data" aria-label="Information" title="Information" className="bg-bg-card py-1 pl-1 pr-3 shadow-md rounded-full flex gap-2 items-center font-bold">
          <div className="bg-primary rounded-full w-8 h-8 text-text-inverse flex items-center justify-center">
            <StarsIcon className="w-4 h-4" />
          </div>
          Ask The Data
        </NavLink>

        {/* User pill + menu */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="flex items-center space-x-3 pl-2 py-1 pr-3 rounded-full shadow-md bg-bg-card hover:border-border-focus transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
          >
            <div className="w-8 h-8 rounded-full bg-bg-muted flex items-center justify-center text-text-muted">
              <User className="w-4 h-4" />
            </div>
            <div className="hidden sm:flex flex-col text-left">
              <span className="text-xs font-semibold text-text-main leading-tight">
                {admin?.username ?? "Guest"}
              </span>
              <span className="text-[10px] text-text-muted leading-tight">
                {admin?.email ?? "Administrator"}
              </span>
            </div>
            <ChevronDown
              className={`w-3.5 h-3.5 text-text-muted ml-1 transition-transform ${
                menuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-48 rounded-xl border border-border-color bg-bg-card p-1.5 shadow-lg"
            >
              <div className="px-3 py-2 border-b border-border-color mb-1">
                <p className="text-xs font-semibold text-text-main truncate">
                  {admin?.username ?? "Guest"}
                </p>
                <p className="text-[10px] text-text-muted">{admin?.role === "data_admin" ? "Data Admin" : "School Admin"}</p>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onLogout?.();
                }}
                disabled={!onLogout}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-full text-sm text-text-main hover:bg-bg-muted transition-colors disabled:opacity-50"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}


