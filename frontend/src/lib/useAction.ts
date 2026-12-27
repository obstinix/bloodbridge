import { useRef, useState } from 'react';
import { ApiError } from './api';

/** Runs one thing at a time and keeps what went wrong. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError>();
  const running = useRef(false);
  const run = async (work: () => Promise<void>) => {
    if (running.current) return;
    running.current = true; setBusy(true); setError(undefined);
    try { await work(); } catch (e) { setError(e instanceof ApiError ? e : new ApiError(0, 'Something went wrong. Please try again.')); }
    running.current = false; setBusy(false);
  };
  return { busy, error, run };
}
