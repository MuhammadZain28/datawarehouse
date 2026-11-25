import React, { createContext, useContext, useMemo, useRef, useState } from "react";
import { AppliedFilter, DashboardFilters } from "../types";

interface DashboardFilterContextValue {
  filters: DashboardFilters;
  draftFilters: DashboardFilters;
  appliedFilters: AppliedFilter[];
  availableYears: string[];
  availableDepts: string[];
  defaultClass: string;
  setAvailableFilterOptions: (years: string[], depts: string[], defaultClass: string) => void;
  initializeDefaults: (defaults: Partial<DashboardFilters>) => void;
  setDraftFilter: (key: keyof DashboardFilters, value: string) => void;
  setFilter: (key: keyof DashboardFilters, value: string) => void;
  setAppliedFilter: (applied: AppliedFilter | null) => void;
  applyFilters: () => void;
  clearFilters: () => void;
}

const DashboardFilterContext = createContext<DashboardFilterContextValue | null>(null);

export const DashboardFilterProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [filters, setFilters] = useState<DashboardFilters>({});
  const [draftFilters, setDraftFilters] = useState<DashboardFilters>({});
  const [appliedFilters, setAppliedFilters] = useState<AppliedFilter[]>([]);
  const [availableYears, setAvailableYears] = useState<string[]>([]);
  const [availableDepts, setAvailableDepts] = useState<string[]>([]);
  const [defaultClass, setDefaultClass] = useState("");
  const defaultsRef = useRef<Partial<DashboardFilters>>({});
  const initializedKeysRef = useRef(new Set<keyof DashboardFilters>());
  const touchedKeysRef = useRef(new Set<keyof DashboardFilters>());

  const value = useMemo<DashboardFilterContextValue>(() => {
    return {
      filters,
      draftFilters,
      appliedFilters,
      availableYears,
      availableDepts,
      defaultClass,
      setAvailableFilterOptions: (years, depts, className) => {
        setAvailableYears(years);
        setAvailableDepts(depts);
        setDefaultClass(className);
      },
      initializeDefaults: (defaults) => {
        const newDefaults: Partial<DashboardFilters> = {};
        Object.entries(defaults).forEach(([rawKey, value]) => {
          const key = rawKey as keyof DashboardFilters;
          if (!value || initializedKeysRef.current.has(key) || touchedKeysRef.current.has(key)) return;
          initializedKeysRef.current.add(key);
          defaultsRef.current[key] = value;
          newDefaults[key] = value;
        });
        if (Object.keys(newDefaults).length === 0) return;
        setFilters((current) => ({ ...newDefaults, ...current }));
        setDraftFilters((current) => ({ ...newDefaults, ...current }));
      },
      setDraftFilter: (key, value) => {
        touchedKeysRef.current.add(key);
        setDraftFilters((current) => ({ ...current, [key]: value || undefined }));
      },
      setFilter: (key, value) => {
        touchedKeysRef.current.add(key);
        const nextValue = value || undefined;
        setDraftFilters((current) => ({ ...current, [key]: nextValue }));
        setFilters((current) => ({ ...current, [key]: nextValue }));
      },
      setAppliedFilter: (applied) => {
        if (!applied) return;
        setAppliedFilters((current) => [...current, applied]);
      },
      applyFilters: () => setFilters({ ...draftFilters }),
      clearFilters: () => {
        touchedKeysRef.current.clear();
        setDraftFilters({ ...defaultsRef.current });
        setFilters({ ...defaultsRef.current });
        setAppliedFilters([]);
      },
    };
  }, [filters, draftFilters, appliedFilters, availableYears, availableDepts, defaultClass]);

  return <DashboardFilterContext.Provider value={value}>{children}</DashboardFilterContext.Provider>;
};

export const useDashboardFilters = () => {
  const context = useContext(DashboardFilterContext);
  if (!context) {
    throw new Error("useDashboardFilters must be used inside DashboardFilterProvider");
  }
  return context;
};
