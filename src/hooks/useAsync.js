import { useCallback, useEffect, useRef, useState } from 'react';
import { friendlyError } from '../lib/api.js';

/**
 * Run an async loader and track loading / error / data.
 * Reruns when deps change; `reload()` refetches. Stale responses are ignored.
 */
export function useAsync(loader, deps = [], { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, loading: enabled, error: null });
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const runId = useRef(0);

  const run = useCallback(async () => {
    const id = ++runId.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await loaderRef.current();
      if (id === runId.current) setState({ data, loading: false, error: null });
    } catch (err) {
      // A refresh that fails (slow or dropped connection) keeps what is already on screen.
      if (id === runId.current) setState((s) => ({ data: s.data, loading: false, error: s.data ? null : friendlyError(err) }));
    }
  }, []);

  // Replace the data directly, e.g. to show a change at once while the server copy reloads.
  const setData = useCallback((fn) => {
    setState((s) => ({ ...s, data: typeof fn === 'function' ? fn(s.data) : fn }));
  }, []);

  useEffect(() => {
    if (!enabled) {
      setState({ data: null, loading: false, error: null });
      return undefined;
    }
    run();
    return () => {
      runId.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  return { ...state, reload: run, setData };
}
