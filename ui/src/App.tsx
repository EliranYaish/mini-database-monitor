import { useEffect, useMemo, useState } from 'react';
import { fetchTopQueries } from './api/queries';
import { PageHeader } from './components/PageHeader';
import { QueryDetail } from './components/QueryDetail';
import { StateMessage } from './components/StateMessage';
import { Toolbar } from './components/Toolbar';
import { TopQueriesTable } from './components/TopQueriesTable';
import { AUTO_REFRESH_MS, DEFAULT_WINDOW_MINUTES } from './config';
import { useAsync } from './hooks/useAsync';
import { useAutoRefresh } from './hooks/useAutoRefresh';
import { useSort } from './hooks/useSort';
import { sortQueries } from './lib/format';

export default function App() {
  const [windowMinutes, setWindowMinutes] = useState(DEFAULT_WINDOW_MINUTES);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const { tick, refresh, autoRefresh, setAutoRefresh } = useAutoRefresh(AUTO_REFRESH_MS);
  const { sortKey, sortDir, toggleSort } = useSort('total_ms');

  const top = useAsync(() => fetchTopQueries(windowMinutes), [windowMinutes, tick]);

  useEffect(() => {
    if (top.data) setUpdatedAt(new Date());
  }, [top.data]);

  const rows = useMemo(() => sortQueries(top.data ?? [], sortKey, sortDir), [top.data, sortKey, sortDir]);
  const selected = rows.find((r) => r.queryid === selectedId) ?? null;

  // Clicking the selected query closes the chart; clicking another one opens that one instead.
  const toggleSelected = (queryid: string) => setSelectedId((current) => (current === queryid ? null : queryid));

  return (
    <main>
      <PageHeader windowMinutes={windowMinutes} updatedAt={updatedAt}>
        <Toolbar
          windowMinutes={windowMinutes}
          onWindowChange={setWindowMinutes}
          autoRefresh={autoRefresh}
          onAutoRefreshChange={setAutoRefresh}
          loading={top.loading}
          onRefresh={refresh}
        />
      </PageHeader>

      {top.loading && !top.data && <StateMessage kind="loading">Loading top queries...</StateMessage>}
      {top.error && (
        <StateMessage kind="error" onRetry={refresh}>
          Could not load queries: {top.error}
        </StateMessage>
      )}
      {top.data && rows.length === 0 && (
        <StateMessage kind="empty">
          No data in the last {windowMinutes} minutes. Is the collector running, and is the workload (node load.js run)
          active?
        </StateMessage>
      )}
      {rows.length > 0 && (
        <>
          <p className="muted hint">Click a query to see how it behaves over time. Click it again to close.</p>
          <div className={`layout${selected ? ' has-detail' : ''}`}>
            <div className="table-pane">
              <TopQueriesTable
                rows={rows}
                sortKey={sortKey}
                sortDir={sortDir}
                selectedId={selectedId}
                onSort={toggleSort}
                onSelect={toggleSelected}
              />
            </div>
            {selected && (
              <aside className="detail-pane">
                <QueryDetail
                  query={selected}
                  windowMinutes={windowMinutes}
                  refreshTick={tick}
                  onClose={() => setSelectedId(null)}
                />
              </aside>
            )}
          </div>
        </>
      )}
    </main>
  );
}
