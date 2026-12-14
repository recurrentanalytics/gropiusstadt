"""3D-Druck der Gropiusstadt: STL-Dateien aus den LoD2-Gebäuden (app/lod2geom.json).

Gebäude: amtliches LoD2 (Geoportal Berlin, DL-DE-Zero 2.0), heutiger Stand, mit Dachformen.
  Jedes Dachdreieck wird als Prisma bis in die Grundplatte gezogen, alles wird vereinigt
  (manifold3d). Das Ergebnis ist ein geschlossener Körper ohne Überhänge, druckbar ohne Stützen.
Gelände: eben. Im Feld liegen 11 m Höhenunterschied auf 3 km, im Druck wären das 2 mm auf 53 cm.
Straßen: Detailnetz Berlin (pipeline/raw/detailnetz_strassenabschnitte.json) als flache Rille.
  Die Breite ist schematisch nach Straßenklasse gesetzt, nicht gemessen.
Brandenburg: Fläche außerhalb der Berliner Ortsteile (pipeline/raw/alkis_ortsteile.json) liegt um die
  Rillentiefe tiefer. Dort gibt es keine Berliner Gebäudedaten; die Kante ist die Landesgrenze.
  In dieser Fläche steht der Titel mit Maßstab, Maßstabsleiste und Nordpfeil (Gitternord UTM 33).
Steckhaus: ein Teil eines Gebäudes (--steck ID, --steck-teil k/n vom Südende gezählt) wird aus der
  Platte ausgespart und als eigenes Teil mit Zapfen geschrieben, in drei Passungen.
Verbinder: Schwalbenschwanz-Taschen auf der Unterseite über jeder Fuge, dazu die Verbinder als eigene Datei.
Höhen: maßstäblich (--hoehe 1.0). Ein anderer Wert überhöht und ist dann keine maßstäbliche Darstellung.

Aufruf:  python3 pipeline/scripts/druck.py AUSGABEORDNER --kacheln 3x3 --massstab 5600 --steck 410 --steck-teil 1/3
Braucht: numpy, shapely, pyproj, manifold3d, matplotlib, fonttools, brotli
"""
import argparse, base64, json, math, os, struct, tempfile, time
import numpy as np
from pyproj import Transformer
from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import linemerge, substring, unary_union
from shapely.strtree import STRtree
import manifold3d as m3

ROOT = __file__.rsplit('/pipeline/', 1)[0]
X0, X1, Y0, Y1 = 394180, 397140, 5808650, 5810890          # Feld in EPSG:25833, wie full_lod2.py
FW, FH = X1 - X0, Y1 - Y0                                   # 2960 × 2240 m

ap = argparse.ArgumentParser()
ap.add_argument('out')
ap.add_argument('--kacheln', default='1x1', help='Spalten x Zeilen, z. B. 3x3')
ap.add_argument('--breite', type=float, default=176, help='Breite einer Kachel in mm (A1 mini: Bett 180)')
ap.add_argument('--massstab', type=float, default=0, help='Maßstabszahl, z. B. 5600; ersetzt --breite')
ap.add_argument('--hoehe', type=float, default=1.0, help='Überhöhung der Gebäude, 1.0 = maßstäblich')
ap.add_argument('--platte', type=float, default=2.6, help='Dicke der Grundplatte in mm')
ap.add_argument('--rille', type=float, default=0.48, help='Tiefe der Straßenrille in mm')
ap.add_argument('--schicht', type=float, default=0.16, help='Schichthöhe beim Druck in mm; Platte, Rille, Titel und Taschen werden darauf gerastet (erste Schicht 0,2)')
ap.add_argument('--min-mm', type=float, default=0.45, help='kleinste druckbare Breite in mm (Düse 0,4)')
ap.add_argument('--steck', type=int, default=-1, help='id des Gebäudes in buildings.geojson, das steckbar wird')
ap.add_argument('--steck-teil', default='1/1', help='k/n: k-ter von n gleichen Abschnitten, vom Südende gezählt')
ap.add_argument('--grenze', default='', help='Name eines Ortsteils, dessen Grenze als gestrichelte Rille erscheint, z. B. Gropiusstadt')
ap.add_argument('--luecke', type=float, default=0.4, help='Lücken zwischen getrennten Häusern, die schmaler sind, werden auf dieses Maß aufgeweitet (mm); 0 = aus')
ap.add_argument('--roh', action='store_true', help='nichts bereinigen: auch Teile unter Düsenbreite bleiben im Modell')
ap.add_argument('--ohne-titel', action='store_true')
ap.add_argument('--ohne-verbinder', action='store_true')
A = ap.parse_args()
NX, NY = map(int, A.kacheln.lower().split('x'))
S = 1000 / A.massstab if A.massstab else A.breite * NX / FW  # mm je Meter
LH = A.schicht
def raster(v, sockel=0.0):                                    # v auf sockel + n * Schichthöhe runden, mindestens eine Schicht
    return round(sockel + max(1, round((v - sockel) / LH)) * LH, 4)
# Alle waagerechten Flächen liegen auf Schichtgrenzen (erste Schicht 0,2 mm), sonst rundet der Slicer sie zufällig auf oder ab.
MASS = round(1000 / S); T = raster(A.platte, 0.2); RI = raster(A.rille); TH = raster(0.48)   # TH: Titel über dem Gelände
HSUF = '' if A.hoehe == 1 else f'_hoehe{A.hoehe:g}x'.replace('.', ',')   # Überhöhung steht im Dateinamen
W, H = FW * S, FH * S; tw, th = W / NX, H / NY
assert tw <= 180 and th <= 180, f'Kachel {tw:.1f} × {th:.1f} mm passt nicht auf 180 × 180'
print(f'Maßstab 1:{MASS}, Kachel {tw:.1f} × {th:.1f} mm, gesamt {W:.0f} × {H:.0f} mm')
os.makedirs(A.out, exist_ok=True)

