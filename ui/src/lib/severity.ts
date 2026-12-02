import type { TopQuery } from '../types/topQuery';

export type Severity = 'ok' | 'notice' | 'warning' | 'critical';

export const SEVERITY_LABEL: Record<Severity, string> = {
  ok: 'OK',
  notice: 'Unusual',
  warning: 'Warning',
  critical: 'Critical',
};

/**
 * Severity by mean latency per call, in ms. A query gets the highest level whose limit it reaches:
 *   below 100      ok
 *   100 to 400     notice (unusual)
 *   400 to 1000    warning
 *   1000 and over  critical
 * Tune the numbers here.
 */
export const THRESHOLDS: { severity: Exclude<Severity, 'ok'>; meanMs: number }[] = [
  { severity: 'critical', meanMs: 1000 },
  { severity: 'warning', meanMs: 400 },
  { severity: 'notice', meanMs: 100 },
];

export function classify(row: Pick<TopQuery, 'mean_ms'>): Severity {
  for (const t of THRESHOLDS) {
    if (row.mean_ms >= t.meanMs) return t.severity;
  }
  return 'ok';
}
