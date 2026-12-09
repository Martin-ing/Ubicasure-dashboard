export class ApiError extends Error {
  constructor(message, status = 0) { super(message); this.name = 'ApiError'; this.status = status; }
}

export function buildApiUrl(base, path, parameters = {}, pageUrl = 'http://localhost:4173') {
  let url;
  try { url = new URL(String(base || '').trim() || 'http://localhost:8080', pageUrl); }
  catch { throw new ApiError('Revisa la dirección del backend en la configuración.'); }
  if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol) || url.username || url.password) {
    throw new ApiError('La dirección del backend no es válida.');
  }
  if (url.protocol === 'ws:') url.protocol = 'http:';
  if (url.protocol === 'wss:') url.protocol = 'https:';
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;
  url.search = '';
  url.hash = '';
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  return url.href;
}

export async function fetchJson(url, { signal, timeoutMs = 15000, fetchImpl = globalThis.fetch } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
  try {
    const response = await fetchImpl(url, {
      method: 'GET', signal: controller.signal, credentials: 'omit', headers: { Accept: 'application/json' },
    });
    let payload;
    try { payload = await response.json(); }
    catch {
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      throw new ApiError('El servidor devolvió una respuesta que no se pudo leer.', response.status);
    }
    if (!response.ok) throw new ApiError(typeof payload?.error === 'string' ? payload.error : 'No fue posible completar la consulta.', response.status);
    return payload;
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (timedOut) throw new ApiError('La consulta tardó demasiado. Intenta nuevamente.', 504);
    if (error instanceof ApiError) throw error;
    throw new ApiError('No se pudo conectar con el servidor. Revisa tu conexión e intenta nuevamente.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export function safeExternalUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function guatemalaToday(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Guatemala', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function formatLocalDate(value, options = {}) {
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00-06:00`) : new Date(value);
  return value && !Number.isNaN(date.getTime())
    ? date.toLocaleString('es-GT', { timeZone: 'America/Guatemala', ...options }) : 'Fecha no disponible';
}
