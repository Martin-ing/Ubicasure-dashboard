import { useEffect, useRef } from 'react';
import { MapPin, TriangleAlert, X, ExternalLink } from 'lucide-react';
import { safeImageUrl } from '../lib/alerts.mjs';

function formatDate(value) {
  if (!value) return 'Fecha no disponible';
  // MySQL DATETIME strings from this API use UTC.
  const normalized = typeof value === 'string' && /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(?:\.\d+)?$/.test(value)
    ? `${value.replace(' ', 'T')}Z` : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? 'Fecha no disponible'
    : date.toLocaleString('es-GT', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guatemala' });
}

export default function AlertDetails({ selection, alerts, locations, stale, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    if (selection && !element.open) element.showModal();
    if (!selection && element.open) element.close();
  }, [selection]);

  return (
    <dialog ref={dialog} className="alert-dialog" aria-labelledby="alerts-dialog-title"
      onCancel={onClose} onClose={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="alert-dialog-content">
        <button type="button" className="dialog-close" onClick={onClose} aria-label="Cerrar alertas"><X size={20} /></button>
        <span className="alert-dialog-icon"><TriangleAlert size={23} /></span>
        <span className="section-eyebrow">ALERTAS ACTIVAS</span>
        <h2 id="alerts-dialog-title">{selection?.name || 'Alertas'}</h2>
        <p className="alert-dialog-caption">{alerts.length} {alerts.length === 1 ? 'alerta en este territorio' : 'alertas en este territorio'}</p>
        {stale && <p className="alerts-stale-note" role="status">Reconectando. Se muestran los últimos datos recibidos.</p>}
        {!alerts.length && <div className="alerts-empty">Ya no hay alertas activas en este territorio.</div>}
        <div className="alert-list">
          {alerts.map((alert, index) => {
            const location = locations.get(alert.alertId);
            const images = alert.images.map(safeImageUrl).filter(Boolean);
            const analyzed = alert.analysis.some(result => typeof result?.incident_detected === 'boolean');
            const incident = alert.analysis.some(result => result?.incident_detected === true);
            return (
              <details className="alert-item" key={alert.alertId} open={index === 0}>
                <summary><span className="alert-item-symbol"><TriangleAlert size={17} /></span><span><strong>Alerta #{alert.alertId}</strong><small>{location?.zoneName || 'Sin zona identificada'}</small></span><span className="alert-item-time">{formatDate(alert.fechaCreacion)}</span></summary>
                <div className="alert-item-body">
                  <dl className="alert-fields">
                    <div><dt><MapPin size={13} /> Latitud</dt><dd>{alert.latitude.toFixed(6)}</dd></div>
                    <div><dt>Longitud</dt><dd>{alert.longitude.toFixed(6)}</dd></div>
                    <div><dt>Confiabilidad</dt><dd>{alert.reliability != null && Number.isFinite(Number(alert.reliability)) ? `${alert.reliability}%` : 'No disponible'}</dd></div>
                    <div><dt>Análisis de imágenes</dt><dd>{analyzed ? incident ? 'Incidente detectado' : 'Sin incidentes detectados' : 'Sin análisis disponible'}</dd></div>
                  </dl>
                  {alert.attendingStations.length > 0 && <p className="alert-stations"><strong>Estaciones atendiendo</strong>{alert.attendingStations.join(', ')}</p>}
                  {images.length > 0 && <div className="alert-images">{images.map((url, imageIndex) => <a href={url} target="_blank" rel="noopener noreferrer" key={`${url}-${imageIndex}`}><img src={url} alt={`Imagen ${imageIndex + 1} de la alerta ${alert.alertId}`} loading="lazy" referrerPolicy="no-referrer" /><span>Ver imagen <ExternalLink size={12} /></span></a>)}</div>}
                </div>
              </details>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
