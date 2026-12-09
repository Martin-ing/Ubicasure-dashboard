import { canEnter } from './navigation.mjs';

function labelLines(name, level) {
  if (level === 2) return [name.replace('Zona ', '')];
  const manual = {
    'San Juan Sacatepéquez': ['San Juan', 'Sacatepéquez'],
    'San Pedro Sacatepéquez': ['San Pedro', 'Sacatepéquez'],
    'Santa Catarina Pinula': ['Santa Catarina', 'Pinula'],
    'San Pedro Ayampuc': ['San Pedro', 'Ayampuc'],
    'San José del Golfo': ['San José', 'del Golfo'],
    'San Miguel Petapa': ['San Miguel', 'Petapa'],
    'San José Pinula': ['San José', 'Pinula'],
  };
  return manual[name] || (name.length > 11 && name.includes(' ') ? name.split(' ') : [name]);
}

function overlaps(a, b, gap) {
  return a.x < b.x + b.width + gap && a.x + a.width + gap > b.x
    && a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
}

// Prefer an interior label. Every remaining name gets a permanent callout,
// arranged in the map margins so it never depends on hovering or zooming.
export function placeMapLabels({ regions, level, mapScale, zoom, alertGroups, selectedZone, measureText }) {
  const scale = mapScale * zoom;
  const targetPixels = level === 2 ? 11 : 10.5;
  const occupied = regions.filter(region => alertGroups.has(region.properties.id)).map(region => ({
    x: region.center[0] - 23 / zoom, y: region.center[1] - 23 / zoom,
    width: 46 / zoom, height: 46 / zoom,
  }));
  const ordered = [...regions].sort((a, b) => {
    const priority = region => canEnter(level, region) || (level === 2 && region.properties.zone === selectedZone) ? 1 : 0;
    return priority(b) - priority(a) || b.area - a.area;
  });
  const labels = [];
  const pending = [];
  for (const region of ordered) {
    const active = canEnter(level, region);
    const lines = labelLines(active ? 'Guatemala' : region.properties.name, level);
    const weight = active ? 700 : level === 2 ? 600 : 500;
    const [[left, top], [right, bottom]] = region.bounds;
    const [cx, cy] = region.center;
    const dx = (right - left) * .12;
    const dy = (bottom - top) * .12;
    const positions = [
      [cx, cy + (alertGroups.has(region.properties.id) ? 32 / zoom : 0)],
      [cx, cy - dy], [cx, cy + dy], [cx - dx, cy], [cx + dx, cy],
      [(left + right) / 2, (top + bottom) / 2],
      [cx - dx, cy - dy], [cx + dx, cy + dy],
    ];
    let placed;
    for (const pixels of [targetPixels, targetPixels - 1]) {
      const fontSize = pixels / scale;
      const padding = 1 / scale;
      const width = Math.max(...lines.map(line => measureText(line, fontSize, weight))) + padding * 2;
      const height = fontSize * (lines.length * 1.16) + padding * 2;
      if (width * height > region.area) continue;
      for (const [x, y] of positions) {
        const box = { x: x - width / 2, y: y - height / 2, width, height };
        if (occupied.some(other => overlaps(box, other, 2 / scale)) || !region.containsLabelBox(box)) continue;
        placed = { id: region.properties.id, x, y, lines, fontSize, weight, active, box };
        break;
      }
      if (placed) break;
    }
    if (placed) { labels.push(placed); occupied.push(placed.box); }
    else pending.push({ id: region.properties.id, lines, weight, active, anchor: region.center });
  }

  const mapLeft = Math.min(...regions.map(region => region.bounds[0][0]));
  const mapRight = Math.max(...regions.map(region => region.bounds[1][0]));
  const midpoint = (mapLeft + mapRight) / 2;
  const margin = 10;
  const gutterGap = 8 / scale;
  for (const side of ['left', 'right']) {
    const entries = pending.filter(label => (label.anchor[0] <= midpoint ? 'left' : 'right') === side)
      .sort((a, b) => a.anchor[1] - b.anchor[1]);
    if (!entries.length) continue;
    const availableWidth = Math.max(24, side === 'left' ? mapLeft - margin - gutterGap : 880 - mapRight - margin - gutterGap);
    const top = 54;
    const bottom = 520;
    const gap = 5 / scale;
    for (const label of entries) {
      const maxLineWidth = Math.max(...label.lines.map(line => measureText(line, 1, label.weight)));
      label.fontSize = Math.min(targetPixels / scale, (availableWidth - 2 / scale) / maxLineWidth);
      label.callout = true;
      label.height = label.fontSize * label.lines.length * 1.16 + 2 / scale;
    }
    const totalHeight = entries.reduce((sum, label) => sum + label.height, 0);
    const fit = Math.min(1, (bottom - top - gap * (entries.length - 1)) / totalHeight);
    for (const label of entries) {
      label.fontSize *= fit;
      label.height *= fit;
      const width = Math.max(...label.lines.map(line => measureText(line, label.fontSize, label.weight))) + 2 / scale;
      label.x = side === 'left' ? mapLeft - gutterGap - width / 2 : mapRight + gutterGap + width / 2;
      label.y = Math.max(top + label.height / 2, Math.min(bottom - label.height / 2, label.anchor[1]));
      label.box = { x: label.x - width / 2, y: label.y - label.height / 2, width, height: label.height };
    }
    let cursor = top;
    for (const label of entries) {
      label.y = Math.max(label.y, cursor + label.height / 2);
      cursor = label.y + label.height / 2 + gap;
    }
    cursor = bottom;
    for (const label of [...entries].reverse()) {
      label.y = Math.min(label.y, cursor - label.height / 2);
      label.box.y = label.y - label.height / 2;
      cursor = label.y - label.height / 2 - gap;
      const edge = side === 'left' ? label.box.x + label.box.width : label.box.x;
      const elbow = side === 'left' ? mapLeft - gutterGap / 2 : mapRight + gutterGap / 2;
      label.leader = `${label.anchor[0]},${label.anchor[1]} ${elbow},${label.y} ${edge},${label.y}`;
    }
    labels.push(...entries);
  }
  return labels;
}
