import React from "react";

interface ChartLegendItem {
  label: string;
  color: string;
}

interface ChartLegendProps {
  items: ChartLegendItem[];
  className?: string;
}

export const ChartLegend: React.FC<ChartLegendProps> = ({ items, className = "" }) => (
  <div className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] text-text-muted ${className}`}>
    {items.map((item) => (
      <span key={item.label} className="flex items-center gap-1.5">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: item.color }}
          aria-hidden="true"
        />
        <span>{item.label}</span>
      </span>
    ))}
  </div>
);
