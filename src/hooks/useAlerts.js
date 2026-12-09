import { useEffect, useState } from 'react';
import { applyAlertMessage, buildAlertsSocketUrl } from '../lib/alerts.mjs';
import { connectAlerts } from '../lib/alertConnection.mjs';

export default function useAlerts() {
  const [alerts, setAlerts] = useState(() => new Map());
  const [status, setStatus] = useState('connecting');
  const [lastUpdate, setLastUpdate] = useState(null);
  useEffect(() => {
    let url;
    try { url = buildAlertsSocketUrl(import.meta.env.VITE_API_URL, window.location.href); }
    catch { setStatus('configuration-error'); return; }
    return connectAlerts({
      url,
      onStatus: setStatus,
      onMessage: message => {
        if (message.type === 'alerts.heartbeat') return;
        setAlerts(current => applyAlertMessage(current, message));
        setLastUpdate(new Date());
      },
    });
  }, []);
  return { alerts, status, lastUpdate };
}
