// components/Sidebar.tsx
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  UploadCloud,
  Users,
  CalendarCheck,
  GraduationCap,
  CircleDollarSign,
  ShieldCheck,
  FileText,
  Sparkles,
  Bell,
  LogOut,
  Sun,
  Moon,
  type LucideIcon,
} from "lucide-react";

type NavEntry = { to: string; label: string; icon: LucideIcon };

const NAV_ITEMS: NavEntry[] = [
  { to: "/", label: "Executive Overview", icon: LayoutDashboard },
  { to: "/etl", label: "ETL Import & Cleaning", icon: UploadCloud },
  { to: "/students", label: "Student Population", icon: Users },
  { to: "/attendance", label: "Attendance & At-Risk", icon: CalendarCheck },
  { to: "/academics", label: "Exam Performance", icon: GraduationCap },
  { to: "/finance", label: "Fee Collections", icon: CircleDollarSign },
  { to: "/data-quality", label: "Data Quality & Audit", icon: ShieldCheck },
  { to: "/reports", label: "Reports & Exports", icon: FileText },
  { to: "/ask-data", label: "Ask the Data", icon: Sparkles },
  { to: "/alerts", label: "Alerts", icon: Bell },
];

interface SidebarProps {
  admin?: { username: string } | null;
  onLogout: () => void;
  resolvedTheme: "light" | "dark";
  toggleTheme: () => void;
}

/** Tooltip shown to the right of an icon on hover/focus */
function Tip({ children }: { children: React.ReactNode }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-full bg-black px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 dark:bg-[var(--color-text-main)] dark:text-[var(--color-bg-main)]"
    >
      {children}
    </span>
  );
}

const baseBtn =
  "group relative flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)]";
const idleBtn =
  "text-[var(--color-text-muted)] hover:bg-[var(--color-bg-muted)] hover:text-[var(--color-text-main)] dark:text-[var(--color-text-muted)] dark:hover:bg-[var(--color-bg-muted)] dark:hover:text-[var(--color-text-main)]";
const activeBtn =
  "bg-[var(--color-dark-accent)] text-[var(--color-text-inverse)] shadow-md dark:bg-[var(--color-dark-accent)] dark:text-[var(--color-text-inverse)]";

export default function Sidebar({
  admin,
  onLogout,
  resolvedTheme,
  toggleTheme,
}: SidebarProps) {
  const isDark = resolvedTheme === "dark";

  return (
    <aside
      aria-label="Primary"
      className="sticky top-0 flex w-17 shrink-0 flex-col items-center justify-between gap-2"
    >
      {/* Top: logo + theme switch */}
      <div className="flex flex-col items-center gap-4">
        <div className="flex flex-col items-center gap-1 bg-[var(--color-bg-card)] dark:bg-[var(--color-bg-sidebar)] rounded-full p-1">
          <button
            type="button"
            onClick={() => isDark && toggleTheme()}
            aria-label="Light mode"
            aria-pressed={!isDark}
            className={`${baseBtn} h-8 w-8 ${!isDark ? "text-[var(--color-primary)]" : idleBtn}`}
          >
            <Sun size={16} />
            <Tip>Light mode</Tip>
          </button>
          <button
            type="button"
            onClick={() => !isDark && toggleTheme()}
            aria-label="Dark mode"
            aria-pressed={isDark}
            className={`${baseBtn} h-8 w-8 ${isDark ? "text-[var(--color-primary)]" : idleBtn}`}
          >
            <Moon size={16} />
            <Tip>Dark mode</Tip>
          </button>
        </div>
      </div>

      {/* Middle: navigation */}
      <nav className="flex flex-col items-center gap-2 py-2 bg-[var(--color-bg-card)] dark:bg-[var(--color-bg-sidebar)] rounded-full p-1">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            aria-label={label}
            className={({ isActive }) =>
              `${baseBtn} ${isActive ? activeBtn : idleBtn}`
            }
          >
            <Icon size={18} />
            <Tip>{label}</Tip>
          </NavLink>
        ))}
      </nav>

      {/* Bottom: user + sign out */}
      {admin && (
        <div className="flex flex-col items-center gap-2 bg-bg-sidebar rounded-full p-1">
          <div
            className="group relative flex h-9 w-9 items-center justify-center rounded-full bg-[var(--color-bg-muted)] text-sm font-semibold uppercase text-[var(--color-text-main)] dark:bg-[var(--color-bg-muted)] dark:text-[var(--color-text-muted)]"
            aria-label={`${admin.username}, Administrator`}
          >
            {admin.username.charAt(0)}
            <Tip>
              {admin.username} Â· Administrator
            </Tip>
          </div>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign out"
            className={`${baseBtn} ${idleBtn}`}
          >
            <LogOut size={18} />
            <Tip>Sign out</Tip>
          </button>
        </div>
      )}
    </aside>
  );
}









