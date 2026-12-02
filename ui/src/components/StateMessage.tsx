interface Props {
  kind: 'loading' | 'empty' | 'error';
  children: React.ReactNode;
  onRetry?: () => void;
}

/** One place for the loading, empty and error states. */
export function StateMessage({ kind, children, onRetry }: Props) {
  return (
    <div className={`state state-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <p>{children}</p>
      {kind === 'error' && onRetry && (
        <button type="button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}
