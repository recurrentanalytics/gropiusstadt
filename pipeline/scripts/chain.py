# Georeferenz fuer alle Rahmen eines Jahres: Verkettung ueber Nachbarbilder + Verfeinerung gegen Orthofoto 2025
# Ergebnis: full/work/H_<schluessel>.npy  (Rohbild-px -> Vollraster-px, 0,5 m, Ursprung 394180/5810890)
import cv2, numpy as np, json, csv, sys, os
SP = '/tmp/claude-0/s/927773031208/scratchpad/'
FW = SP + 'full/work/'
year = sys.argv[1]
FX0, FY1 = 394180, 5810890
Tp = np.array([[1, 0, (395100 - FX0) / .5], [0, 1, (FY1 - 5810350) / .5], [0, 0, 1]])
R = {r['schluessel']: r for r in csv.DictReader(open(SP + 'dl/luftbilder_gropiusstadt.csv'))}
frames = sorted(f[:-4] for f in os.listdir(SP + 'raw') if f.startswith(year) and f.endswith('_pan.jpg'))
seed = {'1959': {'1959_10_5130_pan': 'pilot/georef_1959.json'}, '1969': {'1969_10_35_954_pan': 'pilot/georef_1969.json', '1969_10_35_955_pan': 'h55.npy'},
        '1974': {'1974_10_16_507_pan': 'pilot/georef_1974.json', '1974_10_16_508_pan': 'h508.npy'},
        '1979': {'1979_10_15_188_pan': 'pilot/georef_1979.json', '1979_10_15_187_pan': 'h187.npy'}}[year]
known = {}
for k, f in seed.items():
    H = np.array(json.load(open(SP + f))['H_full_to_ortho']) if f.endswith('.json') else np.load(SP + f)
    known[k] = Tp @ H
SC = .25  # Arbeitsmassstab Rohbild
sift = cv2.SIFT_create(12000)
cl = cv2.createCLAHE(2.0, (8, 8))
cache = {}
def feats(k):
    if k not in cache:
        im = cv2.imread(SP + 'raw/' + k + '.jpg', 0); h, w = im.shape
        s = cv2.resize(im, None, fx=SC, fy=SC, interpolation=cv2.INTER_AREA); s = cl.apply(s)
        m = np.zeros_like(s); b = int(.05 * s.shape[1]); m[b:-b, b:-b] = 255
        kp, d = sift.detectAndCompute(s, m); cache[k] = (np.float32([p.pt for p in kp]), d, (w, h))
    return cache[k]
fl = cv2.FlannBasedMatcher(dict(algorithm=1, trees=5), dict(checks=64))
def pair(a, b):  # H: a-raw -> b-raw
    pa, da, _ = feats(a); pb, db, _ = feats(b)
    ms = fl.knnMatch(da, db, k=2); g = [m for m, n in ms if m.distance < .75 * n.distance]
    if len(g) < 30: return None, 0
    H, mk = cv2.findHomography(pa[[m.queryIdx for m in g]], pb[[m.trainIdx for m in g]], cv2.RANSAC, 4.0, maxIters=20000)
    if H is None: return None, 0
    S = np.diag([SC, SC, 1]); return np.linalg.inv(S) @ H @ S, int(mk.sum())
# Referenz: Orthofoto 2025 in 1 m
ref = cv2.imread(FW + 'ortho_2025.jpg', 0); ref1 = cl.apply(cv2.resize(ref, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA))
kr, dr = cv2.SIFT_create(60000).detectAndCompute(ref1, None); pr = np.float32([k.pt for k in kr])
def refine(k, H0):
    im = cv2.imread(SP + 'raw/' + k + '.jpg', 0)
    O = np.diag([.5, .5, 1]); Hc = O @ H0  # raw -> 1m-Raster
    sc = np.sqrt(abs(np.linalg.det(Hc[:2, :2]))); f = sc  # raw->1m
    A = cl.apply(cv2.resize(im, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)); m = np.zeros_like(A); b = int(.06 * A.shape[1]); m[b:-b, b:-b] = 255
    ka, da = cv2.SIFT_create(20000).detectAndCompute(A, m); pa = np.float32([q.pt for q in ka])
    Hs = Hc @ np.linalg.inv(np.diag([f, f, 1]))
    ms = fl.knnMatch(da, dr, k=15)
    ci = np.array([[c.trainIdx for c in x] + [0] * (15 - len(x)) for x in ms]); cd = np.array([[c.distance for c in x] + [1e9] * (15 - len(x)) for x in ms])
    best = None
    for rad, th in [(25, 5), (12, 3), (6, 2)]:
        pred = cv2.perspectiveTransform(pa[None], Hs)[0]; dd = np.hypot(*(pr[ci] - pred[:, None, :]).transpose(2, 0, 1)); ok = dd < rad
        j = np.where(ok, cd, 1e9).argmin(1); has = ok.any(1)
        if has.sum() < 30: break
        Hn, mm = cv2.findHomography(pa[has], pr[ci[has, j[has]]], cv2.RANSAC, th, maxIters=30000)
        n = int(mm.sum()) if mm is not None else 0
        if n >= 60: Hs = Hn; best = n
    if best is None: return None, 0
    return np.linalg.inv(O) @ Hs @ np.diag([f, f, 1]), best
log = {}
# Seeds ebenfalls gegen 2025 nachfuehren? Nein: Pilot-Georeferenz ist geprueft, bleibt.
todo = [k for k in frames if k not in known]
while todo:
    # naechstes unbekanntes Bild mit kleinstem Abstand zu einem bekannten
    def dist(a, b): return np.hypot(float(R[a]['x_utm33']) - float(R[b]['x_utm33']), float(R[a]['y_utm33']) - float(R[b]['y_utm33']))
    k, kk = min(((u, v) for u in todo for v in known), key=lambda p: dist(*p))
    Hfk, n = pair(k, kk)
    H0 = known[kk] @ Hfk if Hfk is not None else None
    if H0 is None:
        print(k, 'keine Verkettung zu', kk); todo.remove(k); continue
    Hr, nr = refine(k, H0)
    # Abweichung Verkettung vs Verfeinerung in der Bildmitte
    c = np.float32([[[3262, 2978]]]) if not year == '1979' else np.float32([[[3969, 3696]]])
    if Hr is not None:
        dv = float(np.linalg.norm(cv2.perspectiveTransform(c, Hr) - cv2.perspectiveTransform(c, H0))) * .5
        use = Hr if dv < 30 else H0
    else: dv = None; use = H0
    known[k] = use; todo.remove(k)
    log[k] = dict(von=kk, tie=n, ref_inl=nr, diff_m=dv, quelle='2025' if use is Hr else 'Kette')
    print(k, log[k], flush=True)
for k, H in known.items(): np.save(FW + f'H_{k}.npy', H)
json.dump(log, open(FW + f'chain_{year}.json', 'w'), indent=1)
