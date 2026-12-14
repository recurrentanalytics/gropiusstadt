"""3D-Druck der Gropiusstadt: STL-Dateien aus den LoD2-Gebäuden (app/lod2geom.json).

Gebäude: amtliches LoD2 (Geoportal Berlin, DL-DE-Zero 2.0), heutiger Stand, mit Dachformen.
  Jedes Dachdreieck wird als Prisma bis in die Grundplatte gezogen, alles wird vereinigt
  (manifold3d). Das Ergebnis ist ein geschlossener Körper ohne Überhänge, druckbar ohne Stützen.
Gelände: eben. Im Feld liegen 11 m Höhenunterschied auf 3 km, im Druck wären das unter 1 mm.
Straßen: Detailnetz Berlin (pipeline/raw/detailnetz_strassenabschnitte.json) als flache Rille.
  Die Breite ist schematisch nach Straßenklasse gesetzt, nicht gemessen. Mit --ohne-strassen weglassen.
Höhen: maßstäblich (--hoehe 1.0). Ein anderer Wert überhöht und ist dann keine maßstäbliche Darstellung.

Aufruf:  python3 pipeline/scripts/druck.py AUSGABEORDNER [--kacheln 2x2] [--breite 176] [--hoehe 1.0]
Braucht: numpy, shapely, pyproj, manifold3d
"""
import argparse, base64, json, math, struct, sys, time
import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union
from shapely.geometry.polygon import orient
import manifold3d as m3

ROOT = __file__.rsplit('/pipeline/', 1)[0]
X0, X1, Y0, Y1 = 394180, 397140, 5808650, 5810890          # Feld in EPSG:25833, wie full_lod2.py
FW, FH = X1 - X0, Y1 - Y0                                   # 2960 × 2240 m

ap = argparse.ArgumentParser()
ap.add_argument('out')
ap.add_argument('--kacheln', default='1x1', help='Spalten x Zeilen, z. B. 2x2')
ap.add_argument('--breite', type=float, default=176, help='Breite einer Kachel in mm (A1 mini: Bett 180)')
ap.add_argument('--hoehe', type=float, default=1.0, help='Überhöhung der Gebäude, 1.0 = maßstäblich')
ap.add_argument('--platte', type=float, default=2.0, help='Dicke der Grundplatte in mm')
ap.add_argument('--rille', type=float, default=0.4, help='Tiefe der Straßenrille in mm')
ap.add_argument('--min-mm', type=float, default=0.45, help='kleinste druckbare Breite in mm (Düse 0,4)')
ap.add_argument('--ohne-strassen', action='store_true')
A = ap.parse_args()
NX, NY = map(int, A.kacheln.lower().split('x'))
S = A.breite * NX / FW                                      # mm je Meter
MASS = round(1000 / S)
print(f'Maßstab 1:{MASS}, Kachel {A.breite:.1f} × {FH * S / NY:.1f} mm, gesamt {FW * S:.0f} × {FH * S:.0f} mm')

# ---- LoD2 lesen: lokale Meter (Mercator um die Feldmitte, siehe full_lod2.py) -> UTM -> Feldmeter
T_ll = Transformer.from_crs(25833, 4326, always_xy=True)
T_utm = Transformer.from_crs(4326, 25833, always_xy=True)
lon0, lat0 = T_ll.transform((X0 + X1) / 2, (Y0 + Y1) / 2)
def merc(lon, lat): return (np.asarray(lon) + 180) / 360, (1 - np.log(np.tan(np.pi / 4 + np.radians(lat) / 2)) / np.pi) / 2
mx0, my0 = merc(lon0, lat0); SM = 40075016.686 * math.cos(math.radians(lat0))
def local_to_field(x, y):
    mx, my = x / SM + mx0, my0 - y / SM
    lon = mx * 360 - 180; lat = np.degrees(2 * np.arctan(np.exp((1 - 2 * my) * np.pi)) - np.pi / 2)
    e, n = T_utm.transform(lon, lat); return e - X0, n - Y0

G = json.load(open(f'{ROOT}/app/lod2geom.json'))
V = (np.frombuffer(base64.b64decode(G['i16']), dtype='<i2').astype(np.float64) * G['scale']).reshape(-1, 3)
fx, fy = local_to_field(V[:, 0], V[:, 1])
V = np.stack([fx, fy, V[:, 2]], 1).reshape(-1, 3, 3)
B = json.load(open(f'{ROOT}/app/lod2.json'))['buildings']

# ---- Gebäude als Körper
ZB = -0.5                                                   # Unterkante der Prismen in mm (in der Platte)
amin = (A.min_mm / S) ** 2                                  # Grundfläche, unter der ein Haus im Druck nicht mehr erscheint
def prism(t):
    """t: 3×3 in mm, Dachdreieck. Liefert Prisma von ZB bis zum Dreieck oder None."""
    a = (t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[1, 1] - t[0, 1]) * (t[2, 0] - t[0, 0])
    if abs(a) < 1e-7: return None
    if a < 0: t = t[[0, 2, 1]]
    v = np.vstack([np.column_stack([t[:, :2], np.full(3, ZB)]), t]).astype(np.float32)
    f = np.array([[0, 2, 1], [3, 4, 5], [0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4], [2, 0, 3], [2, 3, 5]], np.uint32)
    return m3.Manifold(m3.Mesh(vert_properties=v, tri_verts=f))

