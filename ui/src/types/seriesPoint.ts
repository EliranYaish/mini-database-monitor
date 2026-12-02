/** One row of monitoring.query_series(): one query, one polling interval. */
export interface SeriesPoint {
  ts: string;
  calls: number;
  mean_ms: number;
}
