import { ApiError } from './api.mjs';

export const TIME_SLOTS = ['00-06', '06-12', '12-18', '18-24'];
export const PREDICTION_TYPES = [
  { key: 'hubo_transito', label: 'Tránsito', shortLabel: 'Tránsito' },
  { key: 'hubo_delito', label: 'Delitos', shortLabel: 'Delitos' },
];
export const CAPITAL_ZONES = [...Array.from({ length: 19 }, (_, index) => index + 1), 21, 24, 25];

export function predictionQuery({ zone, date, days }) {
  if (!CAPITAL_ZONES.includes(Number(zone))) throw new ApiError('Selecciona una zona de la capital.', 400);
  const parsed = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== date) throw new ApiError('Selecciona una fecha válida.', 400);
  if (!/^[1-7]$/.test(String(days))) throw new ApiError('Selecciona un período entre uno y siete días.', 400);
  return { zona: Number(zone), fecha: date, dias: Number(days) };
}

export function normalizePrediction(payload, query) {
  const invalid = () => { throw new ApiError('El servicio devolvió una predicción incompleta. Intenta nuevamente.', 502); };
  if (!payload || payload.zona !== query.zona || !Array.isArray(payload.dias) || payload.dias.length !== query.dias
    || payload.periodo?.desde !== query.fecha || payload.periodo?.dias !== query.dias) invalid();
  const totals = { byType: Object.fromEntries(PREDICTION_TYPES.map(type => [type.key, 0])), signals: 0, slotsWithSignal: 0, slots: 0 };
  const days = payload.dias.map((day, index) => {
    const expected = new Date(Date.parse(`${query.fecha}T00:00:00Z`) + index * 86400000).toISOString().slice(0, 10);
    if (day?.fecha !== expected || !Array.isArray(day.franjas) || day.franjas.length !== 4) invalid();
    const slots = TIME_SLOTS.map(slot => {
      const matches = day.franjas.filter(row => row?.franja_horaria === slot);
      if (matches.length !== 1) invalid();
      const row = matches[0];
      let hasSignal = false;
      for (const { key } of PREDICTION_TYPES) {
        const pred = row.predicciones?.[key];
        if (typeof pred?.ocurrira !== 'boolean' || !Number.isFinite(pred.score) || pred.score < 0 || pred.score > 1
          || !Number.isFinite(pred.umbral) || pred.umbral < 0 || pred.umbral > 1) invalid();
        // Preserve the model's boolean. Rounded scores can equal the threshold.
        if (pred.ocurrira) { totals.signals++; totals.byType[key]++; hasSignal = true; }
      }
      totals.slots++;
      if (hasSignal) totals.slotsWithSignal++;
      return row;
    });
    return { date: day.fecha, slots };
  });
  return { zone: payload.zona, location: payload.ubicacion, period: payload.periodo, days, totals };
}

export function predictionErrorMessage(error) {
  if (error?.status === 422) return 'El modelo no tiene una predicción disponible para esa zona o fecha.';
  if (error?.status === 503) return 'El servicio de predicción no está disponible en este momento.';
  if (error?.status === 504) return 'La predicción tardó demasiado. Intenta nuevamente.';
  return error?.message || 'No fue posible consultar la predicción.';
}
