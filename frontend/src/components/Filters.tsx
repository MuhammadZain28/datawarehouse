import React from "react";
import { DashboardFilterField, DashboardFilters } from "../types";
import { useDashboardFilters } from "../context/DashboardFilterContext";

const FILTER_FIELDS: Record<keyof DashboardFilters, DashboardFilterField> = {
  academic_year: { label: "Academic year", placeholder: "e.g. 2025-2026" },
  department: { label: "Department", placeholder: "All departments" },
  class_name: { label: "Class", placeholder: "e.g. Grade 5-A" },
  term: { label: "Term", placeholder: "e.g. Term 1" },
  subject: { label: "Subject", placeholder: "All subjects" },
  status: { label: "Status", placeholder: "e.g. active" },
  payment_method: { label: "Payment method", placeholder: "e.g. cash" },
  date_from: { label: "From date", type: "date" },
  date_to: { label: "To date", type: "date" },
};

type FilterFieldProps = {
  field: DashboardFilterField;
  value: string;
  onChange: (value: string) => void;
  onApply: (value: string) => void;
  onCancel: () => void;
  compact?: boolean;
};

const FilterInput: React.FC<FilterFieldProps> = ({ field, value, onChange, onApply, onCancel, compact }) => {
  const inputClass = `h-9 w-full rounded-md shadow-md bg-bg-card px-2 text-xs text-text-main focus:border-border-focus focus:outline-none ${compact ? "pr-8" : ""}`;

  return (
    <>
      {!compact ? (
        <label className="text-xs font-medium text-text-secondary">
          {field.label}
          <input
            type={field.type || "text"}
            value={value}
            placeholder={field.placeholder}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") onApply(value);
              if (event.key === "Escape") onCancel();
            }}
            className={inputClass}
          />
        </label>
      ) : (
        <input
          type={field.type || "text"}
          value={value}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") onApply(value);
            if (event.key === "Escape") onCancel();
          }}
          className={inputClass}
        />
      )}
    </>
  );
};

type FilterProps = {
  filterKey: keyof DashboardFilters;
  className?: string;
  compact?: boolean;
};

export const Filter: React.FC<FilterProps> = ({ filterKey, className = "", compact = false }) => {
  const {
    draftFilters,
    setDraftFilter,
    setAppliedFilter,
    appliedFilters,
  } = useDashboardFilters();
  const field = FILTER_FIELDS[filterKey];

  if (!field) {
    if (import.meta.env.DEV) {
      console.warn(`Filters: no config found for key "${String(filterKey)}"`);
    }
    return null;
  }

  const value = draftFilters[filterKey] || "";

  const handleApply = () => {
    if (compact) return;
    setDraftFilter(filterKey, value);
    setAppliedFilter({ key: String(filterKey), label: field.label, value, clear: () => clearLocal() });
  };

  const clearLocal = () => {
    setDraftFilter(filterKey, "");
    setAppliedFilter(null);
  };

  const active = appliedFilters.some((f) => f.key === String(filterKey));

  return (
    <div className={`filter-field ${compact ? "flex flex-col gap-2" : ""} ${className ?? ""}`}>
      {!compact && (
        <label className="text-xs font-medium text-text-secondary">
          {field.label}
        </label>
      )}
      <FilterInput
        field={field}
        value={value}
        onChange={(next) => setDraftFilter(filterKey, next)}
        onApply={handleApply}
        onCancel={clearLocal}
        compact={compact}
      />
      {active && (
        <button
          type="button"
          className="text-xs font-medium text-primary hover:underline"
          onClick={clearLocal}
        >
          Clear
        </button>
      )}
    </div>
  );
};

type FilterBarProps = {
  filters?: DashboardFilters;
  onApply?: (filters: DashboardFilters) => void;
  onClear?: () => void;
  className?: string;
  showClearAll?: boolean;
};

export const FilterBar: React.FC<FilterBarProps> = ({
  onApply,
  onClear,
  className = "",
  showClearAll = true,
}) => {
  const {
    draftFilters,
    setDraftFilter,
    setAppliedFilter,
    appliedFilters,
    clearFilters,
  } = useDashboardFilters();

  const onKeydown = (event: React.KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault();
      onApply?.({ ...draftFilters });
    } else if (event.key === "Escape") {
      clearFilters();
      onClear?.();
    }
  };

  return (
    <div className={`flex flex-wrap items-center gap-3 border border-border-color rounded-lg bg-bg-card p-3 ${className ?? ""}`}>
      {Object.entries(FILTER_FIELDS).map(([key, field]) => {
        const value = draftFilters[key as keyof DashboardFilters] || "";
        const active = appliedFilters.some((f) => f.key === key);
        return (
          <div key={key} className="flex-1 min-w-[180px] flex flex-col gap-1">
            <label className="text-xs font-medium text-text-secondary">{field.label}</label>
            <input
              type={field.type || "text"}
              value={value}
              placeholder={field.placeholder}
              onChange={(event) => setDraftFilter(key as keyof DashboardFilters, event.target.value)}
              onKeyDown={onKeydown}
              className="h-9 w-full rounded-md shadow-md bg-bg-card px-2 text-xs text-text-main focus:border-border-focus focus:outline-none"
            />
            {active && (
              <button
                type="button"
                className="text-xs font-medium text-primary hover:underline"
                onClick={() => {
                  setDraftFilter(key as keyof DashboardFilters, "");
                  setAppliedFilter(null);
                }}
              >
                Clear
              </button>
            )}
          </div>
        );
      })}
      <div className="flex gap-2 ml-auto">
        <button
          type="button"
          className="h-9 rounded-md bg-primary px-4 text-xs font-semibold text-white hover:bg-primary/90"
          onClick={() => onApply?.({ ...draftFilters })}
        >
          Apply
        </button>
        {showClearAll && (
          <button
            type="button"
            className="h-9 rounded-md border border-border-color px-4 text-xs font-medium text-text-secondary hover:bg-bg-muted"
            onClick={() => {
              clearFilters();
              onClear?.();
            }}
          >
            Clear all
          </button>
        )}
      </div>
    </div>
  );
};

export const SubjectFilter: React.FC<{
  value: string;
  onChange: (value: string) => void;
  options?: string[];
  placeholder?: string;
  className?: string;
}> = ({ value, onChange, options = [], placeholder = "All subjects", className = "" }) => {
  return (
    <div className={`flex flex-col gap-1 ${className ?? ""}`}>
      <label className="text-xs font-medium text-text-secondary">Subject</label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full rounded-md shadow-md bg-bg-card px-2 text-xs text-text-main focus:border-border-focus focus:outline-none"
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
};
