/** One row of monitoring.top_queries(). queryid is text: it is a 64-bit integer, too big for a JS number. */
export interface TopQuery {
  queryid: string;
  query: string;
  calls: number;
  total_ms: number;
  mean_ms: number;
  rows: number;
}
