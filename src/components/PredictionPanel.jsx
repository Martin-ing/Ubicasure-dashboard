import { useState } from 'react';
import { Sparkles, CarFront, ShieldAlert, Flame, LoaderCircle, AlertCircle, MapPin } from 'lucide-react';
import usePredictions from '../hooks/usePredictions.js';
import { formatLocalDate, guatemalaToday } from '../lib/api.mjs';
import { CAPITAL_ZONES, PREDICTION_TYPES, predictionQuery, predictionErrorMessage } from '../lib/predictions.mjs';

const icons = { hubo_transito: CarFront, hubo_delito: ShieldAlert, hubo_incendio: Flame };
const percentage = value => `${new Intl.NumberFormat('es-GT', { maximumFractionDigits: 1 }).format(value * 100)}%`;

export default function PredictionPanel({ selectedZone, onSelectZone, onExploreZone }) {
  const [date, setDate] = useState(() => guatemalaToday());
  const [days, setDays] = useState(1);
  const [submitted, setSubmitted] = useState(() => ({ date: guatemalaToday(), days: 1 }));
  const [formError, setFormError] = useState('');
  const [activeDay, setActiveDay] = useState(0);
  const [activeType, setActiveType] = useState(PREDICTION_TYPES[0].key);
  const query = predictionQuery({ zone: selectedZone, date: submitted.date, days: submitted.days });
  const { data, loading, error, updatedAt, reload } = usePredictions(query);
  const dayIndex = data && activeDay < data.days.length ? activeDay : 0;
  const selectedDay = data?.days[dayIndex];
  const selectedType = PREDICTION_TYPES.find(type => type.key === activeType);
  const TypeIcon = icons[activeType];
  const unsaved = date !== submitted.date || days !== submitted.days;

  function submit(event) {
    event.preventDefault();
    try { predictionQuery({ zone: selectedZone, date, days }); }
    catch (validation) { setFormError(validation.message); return; }
    setFormError(''); setActiveDay(0);
    if (date === submitted.date && days === submitted.days) reload();
    else setSubmitted({ date, days });
  }
  return (
    <section className="prediction-card" id="predictions" aria-labelledby="prediction-title">
      <div className="prediction-heading"><span className="prediction-icon"><Sparkles size={20} /></span><div><span className="section-eyebrow">ANTICIPA LO QUE PUEDE PASAR</span><h2 id="prediction-title">Predicción de incidentes</h2><p>Consulta señales por zona y horario.</p></div><button type="button" className="prediction-map-link" onClick={onExploreZone} aria-label={`Ver zona ${selectedZone} en el mapa`} title={`Ver zona ${selectedZone} en el mapa`}><MapPin size={16} /></button></div>
      <form className="prediction-form" onSubmit={submit}>
        <label>Zona<select value={selectedZone} onChange={event => { setActiveDay(0); onSelectZone(Number(event.target.value)); }}>{CAPITAL_ZONES.map(zone => <option key={zone} value={zone}>Zona {zone}</option>)}</select></label>
        <label>Fecha inicial<input type="date" value={date} required onChange={event => setDate(event.target.value)} /></label>
        <label>Período<select value={days} onChange={event => setDays(Number(event.target.value))}>{Array.from({ length: 7 }, (_, index) => index + 1).map(number => <option key={number} value={number}>{number} {number === 1 ? 'día' : 'días'}</option>)}</select></label>
        <button type="submit" className="prediction-submit" disabled={loading}>{loading ? <LoaderCircle size={16} className="is-spinning" /> : <Sparkles size={16} />}{loading ? 'Consultando' : 'Consultar'}</button>
      </form>
      {formError && <p className="form-error" role="alert">{formError}</p>}
      {unsaved && !formError && <p className="prediction-draft">Pulsa Consultar para aplicar la nueva fecha o período.</p>}
      {loading && !data && <div className="remote-empty prediction-loading" role="status"><LoaderCircle size={24} className="is-spinning" /><strong>Preparando la predicción de la zona {selectedZone}</strong><span>Consultando las cuatro franjas horarias de cada día.</span></div>}
      {error && <div className="remote-error" role="alert"><AlertCircle size={19} /><div><strong>No se pudo obtener la predicción</strong><p>{predictionErrorMessage(error)}</p>{data && <p>Los resultados visibles corresponden a la última consulta recibida.</p>}<button type="button" onClick={reload} disabled={loading}>Reintentar</button></div></div>}
      {data && <div className="prediction-results" aria-busy={loading}>
        <div className="prediction-days" role="group" aria-label="Día de la predicción">{data.days.map((day, index) => <button type="button" key={day.date} aria-label={formatLocalDate(day.date, { weekday: 'long', day: 'numeric', month: 'long' })} aria-pressed={index === dayIndex} onClick={() => setActiveDay(index)}><span>{formatLocalDate(day.date, { weekday: 'short' }).replace('.', '')}</span><strong>{formatLocalDate(day.date, { day: 'numeric', month: 'short' })}</strong></button>)}</div>
        <label className="prediction-type-picker"><span className="prediction-type-caption"><span><TypeIcon size={14} />Tipo de incidente</span><span className="prediction-type-summary" aria-live="polite" title={`${data.totals.byType[activeType]} de ${data.totals.slots} franjas con señal en el período consultado`}><strong>{data.totals.byType[activeType]}/{data.totals.slots}</strong> con señal</span></span><select aria-label="Tipo de incidente" value={activeType} onChange={event => setActiveType(event.target.value)}>{PREDICTION_TYPES.map(type => <option value={type.key} key={type.key}>{type.label}</option>)}</select></label>
        <div className="prediction-table-wrap"><table className="prediction-table"><caption>Zona {selectedZone} · {selectedType.label} · {formatLocalDate(selectedDay.date, { day: 'numeric', month: 'long' })} · Hora de Guatemala</caption><thead><tr><th scope="col">Horario</th><th scope="col">{selectedType.label}</th></tr></thead><tbody>
          {selectedDay.slots.map(slot => { const result = slot.predicciones[activeType]; return <tr key={slot.franja_horaria}><th scope="row">{slot.franja_horaria.slice(0, 2)}:00<br /><span>{slot.franja_horaria.slice(3)}:00</span></th><td><div className="prediction-slot-meta"><span className={`prediction-decision ${result.ocurrira ? 'has-signal' : ''}`}>{result.ocurrira ? 'Con señal' : 'Sin señal'}</span><small>Umbral {percentage(result.umbral)}</small></div><span className="prediction-score">Puntuación <strong>{percentage(result.score)}</strong></span><span className="prediction-score-track" aria-hidden="true"><i style={{ width: `${result.score * 100}%` }} /></span></td></tr>; })}
        </tbody></table></div>
        <p className="prediction-note" title="Una señal indica que el modelo prevé ese tipo de evento en esa franja. El total cuenta señales por horario y la puntuación no se presenta como una probabilidad calibrada.">Señales del modelo, no incidentes confirmados.<span className="prediction-note-extra"> La puntuación no equivale a probabilidad.</span></p>
        {updatedAt && <p className="prediction-updated">Consulta recibida {formatLocalDate(updatedAt, { dateStyle: 'medium', timeStyle: 'short' })}</p>}
      </div>}
    </section>
  );
}
