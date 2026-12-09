import { geoIdentity, geoPath } from 'd3-geo';

// Transform WGS84 into Web Mercator before planar rendering. geoIdentity avoids
// spherical polygon winding assumptions and supports both GeoJSON orientations.
export function mercator([longitude, latitude]) {
  const radians = Math.PI / 180;
  const lat = Math.max(-85, Math.min(85, latitude));
  return [longitude * radians, Math.log(Math.tan(Math.PI / 4 + lat * radians / 2))];
}
function transformCoordinates(coordinates) {
  return typeof coordinates[0] === 'number'
    ? mercator(coordinates)
    : coordinates.map(transformCoordinates);
}
export function buildMap(collection, width = 880, height = 580) {
  const projected = {
    ...collection,
    features: collection.features.map(feature => ({
      ...feature,
      geometry: { ...feature.geometry, coordinates: transformCoordinates(feature.geometry.coordinates) },
    })),
  };
  const projection = geoIdentity().reflectY(true).fitExtent([[96, 28], [width - 96, height - 38]], projected);
  const path = geoPath(projection);
  return projected.features.map(feature => {
    const bounds = path.bounds(feature);
    return {
      ...feature,
      path: path(feature),
      center: feature.properties.labelPoint
        ? projection(mercator(feature.properties.labelPoint))
        : path.centroid(feature),
      area: path.area(feature),
      bounds,
      containsLabelBox: ({ x, y, width: boxWidth, height: boxHeight }) => {
        if (x < bounds[0][0] || y < bounds[0][1] || x + boxWidth > bounds[1][0] || y + boxHeight > bounds[1][1]) return false;
        const columns = Math.max(4, Math.ceil(boxWidth / 6));
        const rows = Math.max(2, Math.ceil(boxHeight / 6));
        for (let row = 0; row <= rows; row++) {
          for (let column = 0; column <= columns; column++) {
            const point = projection.invert([x + boxWidth * column / columns, y + boxHeight * row / rows]);
            if (!pointInGeometry(point, feature.geometry)) return false;
          }
        }
        return true;
      },
    };
  });
}

function pointOnSegment([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy);
  if (length === 0) return Math.hypot(x - ax, y - ay) < 1e-10;
  return Math.abs((x - ax) * dy - (y - ay) * dx) <= 1e-10 * length &&
    x >= Math.min(ax, bx) - 1e-10 && x <= Math.max(ax, bx) + 1e-10 &&
    y >= Math.min(ay, by) - 1e-10 && y <= Math.max(ay, by) + 1e-10;
}

function ringContains(point, ring) {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (pointOnSegment(point, ring[j], ring[i])) return 2;
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside ? 1 : 0;
}

// Planar WGS84 containment does not depend on GeoJSON ring winding. Include
// shared borders deterministically, exclude holes, and support MultiPolygon.
export function pointInGeometry(point, geometry) {
  if (!point?.every(Number.isFinite) || point.length !== 2) return false;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates]
    : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
  return polygons.some(([outer, ...holes]) => {
    if (!outer || !ringContains(point, outer)) return false;
    return holes.every(hole => ringContains(point, hole) !== 1);
  });
}

export function findTerritory(collection, longitude, latitude) {
  return collection.features.find(feature => pointInGeometry([longitude, latitude], feature.geometry)) || null;
}
