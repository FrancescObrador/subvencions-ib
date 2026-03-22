"use client";

import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import type { YearlyAggregation } from "@/lib/types";
import { formatCompactNumber } from "@/lib/utils";

const COLOR_NOTE = "#6b7280";

interface Props {
  data: YearlyAggregation[];
  dataKey?: "total" | "num_subvencions";
  label?: string;
  color?: string;
}

export default function YearlyTrendChart({
  data,
  dataKey = "total",
  label = "Import total",
  color = "#1e3a5f",
}: Props) {
  const currentYear = new Date().getFullYear();
  const chartData = data
    .filter((d) => parseInt(d.year, 10) <= currentYear)
    .map((d) => ({
      year: d.year,
      total: parseFloat(d.total),
      num_subvencions: parseInt(d.num_subvencions, 10),
    }));

  return (
    <div>
      <ResponsiveContainer width="100%" height={380}>
        <BarChart
          data={chartData}
          margin={{ top: 20, right: 12, left: 12, bottom: 5 }}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="year" fontSize={12} />
          <YAxis
            tickFormatter={(v) => formatCompactNumber(v)}
            fontSize={12}
          />
          <Tooltip
            formatter={(value) => {
              return [formatCompactNumber(value as number), label];
            }}
            contentStyle={{ borderRadius: "8px", border: "1px solid #e5e7eb", boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.07)" }}
          />
          <Bar dataKey={dataKey} radius={[4, 4, 0, 0]}>
            {chartData.map((entry) => (
              <Cell
                key={entry.year}
                fill={color}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <p className="mt-2 text-xs" style={{ color: COLOR_NOTE }}>
        Dades del portal de Dades Obertes CAIB.
      </p>
    </div>
  );
}
