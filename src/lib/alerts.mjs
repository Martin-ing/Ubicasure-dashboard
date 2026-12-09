import { findTerritory } from './geography.mjs';

const arrayValue = value => {
  if (Array.isArray(value)) return value;
  try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; }
  catch { return []; }
};

export function normalizeAlert(value) {
  if (!value || value.alertId == null || String(value.alertId).trim() === '') return null;
  const latitude = value.latitude === '' || value.latitude == null ? NaN : Number(value.latitude);
  const longitude = value.longitude === '' || value.longitude == null ? NaN : Number(value.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return {
    ...value, alertId: String(value.alertId), latitude, longitude,
    images: arrayValue(value.images), analysis: arrayValue(value.analysis),
    attendingStations: arrayValue(value.attendingStations),
  };
}

const inactive = value => value === false || value === 0 || value === '0';

export function applyAlertMessage(current, message) {
  if (!message || typeof message !== 'object') return current;
  if (message.type === 'alerts.snapshot' && Array.isArray(message.alerts)) {
    const next = new Map();
    for (const value of message.alerts) {
      const alert = normalizeAlert(value);
      if (alert && !inactive(alert.active)) next.set(alert.alertId, alert);
    }
    return next;
  }
  if (message.type === 'alerts.upsert') {
    if (message.alert?.alertId != null && inactive(message.alert.active)) {
      const next = new Map(current);
      next.delete(String(message.alert.alertId));
      return next;
    }
    const alert = normalizeAlert(message.alert);
    if (!alert) return current;
    const next = new Map(current);
    next.set(alert.alertId, alert);
    return next;
  }
  if (message.type === 'alerts.removed' && Array.isArray(message.alertIds)) {
    const next = new Map(current);
    for (const id of message.alertIds) next.delete(String(id));
    return next;
  }
  return current;
}

export function locateAlert(alert, layers) {
  const [departments, municipalities, zones] = layers;
  const zone = findTerritory(zones, alert.longitude, alert.latitude);
  // The independent zone and municipality layers have slightly different
  // borders. A capital zone provides the authoritative parent hierarchy.
  if (zone) return { departmentId: '01', municipalityId: '0101', zoneId: zone.properties.id, zoneName: zone.properties.name };
  const municipality = findTerritory(municipalities, alert.longitude, alert.latitude);
  const department = municipality ? '01' : findTerritory(departments, alert.longitude, alert.latitude)?.properties.id;
  return { departmentId: department || null, municipalityId: municipality?.properties.id || null, zoneId: null, zoneName: null };
}

export function indexAlertTerritories(alerts, layers) {
  const groups = [new Map(), new Map(), new Map()];
  const locations = new Map();
  let withoutZone = 0;
  for (const alert of alerts.values()) {
    const location = locateAlert(alert, layers);
    locations.set(alert.alertId, location);
    if (!location.zoneId) withoutZone += 1;
    [location.departmentId, location.municipalityId, location.zoneId].forEach((id, level) => {
      if (!id) return;
      if (!groups[level].has(id)) groups[level].set(id, []);
      groups[level].get(id).push(alert);
    });
  }
  return { groups, locations, withoutZone };
}

export function buildAlertsSocketUrl(apiUrl, pageUrl = 'http://localhost:4173') {
  const base = String(apiUrl || '').trim() || 'http://localhost:8080';
  const url = new URL(base, pageUrl);
  if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) throw new Error('La URL del backend no es válida.');
  url.protocol = url.protocol === 'https:' || url.protocol === 'wss:' ? 'wss:' : 'ws:';
  url.pathname = `${url.pathname.replace(/\/$/, '')}/alerts/stream`;
  url.search = '';
  url.hash = '';
  return url.toString();
}

export function safeImageUrl(value) {
  if (typeof value !== 'string') return null;
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : null; }
  catch { return null; }
}
