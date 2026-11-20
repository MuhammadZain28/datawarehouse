import React from "react";
import { Filter as FilterIcon, X, SlidersHorizontal } from "lucide-react";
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

type PageFilterBarProps = {
  title?: string;
  description?: string;
  availableYears?: string[];
  availableDepts?: string[];
  showDateRange?: boolean;
  className?: string;
};

export const PageFilterBar: React.FC<PageFilterBarProps> = ({
  title = "Page Filters",
  description = "These filters update all charts, KPI metrics, and tables across this page.",
  availableYears = [],
  availableDepts = [],
  showDateRange = false,
  className = "",
}) => {
  const { filters, setDraftFilter, applyFilters, clearFilters } = useDashboardFilters();

  const hasActiveFilters = Object.values(filters).some((v) => Boolean(v));

  return (
    <div className={`${className}`}>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="flex items-center gap-1 text-xs font-semibold text-danger hover:underline cursor-pointer"
          >
            <X size={13} /> Reset Page Filters
          </button>
        )}

      <div className="grid grid-cols-4 gap-3">
        {/* Academic Year Filter */}
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-semibold text-text-muted">Academic Year</label>
          {availableYears.length > 0 ? (
            <select
              value={filters.academic_year || ""}
              onChange={(e) => {
                setDraftFilter("academic_year", e.target.value);
                // Apply immediately for page-level dropdown
                setTimeout(() => applyFilters(), 0);
              }}
              className="h-9 w-full rounded-sm border shadow-md bg-bg-card px-2.5 text-xs text-text-main focus:border-border-focus focus:outline-none"
            >
              <option value="">All Academic Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={filters.academic_year || ""}
              placeholder="e.g. 2025-2026"
              onChange={(e) => setDraftFilter("academic_year", e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && applyFilters()}
              className="h-9 w-full rounded-sm shadow-md bg-bg-card px-2.5 text-xs text-text-main focus:border-border-focus focus:outline-none"
            />
          )}
        </div>

        {/* Department Filter */}
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-semibold text-text-muted">Department</label>
          {availableDepts.length > 0 ? (
            <select
              value={filters.department || ""}
              onChange={(e) => {
                setDraftFilter("department", e.target.value);
                setTimeout(() => applyFilters(), 0);
              }}
              className="h-9 w-full rounded-sm shadow-md bg-bg-card px-2.5 text-xs text-text-main focus:border-border-focus focus:outline-none"
            >
              <option value="">All Departments</option>
              {availableDepts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={filters.department || ""}
              placeholder="All Departments"
              onChange={(e) => setDraftFilter("department", e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && applyFilters()}
              className="h-9 w-full rounded-sm shadow-md bg-bg-card px-2.5 text-xs text-text-main focus:border-border-focus focus:outline-none"
            />
          )}
        </div>

        {/* Date From & Date To */}
        {showDateRange && (
          <>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-text-muted">From Date</label>
              <input
                type="date"
                value={filters.date_from || ""}
                onChange={(e) => {
                  setDraftFilter("date_from", e.target.value);
                  setTimeout(() => applyFilters(), 0);
                }}
                className="h-9 w-full rounded-sm shadow-md bg-bg-card px-2.5 text-xs text-text-main focus:border-border-focus focus:outline-none"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-semibold text-text-muted">To Date</label>
              <input
                type="date"
                value={filters.date_to || ""}
                onChange={(e) => {
                  setDraftFilter("date_to", e.target.value);
                  setTimeout(() => applyFilters(), 0);
                }}
                className="h-9 w-full rounded-sm shadow-md bg-bg-card px-2.5 text-xs text-text-main focus:border-border-focus focus:outline-none"
              />
            </div>
          </>
        )}
      </div>
    </div>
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
