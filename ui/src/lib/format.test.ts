import { describe, expect, it } from 'vitest';
import type { TopQuery } from '../types/topQuery';
import { formatCount, formatMs, formatTime, oneLine, sortQueries } from './format';

const q = (queryid: string, calls: number, total_ms: number, mean_ms: number): TopQuery => ({
  queryid,
  query: `select ${queryid}`,
  calls,
  total_ms,
  mean_ms,
  rows: 0,
});

const rows = [q('a', 1000, 50, 0.05), q('b', 10, 900, 90), q('c', 300, 300, 1)];

describe('sortQueries', () => {
  it('sorts by total time descending', () => {
    expect(sortQueries(rows, 'total_ms', 'desc').map((r) => r.queryid)).toEqual(['b', 'c', 'a']);
  });

  it('sorts by mean time ascending', () => {
    expect(sortQueries(rows, 'mean_ms', 'asc').map((r) => r.queryid)).toEqual(['a', 'c', 'b']);
  });

  it('sorts by calls descending', () => {
    expect(sortQueries(rows, 'calls', 'desc').map((r) => r.queryid)).toEqual(['a', 'c', 'b']);
  });

  it('does not mutate the input', () => {
    const copy = [...rows];
    sortQueries(rows, 'calls', 'asc');
    expect(rows).toEqual(copy);
  });
});

describe('formatMs', () => {
  it('picks a sensible unit', () => {
    expect(formatMs(0.123)).toBe('0.12 ms');
    expect(formatMs(45.67)).toBe('45.7 ms');
    expect(formatMs(2500)).toBe('2.50 s');
    expect(formatMs(120_000)).toBe('2.0 min');
  });

  it('handles missing values', () => {
    expect(formatMs(null)).toBe('-');
    expect(formatMs(NaN)).toBe('-');
  });
});

describe('formatTime', () => {
  it('formats a timestamp as clock time', () => {
    expect(formatTime(new Date(2026, 0, 1, 9, 5, 7))).toMatch(/^09:05:07$/);
  });

  it('accepts an ISO string', () => {
    expect(formatTime('2026-01-01T09:05:07')).toMatch(/^\d{2}:\d{2}:\d{2}$/);
  });
});

describe('formatCount / oneLine', () => {
  it('groups thousands', () => {
    expect(formatCount(1234567)).toBe('1,234,567');
  });

  it('collapses whitespace in SQL', () => {
    expect(oneLine('SELECT a\n   FROM  t\n WHERE x = $1')).toBe('SELECT a FROM t WHERE x = $1');
  });
});
