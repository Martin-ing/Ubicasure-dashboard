import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Minus, Scan, ArrowUpRight, MousePointer2, Layers3, Move, MapPin, TriangleAlert } from 'lucide-react';
import { buildMap } from '../lib/geography.mjs';
import { placeMapLabels } from '../lib/mapLabels.mjs';
import { canEnter, VIEW_META } from '../lib/navigation.mjs';

const WIDTH = 880;
const HEIGHT = 580;

export default function TerritoryMap({ collection, level, onEnter, alertGroups = new Map(), onSelectAlerts, selectedZone, onSelectZone }) {
  const regions = useMemo(() => buildMap(collection, WIDTH, HEIGHT), [collection]);
  const [hovered, setHovered] = useState(null);
  const [focusedZone, setFocusedZone] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [mapScale, setMapScale] = useState(1);
  const svgRef = useRef(null);
  const drag = useRef(null);
  const moved = useRef(false);
  const meta = VIEW_META[level];
  const activeRegion = regions.find(region => canEnter(level, region));
  const measureText = useMemo(() => {
    const context = document.createElement('canvas').getContext('2d');
    return (text, fontSize, weight) => {
      context.font = `${weight} ${fontSize}px Arial`;
      return context.measureText(text).width;
    };
  }, []);
  useEffect(() => {
    const svg = svgRef.current;
    const updateScale = () => {
      const { width, height } = svg.getBoundingClientRect();
      const scale = Math.min(width / WIDTH, height / HEIGHT);
      if (scale > 0) setMapScale(scale);
    };
    const observer = new ResizeObserver(updateScale);
    observer.observe(svg);
    updateScale();
    return () => observer.disconnect();
  }, []);
  const mapLabels = useMemo(() => placeMapLabels({
    regions, level, mapScale, zoom, alertGroups, selectedZone, measureText,
  }), [regions, level, mapScale, zoom, alertGroups, selectedZone, measureText]);

  const changeZoom = delta => {
    const next = Math.min(3, Math.max(1, Number((zoom + delta).toFixed(2))));
    setZoom(next);
    if (next === 1) setOffset({ x: 0, y: 0 });
  };
  const startDrag = event => {
    moved.current = false;
    if (zoom <= 1 || event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, offset };
    setDragging(true);
  };
  const moveDrag = event => {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x;
    const dy = event.clientY - drag.current.y;
    if (Math.hypot(dx, dy) < 4 && !moved.current) return;
    moved.current = true;
    // Capture only after a drag starts so a simple click still reaches a region.
    if (!svgRef.current.hasPointerCapture(event.pointerId)) svgRef.current.setPointerCapture(event.pointerId);
    const ctm = svgRef.current.getScreenCTM();
    const ratio = ctm ? 1 / ctm.a : 1;
    setOffset({
      x: Math.max(-WIDTH * (zoom - 1) / 2, Math.min(WIDTH * (zoom - 1) / 2, drag.current.offset.x + dx * ratio)),
      y: Math.max(-HEIGHT * (zoom - 1) / 2, Math.min(HEIGHT * (zoom - 1) / 2, drag.current.offset.y + dy * ratio)),
    });
    setHovered(null);
  };
  const endDrag = event => {
    drag.current = null;
    setDragging(false);
    if (svgRef.current?.hasPointerCapture(event.pointerId)) svgRef.current.releasePointerCapture(event.pointerId);
  };
  const enterRegion = feature => {
    if (!moved.current && canEnter(level, feature)) onEnter();
  };
  const transform = `translate(${WIDTH / 2 + offset.x},${HEIGHT / 2 + offset.y}) scale(${zoom}) translate(${-WIDTH / 2},${-HEIGHT / 2})`;
  const hoverRegion = regions.find(region => region.properties.id === hovered);

  return (
    <>
      <div className={`map-stage map-stage--${level} ${dragging ? 'is-dragging' : ''}`}>
        <div className="map-level"><Layers3 size={14} /><span>{level === 0 ? 'Departamentos' : level === 1 ? 'Municipios' : 'Zonas de la capital'}</span></div>
        <div className="compass" aria-hidden="true"><span>N</span><svg width="20" height="31" viewBox="0 0 20 31"><path d="M10 2 17 25 10 21Z" fill="#654b94" /><path d="M10 2 3 25 10 21Z" fill="#d9d0e7" /></svg></div>
        <svg
          ref={svgRef}
          className={`territory-svg ${zoom > 1 ? 'can-pan' : ''}`}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="group"
          aria-labelledby="map-title map-description"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={event => { if (!drag.current) setHovered(null); }}
        >
          <title id="map-title">{`Mapa de ${meta.title}`}</title>
          <desc id="map-description">{collection.features.length} {meta.unit}. {meta.description} {level < 2 ? 'Los demás territorios se muestran como referencia.' : 'Las zonas se muestran sin clasificación de riesgo.'}</desc>
          <g transform={transform} className={dragging ? '' : 'map-transform'}>
            {regions.filter(region => !canEnter(level, region)).map(region => (
              <path
                key={region.properties.id}
                d={region.path}
                className={`region region-passive ${level === 2 ? 'region-zone region-zone-selectable' : ''} ${level === 2 && selectedZone === region.properties.zone ? 'region-zone-selected' : ''} ${hovered === region.properties.id ? 'region-hovered' : ''}`}
                role={level === 2 ? 'button' : undefined}
                tabIndex={level === 2 ? 0 : undefined}
                aria-label={level === 2 ? `Consultar predicción de ${region.properties.name}` : undefined}
                aria-pressed={level === 2 ? selectedZone === region.properties.zone : undefined}
                data-region={region.properties.id}
                onPointerEnter={() => !drag.current && setHovered(region.properties.id)}
                onPointerLeave={() => setHovered(null)}
                onFocus={() => { if (level === 2) { setHovered(region.properties.id); setFocusedZone(region.properties.id); } }}
                onBlur={() => { setHovered(null); setFocusedZone(null); }}
                onClick={() => { if (level === 2 && !moved.current) onSelectZone?.(region.properties.zone); }}
                onKeyDown={event => { if (level === 2 && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onSelectZone?.(region.properties.zone); } }}
              ><title>{`${region.properties.name}${level < 2 ? ' · No disponible en esta versión' : ' · Consultar predicción'}`}</title></path>
            ))}
            {activeRegion && (
              <path
                className={`region region-active ${hovered === activeRegion.properties.id ? 'region-hovered' : ''}`}
                d={activeRegion.path}
                role="button"
                tabIndex={0}
                aria-label={`Explorar ${meta.next}`}
                data-region={activeRegion.properties.id}
                onPointerEnter={() => !drag.current && setHovered(activeRegion.properties.id)}
                onPointerLeave={() => setHovered(null)}
                onFocus={() => setHovered(activeRegion.properties.id)}
                onBlur={() => setHovered(null)}
                onClick={() => enterRegion(activeRegion)}
                onKeyDown={event => {
                  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onEnter(); }
                }}
              ><title>{`${meta.next} · Haz clic para explorar`}</title></path>
            )}
            {level === 2 && <g className="zone-outlines" aria-hidden="true" pointerEvents="none">
              {regions.filter(region => selectedZone === region.properties.zone || focusedZone === region.properties.id).map(region => (
                <path key={region.properties.id} d={region.path}
                  className={selectedZone === region.properties.zone ? 'zone-selection-outline' : 'zone-focus-outline'} />
              ))}
            </g>}
            <g className="map-label-leaders" aria-hidden="true" pointerEvents="none">
              {mapLabels.filter(label => label.callout).map(label => (
                <g key={label.id}>
                  <polyline points={label.leader} />
                  <circle cx={label.anchor[0]} cy={label.anchor[1]} r={1.5 / (mapScale * zoom)} />
                </g>
              ))}
            </g>
            <g className={`map-labels map-labels--${level}`} aria-hidden="true">
              {mapLabels.map(label => (
                <text key={label.id} x={label.x} y={label.y}
                  data-label-region={label.id} data-label-kind={label.callout ? 'callout' : 'inside'}
                  style={{ fontSize: label.fontSize, fontWeight: label.weight }}
                  className={[label.active && !label.callout ? 'label-active' : '', label.callout ? 'label-callout' : '', hovered === label.id ? 'label-hovered' : ''].filter(Boolean).join(' ')}>
                  {label.lines.map((line, i) => <tspan key={line} x={label.x} dy={i === 0 ? `${-0.58 * (label.lines.length - 1)}em` : '1.16em'}>{line}</tspan>)}
                </text>
              ))}
            </g>
            <g className="alert-markers">
              {regions.filter(region => alertGroups.has(region.properties.id)).map(region => {
                const count = alertGroups.get(region.properties.id).length;
                const label = `Ver ${count} ${count === 1 ? 'alerta' : 'alertas'} en ${region.properties.name}`;
                return <g key={region.properties.id}
                  transform={`translate(${region.center[0]},${region.center[1]}) scale(${1 / zoom})`}
                  className="territory-alert-marker" role="button" tabIndex={0} aria-label={label}
                  data-alert-region={region.properties.id}
                  onPointerDown={event => event.stopPropagation()}
                  onClick={event => { event.stopPropagation(); onSelectAlerts?.(region); }}
                  onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onSelectAlerts?.(region); } }}>
                  <title>{label}</title>
                  <circle className="alert-marker-halo" r="23" />
                  <circle className="alert-marker-disc" r="17" />
                  <TriangleAlert x={-11} y={-12} size={22} strokeWidth={2} aria-hidden="true" />
                </g>;
              })}
            </g>
          </g>
        </svg>
        {hoverRegion && !dragging && <div className="map-tooltip" role="status"><span className={`tooltip-dot ${canEnter(level, hoverRegion) ? 'tooltip-dot-active' : ''}`} /><strong>{hoverRegion.properties.name}</strong><span>{canEnter(level, hoverRegion) ? 'Haz clic para explorar' : level === 2 ? 'Haz clic para consultar su predicción' : 'Solo visualización'}</span></div>}
        <div className="map-tools" aria-label="Controles del mapa">
          <button type="button" title="Acercar" aria-label="Acercar mapa" onClick={() => changeZoom(0.35)} disabled={zoom >= 3}><Plus size={18} /></button>
          <button type="button" title="Alejar" aria-label="Alejar mapa" onClick={() => changeZoom(-0.35)} disabled={zoom <= 1}><Minus size={18} /></button>
          <span />
          <button type="button" title="Restablecer vista" aria-label="Restablecer vista del mapa" onClick={() => { setZoom(1); setOffset({ x: 0, y: 0 }); }}><Scan size={17} /></button>
        </div>
        <div className="map-instruction">{zoom > 1 ? <Move size={13} /> : <MousePointer2 size={13} />}<span>{zoom > 1 ? 'Arrastra para mover el mapa' : level < 2 ? 'Haz clic en el territorio resaltado' : 'Haz clic en una zona para consultar su predicción'}</span></div>
      </div>
      {level < 2 ? <button type="button" className="explore-shortcut" onClick={onEnter}><span className="shortcut-icon"><MapPin size={21} /></span><span><strong>{meta.next}</strong><small>{meta.nextDetail}</small></span><span className="shortcut-action">Explorar <ArrowUpRight size={17} /></span></button> : <a href="#predictions" className="zones-note" onClick={event => { event.preventDefault(); document.getElementById('predictions')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }}><span className="shortcut-icon"><Layers3 size={20} /></span><span><strong>Predicción de la zona {selectedZone}</strong><small>Consulta los resultados en el panel de predicciones.</small></span><span className="shortcut-action">Ver predicción <ArrowUpRight size={17} /></span></a>}
    </>
  );
}
