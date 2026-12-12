"""Beschriftungen für das Spiel: Straßennamen und Ortsteile (app/labels.json).

Straßen: Detailnetz Berlin (Straßenabschnitte mit Namen, Geoportal Berlin, WFS
gdi.berlin.de/services/wfs/detailnetz). Beschriftet wird eine Straße nur, wenn an ihr
mindestens zwei Häuser stehen, deren Baujahr bis 1959 belegt ist (Liste "d" in
app/bestand1959.json, nicht die aus dem Luftbild geschätzten). Das belegt, dass es die
Straße 1959 gab. Die Namen sind die heutigen; 1959 können sie anders gelautet haben.

Ortsteile: ALKIS-Ortsteile (WFS gdi.berlin.de/services/wfs/alkis_ortsteile). Gropiusstadt
fehlt absichtlich (1960 gab es sie noch nicht). Ortsteile von Treptow lagen 1959 in
Ost-Berlin und werden so beschriftet.

Aufruf: python3 labels.py strassenabschnitte.json ortsteile.json
(beide als GeoJSON in EPSG:25833, siehe UEBERGABE.md)
"""
import json, re, sys, collections
from pyproj import Transformer
from shapely.geometry import shape, Polygon, LineString, MultiLineString
from shapely.ops import linemerge, transform

ROOT = __file__.rsplit('/pipeline/', 1)[0]
sa = json.load(open(sys.argv[1]))
ot = json.load(open(sys.argv[2]))
F = json.load(open(f'{ROOT}/app/frame.json'))
G = json.load(open(f'{ROOT}/app/buildings.geojson'))
D = set(json.load(open(f'{ROOT}/app/bestand1959.json'))['d'])

to25833 = Transformer.from_crs(4326, 25833, always_xy=True).transform
to4326 = Transformer.from_crs(25833, 4326, always_xy=True).transform
field = Polygon([to25833(*c) for c in F['corners']])

# Belege: Häuser mit Baujahr bis 1959 je Straßenname
ev = collections.Counter()
for f in G['features']:
    p = f['properties']
    if p['id'] in D and p.get('adr'):
        for a in {re.match(r'(.+?)\s+\d', x.strip()).group(1) if re.match(r'(.+?)\s+\d', x.strip()) else x.strip()
                  for x in p['adr'].split(';')}:
            ev[a] += 1

KL = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5}
lines = collections.defaultdict(list)
klass = {}
for f in sa['features']:
    p = f['properties']
    n = p.get('strassenname')
    if not n or ev[n] < 2:
        continue
    g = shape(f['geometry']).intersection(field)
    if g.is_empty:
        continue
    for part in (g.geoms if hasattr(g, 'geoms') else [g]):
        if isinstance(part, LineString):
            lines[n].append(part)
    klass[n] = min(klass.get(n, 9), KL.get(p.get('strassenklasse1') or 'V', 5))

streets = []
for n, ls in sorted(lines.items()):
    m = linemerge(MultiLineString(ls))
    parts = sorted(m.geoms if hasattr(m, 'geoms') else [m], key=lambda l: -l.length)
    for k, l in enumerate(parts[:2]):           # höchstens zwei Stücke je Straße beschriften
        if l.length < 120:
            continue
        s = l.simplify(4)
        streets.append({'n': n, 'k': klass[n], 'e': ev[n], 'len': round(l.length),
                        'p': [[round(x, 6), round(y, 6)] for x, y in (to4326(*c) for c in s.coords)]})

places = []
for f in ot['features']:
    n = f['properties']['nam']
    if n == 'Gropiusstadt':
        continue
    part = shape(f['geometry']).intersection(field)
    if part.is_empty or part.area < 150000:
        continue
    c = part.representative_point()
    lon, lat = to4326(c.x, c.y)
    ost = f['properties']['sch'].startswith('1100000909')   # Bezirk Treptow
    places.append({'n': n, 'sub': 'Ost-Berlin' if ost else None, 'p': [round(lon, 6), round(lat, 6)]})

json.dump({'quelle': 'Detailnetz und ALKIS-Ortsteile, Geoportal Berlin, DL-DE-Zero 2.0',
           'regel': 'Straße beschriftet, wenn mindestens 2 Häuser mit belegtem Baujahr bis 1959 an ihr stehen; heutige Namen',
           'strassen': streets, 'orte': places},
          open(f'{ROOT}/app/labels.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(streets), 'Straßenstücke,', len({s["n"] for s in streets}), 'Straßen;', [p['n'] for p in places])
