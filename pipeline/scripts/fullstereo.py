# Stereo-Disparitaet fuer ein Bildpaar auf dem Vollraster (0,5 m), nur Ueberlappung
import cv2, numpy as np, sys, json
SP = '/tmp/claude-0/s/927773031208/scratchpad/'; FW = SP + 'full/work/'
a, b = sys.argv[1], sys.argv[2]
W, H = 5920, 4480
Ha, Hb = np.load(FW + f'H_{a}.npy'), np.load(FW + f'H_{b}.npy')
ia, ib = cv2.imread(SP + 'raw/' + a + '.jpg', 0), cv2.imread(SP + 'raw/' + b + '.jpg', 0)
def mask(im, Hm):
    h, w = im.shape; m = np.zeros_like(im); bb = int(.05 * w); m[bb:h - bb, bb:w - bb] = 255
    return cv2.warpPerspective(m, Hm, (W, H), flags=cv2.INTER_NEAREST) > 0
ov = mask(ia, Ha) & mask(ib, Hb)
ys, xs = np.nonzero(ov)
if len(xs) == 0: print('keine Ueberlappung'); sys.exit()
x0, x1, y0, y1 = max(0, xs.min() - 20), min(W, xs.max() + 20), max(0, ys.min() - 20), min(H, ys.max() + 20)
T = np.array([[1, 0, -x0], [0, 1, -y0], [0, 0, 1]]); w, h = x1 - x0, y1 - y0
wa = cv2.warpPerspective(ia, T @ Ha, (w, h), flags=cv2.INTER_CUBIC); wb = cv2.warpPerspective(ib, T @ Hb, (w, h), flags=cv2.INTER_CUBIC)
c = lambda Hm, im: cv2.perspectiveTransform(np.float32([[[im.shape[1] / 2, im.shape[0] / 2]]]), Hm)[0, 0]
N1, N2 = c(Ha, ia), c(Hb, ib); Bpx = float(np.linalg.norm(N2 - N1))
ang = np.degrees(np.arctan2(*(N2 - N1)[::-1]))
# Drehen, so dass Basis horizontal; Leinwand gross genug
D = int(np.hypot(w, h)) + 4; cx, cy = w / 2, h / 2
R = cv2.getRotationMatrix2D((cx, cy), ang, 1.0); R[0, 2] += (D - w) / 2; R[1, 2] += (D - h) / 2
A = cv2.warpAffine(wa, R, (D, D)); B = cv2.warpAffine(wb, R, (D, D))
cl = cv2.createCLAHE(2.0, (8, 8))
sg = cv2.StereoSGBM_create(minDisparity=-16, numDisparities=128, blockSize=7, P1=8 * 49, P2=32 * 49, uniquenessRatio=8, speckleWindowSize=80, speckleRange=2, mode=cv2.STEREO_SGBM_MODE_SGBM)
sg = cv2.StereoSGBM_create(minDisparity=-16, numDisparities=128, blockSize=7, P1=8 * 49, P2=32 * 49, uniquenessRatio=8, speckleWindowSize=80, speckleRange=2, mode=cv2.STEREO_SGBM_MODE_SGBM_3WAY)
A2, B2 = cl.apply(A), cl.apply(B); d = np.full(A.shape, np.nan, np.float32)
rows = np.nonzero((A > 0).any(1))[0]; r0, r1 = rows.min(), rows.max() + 1; BH, OV = 1000, 80
for s in range(r0, r1, BH):
    t0, t1 = max(0, s - OV), min(D, s + BH + OV)
    ds = sg.compute(A2[t0:t1], B2[t0:t1]).astype(np.float32) / 16
    d[s:min(D, s + BH)] = ds[s - t0:s - t0 + min(BH, D - s)]
d[(A == 0) | (B == 0) | (d < -15)] = np.nan
Ri = cv2.invertAffineTransform(R); d = cv2.warpAffine(d, Ri, (w, h), flags=cv2.INTER_NEAREST, borderValue=np.nan)
d[~ov[y0:y1, x0:x1]] = np.nan
tag = a.split('_pan')[0] + '__' + b.split('_')[-2]
np.save(FW + f'disp_{tag}.npy', d.astype(np.float16))
json.dump(dict(a=a, b=b, x0=int(x0), y0=int(y0), N1=N1.tolist(), N2=N2.tolist(), Bpx=Bpx), open(FW + f'disp_{tag}.json', 'w'))
v = np.nan_to_num(d, nan=-16); vis = cv2.applyColorMap(np.clip((v + 5) * 4, 0, 255).astype(np.uint8), cv2.COLORMAP_TURBO); vis[np.isnan(d)] = 0
cv2.imwrite(FW + f'disp_{tag}.jpg', cv2.resize(vis, None, fx=.25, fy=.25))
print(tag, 'B m', round(Bpx * .5, 1), 'Flaeche', w, h, 'gueltig', round(float(np.isfinite(d).mean()), 2), flush=True)
