import React from "react";

type AnalyticsKpiProps = {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
  tone?: "primary" | "success" | "warning" | "danger" | "info";
  featured?: boolean;
  loading?: boolean;
};

export const AnalyticsKpi: React.FC<AnalyticsKpiProps> = ({
  label,
  value,
  detail,
  icon,
  tone = "primary",
  featured = false,
  loading = false,
}) => (
  <article className={`kpi-card analytics-kpi-card shadow-md min-w-0 ${featured ? "kpi-card-primary bg-linear-to-br from-primary/80 to-primary" : "bg-bg-muted"}`}>
    <div className="flex items-start justify-between gap-2">
      <span className={`text-xs font-medium ${featured ? "text-text-inverse" : "text-text-main"}`}>{label}</span>
      <span className={`${featured ? "text-text-inverse" : `kpi-icon kpi-icon-${tone}`} flex h-6 w-6 shrink-0 items-center justify-center`}>
        {icon}
      </span>
    </div>
    <strong className={`kpi-val mt-1 truncate ${featured ? "text-text-inverse" : "text-text-main"}`} title={loading ? "Loading" : value}>{loading ? "—" : value}</strong>
    <span className={`kpi-detail block truncate text-xs ${featured ? "text-text-inverse" : "text-text-muted"}`} title={loading ? "Updating for selected filters" : detail}>
      {loading ? "Updating for selected filters" : detail}
    </span>
  </article>
);
