import { ApiError, buildApiUrl, fetchJson } from './api.mjs';
import { NEWS_LIMIT, normalizeNews } from './news.mjs';

const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CACHED_PERIODS = 4;
const CACHE_VERSION = 2;
const validHours = hours => Number.isInteger(hours) && hours >= 1 && hours <= 720;

// Only /news/getNews contains published news. Collection and classification
// belong to the worker, never to a dashboard refresh.
export function createNewsService({ baseUrl, pageUrl = 'http://localhost:4173', storage,
  fetchImpl = globalThis.fetch, now = Date.now } = {}) {
  const snapshots = new Map();
  // The previous cache mixed published news with unclassified RSS/X captures.
  // Start a separate cache without migrating any of those entries.
  const storageKey = `ubicasure.news.filtered.v${CACHE_VERSION}:${baseUrl || 'http://localhost:8080'}`;

  function prune() {
    for (const [hours, snapshot] of snapshots) {
      if (snapshot.receivedAt < now() - RETENTION_MS) snapshots.delete(hours);
    }
    while (snapshots.size > MAX_CACHED_PERIODS) snapshots.delete(snapshots.keys().next().value);
  }

  try {
    const saved = JSON.parse(storage?.getItem(storageKey) || 'null');
    if (saved?.version === CACHE_VERSION && Array.isArray(saved.snapshots)) {
      for (const snapshot of saved.snapshots.slice(-MAX_CACHED_PERIODS)) {
        if (!validHours(snapshot?.hours) || !Number.isFinite(snapshot.receivedAt) || !Array.isArray(snapshot.noticias)) continue;
        snapshots.set(snapshot.hours, { ...snapshot, noticias: snapshot.noticias.slice(0, NEWS_LIMIT) });
      }
    }
  } catch { /* Browsers can disable local storage. The memory cache still works. */ }
  prune();

  function getCached(hours) {
    prune();
    const snapshot = snapshots.get(Number(hours));
    if (!snapshot) return [];
    const cutoff = now() - Number(hours) * 3600000;
    return normalizeNews(snapshot).filter(item => !Number.isFinite(Date.parse(item.date)) || Date.parse(item.date) >= cutoff);
  }

  function persist() {
    prune();
    try {
      storage?.setItem(storageKey, JSON.stringify({ version: CACHE_VERSION, snapshots: [...snapshots.values()] }));
    } catch { /* Quota or disabled storage. */ }
  }

  async function load(hours, { signal, onUpdate = () => {} } = {}) {
    if (signal?.aborted) return;
    const period = Number(hours);
    const emit = (loading, error = null) => {
      if (signal?.aborted) return;
      const data = getCached(period);
      const snapshot = snapshots.get(period);
      onUpdate({ data: snapshot ? data : null, loading, error,
        updatedAt: snapshot ? new Date(snapshot.receivedAt) : null });
    };
    emit(true);
    try {
      if (!validHours(period)) throw new ApiError('El período de noticias debe estar entre 1 y 720 horas.');
      const url = buildApiUrl(baseUrl, 'news/getNews', { limite: NEWS_LIMIT, horas: period }, pageUrl);
      const payload = await fetchJson(url, { signal, fetchImpl });
      if (signal?.aborted) return;
      // Validate before replacing the last successful response for this period.
      normalizeNews(payload);
      snapshots.delete(period);
      snapshots.set(period, { hours: period, receivedAt: now(), noticias: payload.noticias.slice(0, NEWS_LIMIT) });
      persist();
      emit(false);
    } catch (error) {
      if (signal?.aborted || error.name === 'AbortError') return;
      emit(false, error);
    }
  }

  return { load, getCached };
}
