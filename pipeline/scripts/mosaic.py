# Mosaik je Jahr auf Vollraster (0,5 m); je Pixel das Bild mit naechstem Nadir. Danach Lagepruefung gegen 2025.
import cv2, numpy as np, os, sys, json
SP = '/tmp/claude-0/s/927773031208/scratchpad/'; FW = SP + 'full/work/'
W, H = 5920, 4480
year = sys.argv[1]
ks = sorted(f[2:-4] for f in os.listdir(FW) if f.startswith('H_' + year) and f.endswith('.npy'))
best = np.full((H, W), 1e12, np.float32); mos = np.zeros((H, W), np.uint8); idx = np.full((H, W), -1, np.int16)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
nad = {}
for i, k in enumerate(ks):
    Hm = np.load(FW + f'H_{k}.npy'); im = cv2.imread(SP + 'raw/' + k + '.jpg', 0); h, w = im.shape
    # Rahmen (Messmarken, Beschriftung) wegschneiden: inneres Feld 90 %
    m = np.zeros_like(im); b = int(.05 * w); m[b:h - b, b:w - b] = 255
    wi = cv2.warpPerspective(im, Hm, (W, H), flags=cv2.INTER_AREA); wm = cv2.warpPerspective(m, Hm, (W, H), flags=cv2.INTER_NEAREST) > 0
    c = cv2.perspectiveTransform(np.float32([[[w / 2, h / 2]]]), Hm)[0, 0]; nad[k] = c.tolist()
    d = (xx - c[0]) ** 2 + (yy - c[1]) ** 2
    sel = wm & (d < best); best[sel] = d[sel]; mos[sel] = wi[sel]; idx[sel] = i
cv2.imwrite(FW + f'mos_{year}.jpg', mos, [cv2.IMWRITE_JPEG_QUALITY, 88])
np.save(FW + f'mosidx_{year}.npy', idx); json.dump(dict(frames=ks, nadir=nad), open(FW + f'mos_{year}.json', 'w'))
# Lagepruefung: Phasenkorrelation der Gradienten gegen Orthofoto 2025, Kacheln 400 m
ref = cv2.imread(FW + 'ortho_2025.jpg', 0)
def grad(a): a = cv2.GaussianBlur(a.astype(np.float32), (0, 0), 2); return cv2.magnitude(cv2.Sobel(a, cv2.CV_32F, 1, 0), cv2.Sobel(a, cv2.CV_32F, 0, 1))
G1, G2 = grad(mos), grad(ref); T = 800; res = []
for y0 in range(0, H - T + 1, 600):
    for x0 in range(0, W - T + 1, 600):
        a = G1[y0:y0 + T, x0:x0 + T]; b = G2[y0:y0 + T, x0:x0 + T]
        if (mos[y0:y0 + T, x0:x0 + T] == 0).mean() > .2: continue
        win = cv2.createHanningWindow((T, T), cv2.CV_32F)
        (dx, dy), r = cv2.phaseCorrelate(b, a, win)
        res.append((x0, y0, round(dx * .5, 1), round(dy * .5, 1), round(r, 2)))
good = [r for r in res if r[4] > .08]
print(year, 'Bilder', len(ks), 'Kacheln', len(res), 'belastbar', len(good))
for r in res: print('  x%5d y%5d  dx %6.1f m dy %6.1f m  r %.2f' % r)
json.dump(res, open(FW + f'lage_{year}.json', 'w'))
