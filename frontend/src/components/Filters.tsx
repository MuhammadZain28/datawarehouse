import React from "react";
import { Filter as FilterIcon, X } from "lucide-react";
import { DashboardFilterField, DashboardFilters } from "../types";
import { useDashboardFilters } from "../context/DashboardFilterContext";

const FILTER_FIELDS: Record<keyof DashboardFilters, DashboardFilterField> = {
  academic_year: { label: "Academic Year", placeholder: "e.g. 2025-2026" },
  department: { label: "Department", placeholder: "All Departments" },
  class_name: { label: "Class", placeholder: "e.g. Grade 10 - A" },
  term: { label: "Term", placeholder: "e.g. Term 1" },
  subject: { label: "Subject", placeholder: "All Subjects" },
  status: { label: "Status", placeholder: "e.g. active" },
  payment_method: { label: "Payment Method", placeholder: "e.g. cash" },
  date_from: { label: "From Date", type: "date" },
  date_to: { label: "To Date", type: "date" },
};

const FILTER_ALL_LABELS: Record<keyof DashboardFilters, string> = {
  academic_year: "All academic years",
  department: "All departments",
  class_name: "All classes",
  term: "All terms",
  subject: "All subjects",
  status: "All statuses",
  payment_method: "All payment methods",
  date_from: "Any start date",
  date_to: "Any end date",
};

type PageFilterBarProps = {
  title?: string;
  description?: string;
  availableYears?: string[];
  availableDepts?: string[];
  fields?: (keyof DashboardFilters)[];
  options?: Partial<Record<keyof DashboardFilters, string[]>>;
  className?: string;
};

