import type { ReactNode } from 'react';
import { formatTime } from '../lib/format';

interface Props {
  windowMinutes: number;
  updatedAt: Date | null;
  /** The controls shown on the right. */
  children: ReactNode;
}

export function PageHeader({ windowMinutes, updatedAt, children }: Props) {
  return (
    <header className="top">
      <div>
        <h1>Top queries</h1>
        <p className="muted">
          Last {windowMinutes} minutes
          {updatedAt && <> · updated {formatTime(updatedAt)}</>}
        </p>
      </div>
      {children}
    </header>
  );
}
