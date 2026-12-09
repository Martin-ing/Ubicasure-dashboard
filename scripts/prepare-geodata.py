"""Prepare bundled WGS84 layers from downloaded ArcGIS GeoJSON.

Optional maintenance tool; not needed to run the React project.
Usage: python prepare-geodata.py /path/to/raw-data
Requires: shapely. Raw files: all-municipalities.json, zones.json.
See DATA_SOURCES.md for source endpoints and query parameters.
"""
import json
import sys
from collections import defaultdict
from pathlib import Path
from shapely.geometry import shape, mapping, Polygon, MultiPolygon
from shapely import make_valid
from shapely.ops import unary_union, polylabel

raw = Path(sys.argv[1])
out = Path(__file__).resolve().parents[1] / 'src' / 'data'
out.mkdir(parents=True, exist_ok=True)
municipalities = json.loads((raw / 'all-municipalities.json').read_text())['features']
zones = json.loads((raw / 'zones.json').read_text())['features']

def polygon_only(geom):
    geom = make_valid(geom)
    if isinstance(geom, (Polygon, MultiPolygon)):
        return geom
    polys = []
    for g in geom.geoms:
        if isinstance(g, Polygon): polys.append(g)
        elif isinstance(g, MultiPolygon): polys.extend(g.geoms)
    return unary_union(polys)

def rounded(obj):
    if isinstance(obj, float): return round(obj, 6)
    if isinstance(obj, (list, tuple)): return [rounded(x) for x in obj]
    if isinstance(obj, dict): return {k: rounded(v) for k,v in obj.items()}
    return obj

def feature(geom, id, name, **properties):
    geom = polygon_only(geom)
    polygon = max(geom.geoms, key=lambda g:g.area) if isinstance(geom, MultiPolygon) else geom
    label = polylabel(polygon, tolerance=0.00005)
    return {'type':'Feature', 'geometry':rounded(mapping(geom)), 'properties':{
        'id':id,'name':name,'labelPoint':rounded([label.x,label.y]),**properties}}

def write(name, features):
    collection = {'type':'FeatureCollection','features':features}
    (out / f'{name}.json').write_text(json.dumps(collection,ensure_ascii=False,separators=(',',':'))+'\n')
    print(name, len(features), 'features;', (out / f'{name}.json').stat().st_size,'bytes')

by_department = defaultdict(list)
dep_names = {}
for f in municipalities:
    props = f['properties']
    code = props['ID_NIVEL2']
    by_department[code].append(polygon_only(shape(f['geometry'])))
    dep_names[code] = props['N_NIVEL2']

# A ~13 m morphological closing removes slivers introduced by independently
# simplified municipal borders. The resulting departmental perimeter is then
# simplified for the national overview (about 55 m at this latitude).
departments = []
for code, geoms in sorted(by_department.items()):
    joined = unary_union([g.buffer(0.00012) for g in geoms]).buffer(-0.00012).simplify(0.0005, preserve_topology=True)
    departments.append(feature(joined,code,dep_names[code]))
write('departments',departments)
write('municipalities',[
    feature(shape(f['geometry']),f['properties']['ID_NIVEL3'],f['properties']['N_NIVEL3'])
    for f in sorted(municipalities,key=lambda f:f['properties']['ID_NIVEL3'])
    if f['properties']['ID_NIVEL2']=='01'
])
write('zones',[
    feature(shape(f['geometry']),f"z{int(f['properties']['ZONA']):02d}",f"Zona {int(f['properties']['ZONA'])}",zone=int(f['properties']['ZONA']))
    for f in sorted(zones,key=lambda f:f['properties']['ZONA'])
    if int(f['properties']['COD_MUN'])==101
])
assert len(departments)==22
assert len(json.loads((out/'municipalities.json').read_text())['features'])==17
assert [f['properties']['zone'] for f in json.loads((out/'zones.json').read_text())['features']]==list(range(1,20))+[21,24,25]
