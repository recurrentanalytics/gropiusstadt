import cv2, numpy as np, json, glob
from pyproj import Transformer
SP = '/tmp/claude-0/s/927773031208/scratchpad/'; FW = SP + 'full/work/'; OUT = SP + 'full/out/'
FX0, FX1, FY0, FY1 = 394180, 397140, 5808650, 5810890
T = Transformer.from_crs(25833, 4326, always_xy=True)
corners = [list(map(lambda v: round(v, 7), T.transform(x, y))) for x, y in [(FX0, FY1), (FX1, FY1), (FX1, FY0), (FX0, FY0)]]
json.dump(dict(corners=corners), open(OUT + 'frame.json', 'w'))
o = cv2.imread(FW + 'ortho_2025.jpg'); cv2.imwrite(OUT + 'lb_2025.jpg', cv2.resize(o, (2960, 2240), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 80])
BG = 214  # Hintergrund ohne Bildabdeckung (hellgrau wie Kartengrund)
for y in ('1959', '1969', '1974', '1979'):
    m = cv2.imread(FW + f'mos_{y}.jpg', 0); s = cv2.resize(m, (2960, 2240), interpolation=cv2.INTER_AREA)
    cov = cv2.resize((m > 3).astype(np.uint8), (2960, 2240), interpolation=cv2.INTER_NEAREST) > 0
    cov = cv2.erode(cov.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    s[~cov] = BG; cv2.imwrite(OUT + f'lb_{y}.jpg', s, [cv2.IMWRITE_JPEG_QUALITY, 80])
    print(y, 'Abdeckung', round(float(cov.mean()), 3))
# Hoehenkarte 1969 (Farbbild): je Paar Hoehe aus Disparitaet minus lokalem Boden, Mosaik nach naechster Paarmitte
DT = json.load(open(FW + 'dating.json')); HY = {(a, b): v for a, b, v in DT['H']}
Hh = np.full((4480, 5920), np.nan, np.float32); best = np.full((4480, 5920), 1e12, np.float32)
yy, xx = np.mgrid[0:4480, 0:5920].astype(np.float32)
for j in sorted(glob.glob(FW + 'disp_1969*.json')):
    p = json.load(open(j)); d = np.load(j[:-5] + '.npy').astype(np.float32); h_, w_ = d.shape; ox, oy = p['x0'], p['y0']
    st = p['a'].split('_')[2]; Hf = HY.get(('1969', st), HY[('1969', '*')]); B = p['Bpx'] * .5
    v = np.isfinite(d); dz = np.where(v, d, 0).astype(np.float32)
    # Boden: Median in grobem Raster (gross genug, dass Hochhaeuser herausfallen)
    BS = 96; gh, gw = (h_ + BS - 1) // BS, (w_ + BS - 1) // BS; gr = np.full((gh, gw), np.nan, np.float32)
    for r in range(gh):
        for q in range(gw):
            blk = d[max(0, r * BS - BS):(r + 2) * BS, max(0, q * BS - BS):(q + 2) * BS]; f = blk[np.isfinite(blk)]
            if len(f) > 200: gr[r, q] = np.percentile(f, 30)
    gr = np.where(np.isfinite(gr), gr, np.nanmedian(gr)); g = cv2.resize(gr.astype(np.float32), (gw * BS, gh * BS), interpolation=cv2.INTER_LINEAR)[:h_, :w_]
    dm = np.clip(d - g, 0, None) * .5; h = Hf * dm / (B + dm)
    mid = (np.array(p['N1']) + np.array(p['N2'])) / 2
    dist = (xx[oy:oy + h_, ox:ox + w_] - mid[0]) ** 2 + (yy[oy:oy + h_, ox:ox + w_] - mid[1]) ** 2
    sel = v & (dist < best[oy:oy + h_, ox:ox + w_])
    best[oy:oy + h_, ox:ox + w_][sel] = dist[sel]; Hh[oy:oy + h_, ox:ox + w_][sel] = h[sel]
    print(j[-30:], flush=True)
hs = cv2.resize(np.nan_to_num(Hh, nan=0), (2960, 2240), interpolation=cv2.INTER_AREA)
hs = cv2.medianBlur(hs.astype(np.float32), 3)
t = np.clip((hs - 2) / 68, 0, 1)
ST = np.array([[13, 8, 135], [126, 3, 168], [204, 71, 120], [248, 149, 64], [240, 249, 33]], np.float32); xs = np.linspace(0, 1, 5)
rgba = np.zeros(t.shape + (4,), np.uint8)
for ch in range(3): rgba[..., ch] = np.interp(t, xs, ST[:, ch]).astype(np.uint8)
rgba[..., 3] = np.where(hs > 2.5, 235, 0).astype(np.uint8)
cv2.imwrite(OUT + 'hoehe_1969.png', cv2.cvtColor(rgba, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_PNG_COMPRESSION, 9])
print(corners)
