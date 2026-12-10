# Hoehen je Gebaeudegruppe und Jahr aus allen Stereopaaren (Vollraster)
import cv2, numpy as np, json, glob, sys
from collections import defaultdict
SP = '/tmp/claude-0/s/927773031208/scratchpad/'; FW = SP + 'full/work/'
FX0, FY1 = 394180, 5810890; W, H = 5920, 4480
G = json.load(open(FW + 'groups.json'))
# LoD2-Dachhoehe (flaechengewichtet) und Maximalhoehe je Gruppe
P = np.fromfile(SP + 'full/out/lod2.bin', np.float32).reshape(-1, 3, 3).astype(float); K = np.fromfile(SP + 'full/out/lod2_kind.bin', np.uint8)
L = json.load(open(SP + 'full/out/lod2.json'))['buildings']
A = defaultdict(float); Z = defaultdict(float); HM = defaultdict(float)
for b in L:
    if b['m'] < 0: continue
    t = P[b['s']:b['s'] + b['n']]; k = K[b['s']:b['s'] + b['n']]; r = t[k == 1]
    HM[b['m']] = max(HM[b['m']], b['h'])
    if len(r) == 0: continue
    u = r[:, 1, :2] - r[:, 0, :2]; v = r[:, 2, :2] - r[:, 0, :2]; ar = .5 * abs(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0])
    A[b['m']] += float(ar.sum()); Z[b['m']] += float((ar * r[:, :, 2].mean(1)).sum())
hroof = {m: Z[m] / A[m] for m in A if A[m] > 0}
def poly(e):
    g = e['geom']; PP = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    return [np.array([[(x - FX0) / .5, (FY1 - y) / .5] for x, y in p[0]], np.float32) for p in PP]
allmask = np.zeros((H, W), np.uint8)
for e in G: cv2.fillPoly(allmask, [p.astype(np.int32) for p in poly(e)], 1)
near = cv2.dilate(allmask, np.ones((9, 9), np.uint8))
pairs = []
for j in sorted(glob.glob(FW + 'disp_*.json')):
    m = json.load(open(j)); m['d'] = np.load(j[:-5] + '.npy').astype(np.float32); m['year'] = m['a'][:4]; pairs.append(m)
print('Paare', len(pairs), flush=True)
out = defaultdict(dict)
for e in G:
    hr = hroof.get(e['id'])
    if hr is None or hr < 6.5: continue
    PL = poly(e); c = np.vstack(PL).mean(0)
    x0, y0 = np.vstack(PL).min(0).astype(int) - 40; x1, y1 = np.vstack(PL).max(0).astype(int) + 40
    if x0 < 0 or y0 < 0 or x1 >= W or y1 >= H: continue
    for yr in ('1959', '1969', '1974', '1979'):
        best = None
        for p in pairs:
            if p['year'] != yr: continue
            d = p['d']; ox, oy = p['x0'], p['y0']; h_, w_ = d.shape
            if x0 < ox or y0 < oy or x1 >= ox + w_ or y1 >= oy + h_: continue
            N1, N2 = np.array(p['N1']), np.array(p['N2']); mid = (N1 + N2) / 2; dist = float(np.linalg.norm(c - mid))
            sub = d[y0 - oy:y1 - oy, x0 - ox:x1 - ox]
            m0 = np.zeros(sub.shape, np.uint8); cv2.fillPoly(m0, [(q - [x0, y0]).astype(np.int32) for q in PL], 1)
            if np.isfinite(sub[m0 > 0]).mean() < .4: continue
            if best is None or dist < best[0]: best = (dist, p, sub, m0)
        if best is None: continue
        dist, p, sub, m0 = best
        N1 = np.array(p['N1']); Bpx = p['Bpx']
        nr = near[y0:y1, x0:x1]
        ring = ((cv2.dilate(m0, np.ones((41, 41), np.uint8)) - cv2.dilate(m0, np.ones((13, 13), np.uint8))) > 0) & (nr == 0) & np.isfinite(sub)
        if ring.sum() < 50: continue
        g = float(np.median(sub[ring])); er = cv2.erode(m0, np.ones((3, 3), np.uint8)) if m0.sum() > 200 else m0
        dd = hr / 2600 * Bpx; ok = True
        for it in range(4):
            sh = (c - N1) * dd / Bpx
            # lokale Lagesuche +-4 m um Restversatz der Georeferenz auszugleichen (nur im letzten Schritt)
            cand = [(0, 0)] if it < 3 else [(a, b) for a in (-8, -4, 0, 4, 8) for b in (-8, -4, 0, 4, 8)]
            vals = []
            for a, b in cand:
                M = np.float32([[1, 0, sh[0] + a], [0, 1, sh[1] + b]])
                ms = cv2.warpAffine(er, M, (sub.shape[1], sub.shape[0]), flags=cv2.INTER_NEAREST) > 0
                v = sub[ms]; v = v[np.isfinite(v)]
                if len(v) >= 20 and len(v) / max(1, ms.sum()) > .4: vals.append((float(np.median(v)), len(v) / max(1, ms.sum()), (a, b)))
            if not vals: ok = False; break
            # Bevorzugt: kein Versatz, ausser ein Versatz bringt deutlich hoehere Gueltigkeit
            v0 = next((x for x in vals if x[2] == (0, 0)), None)
            pick = v0 if (v0 and v0[1] >= max(x[1] for x in vals) - .1) else max(vals, key=lambda x: x[1])
            dd = max(0., pick[0] - g)
        if ok:
            out[e['id']][yr] = dict(dpx=round(dd, 2), valid=round(pick[1], 2), B=round(Bpx * .5, 1), pair=p['a'][-12:-4] + '/' + p['b'][-7:-4], shift=pick[2])
json.dump(dict(hroof={k: round(v, 2) for k, v in hroof.items()}, hmax=HM, meas=out), open(FW + 'meas_raw.json', 'w'))
print('gemessen', len(out))
