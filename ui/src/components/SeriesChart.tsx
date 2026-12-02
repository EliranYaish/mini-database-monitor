import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCount, formatMs, formatTime } from '../lib/format';
import type { SeriesPoint } from '../types/seriesPoint';

const COLORS = { grid: '#2a3441', axis: '#9fb0c3', latency: '#ffb347', calls: '#3b78b8', callsAxis: '#6cb2ff' };
const LATENCY_NAME = 'Mean latency';

/** Mean latency (line, left axis) and calls (bars, right axis) for each polling interval. */
export function SeriesChart({ points }: { points: SeriesPoint[] }) {
  const data = points.map((p) => ({ ...p, time: formatTime(p.ts) }));

  return (
    <div className="chart" role="img" aria-label={`Chart of mean latency and calls over ${points.length} intervals`}>
      <ResponsiveContainer width="100%" height={280}>
        <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={COLORS.grid} strokeDasharray="3 3" />
          <XAxis dataKey="time" stroke={COLORS.axis} tick={{ fontSize: 12 }} />
          <YAxis yAxisId="ms" stroke={COLORS.latency} tickFormatter={(v: number) => formatMs(v)} width={70} />
          <YAxis yAxisId="calls" orientation="right" stroke={COLORS.callsAxis} width={50} allowDecimals={false} />
          <Tooltip
            contentStyle={{ background: '#111820', border: `1px solid ${COLORS.grid}` }}
            formatter={(value: number, name: string) => (name === LATENCY_NAME ? formatMs(value) : formatCount(value))}
          />
          <Legend />
          <Bar yAxisId="calls" dataKey="calls" name="Calls" fill={COLORS.calls} />
          <Line
            yAxisId="ms"
            dataKey="mean_ms"
            name={LATENCY_NAME}
            stroke={COLORS.latency}
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
