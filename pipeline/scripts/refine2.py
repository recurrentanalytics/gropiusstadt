# Verfeinert alle Rahmen eines Jahres gegen ein Referenzmosaik (Vollraster). H_k <- C_k @ H_k
import cv2, numpy as np, os, sys, json
SP = '/tmp/claude-0/s/927773031208/scratchpad/'; FW = SP + 'full/work/'
year, refy = sys.argv[1], sys.argv[2]
W, H = 5920, 4480; F = .5  # Arbeitsraster 1 m
cl = cv2.createCLAHE(2.0, (8, 8))
ref = cv2.imread(FW + f'mos_{refy}.jpg', 0) if refy != '2025' else cv2.imread(FW + 'ortho_2025.jpg', 0)
r1 = cl.apply(cv2.resize(ref, None, fx=F, fy=F, interpolation=cv2.INTER_AREA))
sift = cv2.SIFT_create(80000, contrastThreshold=.02)
kr, dr = sift.detectAndCompute(r1, (r1 > 5).astype(np.uint8) * 255); pr = np.float32([k.pt for k in kr])
fl = cv2.FlannBasedMatcher(dict(algorithm=1, trees=5), dict(checks=96))
ks = sorted(f[2:-4] for f in os.listdir(FW) if f.startswith('H_' + year) and f.endswith('.npy'))
S = np.diag([F, F, 1]); out = {}
for k in ks:
    Hm = np.load(FW + f'H_{k}.npy'); im = cv2.imread(SP + 'raw/' + k + '.jpg', 0); h, w = im.shape
    m = np.zeros_like(im); b = int(.05 * w); m[b:h - b, b:w - b] = 255
    wi = cv2.warpPerspective(im, S @ Hm, (int(W * F), int(H * F)), flags=cv2.INTER_AREA)
    wm = cv2.warpPerspective(m, S @ Hm, (int(W * F), int(H * F)), flags=cv2.INTER_NEAREST)
    wm = cv2.erode(wm, np.ones((15, 15), np.uint8))
    ka, da = sift.detectAndCompute(cl.apply(wi), wm); pa = np.float32([q.pt for q in ka])
    if da is None or len(pa) < 50: out[k] = 'zu wenig Merkmale'; continue
    ms = fl.knnMatch(da, dr, k=12)
    ci = np.array([[c.trainIdx for c in x] + [0] * (12 - len(x)) for x in ms]); cd = np.array([[c.distance for c in x] + [1e9] * (12 - len(x)) for x in ms])
    C = np.eye(3); n = 0
    for rad, th in [(18, 4), (9, 2.5), (5, 1.5)]:
        pred = cv2.perspectiveTransform(pa[None], C)[0]; dd = np.hypot(*(pr[ci] - pred[:, None, :]).transpose(2, 0, 1)); ok = dd < rad
        j = np.where(ok, cd, 1e9).argmin(1); has = ok.any(1)
        if has.sum() < 40: break
        Cn, mm = cv2.findHomography(pa[has], pr[ci[has, j[has]]], cv2.RANSAC, th, maxIters=30000)
        if Cn is None: break
        nn = int(mm.sum())
        if nn >= 80: C = Cn; n = nn
    if n == 0: out[k] = 'keine Verfeinerung'; continue
    # Plausibilitaet: Korrektur in der Fussabdruck-Mitte
    ys, xs = np.nonzero(wm); c = np.float32([[[xs.mean(), ys.mean()]]])
    shift = float(np.linalg.norm(cv2.perspectiveTransform(c, C) - c))  # in m (1-m-Raster)
    if shift > 25: out[k] = f'verworfen, Korrektur {shift:.1f} m'; continue
    np.save(FW + f'H_{k}.npy', np.linalg.inv(S) @ C @ S @ Hm); out[k] = dict(inlier=n, korrektur_m=round(shift, 1))
    print(k, out[k], flush=True)
json.dump(out, open(FW + f'refine_{year}_vs_{refy}.json', 'w'), indent=1); print(out)
