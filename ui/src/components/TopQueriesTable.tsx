import { formatCount, formatMs, oneLine, type SortDir, type SortKey } from '../lib/format';
import { classify, SEVERITY_LABEL, type Severity } from '../lib/severity';
import type { TopQuery } from '../types/topQuery';

interface Props {
  rows: TopQuery[];
  sortKey: SortKey;
  sortDir: SortDir;
  selectedId: string | null;
  onSort: (key: SortKey) => void;
  onSelect: (queryid: string) => void;
}

const SHOWS_BADGE = new Set<Severity>(['warning', 'critical']);

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'total_ms', label: 'Total time' },
  { key: 'mean_ms', label: 'Mean time' },
  { key: 'calls', label: 'Calls' },
];

export function TopQueriesTable({ rows, sortKey, sortDir, selectedId, onSort, onSelect }: Props) {
  const ariaSort = (key: SortKey) =>
    key === sortKey ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none';

  return (
    <table className="queries">
      <thead>
        <tr>
          <th scope="col">Status</th>
          <th scope="col" className="col-query">
            Query
          </th>
          {COLUMNS.map((c) => (
            <th key={c.key} scope="col" className="num" aria-sort={ariaSort(c.key)}>
              <button type="button" className="sort" onClick={() => onSort(c.key)}>
                {c.label}
                <span aria-hidden="true">{c.key === sortKey ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}</span>
              </button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const severity = classify(r);
          const selected = r.queryid === selectedId;
          return (
            <tr key={r.queryid} className={`sev-${severity}${selected ? ' selected' : ''}`}>
              <td className="col-status">
                {/* Only alerts show a visible label. OK / Unusual rely on colour, with the label for screen readers. */}
                <span className={SHOWS_BADGE.has(severity) ? `badge badge-${severity}` : 'sr-only'}>
                  {SEVERITY_LABEL[severity]}
                </span>
              </td>
              <td className="col-query">
                <button
                  type="button"
                  className="row-button"
                  onClick={() => onSelect(r.queryid)}
                  aria-expanded={selected}
                  title={selected ? 'Click to close the chart' : 'Show how this query behaves over time'}
                >
                  <code className="sql-clamp">{oneLine(r.query)}</code>
                </button>
              </td>
              <td className="num">{formatMs(r.total_ms)}</td>
              <td className="num">{formatMs(r.mean_ms)}</td>
              <td className="num">{formatCount(r.calls)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