# ---------------------------------------------------------------- Hilfen
def cs(g):
    """shapely (Multi)Polygon in mm -> CrossSection. Füllregel 'Positiv': außen gegen, Löcher im Uhrzeigersinn."""
    gs = [orient(p, 1) for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and p.area > 1e-6]
    return m3.CrossSection([np.array(r.coords)[:-1] for p in gs for r in [p.exterior, *p.interiors]])
def ext(g, z0, z1): return cs(g).extrude(z1 - z0).translate([0, 0, z0])
def union_all(L):
    while len(L) > 1: L = [m3.Manifold.batch_boolean(L[i:i + 64], m3.OpType.Add) for i in range(0, len(L), 64)]
    return L[0]
def schmal(part, z0):
    """Volumen (mm³) oberhalb z0, das im Schnitt schmaler als 0,34 mm ist, und die Zahl der betroffenen Schichten."""
    v = 0.0; n = 0; k = 0; top = part.bounding_box()[5]
    while z0 + (k + 0.5) * LH < top:
        c = part.slice(z0 + (k + 0.5) * LH); d = c - c.offset(-0.17, m3.JoinType.Miter, 2.0).offset(0.17, m3.JoinType.Miter, 2.0)
        d = d.offset(-0.005, m3.JoinType.Miter, 2.0).offset(0.005, m3.JoinType.Miter, 2.0)
        if d.area() > 1e-4: v += d.area() * LH; n += 1
        k += 1
    return round(v, 2), n
def sauber(man):
    """Splitter ohne Volumen entfernen. Liefert (Körper, Zahl der Teile, Zahl der Splitter)."""
    teile = man.decompose(); gross = [q for q in teile if q.volume() > 1e-3]
    return (union_all(gross) if len(gross) > 1 else gross[0]), len(gross), len(teile) - len(gross)
