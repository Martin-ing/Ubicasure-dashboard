import { useCallback, useEffect, useRef, useState } from 'react';

export default function useRemoteData({ requestKey, load, refreshInterval = 0 }) {
  const loader = useRef(load);
  loader.current = load;
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ key: null, data: null, error: null, loading: true, updatedAt: null });
  const reload = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const run = loader.current;
    let active = true;
    setState(previous => ({
      key: requestKey, data: previous.key === requestKey ? previous.data : null,
      error: null, loading: true, updatedAt: previous.key === requestKey ? previous.updatedAt : null,
    }));
    Promise.resolve().then(() => run(controller.signal)).then(data => {
      if (active) setState({ key: requestKey, data, error: null, loading: false, updatedAt: new Date() });
    }).catch(error => {
      if (active && error.name !== 'AbortError') setState(previous => ({ ...previous, error, loading: false }));
    });
    return () => { active = false; controller.abort(); };
  }, [requestKey, revision]);

  useEffect(() => {
    if (!refreshInterval) return;
    const timer = setInterval(() => { if (document.visibilityState === 'visible') reload(); }, refreshInterval);
    return () => clearInterval(timer);
  }, [refreshInterval, reload, requestKey]);

  return state.key === requestKey ? { ...state, reload }
    : { key: requestKey, data: null, loading: true, error: null, updatedAt: null, reload };
}
