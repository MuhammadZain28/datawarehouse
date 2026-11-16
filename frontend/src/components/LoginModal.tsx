// components/LoginPage.tsx
import { useState, type FormEvent } from "react";
import {
  School,
  User,
  Lock,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Sun,
  Moon,
  BarChart3,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import { api } from "../api/client";
import { useTheme } from "../context/ThemeContext";

interface LoginPageProps {
  onLoginSuccess: () => void | Promise<void>;
}

const FEATURES = [
  { icon: BarChart3, text: "Executive dashboards across attendance, exams and fees" },
  { icon: Sparkles, text: "Ask the Data: questions in plain English, read-only SQL" },
  { icon: ShieldCheck, text: "Audited ETL with data-quality checks" },
];

const inputWrap =
  "flex items-center gap-2.5 rounded-xl border border-[var(--color-border-input)] bg-[var(--color-bg-card)] px-3.5 transition-colors focus-within:border-[var(--color-border-focus)] focus-within:ring-2 focus-within:ring-[var(--color-border-focus)]/20 dark:border-[var(--color-border-input)] dark:bg-[var(--color-bg-card)]/60";
const inputBase =
  "h-11 w-full bg-transparent text-sm text-[var(--color-text-main)] placeholder:text-[var(--color-text-muted)] focus:outline-none dark:text-[var(--color-text-main)] dark:placeholder:text-[var(--color-text-muted)]";

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      await api.login(username.trim(), password);
      await onLoginSuccess();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Invalid username or password."
      );
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-bg-main lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel (large screens) */}
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-[var(--color-primary)] via-[var(--color-primary)] to-[var(--color-primary-hover)] p-12 text-[var(--color-text-inverse)] lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-black/5 blur-3xl"
        />

        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/20 backdrop-blur">
            <School size={22} />
          </div>
          <div>
            <div className="text-lg font-semibold leading-tight">School DWBI</div>
            <div className="text-xs text-white/80">Data Warehouse & Analytics</div>
          </div>
        </div>

        <div className="relative max-w-md">
          <h1 className="text-4xl font-semibold leading-tight">
            One view of your whole school.
          </h1>
          <p className="mt-3 text-white/85">
            Import, clean and analyse school data in a single desktop workspace.
          </p>
          <ul className="mt-8 space-y-4">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-sm text-white/90">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15">
                  <Icon size={16} />
                </span>
                <span className="pt-1">{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/70">
          Â© {new Date().getFullYear()} School DWBI
        </p>
      </section>

      {/* Form panel */}
      <section className="relative flex items-center justify-center px-6 py-12">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
          title={`Switch to ${isDark ? "light" : "dark"} mode`}
          className="absolute right-5 top-5 flex h-10 w-10 items-center justify-center rounded-xl text-[var(--color-text-muted)] transition-colors hover:bg-bg-main hover:text-[var(--color-text-main)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] dark:text-[var(--color-text-muted)] dark:hover:bg-bg-main dark:hover:text-white"
        >
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>

        <div className="w-full max-w-sm">
          {/* Compact logo on small screens */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--color-primary)] shadow-sm">
              <School size={22} color="#fff" />
            </div>
            <div>
              <div className="font-semibold leading-tight text-[var(--color-text-main)] dark:text-white">
                School DWBI
              </div>
              <div className="text-xs text-[var(--color-text-muted)] dark:text-[var(--color-text-muted)]">
                Data Warehouse & Analytics
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-2xl font-semibold text-[var(--color-text-main)] dark:text-white">
              Welcome back
            </h2>
            <p className="mt-1 text-sm text-[var(--color-text-muted)] dark:text-[var(--color-text-muted)]">
              Sign in with the administrator account to continue.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3.5 py-3 text-sm text-[var(--color-danger)] dark:border-[var(--color-danger-border)] dark:bg-[var(--color-danger-bg)]/10 dark:text-[var(--color-danger)]"
                >
                  <AlertCircle size={16} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="username"
                  className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)] text-[var(--color-text-secondary)]"
                >
                  Username
                </label>
                <div className={inputWrap}>
                  <User size={16} className="shrink-0 text-[var(--color-text-muted)]" />
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    autoFocus
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin"
                    className={inputBase}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-xs font-medium text-[var(--color-text-secondary)] text-[var(--color-text-secondary)]"
                >
                  Password
                </label>
                <div className={inputWrap}>
                  <Lock size={16} className="shrink-0 text-[var(--color-text-muted)]" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                    className={inputBase}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="shrink-0 rounded-md p-1 text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text-main)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] dark:hover:text-[var(--color-text-main)]"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !username.trim() || !password}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-bg-card text-sm font-medium text-white shadow-sm transition-colors hover:bg-bg-main focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-border-focus)] focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[var(--color-bg-card)] dark:text-[var(--color-text-main)] dark:hover:bg-[var(--color-bg-muted)] dark:focus-visible:ring-offset-[var(--color-bg-main)]"
              >
                {loading ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Signing in...
                  </>
                ) : (
                  "Sign in"
                )}
              </button>
            </form>
          </div>

          <p className="mt-6 text-center text-xs text-[var(--color-text-muted)] dark:text-[var(--color-text-muted)]">
            Single administrator access Â· All activity is audited
          </p>
        </div>
      </section>
    </div>
  );
}





