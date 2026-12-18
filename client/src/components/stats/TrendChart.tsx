import { useTranslation } from "react-i18next";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Bucket } from "../../utils/stats";
import { networkName, SERIES_COLORS, STATS_NETWORKS } from "../../utils/stats";


interface TrendChartProps {
  data: Bucket[];
  metric: "engagement" | "views";
  period: "day" | "week";
}

const TrendChart = ({ data, metric, period }: TrendChartProps) => {
  const { t, i18n } = useTranslation();
  const short = (date: Date) => date.toLocaleDateString(i18n.language, { day: "numeric", month: "short" });
  const label = (date: Date) => (period === "week" ? t("stats.chart.weekOf", { date: short(date) }) : short(date));

  const rows = data.map((b) => ({
    label: label(b.start),
    axis: short(b.start),
    facebook: b.facebook[metric],
    instagram: b.instagram[metric],
  }));
  const total = rows.reduce((sum, r) => sum + r.facebook + r.instagram, 0);
  const title = t(`stats.chart.title.${metric}_${period}`, { count: total });

  if (total === 0) {
    return <p className="py-16 text-center text-sm text-slate-500">{t("stats.chart.empty")}</p>;
  }

  return (
    <div>
      <ul className="flex flex-wrap gap-4 mb-3 text-xs text-slate-600" aria-hidden="true">
        {STATS_NETWORKS.map((n) => (
          <li key={n} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: SERIES_COLORS[n] }} />
            {networkName(n)}
          </li>
        ))}
      </ul>
      <div role="img" aria-label={title} className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: -12 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis
              dataKey="axis"
              tickLine={false}
              axisLine={{ stroke: "#cbd5e1" }}
              tick={{ fontSize: 11, fill: "#64748b" }}
              interval="preserveStartEnd"
              minTickGap={16}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "#64748b" }}
              width={44}
            />
            <Tooltip
              cursor={{ fill: "#f1f5f9" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as (typeof rows)[number];
                return (
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                    <p className="text-slate-700 mb-1">{row.label}</p>
                    {STATS_NETWORKS.map((n) => (
                      <p key={n} className="flex items-center gap-1.5 text-slate-600">
                        <span className="size-2 rounded-sm" style={{ background: SERIES_COLORS[n] }} />
                        {t("stats.chart.value", { name: networkName(n), value: row[n].toLocaleString(i18n.language) })}
                      </p>
                    ))}
                  </div>
                );
              }}
            />
            {/* Stacked: the column is the period's total, split by network; the
                white stroke draws the 2px gap between segments */}
            <Bar dataKey="facebook" name={networkName("facebook")} stackId="n" fill={SERIES_COLORS.facebook} stroke="#fff" strokeWidth={2} maxBarSize={24} />
            <Bar dataKey="instagram" name={networkName("instagram")} stackId="n" fill={SERIES_COLORS.instagram} stroke="#fff" strokeWidth={2} maxBarSize={24} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{t(`stats.chart.period.${period}`)}</th>
            <th scope="col">{networkName("facebook")}</th>
            <th scope="col">{networkName("instagram")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{r.facebook}</td>
              <td>{r.instagram}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default TrendChart;