export const PageFilterBar: React.FC<PageFilterBarProps> = ({
  title = "Page filters",
  description,
  availableYears = [],
  availableDepts = [],
  fields = ["academic_year", "department"],
  options = {},
  className = "",
}) => {
  const {
    filters,
    availableYears: sharedYears,
    availableDepts: sharedDepts,
    initializeDefaults,
    setFilter,
    clearFilters,
  } = useDashboardFilters();
  const years = sharedYears.length > 0 ? sharedYears : availableYears;
  const depts = sharedDepts.length > 0 ? sharedDepts : availableDepts;

  const sortYears = (years: string[]) =>
    [...new Set(years)].sort((a, b) => {
      const yearA = Number(a.match(/\d{4}/)?.[0] || 0);
      const yearB = Number(b.match(/\d{4}/)?.[0] || 0);
      return yearB - yearA || b.localeCompare(a, undefined, { numeric: true });
    });
  const sortLabels = (labels: string[]) =>
    [...new Set(labels)].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
  const fieldOptions: Partial<Record<keyof DashboardFilters, string[]>> = {
    ...options,
    academic_year: years,
    department: depts,
  };

  React.useEffect(() => {
    const defaults: Partial<DashboardFilters> = {};
    const latestYear = sortYears(years)[0];
    if (latestYear) defaults.academic_year = latestYear;
    initializeDefaults(defaults);
  }, [years, initializeDefaults]);

  const hasActiveFilters = fields.some((field) => Boolean(filters[field]));

  return (
    <section className={`rounded-xl border border-border-color bg-bg-card p-4 shadow-sm ${className}`}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FilterIcon size={16} className="text-primary" />
            <h2 className="text-sm font-bold">{title}</h2>
            {hasActiveFilters && (
              <span className="badge badge-primary">
                {fields.filter((field) => Boolean(filters[field])).length} active
              </span>
            )}
          </div>
          {description && <p className="mt-1 text-xs text-text-muted">{description}</p>}
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 text-xs font-semibold text-danger hover:underline"
          >
            <X size={13} /> Reset to defaults
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {fields.map((field) => {
          const fieldLabel = FILTER_FIELDS[field].label;
          const choices = fieldOptions[field] || [];
          const isDate = FILTER_FIELDS[field].type === "date";
          const canSelect = !isDate && (choices.length > 0 || field === "academic_year" || field === "department");
          const sortedChoices = field === "academic_year" ? sortYears(choices) : sortLabels(choices);

          return (
            <div className="flex min-w-0 flex-col gap-1" key={field}>
              <label htmlFor={`page-filter-${field}`} className="text-[11px] font-semibold text-text-muted">
                {fieldLabel}
              </label>
              {canSelect ? (
                <select
                  id={`page-filter-${field}`}
                  value={filters[field] || ""}
                  onChange={(event) => setFilter(field, event.target.value)}
                  className="h-10 w-full rounded-lg border border-border-input bg-bg-card px-3 text-xs text-text-main focus:border-border-focus focus:outline-none focus:ring-2 focus:ring-border-focus"
                >
                  <option value="">{FILTER_ALL_LABELS[field]}</option>
                  {sortedChoices.map((choice) => (
                    <option key={choice} value={choice}>{choice}</option>
                  ))}
                </select>
              ) : (
                <input
                  id={`page-filter-${field}`}
                  type={FILTER_FIELDS[field].type || "text"}
                  value={filters[field] || ""}
                  placeholder={FILTER_FIELDS[field].placeholder}
                  min={field === "date_to" ? filters.date_from : undefined}
                  max={field === "date_from" ? filters.date_to : undefined}
                  onChange={(event) => setFilter(field, event.target.value)}
                  className="h-10 w-full rounded-lg border border-border-input bg-bg-card px-3 text-xs text-text-main focus:border-border-focus focus:outline-none focus:ring-2 focus:ring-border-focus"
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

export const SectionFilterBar: React.FC<{
  title?: string;
  scopeLabel?: "CHART FILTER" | "TABLE FILTER";
  children: React.ReactNode;
  onReset?: () => void;
  className?: string;
}> = ({ title = "Filters", scopeLabel = "TABLE FILTER", children, onReset, className = "" }) => {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 p-3 bg-bg-muted/50 rounded-lg border border-border-color/60 mb-4 ${className}`}>
      <div className="flex items-center gap-2">
        <FilterIcon size={14} className="text-primary" />
        <span className="text-xs font-semibold text-text-main">{title}</span>
        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
          scopeLabel === "CHART FILTER" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
        }`}>
          {scopeLabel}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 ml-auto">
        {children}
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="h-8 px-2.5 text-[11px] font-medium text-text-muted hover:text-text-main hover:bg-bg-card rounded border border-border-color transition-colors"
          >
            Reset
          </button>
        )}
      </div>
    </div>
  );
};

export const InlineSelect: React.FC<{
  label?: string;
  value: string;
  options: { label: string; value: string }[];
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ label, value, options, onChange, placeholder = "All", className = "" }) => {
  return (
    <div className={`flex items-center gap-1.5 text-xs ${className}`}>
      {label && <span className="font-medium text-text-muted whitespace-nowrap">{label}:</span>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 rounded-sm shadow-md bg-bg-card px-2 text-xs text-text-main focus:border-border-focus focus:outline-none font-medium"
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
};

export const InlineSearch: React.FC<{
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ value, onChange, placeholder = "Search records...", className = "" }) => {
  return (
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`h-8 w-44 sm:w-56 rounded-sm shadow-md bg-bg-card px-2.5 text-xs text-text-main focus:border-border-focus focus:outline-none ${className}`}
    />
  );
};

// Legacy filter component for backwards compatibility
export const FilterBar: React.FC<{
  filters?: Partial<DashboardFilters>;
  onApply?: () => void;
  onClear?: () => void;
  className?: string;
}> = () => <PageFilterBar />;

export const Filter: React.FC<{ filterKey: keyof DashboardFilters; className?: string; compact?: boolean }> = ({
  filterKey,
  className = "",
}) => {
  const { draftFilters, setDraftFilter, applyFilters } = useDashboardFilters();
  const field = FILTER_FIELDS[filterKey];

  if (!field) return null;
  const value = draftFilters[filterKey] || "";

  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label className="text-xs font-medium text-text-secondary">{field.label}</label>
      <input
        type={field.type || "text"}
        value={value}
        placeholder={field.placeholder}
        onChange={(e) => {
          setDraftFilter(filterKey, e.target.value);
          setTimeout(() => applyFilters(), 0);
        }}
        className="h-9 rounded-sm shadow-md bg-bg-card px-2 text-xs text-text-main focus:border-border-focus focus:outline-none"
      />
    </div>
  );
};
