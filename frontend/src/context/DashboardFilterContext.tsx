import React, { createContext, useContext, useMemo, useState } from "react";
import { AppliedFilter, DashboardFilters } from "../types";

interface DashboardFilterContextValue {
  filters: DashboardFilters;
  draftFilters: DashboardFilters;
  appliedFilters: AppliedFilter[];
  setDraftFilter: (key: keyof DashboardFilters, value: string) => void;
  setAppliedFilter: (applied: AppliedFilter | null) => void;
  applyFilters: () => void;
  clearFilters: () => void;
}

const DashboardFilterContext = createContext<DashboardFilterContextValue | null>(null);

export const DashboardFilterProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [filters, setFilters] = useState<DashboardFilters>({});
  const [draftFilters, setDraftFilters] = useState<DashboardFilters>({});
  const [appliedFilters, setAppliedFilters] = useState<AppliedFilter[]>([]);

  const value = useMemo<DashboardFilterContextValue>(() => {
    return {
      filters,
      draftFilters,
      appliedFilters,
      setDraftFilter: (key, value) => {
        setDraftFilters((current) => ({ ...current, [key]: value || undefined }));
      },
      setAppliedFilter: (applied) => {
        if (!applied) return;
        setAppliedFilters((current) => [...current, applied]);
      },
      applyFilters: () => setFilters({ ...draftFilters }),
      clearFilters: () => {
        setDraftFilters({});
        setFilters({});
        setAppliedFilters([]);
      },
    };
  }, [filters, draftFilters, appliedFilters]);

  return <DashboardFilterContext.Provider value={value}>{children}</DashboardFilterContext.Provider>;
};

export const useDashboardFilters = () => {
  const context = useContext(DashboardFilterContext);
  if (!context) {
    throw new Error("useDashboardFilters must be used inside DashboardFilterProvider");
  }
  return context;
};
