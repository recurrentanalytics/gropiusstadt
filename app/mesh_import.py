#!/usr/bin/env python3
"""Berlin 3D-Mesh (OBJ + Texturen) -> fassaden.json + fassaden_*.jpg fuer den Viewer.

Aufruf:  python3 mesh_import.py ORDNER_MIT_OBJ [--offset X Y Z] [--crs 25833] [--tex 2048]

- liest alle *.obj unter ORDNER (rekursiv) mit ihren .mtl/Texturen
- Koordinaten: EPSG:25833 (ETRS89/UTM33), Hoehe in m. Haben die OBJ-Dateien
  eine lokale Verschiebung (steht meist in einer .txt/.xml neben den Kacheln),
  diese mit --offset angeben.
- behaelt nur Dreiecke im Pilotausschnitt (Rahmen aus lod2.json, 1,3 x 1,2 km)
- rechnet in denselben lokalen Rahmen wie lod2.json um (Meter, Ursprung = Pilotmitte)
- Bodenhoehe = 2-%-Quantil aller Hoehen im Ausschnitt (Gelaende dort fast eben)
- verkleinert Texturen auf hoechstens --tex Pixel Kantenlaenge
"""
import sys, os, json, math, base64, argparse, glob
import numpy as np
from pyproj import Transformer
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument('src'); ap.add_argument('--offset', nargs=3, type=float, default=[0, 0, 0])
ap.add_argument('--crs', type=int, default=25833); ap.add_argument('--tex', type=int, default=2048)
ap.add_argument('--half', type=float, nargs=2, default=[700, 650], help='halbe Breite/Hoehe des Ausschnitts in m')
a = ap.parse_args()

lon0, lat0 = json.load(open(os.path.join(HERE, 'lod2.json')))['origin']
def merc(lon, lat): return (np.asarray(lon) + 180) / 360, (1 - np.log(np.tan(np.pi / 4 + np.radians(lat) / 2)) / np.pi) / 2
mx0, my0 = merc(lon0, lat0); S = 40075016.686 * math.cos(math.radians(lat0))
T = Transformer.from_crs(a.crs, 4326, always_xy=True)
ox, oy, oz = a.offset

def read_mtl(path):
    m, cur = {}, None
    for ln in open(path, errors='ignore'):
        p = ln.split()
        if not p: continue
        if p[0] == 'newmtl': cur = p[1]
        elif p[0] == 'map_Kd' and cur: m[cur] = os.path.join(os.path.dirname(path), ' '.join(p[1:]))
    return m

groups = {}  # texture path -> (list pos, list uv)
for obj in sorted(glob.glob(os.path.join(a.src, '**', '*.obj'), recursive=True)):
    V, VT, mtl, cur = [], [], {}, None
    faces = {}
    for ln in open(obj, errors='ignore'):
        if ln.startswith('v '): V.append(ln.split()[1:4])
        elif ln.startswith('vt '): VT.append(ln.split()[1:3])
        elif ln.startswith('mtllib'): mtl.update(read_mtl(os.path.join(os.path.dirname(obj), ln.split(None, 1)[1].strip())))
        elif ln.startswith('usemtl'): cur = ln.split()[1]
        elif ln.startswith('f '):
            idx = [w.split('/') for w in ln.split()[1:]]
            for k in range(1, len(idx) - 1):  # Faecher-Triangulierung
                faces.setdefault(cur, []).append([idx[0], idx[k], idx[k + 1]])
    if not V: continue
    V = np.array(V, float) + [ox, oy, oz]; VT = np.array(VT, float) if VT else np.zeros((1, 2))
    lon, lat = T.transform(V[:, 0], V[:, 1]); mx, my = merc(lon, lat)
    L = np.stack([(mx - mx0) * S, -(my - my0) * S, V[:, 2]], 1).astype(np.float32)
    for mname, fl in faces.items():
        tex = mtl.get(mname)
        if not tex: continue
        vi = np.array([[int(w[0]) for w in f] for f in fl]); ti = np.array([[int(w[1]) if len(w) > 1 and w[1] else 1 for w in f] for f in fl])
        vi = np.where(vi < 0, len(V) + vi, vi - 1); ti = np.where(ti < 0, len(VT) + ti, ti - 1)
        P = L[vi]; c = P[:, :, :2].mean(1)
        keep = (np.abs(c[:, 0]) < a.half[0]) & (np.abs(c[:, 1]) < a.half[1])
        if not keep.any(): continue
        g = groups.setdefault(tex, ([], []))
        g[0].append(P[keep].reshape(-1, 3)); g[1].append(VT[ti[keep]].reshape(-1, 2).astype(np.float32))
    print(obj, 'ok', file=sys.stderr)

if not groups: sys.exit('Keine texturierten Dreiecke im Pilotausschnitt gefunden. Koordinaten/--offset pruefen.')
allz = np.concatenate([np.concatenate(g[0])[:, 2] for g in groups.values()])
z0 = float(np.quantile(allz, .02))
out = dict(origin=[lon0, lat0], z0=z0, groups=[])
for i, (tex, (P, U)) in enumerate(groups.items()):
    P = np.concatenate(P); P[:, 2] -= z0; U = np.concatenate(U)
    im = Image.open(tex).convert('RGB'); im.thumbnail((a.tex, a.tex))
    name = f'fassaden_{i:03d}.jpg'; im.save(os.path.join(HERE, name), quality=82)
    out['groups'].append(dict(tex=name, pos=base64.b64encode(P.astype('<f4').tobytes()).decode(),
                              uv=base64.b64encode(U.astype('<f4').tobytes()).decode(), n=len(P) // 3))
json.dump(out, open(os.path.join(HERE, 'fassaden.json'), 'w'), separators=(',', ':'))
print(f"{sum(g['n'] for g in out['groups'])} Dreiecke, {len(out['groups'])} Texturen, Boden {z0:.1f} m", file=sys.stderr)
