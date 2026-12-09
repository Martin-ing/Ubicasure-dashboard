import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NEWS_REFRESH_MS } from '../lib/news.mjs';
import { createNewsService } from '../lib/newsService.mjs';

export default function useNews(hours) {
  const service = useMemo(() => {
    let storage;
    try { storage = window.localStorage; } catch { /* Memory cache is enough. */ }
    return createNewsService({ baseUrl: import.meta.env.VITE_API_URL, pageUrl: window.location.href, storage });
  }, []);
  const [revision, setRevision] = useState(0);
  const busy = useRef(false);
  const [state, setState] = useState(() => ({ hours, data: null, loading: true, error: null, updatedAt: null }));
  const reload = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    busy.current = true;
    const cached = service.getCached(hours);
    setState({ hours, data: cached.length ? cached : null, loading: true, error: null, updatedAt: null });
    service.load(hours, { signal: controller.signal, onUpdate: next => {
      if (!controller.signal.aborted) {
        busy.current = next.loading;
        setState({ ...next, hours });
      }
    } }).catch(error => {
      if (!controller.signal.aborted) { busy.current = false; setState(previous => ({ ...previous, loading: false, error })); }
    });
    return () => controller.abort();
  }, [hours, revision, service]);
  useEffect(() => {
    const timer = setInterval(() => { if (!busy.current && document.visibilityState === 'visible') reload(); }, NEWS_REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);
  return { ...state, data: state.hours === hours ? state.data : service.getCached(hours), reload };
}