t0 = time.time(); solids = []; n_klein = n_leer = 0
for b in B:
    t = V[b['s']:b['s'] + b['n']]
    nz = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 2]
    area = np.abs(nz) / 2
    keep = (area > 0.02) & (t[:, :, 2].max(1) > 0.3)        # alles mit Grundriss (Dach, keine Wand), nicht am Boden
    roof = t[keep]; fl = area[keep].sum()
    if not len(roof): n_leer += 1; continue
    if fl < amin: n_klein += 1; continue
    r = roof * [S, S, S * A.hoehe]
    ps = [p for p in map(prism, r) if p is not None and p.volume() > 0]
    if ps: solids.append(m3.Manifold.batch_boolean(ps, m3.OpType.Add))
print(f'{len(solids)} Gebäude, {n_klein} zu klein für den Druck (unter {amin:.0f} m²), {n_leer} ohne Dachfläche, {time.time() - t0:.0f} s')
t0 = time.time()
def union_all(L):
    while len(L) > 1: L = [m3.Manifold.batch_boolean(L[i:i + 64], m3.OpType.Add) for i in range(0, len(L), 64)]
    return L[0]
city = union_all(solids); print(f'vereinigt in {time.time() - t0:.0f} s')

# ---- Grundplatte mit Straßenrillen
W, H = FW * S, FH * S
plate = m3.Manifold.cube([W, H, A.platte]).translate([0, 0, -A.platte])
if not A.ohne_strassen:
    BREITE = {'I': 22, 'II': 16, 'III': 12, 'IV': 10, 'V': 7}   # schematisch nach Straßenklasse, Meter
    R = json.load(open(f'{ROOT}/pipeline/raw/detailnetz_strassenabschnitte.json'))['features']
    polys = []
    for f in R:
        p = f['properties']
        if p['strassenklasse2'] in ('FUWE', 'GRAL', 'PARK'): continue   # Fußwege, Grünanlagen: zu schmal
        w = max(BREITE.get(p['strassenklasse1'], 7), A.min_mm * 1.2 / S)
        c = np.array(f['geometry']['coordinates'])[:, :2] - [X0, Y0]
        polys.append(LineString(c).buffer(w / 2, cap_style='round', join_style='round', quad_segs=3))
    roads = unary_union(polys).intersection(box(0, 0, FW, FH)).simplify(0.3)
    geoms = list(roads.geoms) if hasattr(roads, 'geoms') else [roads]
    # Füllregel 'Positiv': Außenring gegen den Uhrzeigersinn, Löcher im Uhrzeigersinn
    cs = m3.CrossSection([np.array(r.coords)[:-1] * S for g in geoms if g.area > 1 for r in [orient(g, 1).exterior, *orient(g, 1).interiors]])
    plate -= cs.extrude(A.rille + 1).translate([0, 0, -A.rille])
    print(f'Straßen: {len(polys)} Abschnitte, {roads.area / 1e4:.1f} ha Rille')
model = plate + city

# ---- Kacheln schneiden und schreiben
def stl(path, man):
    me = man.to_mesh(); v = np.asarray(me.vert_properties)[:, :3]; f = np.asarray(me.tri_verts)
    tri = v[f]; n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    rec = np.zeros(len(f), dtype=[('n', '<f4', 3), ('v', '<f4', (3, 3)), ('a', '<u2')]); rec['n'] = n; rec['v'] = tri
    with open(path, 'wb') as o:
        o.write(f'Gropiusstadt 1:{MASS} LoD2 Berlin DL-DE-Zero-2.0'.encode().ljust(80)); o.write(struct.pack('<I', len(f))); o.write(rec.tobytes())
    return len(f)

import os; os.makedirs(A.out, exist_ok=True)
tw, th = W / NX, H / NY; info = []
for iy in range(NY):
    for ix in range(NX):
        cut = m3.Manifold.cube([tw, th, 400]).translate([ix * tw, iy * th, -A.platte])
        part = (model ^ cut).translate([-ix * tw, -iy * th, A.platte])      # auf das Bett: Ecke im Ursprung, Unterseite z=0
        teile = part.decompose(); gross = [q for q in teile if q.volume() > 1e-3]   # Splitter ohne Volumen entfernen
        part = union_all(gross) if len(gross) > 1 else gross[0]; splitter = len(teile) - len(gross)
        name = 'gropiusstadt' if NX * NY == 1 else f'kachel_{"SN"[iy] if NY == 2 else "z%d" % (iy + 1)}{"WO"[ix] if NX == 2 else "s%d" % (ix + 1)}'
        path = f'{A.out}/{name}_1zu{MASS}.stl'; n = stl(path, part)
        bb = part.bounding_box(); vol = part.volume()
        info.append(dict(datei=os.path.basename(path), dreiecke=n, mm=[round(bb[3] - bb[0], 1), round(bb[4] - bb[1], 1), round(bb[5] - bb[2], 2)],
                         volumen_cm3=round(vol / 1000, 1), geschlossen=part.status() == m3.Error.NoError, teile=len(gross), splitter_entfernt=splitter))
        print(info[-1])
json.dump(dict(massstab=MASS, mm_je_m=S, ueberhoehung=A.hoehe, platte_mm=A.platte, rille_mm=0 if A.ohne_strassen else A.rille,
               gebaeude=len(solids), weggelassen_zu_klein=n_klein, kacheln=info), open(f'{A.out}/info.json', 'w'), indent=1, ensure_ascii=False)
