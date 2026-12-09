import { ApiError, safeExternalUrl } from './api.mjs';

export const NEWS_LIMIT = 100;
export const NEWS_REFRESH_MS = 120000;

// News summaries can contain RSS markup. Always render them as plain text.
export function newsText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (match, entity) => {
      const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
      const key = entity.toLowerCase();
      if (named[key]) return named[key];
      const code = key.startsWith('#x') ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code) : ' ';
    }).replace(/\s+/g, ' ').trim();
}

export function normalizeNews(payload) {
  if (!payload || !Array.isArray(payload.noticias)) throw new ApiError('La respuesta de noticias está incompleta.', 502);
  const entries = new Map();
  for (const item of payload.noticias) {
    if (!item || typeof item !== 'object') continue;
    const title = newsText(item.titulo);
    const summary = newsText(item.resumen);
    if (!title && !summary) continue;
    const url = safeExternalUrl(item.url);
    const id = String(item.id || url || `${item.fuente}:${title}:${item.fechaIso}`);
    if (entries.has(id)) continue;
    entries.set(id, {
      id, url, title: title || summary.slice(0, 140), summary,
      source: newsText(item.fuente) || (item.origen === 'x' ? 'X' : 'Fuente sin especificar'),
      origin: ['rss', 'x'].includes(item.origen) ? item.origen : '',
      date: item.fechaIso || null,
      categories: Array.isArray(item.categorias) ? item.categorias.map(newsText).filter(Boolean) : [],
      type: newsText(item.tipo), location: newsText(item.ubicacion),
    });
  }
  return [...entries.values()].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
}

const normalized = value => String(value).normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();

export function newsMentionsZone(news, zone) {
  const location = normalized(news.location);
  const text = normalized(`${news.title} ${news.summary}`);
  const explicitZone = new RegExp(`\\b(?:zona\\s*|z\\s*0?)${Number(zone)}(?!\\d)`, 'i');
  const otherTown = /\b(mixco|villa nueva|villa canales|amatitlan|san miguel petapa|santa catarina pinula|san jose pinula)\b/;
  // A bare zone in another municipality must not be presented as a capital match.
  if (otherTown.test(location)) return false;
  if (explicitZone.test(location)) return true;
  if (otherTown.test(text)) return false;
  return explicitZone.test(text);
}

export function filterNews(items, { origin = 'all', category = 'all', zone = null } = {}) {
  return items.filter(item => (origin === 'all' || item.origin === origin)
    && (category === 'all' || item.categories.includes(category) || item.type === category)
    && (zone == null || newsMentionsZone(item, zone)));
}
