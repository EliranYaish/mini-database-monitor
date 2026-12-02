import { useCallback, useEffect, useState } from 'react';

/**
 * A "refresh tick" that data hooks can depend on: it changes on `refresh()` and, while enabled, every `intervalMs`.
 */
export function useAutoRefresh(intervalMs: number) {
  const [tick, setTick] = useState(0);
  const [enabled, setEnabled] = useState(false);

  const refresh = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!enabled) return;
    const id = setInterval(refresh, intervalMs);
    return () => clearInterval(id);
  }, [enabled, intervalMs, refresh]);

  return { tick, refresh, autoRefresh: enabled, setAutoRefresh: setEnabled };
}
