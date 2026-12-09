// One connection per mounted dashboard. Reconnects always request a new snapshot.
export function connectAlerts({ url, onMessage, onStatus, WebSocketImpl = globalThis.WebSocket,
  timers = globalThis, now = Date.now, random = Math.random }) {
  let socket;
  let disposed = false;
  let retry;
  let watchdog;
  let attempts = 0;
  let lastMessage = now();
  let connectedAt = now();
  let synchronized = false;

  function scheduleRetry() {
    if (disposed || retry != null) return;
    onStatus('reconnecting');
    const delay = Math.min(30000, 1000 * 2 ** Math.min(attempts++, 5)) * (1 + random() * 0.2);
    retry = timers.setTimeout(() => { retry = null; connect(); }, delay);
  }

  function connect() {
    if (disposed) return;
    onStatus(attempts ? 'reconnecting' : 'connecting');
    synchronized = false;
    connectedAt = lastMessage = now();
    try { socket = new WebSocketImpl(url); }
    catch { scheduleRetry(); return; }
    const current = socket;
    current.onopen = () => {
      if (!disposed && socket === current) { lastMessage = now(); onStatus('syncing'); }
    };
    current.onmessage = event => {
      if (disposed || socket !== current) return;
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message?.type === 'alerts.error') { onStatus('reconnecting'); current.close(); return; }
      if (!['alerts.snapshot', 'alerts.upsert', 'alerts.removed', 'alerts.heartbeat'].includes(message?.type)) return;
      lastMessage = now();
      if (message.type === 'alerts.snapshot' && Array.isArray(message.alerts)) {
        synchronized = true;
        attempts = 0;
        onStatus('live');
      }
      onMessage(message);
    };
    current.onclose = () => { if (socket === current) scheduleRetry(); };
    current.onerror = () => { if (!disposed && socket === current) { current.close(); scheduleRetry(); } };
  }

  watchdog = timers.setInterval(() => {
    if (!socket || retry != null || disposed) return;
    if ((!synchronized && now() - connectedAt > 20000) || now() - lastMessage > 70000) {
      socket.close();
      scheduleRetry();
    }
  }, 5000);
  connect();
  return () => {
    disposed = true;
    timers.clearTimeout(retry);
    timers.clearInterval(watchdog);
    if (socket) {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      socket.close();
    }
  };
}
