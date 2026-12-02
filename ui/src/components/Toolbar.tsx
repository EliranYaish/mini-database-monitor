import { AUTO_REFRESH_MS, WINDOW_OPTIONS_MINUTES } from '../config';

interface Props {
  windowMinutes: number;
  onWindowChange: (minutes: number) => void;
  autoRefresh: boolean;
  onAutoRefreshChange: (enabled: boolean) => void;
  loading: boolean;
  onRefresh: () => void;
}

export function Toolbar({ windowMinutes, onWindowChange, autoRefresh, onAutoRefreshChange, loading, onRefresh }: Props) {
  return (
    <div className="controls">
      <label>
        Window{' '}
        <select value={windowMinutes} onChange={(e) => onWindowChange(Number(e.target.value))}>
          {WINDOW_OPTIONS_MINUTES.map((w) => (
            <option key={w} value={w}>
              {w} min
            </option>
          ))}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={autoRefresh} onChange={(e) => onAutoRefreshChange(e.target.checked)} />{' '}
        Auto-refresh ({AUTO_REFRESH_MS / 1000} s)
      </label>
      <button type="button" onClick={onRefresh} disabled={loading}>
        {loading ? 'Refreshing...' : 'Refresh'}
      </button>
    </div>
  );
}
