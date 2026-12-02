import { useCopyToClipboard } from '../hooks/useCopyToClipboard';

/** The full SQL of a query, wrapped and scrollable, with a Copy button. */
export function SqlBlock({ sql }: { sql: string }) {
  const { copied, copy } = useCopyToClipboard();

  return (
    <div className="sql-block">
      <button type="button" className="copy-button" onClick={() => copy(sql)}>
        {copied ? 'Copied' : 'Copy SQL'}
      </button>
      <pre className="sql-full">{sql}</pre>
    </div>
  );
}
