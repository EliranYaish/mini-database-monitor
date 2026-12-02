import type { TopQuery } from '../types/topQuery';

export type SortKey = 'total_ms' | 'mean_ms' | 'calls';
export type SortDir = 'asc' | 'desc';

/** Sorts a copy of the rows; ties keep the incoming order. */
export function sortQueries(rows: TopQuery[], key: SortKey, dir: SortDir): TopQuery[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => sign * ((a[key] ?? 0) - (b[key] ?? 0)));
}

/** Human readable duration from milliseconds. */
export function formatMs(ms: number | null | undefined): string {
  if (ms == null || Number.isNaN(ms)) return '-';
  if (ms >= 60_000) return `${(ms / 60_000).toFixed(1)} min`;
  if (ms >= 1_000) return `${(ms / 1_000).toFixed(2)} s`;
  if (ms >= 10) return `${ms.toFixed(1)} ms`;
  return `${ms.toFixed(2)} ms`;
}

export function formatCount(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return '-';
  return n.toLocaleString('en-US');
}

/** Clock time (HH:MM:SS) of a timestamp. */
export function formatTime(value: Date | string): string {
  return new Date(value).toLocaleTimeString('en-GB');
}

/** Collapses whitespace so a long, multi-line SQL fits a table cell. */
export function oneLine(sql: string): string {
  return sql.replace(/\s+/g, ' ').trim();
}
