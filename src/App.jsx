import { useEffect, useMemo, useRef, useState } from 'react';
import { TriangleAlert, Map, ArrowLeft, MapPin, Radio, ArrowUpRight, X } from 'lucide-react';
import TerritoryMap from './components/TerritoryMap.jsx';
import NewsPanel from './components/NewsPanel.jsx';
import PredictionPanel from './components/PredictionPanel.jsx';
import AlertDetails from './components/AlertDetails.jsx';
import useAlerts from './hooks/useAlerts.js';
import { indexAlertTerritories } from './lib/alerts.mjs';
import { levelFromHash, ROUTES, VIEW_META } from './lib/navigation.mjs';
import departments from './data/departments.json';
import municipalities from './data/municipalities.json';
import zones from './data/zones.json';

const collections = [departments, municipalities, zones];

export default function App() {
  const [level, setLevel] = useState(() => levelFromHash(window.location.hash));
  const [showSources, setShowSources] = useState(false);
  const [selectedTerritory, setSelectedTerritory] = useState(null);
  const [selectedZone, setSelectedZone] = useState(1);
  const { alerts, status, lastUpdate } = useAlerts();
  const territoryIndex = useMemo(() => indexAlertTerritories(alerts, collections), [alerts]);
  const selectedAlerts = selectedTerritory
    ? territoryIndex.groups[selectedTerritory.level].get(selectedTerritory.id) || [] : [];
  const statusText = status === 'live' ? 'En tiempo real'
    : status === 'configuration-error' ? 'Revisa la dirección del servidor'
    : status === 'reconnecting' ? 'Reconectando'
    : status === 'syncing' ? 'Sincronizando alertas' : 'Conectando';
  const headingRef = useRef(null);
  const sourceDialog = useRef(null);
  const firstRender = useRef(true);
  const meta = VIEW_META[level];

  useEffect(() => {
    const updateLevel = () => setLevel(levelFromHash(window.location.hash));
    window.addEventListener('hashchange', updateLevel);
    return () => window.removeEventListener('hashchange', updateLevel);
  }, []);
  useEffect(() => {
    document.title = `${meta.title} · Ubicasure`;
    if (firstRender.current) { firstRender.current = false; return; }
    headingRef.current?.focus({ preventScroll: true });
  }, [level, meta.title]);
  useEffect(() => {
    const dialog = sourceDialog.current;
    if (showSources && !dialog.open) dialog.showModal();
    if (!showSources && dialog.open) dialog.close();
  }, [showSources]);

  function navigate(nextLevel) { window.location.hash = ROUTES[nextLevel]; }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main" onClick={event => { event.preventDefault(); document.getElementById('main').focus(); }}>Saltar al contenido</a>
      <header className="topbar">
        <div className="topbar-inner">
          <a href={ROUTES[0]} className="brand" aria-label="Ubicasure, inicio"><span className="brand-icon"><TriangleAlert size={29} strokeWidth={1.9} /></span><span>ubicasure<span className="brand-dot">.</span></span></a>
          <span className="header-divider" />
          <span className="header-caption">Dashboard</span>
          <nav className="header-nav" aria-label="Navegación principal"><a href={ROUTES[0]} className="nav-active"><Map size={16} /> Vista territorial</a></nav>
          <div className="country-label"><span className="flag-guatemala" aria-hidden="true" /><span>Guatemala</span></div>
        </div>
      </header>
      <main id="main" className="main-content" tabIndex={-1}>
        <div className="dashboard-grid">
          <section className="map-card" aria-labelledby="view-heading">
            <div className="map-heading">
              {level > 0 && <button type="button" className="back-button" onClick={() => navigate(level - 1)} aria-label={`Volver a ${VIEW_META[level - 1].title}`} title={`Volver a ${VIEW_META[level - 1].title}`}><ArrowLeft size={21} aria-hidden="true" /></button>}
              <h2 ref={headingRef} id="view-heading" tabIndex={-1}>{meta.title}</h2>
            </div>
            <div className={`alerts-status-bar ${status === 'live' ? 'is-live' : ''}`}>
              <span className="alerts-connection" role="status"><Radio size={14} /><span>{statusText}</span></span>
              <span className="alerts-total">{alerts.size} {alerts.size === 1 ? 'alerta activa' : 'alertas activas'}</span>
              {lastUpdate && <time className="alerts-last-update" dateTime={lastUpdate.toISOString()}>Actualizado {lastUpdate.toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit' })}</time>}
              {status === 'reconnecting' && lastUpdate && <span className="alerts-sync-note">Últimos datos recibidos</span>}
            </div>
            <TerritoryMap key={level} collection={collections[level]} level={level}
              selectedZone={selectedZone} onSelectZone={setSelectedZone}
              alertGroups={territoryIndex.groups[level]}
              onSelectAlerts={region => setSelectedTerritory({ level, id: region.properties.id, name: region.properties.name })}
              onEnter={() => navigate(Math.min(level + 1, 2))} />
            {territoryIndex.withoutZone > 0 && <p className="unlocated-alerts"><MapPin size={13} />{territoryIndex.withoutZone} {territoryIndex.withoutZone === 1 ? 'alerta no coincide' : 'alertas no coinciden'} con los límites de las zonas disponibles.</p>}
          </section>
          <NewsPanel selectedZone={selectedZone} />
          <PredictionPanel selectedZone={selectedZone} onSelectZone={setSelectedZone} onExploreZone={() => { navigate(2); document.getElementById('view-heading')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }} />
        </div>
      </main>
      <AlertDetails selection={selectedTerritory} alerts={selectedAlerts} locations={territoryIndex.locations}
        stale={status !== 'live'} onClose={() => setSelectedTerritory(null)} />
      <dialog ref={sourceDialog} className="sources-dialog" onCancel={() => setShowSources(false)} onClose={() => setShowSources(false)} onClick={e => { if (e.target === e.currentTarget) setShowSources(false); }} aria-labelledby="sources-title">
        <div className="dialog-content"><button className="dialog-close" onClick={() => setShowSources(false)} aria-label="Cerrar información"><X size={19} /></button><span className="section-eyebrow">CARTOGRAFÍA</span><h2 id="sources-title">Información del mapa</h2><p>Los mapas representan límites geográficos. Los colores distinguen los territorios disponibles para explorar y no indican niveles de riesgo.</p><a href="https://www.geovisitguatemala.gt/arcgis/rest/services/MunicipiosINE/MapServer/0" target="_blank" rel="noreferrer">Departamentos y municipios · GeoVisit Guatemala <ArrowUpRight size={16} /></a><a href="https://services7.arcgis.com/O7XLMxjrpq2z0nQl/ArcGIS/rest/services/Zonas_municipios_Guatemala/FeatureServer/0" target="_blank" rel="noreferrer">Zonas de la capital · Capa cartográfica en ArcGIS <ArrowUpRight size={16} /></a><p className="source-caption">Geometrías simplificadas para visualización. La capital contiene 22 zonas: 1–19, 21, 24 y 25. Datos consultados el 9 de octubre de 2026.</p></div>
      </dialog>
    </div>
  );
}
