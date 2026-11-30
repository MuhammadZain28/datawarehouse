import React from "react";
import { Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

export type AnalyticsPieDatum = {
  name: string;
  value: number;
  fill: string;
};

type AnalyticsPieChartProps = {
  data: AnalyticsPieDatum[];
  formatValue?: (value: number) => string;
};

export const AnalyticsPieChart: React.FC<AnalyticsPieChartProps> = ({
  data,
  formatValue = (value) => value.toLocaleString(),
}) => {
  const renderTooltip = ({ active, payload }: any) => {
    const item = payload?.[0]?.payload as AnalyticsPieDatum | undefined;
    if (!active || !item) return null;

    const total = data.reduce((sum, entry) => sum + entry.value, 0);
    const share = total ? (item.value / total) * 100 : 0;

    return (
      <div className="rounded-lg border border-border-color bg-bg-card px-3 py-2 text-xs text-text-main shadow-md">
        <div className="font-semibold">{item.name}</div>
        <div>{formatValue(item.value)} <span className="text-text-muted">({share.toFixed(1)}%)</span></div>
      </div>
    );
  };

  if (!data.length) {
    return <div className="analytics-pie-chart flex items-center justify-center text-xs text-text-muted">No records to display</div>;
  }

  return (
    <div className="analytics-pie-chart">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={48}
            outerRadius={68}
            paddingAngle={4}
            cornerRadius={8}
            nameKey="name"
            dataKey="value"
            stroke="none"
            label={({ name, value }) => `${name}: ${formatValue(Number(value))}`}
            labelLine={false}
          />
          <Tooltip content={renderTooltip} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
};
