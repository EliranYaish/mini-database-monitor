import { fetchSeries } from '../api/queries';
import { useAsync } from '../hooks/useAsync';
import type { TopQuery } from '../types/topQuery';
import { SeriesChart } from './SeriesChart';
import { SqlBlock } from './SqlBlock';
import { StateMessage } from './StateMessage';

interface Props {
  query: TopQuery;
  windowMinutes: number;
  refreshTick: number;
  onClose: () => void;
}

/** The selected query: its full SQL and how it behaved over the window. */
export function QueryDetail({ query, windowMinutes, refreshTick, onClose }: Props) {
  const series = useAsync(() => fetchSeries(query.queryid, windowMinutes), [query.queryid, windowMinutes, refreshTick]);

  return (
    <section className="detail" aria-label="Selected query">
      <div className="detail-head">
        <h2>Selected query</h2>
        <button type="button" onClick={onClose} aria-label="Close the chart">
          Close
        </button>
      </div>
      <SqlBlock sql={query.query} />

      <h3>Mean latency and calls per interval</h3>
      {series.loading && !series.data && <StateMessage kind="loading">Loading history...</StateMessage>}
      {series.error && <StateMessage kind="error">Could not load history: {series.error}</StateMessage>}
      {series.data && series.data.length === 0 && (
        <StateMessage kind="empty">No intervals for this query in the last {windowMinutes} minutes.</StateMessage>
      )}
      {series.data && series.data.length > 0 && <SeriesChart points={series.data} />}
    </section>
  );
}
