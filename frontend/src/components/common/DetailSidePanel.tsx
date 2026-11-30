import React, { useEffect } from "react";
import { X } from "lucide-react";

type DetailSidePanelProps = {
  title: string;
  row: object | null;
  formatters?: Partial<Record<string, (value: unknown) => string>>;
  onClose: () => void;
};

const formatLabel = (key: string) =>
  key
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());

const formatValue = (value: unknown) => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
};

export const DetailSidePanel: React.FC<DetailSidePanelProps> = ({ title, row, formatters, onClose }) => {
  useEffect(() => {
    if (!row) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [row, onClose]);

  if (!row) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="presentation">
      <button
        type="button"
        aria-label="Close details"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${title} details`}
        className="relative flex h-full w-full max-w-xl flex-col border-l border-border-color bg-bg-card shadow-xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-color px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">Record details</p>
            <h2 className="mt-1 text-lg font-bold text-text-main">{title}</h2>
          </div>
          <button
            type="button"
            aria-label="Close details"
            onClick={onClose}
            className="rounded-md p-2 text-text-muted hover:bg-bg-muted hover:text-text-main"
          >
            <X size={18} />
          </button>
        </div>
        <dl className="flex-1 space-y-3 overflow-y-auto p-5">
          {Object.entries(row).map(([key, value]) => (
            <div key={key} className="grid grid-cols-1 gap-1 border-b border-border-color/70 pb-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:gap-4">
              <dt className="text-xs font-semibold text-text-muted">{formatLabel(key)}</dt>
              <dd className="min-w-0 break-words text-sm text-text-main">
                {typeof value === "object" && value !== null ? (
                  <pre className="overflow-x-auto whitespace-pre-wrap font-sans">{formatValue(value)}</pre>
                ) : (
                  formatters?.[key]?.(value) ?? formatValue(value)
                )}
              </dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
};