# ---- Netz reparieren: Kanten, die nicht genau zwei Flächen haben
# Slicer (Bambu Studio) melden sie als „non-manifold edge“ und „reversed faces“. Geprüft wird mit den auf float32 gerundeten
# Ecken, wie sie in der STL-Datei stehen. Zwei Ursachen:
#  - Kneifstellen: Zwei Körper (oder zwei Hohlräume) berühren sich nur an einer senkrechten Kante. Dort kommt eine 0,12 mm
#    dicke Säule dazu, aus der Berührung wird eine echte Verbindung.
#  - Häute: hauchdünne Reste (unter 0,01 mm), deren zwei Seiten beim Runden zusammenfallen. Sie werden mit 0,02 mm Abstand
#    weggeschnitten.
def netzfehler(man):
    """(Kneifstellen als (x, y, z0, z1), Kanten mit falscher Flächenzahl als Punktpaare, doppelte Dreiecke als Punkttripel)"""
    me = man.to_mesh(); v = np.asarray(me.vert_properties)[:, :3].astype(np.float32); f = np.asarray(me.tri_verts)
    u, inv = np.unique(v, axis=0, return_inverse=True); f = inv.reshape(-1)[f]
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1); ue, cnt = np.unique(e, axis=0, return_counts=True)
    a, b = u[ue[:, 0]], u[ue[:, 1]]; senk = (a[:, 0] == b[:, 0]) & (a[:, 1] == b[:, 1])
    falsch = np.stack([a[cnt != 2], b[cnt != 2]], 1)
    uf, fc = np.unique(np.sort(f, axis=1), axis=0, return_counts=True); dop = u[uf[fc > 1]]
    a, b, c = a[senk], b[senk], cnt[senk]; z0 = np.minimum(a[:, 2], b[:, 2]); z1 = np.maximum(a[:, 2], b[:, 2])
    o = np.lexsort((z0, a[:, 1], a[:, 0])); out = []; i = 0
    while i < len(o):                                        # je Lot (x, y): wo liegen zwei Kanten übereinander?
        j = i
        while j + 1 < len(o) and a[o[j + 1], 0] == a[o[i], 0] and a[o[j + 1], 1] == a[o[i], 1]: j += 1
        if j > i or c[o[i]] > 2:
            ev = sorted([(z0[k], c[k] // 2) for k in o[i:j + 1]] + [(z1[k], -(c[k] // 2)) for k in o[i:j + 1]]); n = 0; start = None
            for z, d in ev:
                if n < 2 <= n + d: start = z
                if n >= 2 > n + d and z > start: out.append((float(a[o[i], 0]), float(a[o[i], 1]), float(start), float(z)))
                n += d
        i = j + 1
    return out, falsch, dop
def fuelle(man):
    """Eingeschlossene Hohlräume entfernen (Netzteile mit negativem Volumen; Zusammenhang über die gerundeten Ecken,
    so wie ein Slicer die Datei liest). Liefert (Körper, Zahl der gefüllten Hohlräume)."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    me = man.to_mesh(); vp = np.asarray(me.vert_properties); f = np.asarray(me.tri_verts)
    u, inv = np.unique(vp[:, :3].astype(np.float32), axis=0, return_inverse=True); g = inv.reshape(-1)[f]
    n, lab = connected_components(coo_matrix((np.ones(2 * len(g)), (np.r_[g[:, 0], g[:, 1]], np.r_[g[:, 1], g[:, 2]])), shape=(len(u), len(u))), directed=False)
    if n == 1: return man, 0
    t = vp[:, :3][f].astype(np.float64); fl = lab[g[:, 0]]
    vk = np.bincount(fl, weights=np.einsum('ij,ij->i', t[:, 0], np.cross(t[:, 1], t[:, 2])) / 6, minlength=n); weg = np.where(vk < 0)[0]
    if not len(weg): return man, 0
    f2 = f[~np.isin(fl, weg)]; used = np.unique(f2); idx = np.full(len(vp), -1); idx[used] = np.arange(len(used))
    return m3.Manifold(m3.Mesh(vp[used].astype(np.float32), idx[f2].astype(np.uint32))), len(weg)
def repariere(man, runden=14):
    """Liefert (Körper, Protokoll je Runde (Kneifstellen, falsche Kanten, doppelte Dreiecke), verbleibende Fehler)."""
    assert man.status() == m3.Error.NoError
    R = 0.02
    def kapsel(p, q):                                        # Quader um eine Kante
        d = q - p; d = d / np.linalg.norm(d); h = np.array([1.0, 0, 0]) if abs(d[0]) < 0.9 else np.array([0, 1.0, 0])
        s = np.cross(d, h); s /= np.linalg.norm(s); t = np.cross(d, s)
        return m3.Manifold.hull_points(np.array([m + x * R * s + y * R * t for m in (p - d * R, q + d * R) for x in (-1, 1) for y in (-1, 1)]))
    def scheibe(tri):                                        # Scheibe um ein Dreieck
        n = np.cross(tri[1] - tri[0], tri[2] - tri[0]); ln = np.linalg.norm(n)
        if ln < 1e-12: return None
        n /= ln; c = tri.mean(0); P = [q + (q - c) / max(np.linalg.norm(q - c), 1e-9) * 1.5 * R for q in tri]
        return m3.Manifold.hull_points(np.array([q + s * R * n for q in P for s in (-1, 1)]))
    prot = []
    for _ in range(runden):
        K, falsch, dop = netzfehler(man)
        if not K and not len(falsch): break
        prot.append((len(K), len(falsch), len(dop)))
        if K:
            man = man + union_all([m3.CrossSection.square([0.12, 0.12], True).rotate(17).extrude(z1 - z0).translate([x, y, z0]) for x, y, z0, z1 in K])
            continue
        weg = [w for w in (scheibe(t.astype(float)) for t in dop) if w is not None] + [kapsel(a.astype(float), b.astype(float)) for a, b in falsch]
        man = sauber(man - union_all(weg))[0]
    man, hohl = fuelle(man)                                  # ein Schnitt mitten im Körper hinterlässt eine winzige Blase
    if hohl: prot.append(('Hohlräume gefüllt', hohl))
    K, falsch, dop = netzfehler(man)
    return man, prot, len(K) + len(falsch)
def stl(path, man):
    me = man.to_mesh(); v = np.asarray(me.vert_properties)[:, :3]; f = np.asarray(me.tri_verts)
    tri = v[f]; n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]
    rec = np.zeros(len(f), dtype=[('n', '<f4', 3), ('v', '<f4', (3, 3)), ('a', '<u2')]); rec['n'] = n; rec['v'] = tri
    with open(path, 'wb') as o:
        o.write(f'Gropiusstadt 1:{MASS} LoD2 Berlin DL-DE-Zero-2.0'.encode().ljust(80)); o.write(struct.pack('<I', len(f))); o.write(rec.tobytes())
    return len(f)

# Schrift: Jost (SIL OFL, app/fonts), Schnitt 600, wie die Überschriften der Seite
_font = {}
def text(s, cap, x=0, y=0, anchor='l', weight=600, sperr=0.0):
    """Text als shapely-Fläche in mm, Versalhöhe cap, Grundlinie bei y, Anker links/mittig/rechts bei x.
    sperr: zusätzlicher Abstand je Zeichen in mm (kleine Schrift: Buchstaben, die enger als eine Düsenbreite stehen, verschmelzen)."""
    from matplotlib.textpath import TextPath
    from matplotlib.font_manager import FontProperties
    if weight not in _font:
        from fontTools.ttLib import TTFont
        from fontTools.varLib.instancer import instantiateVariableFont
        f = TTFont(f'{ROOT}/app/fonts/jost-latin.woff2'); f.flavor = None
        instantiateVariableFont(f, {'wght': weight}, inplace=True)
        p = os.path.join(tempfile.mkdtemp(), f'jost{weight}.ttf'); f.save(p)
        hm = f['hmtx']; cm = f.getBestCmap(); upm = f['head'].unitsPerEm
        _font[weight] = (FontProperties(fname=p), lambda c: hm[cm[ord(c)]][0] * 10 / upm)
    prop, vorschub = _font[weight]
    def poly(t):
        # Umrisse können sich überlappen (variable Schrift). Außenkonturen und Löcher haben entgegengesetzten Umlaufsinn:
        # alle Außenkonturen vereinigen, alle Löcher abziehen.
        rs = [Polygon(r) for r in TextPath((0, 0), t, size=10, prop=prop).to_polygons(closed_only=True) if len(r) >= 4]
        ccw = [r.exterior.is_ccw for r in rs]; aussen = ccw[max(range(len(rs)), key=lambda i: rs[i].area)]
        return unary_union([r.buffer(0) for r, c in zip(rs, ccw) if c == aussen]).difference(unary_union([r.buffer(0) for r, c in zip(rs, ccw) if c != aussen]))
    k = cap / poly('H').bounds[3]
    if sperr:                                                # Zeichen einzeln setzen (ohne Unterschneidung), mit Sperrung
        gs = []; xx = 0.0
        for c in s:
            if not c.isspace(): gs.append(affinity.translate(affinity.scale(poly(c), k, k, origin=(0, 0)), xx, 0))
            xx += vorschub(c) * k + sperr
        g = unary_union(gs)
    else:
        g = affinity.scale(poly(s), k, k, origin=(0, 0))
    b = g.bounds
    dx = {'l': -b[0], 'm': -(b[0] + b[2]) / 2, 'r': -b[2]}[anchor]
    return affinity.translate(g, x + dx, y)

# ---------------------------------------------------------------- LoD2 lesen
# lokale Meter (Mercator um die Feldmitte, siehe full_lod2.py) -> UTM -> Feldmeter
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

# ---------------------------------------------------------------- Gebäude als Körper
def prism(t, zb):
    """t: 3×3 in mm, Dachdreieck. Liefert Prisma von zb bis zum Dreieck oder None."""
    a = (t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[1, 1] - t[0, 1]) * (t[2, 0] - t[0, 0])
    if abs(a) < 1e-7: return None
    if a < 0: t = t[[0, 2, 1]]
    v = np.vstack([np.column_stack([t[:, :2], np.full(3, zb)]), t]).astype(np.float32)
    f = np.array([[0, 2, 1], [3, 4, 5], [0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4], [2, 0, 3], [2, 3, 5]], np.uint32)
    return m3.Manifold(m3.Mesh(vert_properties=v, tri_verts=f))
def roofs(b):
    t = V[b['s']:b['s'] + b['n']]
    area = np.abs(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 2]) / 2
    keep = (area > 0.02) & (t[:, :, 2].max(1) > 0.3)        # alles mit Grundriss (Dach, keine Wand), nicht am Boden
    return t[keep], area[keep].sum()
def solid(roof, zb):
    ps = [p for p in (prism(r, zb) for r in roof * [S, S, S * A.hoehe]) if p is not None and p.volume() > 0]
    return m3.Manifold.batch_boolean(ps, m3.OpType.Add) if ps else None

t0 = time.time(); solids = []; n_klein = n_leer = 0; steck_roofs = []
amin = (A.min_mm / S) ** 2                                  # Grundfläche, unter der ein Haus im Druck nicht mehr erscheint
for b in B:
    roof, fl = roofs(b)
    if not len(roof): n_leer += 1; continue
    if b['m'] == A.steck and A.steck >= 0: steck_roofs.append(roof); continue
    if fl < amin: n_klein += 1; continue
    s = solid(roof, -0.5)
    if s is not None: solids.append(s)
print(f'{len(solids)} Gebäude, {n_klein} zu klein für den Druck (unter {amin:.0f} m²), {n_leer} ohne Dachfläche, {time.time() - t0:.0f} s')
city = union_all(solids)
mm = lambda g: affinity.scale(g, S, S, origin=(0, 0))       # Feldmeter -> mm

# ---------------------------------------------------------------- Steckhaus
steck = None
if steck_roofs:
    roof = np.vstack(steck_roofs)
    fp = unary_union([Polygon(t[:, :2]).buffer(0.02) for t in roof]).buffer(-0.02)          # Grundriss in Metern
    r = np.array(fp.minimum_rotated_rectangle.exterior.coords)[:4]
    e0, e1 = r[1] - r[0], r[2] - r[1]
    if np.linalg.norm(e0) < np.linalg.norm(e1): r = np.roll(r, -1, 0); e0, e1 = r[1] - r[0], r[2] - r[1]
    if e0[1] < 0: r = r[[2, 3, 0, 1]]; e0, e1 = r[1] - r[0], r[2] - r[1]                    # Längsachse zeigt nach Norden
    k, n = map(int, A.steck_teil.split('/')); L = np.linalg.norm(e0); u = e0 / L; q = e1 / np.linalg.norm(e1); wq = np.linalg.norm(e1)
    lo = -5 if k == 1 else L * (k - 1) / n; hi = L + 5 if k == n else L * k / n             # an den Gebäudeenden großzügig
    Q = Polygon([r[0] + u * lo - q * 5, r[0] + u * hi - q * 5, r[0] + u * hi + q * (wq + 5), r[0] + u * lo + q * (wq + 5)])
    part_m = fp.intersection(Q)                                                             # Grundriss des Steckteils, Meter
    part = mm(part_m).simplify(0.01)
    whole = solid(roof, -T)                                                                 # ganzes Haus, bis zur Plattenunterseite
    city = city + (solid(roof, -0.5) - ext(mm(Q), -1, 400))                                 # der Rest bleibt fest auf der Platte
    c = np.array(part_m.minimum_rotated_rectangle.exterior.coords)
    d = sorted([np.linalg.norm(c[1] - c[0]), np.linalg.norm(c[2] - c[1])]); hz = float(roof[:, :, 2].max())
    steck = dict(part=part, whole=whole, mm=[round(d[1] * S, 2), round(d[0] * S, 2), round(hz * S * A.hoehe, 2)],
                 m=[round(d[1], 1), round(d[0], 1), round(hz, 1)], mitte_m=[round(part_m.centroid.x, 1), round(part_m.centroid.y, 1)],
                 laenge_haus_m=round(L, 1))
    print(f'Steckhaus: Gebäude {A.steck} ({L:.1f} m lang), Teil {A.steck_teil} vom Südende: {steck["m"]} m = {steck["mm"]} mm, Mitte {steck["mitte_m"]}')

# ---------------------------------------------------------------- Bereinigen: was schmaler ist als eine Druckbahn
# Der Slicer druckt Teile unter etwa 0,34 mm Breite entweder gar nicht oder breiter als im Modell. Das gibt Fäden, Pickel,
# wackelige Nadeln und an den Plattennähten Überstände. Deshalb wird je Druckschicht und je Kachel alles entfernt, was im
# Schnitt schmaler als NZ ist, und zwar von dieser Schicht an aufwärts. Die Häuser sind ein Höhenfeld (Prismen unter den
# Dächern): Über einem schmalen Teil liegt nie etwas Breiteres. Es fallen nur Details weg, die der Drucker nicht kann.
NZ = 0.36
def offen(c, r):                                             # Öffnung mit spitzen Ecken: rechte Winkel bleiben exakt erhalten
    return c.offset(-r, m3.JoinType.Miter, 2.0).offset(r, m3.JoinType.Miter, 2.0)
kachel_cs = [m3.CrossSection.square([tw, th]).translate([ix * tw, iy * th]) for ix in range(NX) for iy in range(NY)]
def bereinige(city, nur=None):
    """nur: CrossSection; dann wird nur dort bereinigt (nach dem Aufweiten der Lücken, sonst nagt jeder Gang weiter an den Dächern)."""
    gaenge = []
    for gang in range(2):                                    # zweiter Gang für Reste; mehr Gänge nagen nur noch an den Ansätzen
        ztop = city.bounding_box()[5] + 1; weg = []; k = 0
        while (k + 0.5) * LH < ztop:
            sl = city.slice((k + 0.5) * LH)
            for q in kachel_cs:
                c = sl ^ q
                if c.is_empty(): continue
                d = offen(c - offen(c, NZ / 2), 0.01)        # ohne Rechenrauschen entlang der Kanten
                if nur is not None: d = d ^ nur
                if d.area() > 1e-4:
                    # 0,03 mm größer ausschneiden: sonst bleiben an den Rändern hauchdünne Häute und Spitzen stehen
                    weg.append(d.offset(0.03, m3.JoinType.Miter, 2.0).extrude(ztop - k * LH).translate([0, 0, k * LH]))
            k += 1
        if not weg: break
        v1 = city.volume(); city = city - union_all(weg); gaenge.append(round(v1 - city.volume(), 1))
        if gaenge[-1] < 0.5: break
    return city, gaenge

# ---------------------------------------------------------------- Enge Lücken zwischen Häusern aufweiten
# Spalten unter etwa 0,3 mm hält eine 0,4-mm-Düse nicht offen: Nachbarhäuser (meist Garage oder Schuppen neben einem Haus)
# würden im Druck zu einem Block verschmelzen. Wo zwei getrennte Baukörper enger als --luecke stehen, weicht die Wand des
# größeren senkrecht zurück, bis die Lücke dieses Maß hat. Der kleinere bleibt, wie er ist: Er hätte am wenigsten abzugeben.
# Kein Baukörper verliert dabei mehr als die Hälfte seiner Fläche; wo das nicht reicht, bleibt die Lücke, wie sie ist.
# Die Grundrisse sind an diesen Stellen nicht mehr maßstäblich. Häuser, die Wand an Wand stehen, bleiben ein Körper.
def inseln(man, z=0.01):
    """Getrennte Baukörper im Schnitt knapp über der Platte, als shapely-Polygone in mm."""
    out = []
    for c in man.slice(z).decompose():
        rs = [np.asarray(r) for r in c.to_polygons()]
        fl = [0.5 * float(np.sum(r[:, 0] * np.roll(r[:, 1], -1) - np.roll(r[:, 0], -1) * r[:, 1])) for r in rs]
        p = unary_union([Polygon(r) for r, a in zip(rs, fl) if a > 0]).difference(unary_union([Polygon(r) for r, a in zip(rs, fl) if a < 0])).buffer(0)
        out += [q for q in (p.geoms if hasattr(p, 'geoms') else [p]) if q.area > 1e-4]
    return out
def nahe_paare(I, d):
    a, b = STRtree(I).query(I, predicate='dwithin', distance=d)
    return [(int(i), int(j)) for i, j in zip(a, b) if i < j]
MAXV = 0.5
def weite(city, GL0):
    I0 = inseln(city); nb = {}
    for i, j in nahe_paare(I0, GL0 - 0.005): nb.setdefault(i, []).append(j); nb.setdefault(j, []).append(i)
    rang = {i: r for r, i in enumerate(sorted(nb, key=lambda i: (I0[i].area, i)))}       # klein zuerst
    neu = {}; weg = []; anteil = []; eng = 0
    for i in sorted(nb, key=rang.get):
        kl = [I0[i].intersection(neu.get(j, I0[j]).buffer(GL0, join_style=2, mitre_limit=2.0)) for j in nb[i] if rang[j] < rang[i]]
        kl = sorted([k for k in kl if k.area > 1e-6], key=lambda k: k.area)
        # Kein Haus gibt mehr als MAXV seiner Fläche ab. Was darüber ginge (dicht gereihte Garagen und Schuppen), bleibt eng.
        while kl and unary_union(kl).area > MAXV * I0[i].area: kl.pop(); eng += 1
        if not kl: continue
        w = unary_union(kl); neu[i] = I0[i].difference(w)
        weg.append(w); anteil.append((round(w.area / I0[i].area, 3), round(I0[i].area, 3)))
    if not weg: return city, None, None
    WG = unary_union(weg).buffer(0.002, join_style=2, mitre_limit=2.0)
    v0 = city.volume(); city = city - ext(WG, -1, city.bounding_box()[5] + 1)
    an = np.array([a for a, _ in anteil])
    return city, WG, dict(paare=sum(len(v) for v in nb.values()) // 2, paare_bleiben_eng=eng, haeuser_zurueckgesetzt=len(anteil), flaeche_mm2=round(WG.area, 2),
                      volumen_mm3=round(v0 - city.volume(), 1), flaechenverlust_median=round(float(np.median(an)), 3),
                      flaechenverlust_max=round(float(an.max()), 3), ueber_30_prozent=int((an > 0.3).sum()),
                      groesste_verluste=sorted(anteil, reverse=True)[:12])

bereinigt = None; luecken = None
if not A.roh:
    t0 = time.time(); v0 = city.volume(); city, gaenge = bereinige(city)
    print(f'Bereinigt: {gaenge} mm³, {time.time() - t0:.0f} s')
    I9 = inseln(city); vor = {g: len(nahe_paare(I9, g)) for g in (0.2, 0.3, 0.38)}
    print(f'Baukörper: {len(I9)}; Paare enger als 0,2 / 0,3 / 0,38 mm: {vor}')
    if A.luecke > 0:
        luecken = dict(ziel_mm=A.luecke, baukoerper_vorher=len(I9), paare_enger_vorher=vor, runden=[])
        for runde in range(4):                               # Bereinigen kann schmale Hälse kappen und so neue enge Paare schaffen
            city, wg, st = weite(city, A.luecke)
            if st is None: break
            city, g2 = bereinige(city, cs(wg.buffer(0.6))); st['danach_bereinigt_mm3'] = g2; gaenge += g2; luecken['runden'].append(st)
            print(f'Lücken, Runde {runde + 1}: {st}, {time.time() - t0:.0f} s')
        I9 = inseln(city); luecken.update(baukoerper_nachher=len(I9), paare_enger_nachher={g: len(nahe_paare(I9, g)) for g in (0.2, 0.3, 0.38)})
        print(f'Baukörper danach: {len(I9)}; Paare enger: {luecken["paare_enger_nachher"]}')
    bereinigt = dict(grenze_mm=NZ, gaenge_mm3=gaenge, volumen_mm3=round(sum(gaenge), 1), anteil=round(sum(gaenge) / v0, 5))   # ohne das Aufweiten
else:
    I9 = inseln(city)

# ---------------------------------------------------------------- Grundplatte: Straßen, Brandenburg, Titel
feld = box(0, 0, FW, FH)
BREITE = {'I': 22, 'II': 16, 'III': 12, 'IV': 10, 'V': 7}   # schematisch nach Straßenklasse, Meter
R = json.load(open(f'{ROOT}/pipeline/raw/detailnetz_strassenabschnitte.json'))['features']
polys = []
for f in R:
    p = f['properties']
    if p['strassenklasse2'] in ('GRAL', 'PARK'): continue   # Wege in Grünanlagen und Parks
    w = 3 if p['strassenklasse2'] == 'FUWE' else BREITE.get(p['strassenklasse1'], 7)
    w = max(w, A.min_mm * 1.2 / S)
    c = np.array(f['geometry']['coordinates'])[:, :2] - [X0, Y0]
    polys.append(LineString(c).buffer(w / 2, cap_style='round', join_style='round', quad_segs=3))
roads = unary_union(polys).intersection(feld).simplify(0.3)
OT = json.load(open(f'{ROOT}/pipeline/raw/alkis_ortsteile.json'))['features']
def geom(g):
    return Polygon(g['coordinates'][0], g['coordinates'][1:]) if g['type'] == 'Polygon' else MultiPolygon([Polygon(p[0], p[1:]) for p in g['coordinates']])
berlin = unary_union([affinity.translate(geom(f['geometry']), -X0, -Y0).buffer(0) for f in OT])
bb = feld.difference(berlin.buffer(1)).buffer(0)             # Brandenburg im Feld
if not bb.is_empty: bb = max(getattr(bb, 'geoms', [bb]), key=lambda g: g.area)
print(f'Straßen: {len(polys)} Abschnitte · Brandenburg {bb.area / 1e4:.1f} ha')
senke = cs(mm(unary_union([roads, bb])))
if not A.roh:                                                # Geländestege unter Düsenbreite zwischen zwei Rillen oder an der Naht absenken
    for q in kachel_cs:
        g = q - senke; d = offen(g - offen(g, NZ / 2), 0.01)
        if d.area() > 1e-4: senke = senke + d
plate = m3.Manifold.cube([W, H, T]).translate([0, 0, -T]) - senke.extrude(1 + RI).translate([0, 0, -RI])
model = plate + city

GW, GD, GL, GT = 0.9, 3.2, 1.6, raster(1.12)                 # Grenzrille: Breite, Strichlänge, Lücke, Tiefe unter dem Gelände (mm)
titel_info = None
if not A.ohne_titel and bb.area > 5e4:
    # Titel in die Kachel, in der der größte Teil Brandenburgs liegt; alles in mm
    k = tw / 176.19                                           # Größen sind für 176 mm breite Kacheln entworfen
    zellen = [(ix, iy) for ix in range(NX) for iy in range(NY)]
    best = max(zellen, key=lambda c: mm(bb).intersection(box(c[0] * tw, c[1] * th, (c[0] + 1) * tw, (c[1] + 1) * th)).area)
    zelle = box(best[0] * tw, best[1] * th, (best[0] + 1) * tw, (best[1] + 1) * th)
    frei = mm(bb).intersection(zelle).buffer(-2.0 * k)
    ax, ay = best[0] * tw + 7 * k, best[1] * th + 6 * k
    bar_m = 500; bl = bar_m * S                                # Maßstabsleiste 500 m
    teile = [box(ax, ay, ax + bl, ay + 1.3 * k)]
    teile += [box(ax + bl * i / 5 - 0.4 * k, ay, ax + bl * i / 5 + 0.4 * k, ay + (3.0 if i in (0, 5) else 2.2) * k) for i in range(6)]
    teile += [text('0', 3.6 * k, ax, ay + 4.4 * k, 'l', 700), text(f'{bar_m} m', 3.6 * k, ax + bl, ay + 4.4 * k, 'r', 700)]
    y2 = ay + 12.0 * k
    zeile = f'Berlin-Neukölln · 1:{MASS}'
    if A.hoehe != 1:                                           # Überhöhung steht auf dem Modell, sie ist nicht maßstäblich
        zeile += f' · Höhen {A.hoehe:g}-fach'.replace('.', ',')
    cap2 = 4.6 * k
    SP2, SP3 = 0.15, 0.3                                       # Sperrung der kleinen Zeilen: Buchstabenabstände unter 0,2 mm verschmelzen im Druck
    for _ in range(3):                                         # nicht breiter als die Maßstabsleiste (mit Sperrung nicht linear)
        b2 = text(zeile, cap2, ax, y2, 'l', 700, SP2).bounds
        if b2[2] - b2[0] > bl: cap2 *= bl / (b2[2] - b2[0]) * 0.999
    teile.append(text(zeile, cap2, ax, y2, 'l', 700, SP2))
    teile.append(text('GROPIUSSTADT', 9.2 * k, ax, y2 + 8.5 * k))
    nx_, ny_ = ax + bl + 8 * k, ay                             # Nordpfeil rechts neben der Leiste
    teile.append(Polygon([(nx_, ny_), (nx_ + 3 * k, ny_ + 11 * k), (nx_ + 6 * k, ny_), (nx_ + 3 * k, ny_ + 2.8 * k)]))
    teile.append(text('N', 4.2 * k, nx_ + 3 * k, ny_ + 12.6 * k, 'm', 700))
    leg_striche = []
    if A.grenze:                                               # Legende über dem Titel: drei Striche wie in der Karte, dann das Wort
        ly = y2 + 8.5 * k + 9.2 * k + 3.4 * k; cap3 = 3.4 * k
        leg_striche = [box(ax + i * (GD + GL), ly + cap3 / 2 - GW / 2, ax + i * (GD + GL) + GD, ly + cap3 / 2 + GW / 2) for i in range(3)]
        teile.append(text('Ortsteilgrenze', cap3, ax + 3 * (GD + GL) + 1.0 * k, ly, 'l', 700, SP3))
    titel = unary_union(teile)
    drin = titel.intersection(frei).area / titel.area
    titel_info = dict(kachel=f'{"ABCDEFGH"[best[0]]}{NY - best[1]}', anteil_in_brandenburg=round(drin, 4), mm=[round(v, 1) for v in titel.bounds])
    print('Titel:', titel_info)
    assert drin > 0.999, f'Titel ragt aus der Brandenburg-Fläche: {drin:.3f}'
    model = model + ext(titel, -RI - 0.2, TH)                 # erhaben über dem Gelände, Senke liegt um die Rillentiefe tiefer
    if leg_striche:
        assert unary_union(leg_striche).within(frei), 'Legende ragt aus der Brandenburg-Fläche'
        model = model - ext(unary_union(leg_striche), -GT, 1)

# ---------------------------------------------------------------- Steckloch und Steckteile
SPIEL = [0.06, 0.10, 0.14, 0.18, 0.22, 0.26]                 # Spiel je Seite in mm, von links (stramm) nach rechts (locker)
if steck:
    model = model - ext(steck['part'], -T - 1, 400)
    plugs = []
    for i, c in enumerate(SPIEL):
        oben = steck['whole'] ^ ext(steck['part'].buffer(-c, join_style='mitre'), -T + 0.5, 400)
        fuss = steck['whole'] ^ ext(steck['part'].buffer(-c - 0.15, join_style='mitre'), -T, -T + 0.5)   # Fase gegen den Elefantenfuß
        p = oben + fuss; b = p.bounding_box()
        plugs.append(p.translate([-b[0] + i * (steck['mm'][1] + 8), -b[1], T]))
    pl = repariere(union_all(plugs))[0]; stl(f'{A.out}/steckhaus_6x_1zu{MASS}{HSUF}.stl', pl); b = pl.bounding_box()
    print(f'Steckhaus-Datei: 6 Stück, Spiel {SPIEL} mm, Datei {b[3] - b[0]:.1f} × {b[4] - b[1]:.1f} × {b[5] - b[2]:.2f} mm, davon Zapfen {T} mm')

# ---------------------------------------------------------------- Verbinder (Schwalbenschwanz) auf der Unterseite
def fliege(cx, cy, quer):
    g = Polygon([(-8, -4.5), (-8, 4.5), (0, 2.5), (8, 4.5), (8, -4.5), (0, -2.5)])
    return affinity.translate(affinity.rotate(g, 0 if quer else 90, origin=(0, 0)), cx, cy)
taschen = []; TT = raster(1.4, 0.2); KD = round(TT - 0.2 - ((TT - 0.2) % LH if LH else 0), 4) or TT - 0.2   # Taschentiefe von unten, Dicke der Verbinder
if not A.ohne_verbinder and NX * NY > 1:
    for ix in range(1, NX):
        for iy in range(NY):
            for fr in (0.25, 0.75): taschen.append(fliege(ix * tw, (iy + fr) * th, True))
    for iy in range(1, NY):
        for ix in range(NX):
            for fr in (0.25, 0.75): taschen.append(fliege((ix + fr) * tw, iy * th, False))
    model = model - ext(unary_union([g.buffer(0.15, join_style='mitre') for g in taschen]), -T - 1, -T + TT)
    key = ext(fliege(0, 0, True).buffer(-0.05, join_style='mitre'), 0, KD)
    nk = len(taschen) + 4; cols = 9
    stl(f'{A.out}/verbinder_{nk}x.stl', union_all([key.translate([9 + (i % cols) * 18.5, 6 + (i // cols) * 11, 0]) for i in range(nk)]))
    print(f'Verbinder: {len(taschen)} Taschen, Datei mit {nk} Stück (4 Reserve), je 16 × 9 × {KD:.2f} mm, Taschen {TT:.2f} mm tief')

# ---------------------------------------------------------------- Ortsteilgrenze als gestrichelte Rille
grenze_info = None
if A.grenze:
    ot = [f for f in OT if f['properties']['nam'] == A.grenze]
    assert ot, f'Ortsteil {A.grenze} nicht in alkis_ortsteile.json: ' + ', '.join(f['properties']['nam'] for f in OT)
    rand = mm(affinity.translate(geom(ot[0]['geometry']), -X0, -Y0).buffer(0).boundary.intersection(feld).simplify(0.5))
    rand = linemerge(rand) if rand.geom_type == 'MultiLineString' else rand
    striche = []
    for ls in getattr(rand, 'geoms', [rand]):
        n = max(1, round(ls.length / (GD + GL))); schritt = ls.length / n      # Striche gleichmäßig, ohne Reststück
        striche += [substring(ls, i * schritt, i * schritt + schritt * GD / (GD + GL)) for i in range(n)]
    # Über Verbinder-Taschen sind die Striche nur so tief wie eine Straßenrille, sonst bliebe zu wenig Material.
    # Am Steckloch fallen sie weg.
    ueber_tasche = unary_union([g.buffer(1.0) for g in taschen]) if taschen else None
    am_loch = steck['part'].buffer(0.8) if steck else None
    fl = [d.buffer(GW / 2, cap_style='flat') for d in striche]
    weg = [g for g in fl if am_loch is not None and g.intersects(am_loch)]
    fl = [g for g in fl if g not in weg]
    flach = [g for g in fl if ueber_tasche is not None and g.intersects(ueber_tasche)]
    tief = [g for g in fl if g not in flach]
    schnitt = ext(unary_union(tief), -GT, 1)
    if flach: schnitt = schnitt + ext(unary_union(flach), -RI, 1)
    # Läuft die Grenze dicht neben einer Straßenrille, bliebe ein Steg unter 0,5 mm stehen, der nicht sauber druckt.
    # Solche Stege werden auf Straßentiefe abgesenkt.
    u = unary_union(fl + [mm(roads), mm(bb)])
    steg = u.buffer(0.25, join_style='mitre').buffer(-0.25, join_style='mitre').difference(u).intersection(unary_union(fl).buffer(0.6)).buffer(0)
    steg = [g for g in getattr(steg, 'geoms', [steg]) if g.geom_type == 'Polygon' and g.area > 0.02]
    if steg: schnitt = schnitt + ext(unary_union(steg), -RI, 1)
    model = model - (schnitt - city)                           # Häuser bleiben stehen, die Rille läuft nur im Gelände
    alle = unary_union(fl); rm = mm(roads)
    grenze_info = dict(ortsteil=A.grenze, laenge_m=round(rand.length / S), striche=len(fl), davon_flach_ueber_taschen=len(flach), ausgelassen_am_steckloch=len(weg),
                       breite_mm=GW, tiefe_mm=GT, tiefe_flach_mm=RI, stege_abgesenkt=len(steg), stege_mm2=round(sum(g.area for g in steg), 1), anteil_in_strassen=round(alle.intersection(rm).area / alle.area, 2))
    print('Ortsteilgrenze:', grenze_info)

# ---------------------------------------------------------------- Kacheln schneiden, beschriften, schreiben
info = []
for iy in range(NY - 1, -1, -1):
    for ix in range(NX):
        x0, y0 = ix * tw, iy * th; f = 0.3                    # Fase unten gegen den Elefantenfuß, damit die Fugen schließen
        ecken = ((x0, y0), (x0 + tw, y0), (x0 + tw, y0 + th), (x0, y0 + th))
        pts = [[x0 + f, y0 + f, -T], [x0 + tw - f, y0 + f, -T], [x0 + tw - f, y0 + th - f, -T], [x0 + f, y0 + th - f, -T]]
        pts += [[x, y, z] for z in (-T + f, 400) for x, y in ecken]
        part = model ^ m3.Manifold.hull_points(np.array(pts, np.float64))
        name = 'gropiusstadt' if NX * NY == 1 else f'platte_{"ABCDEFGH"[ix]}{NY - iy}'
        if NX * NY > 1:                                        # Name und Nordpfeil auf der Unterseite, gespiegelt
            lab = unary_union([text(name[-2:], 9, 0, 0, 'm'), Polygon([(16, 0), (18.5, 9), (21, 0), (18.5, 2.2)]), text('N', 3.2, 18.5, 10.2, 'm')])
            lab = affinity.scale(lab, -1, 1, origin=(0, 0))    # von unten gelesen richtig herum, Norden bleibt oben
            part = part - ext(affinity.translate(lab, x0 + tw / 2 + 4, y0 + th / 2 - 4.5), -T - 1, -T + raster(0.4, 0.2))
        part, nteile, splitter = sauber(part.translate([-x0, -y0, T]))   # auf das Bett: Ecke im Ursprung, Unterseite z=0
        part, kneif, kfalsch = repariere(part)
        path = f'{A.out}/{name}_1zu{MASS}{HSUF}.stl'; n = stl(path, part); b = part.bounding_box()
        hat = bool(steck) and box(x0, y0, x0 + tw, y0 + th).contains(steck['part'].centroid)
        info.append(dict(datei=os.path.basename(path), dreiecke=n, mm=[round(b[3] - b[0], 1), round(b[4] - b[1], 1), round(b[5] - b[2], 2)],
                         volumen_cm3=round(part.volume() / 1000, 1), geschlossen=part.status() == m3.Error.NoError, teile=nteile,
                         splitter_entfernt=splitter, steckloch=hat, schmal_mm3=schmal(part, T)[0],
                         netz_repariert=kneif, kanten_falsch=kfalsch))
        print(info[-1])
if steck:                                                    # Probestück 50 × 50 mm um das Steckhaus: Passung, Farbe und Höhen vorab prüfen
    c = steck['part'].centroid; P = 25
    probe = sauber((model ^ m3.Manifold.cube([2 * P, 2 * P, 500]).translate([c.x - P, c.y - P, -T])).translate([-(c.x - P), -(c.y - P), T]))[0]
    probe, pk, pf = repariere(probe)
    stl(f'{A.out}/probe_steckhaus_1zu{MASS}{HSUF}.stl', probe); b = probe.bounding_box()
    print(f'Probestück: {b[3] - b[0]:.0f} × {b[4] - b[1]:.0f} × {b[5] - b[2]:.1f} mm, geschlossen {probe.status() == m3.Error.NoError}, Netz repariert {pk}, Kanten falsch {pf}')
json.dump(dict(massstab=MASS, mm_je_m=S, ueberhoehung=A.hoehe, schicht_mm=LH, luecken=luecken, baukoerper=len(I9), platte_mm=T, rille_mm=RI, titel_mm=TH, gebaeude=len(solids), weggelassen_zu_klein=n_klein,
               steckhaus=None if not steck else dict(id=A.steck, teil=A.steck_teil, mm=steck['mm'], m=steck['m'], mitte_m=steck['mitte_m'], spiel_mm=SPIEL),
               titel=titel_info, grenze=grenze_info, bereinigt=bereinigt, verbinder=len(taschen), kacheln=info), open(f'{A.out}/info.json', 'w'), indent=1, ensure_ascii=False)
