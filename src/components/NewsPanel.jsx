import { useMemo, useState } from 'react';
import { Newspaper, RefreshCw, ArrowUpRight, MapPin, AlertCircle, LoaderCircle } from 'lucide-react';
import useNews from '../hooks/useNews.js';
import { filterNews, NEWS_LIMIT } from '../lib/news.mjs';
import { formatLocalDate } from '../lib/api.mjs';

export default function NewsPanel({ selectedZone }) {
  const [hours, setHours] = useState(48);
  const [origin, setOrigin] = useState('all');
  const [category, setCategory] = useState('all');
  const [scope, setScope] = useState('all');
  const { data, loading, error, updatedAt, reload } = useNews(hours);
  const items = data || [];
  const categories = useMemo(() => [...new Set(items.flatMap(item => [...item.categories, item.type].filter(Boolean)))].sort(), [data]);
  const activeCategory = categories.includes(category) ? category : 'all';
  const filtered = filterNews(items, { origin, category: activeCategory, zone: scope === 'zone' ? selectedZone : null });
  return (
    <aside className="news-card news-card--live" aria-labelledby="news-title">
      <div className="news-heading"><div className="panel-heading"><Newspaper size={19} /><h2 id="news-title">Noticias</h2></div><button type="button" className="icon-refresh" onClick={reload} disabled={loading} aria-label="Actualizar noticias" title="Actualizar noticias"><RefreshCw size={16} className={loading ? 'is-spinning' : ''} /></button></div>
      <div className="news-filters">
        <label>Período<select value={hours} onChange={event => setHours(Number(event.target.value))}><option value={24}>Últimas 24 horas</option><option value={48}>Últimas 48 horas</option><option value={168}>Últimos 7 días</option><option value={720}>Últimos 30 días</option></select></label>
        <label>Origen<select value={origin} onChange={event => setOrigin(event.target.value)}><option value="all">Todos</option><option value="rss">RSS</option><option value="x">X</option></select></label>
        <label className="news-category-filter">Categoría<select value={activeCategory} onChange={event => setCategory(event.target.value)}><option value="all">Todas las categorías</option>{categories.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
      </div>
      <div className="news-scope" role="group" aria-label="Filtrar noticias por ubicación"><button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>Todas</button><button type="button" aria-pressed={scope === 'zone'} onClick={() => setScope('zone')}><MapPin size={12} />Zona {selectedZone}</button></div>
      {scope === 'zone' && <p className="news-scope-note">Coincidencias por zona en el texto o la ubicación de la noticia.</p>}
      {error && <div className="remote-error news-error" role="alert"><AlertCircle size={17} /><div><strong>No se pudieron actualizar las noticias</strong><p>{error.message}</p>{data && <p>Se conserva la última consulta recibida.</p>}<button type="button" onClick={reload} disabled={loading}>Reintentar</button></div></div>}
      {loading && !data && <div className="remote-empty" role="status"><LoaderCircle size={22} className="is-spinning" /><strong>Consultando noticias</strong><span>Cargando las publicaciones disponibles para este período.</span></div>}
      {loading && data && <p className="news-collection-status" role="status"><LoaderCircle size={13} className="is-spinning" />Actualizando noticias.</p>}
      {!loading && !error && filtered.length === 0 && <div className="remote-empty"><Newspaper size={28} /><strong>{items.length ? 'Sin coincidencias' : 'Todavía no hay noticias'}</strong><span>{items.length ? 'Prueba otra categoría, origen o ubicación.' : 'No hay publicaciones guardadas para este período.'}</span></div>}
      {filtered.length > 0 && <div className="news-list" aria-busy={loading}>{filtered.map(item => <article className="news-item" key={item.id}>
        <div className="news-item-meta"><span>{item.source}</span>{item.origin && <span className="news-origin">{item.origin === 'rss' ? 'RSS' : 'X'}</span>}</div>
        <h3>{item.url ? <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}<ArrowUpRight size={14} /></a> : item.title}</h3>
        {item.summary && item.summary !== item.title && <p className="news-summary">{item.summary}</p>}
        {item.location && <p className="news-item-location"><MapPin size={11} />{item.location}</p>}
        {item.categories.length > 0 && <div className="news-tags">{item.categories.slice(0, 2).map(tag => <span key={tag}>{tag}</span>)}</div>}
        <time dateTime={Number.isFinite(Date.parse(item.date)) ? item.date : undefined}>{formatLocalDate(item.date, { dateStyle: 'medium', timeStyle: 'short' })}</time>
      </article>)}</div>}
      <div className="news-live-footer"><span>{filtered.length} {filtered.length === 1 ? 'noticia' : 'noticias'}{items.length >= NEWS_LIMIT ? ' de las 100 más recientes' : ''}</span>{updatedAt && <time dateTime={updatedAt.toISOString()}>Actualizado {formatLocalDate(updatedAt, { hour: '2-digit', minute: '2-digit' })}</time>}</div>
    </aside>
  );
}
