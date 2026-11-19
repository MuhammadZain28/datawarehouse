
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
  ArrowRight,
} from "lucide-react";
import { api } from "../api/client";
import { useTheme } from "../context/ThemeContext";

interface LoginPageProps {
  onLoginSuccess: () => void | Promise<void>;
}

const FEATURES = [
  {
    icon: BarChart3,
    title: "Unified analytics",
    description: "Attendance, examinations and financial performance.",
  },
  {
    icon: Sparkles,
    title: "Ask the Data",
    description: "Explore school insights using natural language.",
  },
  {
    icon: ShieldCheck,
    title: "Reliable data",
    description: "Audited ETL pipelines and data-quality checks.",
  },
];

const inputClass =
  "h-12 w-full rounded-lg border border-border-input bg-bg-inset pl-11 pr-4 text-sm text-text-main placeholder:text-text-muted outline-none transition-all duration-200 focus:border-border-focus focus:bg-bg-card focus:ring-4 focus:ring-border-focus/10";

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const { resolvedTheme, toggleTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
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
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-bg-main">
      {/* Theme toggle */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
        title={`Switch to ${isDark ? "light" : "dark"} mode`}
        className="absolute right-5 top-5 z-20 flex h-10 w-10 items-center justify-center rounded-lg border border-border-color bg-bg-card text-text-muted shadow-sm transition-colors hover:bg-bg-muted hover:text-text-main"
      >
        {isDark ? <Sun size={18} /> : <Moon size={18} />}
      </button>

      <div className="grid min-h-screen lg:grid-cols-2">

        {/* =========================================
            LEFT BRAND PANEL
        ========================================= */}
        <section className="relative hidden overflow-hidden bg-[#171916] px-12 py-12 text-white lg:flex lg:flex-col lg:justify-between xl:px-20 xl:py-14">

          {/* Subtle decorative background */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.08]"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,.2) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.2) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
              maskImage:
                "linear-gradient(to bottom right, black, transparent 85%)",
            }}
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-40 top-1/4 h-[450px] w-[450px] rounded-full bg-primary/10 blur-[100px]"
          />

          {/* Brand */}
          <div className="relative flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white shadow-lg shadow-black/20">
              <School size={25} strokeWidth={1.8} />
            </div>

            <div>
              <h2 className="mb-0 text-lg font-bold tracking-tight text-white">
                School DWBI
              </h2>
              <p className="mb-0 text-xs tracking-wide text-white/50">
                DATA WAREHOUSE & BUSINESS INTELLIGENCE
              </p>
            </div>
          </div>

          {/* Main content */}
          <div className="relative my-16 max-w-xl">

            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/75">
              <span className="h-1.5 w-1.5 rounded-full bg-[#a3e635]" />
              Centralized School Intelligence
            </div>

            <h1 className="mb-5 text-4xl font-bold leading-[1.2] tracking-tight text-white xl:text-5xl">
              Understand your school.
              <span className="mt-1 block text-[#f07855]">
                Make better decisions.
              </span>
            </h1>

            <p className="mb-10 max-w-md text-sm leading-7 text-white/55">
              Turn distributed school records into meaningful insights.
              A unified workspace for better academic, financial and
              administrative decisions.
            </p>

            {/* Features */}
            <div className="space-y-5">
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <div key={title} className="flex items-center gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-[#f07855]">
                    <Icon size={19} strokeWidth={1.8} />
                  </div>

                  <div>
                    <h3 className="mb-0 text-sm font-semibold text-white">
                      {title}
                    </h3>
                    <p className="mb-0 mt-0.5 text-xs text-white/45">
                      {description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom information */}
          <div className="relative flex items-center justify-between border-t border-white/10 pt-6">
            <div>
              <p className="mb-0 text-xs text-white/40">
                © {new Date().getFullYear()} School DWBI
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs text-white/40">
              <ShieldCheck size={14} />
              Secure administrative workspace
            </div>
          </div>
        </section>

        {/* =========================================
            RIGHT LOGIN PANEL
        ========================================= */}
        <section className="relative flex min-h-screen items-center justify-center px-6 py-20 sm:px-10">

          <div className="w-full max-w-[420px]">

            {/* Mobile branding */}
            <div className="mb-12 flex items-center gap-3 lg:hidden">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-white">
                <School size={23} />
              </div>
              <div>
                <h2 className="mb-0 text-base font-bold text-text-main">
                  School DWBI
                </h2>
                <p className="mb-0 text-xs text-text-muted">
                  Data Warehouse & Analytics
                </p>
              </div>
            </div>

            {/* Form heading */}
            <div className="mb-9">
              <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-border-color bg-bg-card text-primary shadow-sm">
                <Lock size={21} />
              </div>

              <h2 className="mb-2 text-3xl font-bold tracking-tight text-text-main">
                Welcome back
              </h2>

              <p className="mb-0 text-sm leading-6 text-text-muted">
                Sign in to access your school's analytics and
                administrative workspace.
              </p>
            </div>

            {/* Login form */}
            <form onSubmit={handleSubmit} noValidate className="space-y-5">

              {/* Error message */}
              {error && (
                <div
                  role="alert"
                  aria-live="polite"
                  className="flex items-start gap-3 rounded-lg border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger"
                >
                  <AlertCircle size={18} className="mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Username */}
              <div>
                <label
                  htmlFor="username"
                  className="mb-2 block text-sm font-semibold text-text-main"
                >
                  Username
                </label>

                <div className="relative">
                  <User
                    size={17}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-muted"
                  />

                  <input
                    id="username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    autoFocus
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter your username"
                    className={inputClass}
                    disabled={loading}
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label
                    htmlFor="password"
                    className="mb-0 text-sm font-semibold text-text-main"
                  >
                    Password
                  </label>
                </div>

                <div className="relative">
                  <Lock
                    size={17}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-text-muted"
                  />

                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={`${inputClass} pr-12`}
                    disabled={loading}
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-text-muted transition-colors hover:bg-bg-muted hover:text-text-main focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus"
                  >
                    {showPassword ? (
                      <EyeOff size={17} />
                    ) : (
                      <Eye size={17} />
                    )}
                  </button>
                </div>
              </div>

              {/* Submit button */}
              <button
                type="submit"
                disabled={loading || !username.trim() || !password}
                className="group mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-primary-hover hover:shadow-md focus:outline-none focus-visible:ring-4 focus-visible:ring-border-focus/20 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
              >
                {loading ? (
                  <>
                    <Loader2 size={17} className="animate-spin" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign in to dashboard
                    <ArrowRight
                      size={17}
                      className="transition-transform group-hover:translate-x-1"
                    />
                  </>
                )}
              </button>
            </form>

            {/* Security information */}
            <div className="mt-8 border-t border-border-color pt-6">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bg-muted text-success">
                  <ShieldCheck size={18} />
                </div>

                <div>
                  <p className="mb-0 text-xs font-semibold text-text-main">
                    Protected administrator access
                  </p>
                  <p className="mb-0 mt-1 text-xs leading-5 text-text-muted">
                    Your session is protected and administrative
                    activity is recorded for auditing.
                  </p>
                </div>
              </div>
            </div>

            {/* Footer */}
            <p className="mb-0 mt-12 text-center text-xs text-text-muted">
              School DWBI · {new Date().getFullYear()}
            </p>

          </div>
        </section>
      </div>
    </main>
  );
}
