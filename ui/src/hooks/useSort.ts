import { useState } from 'react';
import type { SortDir, SortKey } from '../lib/format';

/** Sort column and direction. Choosing the current column flips the direction; a new column starts descending. */
export function useSort(initialKey: SortKey, initialDir: SortDir = 'desc') {
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: initialKey, dir: initialDir });

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }));

  return { sortKey: sort.key, sortDir: sort.dir, toggleSort };
}
