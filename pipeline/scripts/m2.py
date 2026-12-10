import cv2,numpy as np,sys,itertools
# raw historic -> reference (georeferenced warp, 0.5 m/px). brute force scale; detector on blurred images
raw=cv2.imread(sys.argv[1],0); ref=cv2.imread(sys.argv[2],0)
def prep(im,f):
    im=cv2.resize(im,None,fx=f,fy=f,interpolation=cv2.INTER_AREA); im=cv2.GaussianBlur(im,(0,0),1.0)
    return cv2.createCLAHE(2.0,(8,8)).apply(im)
rf=0.5  # ref to 1 m/px
R=prep(ref,rf); mR=(cv2.resize(ref,None,fx=rf,fy=rf)>5).astype(np.uint8)*255
det=cv2.AKAZE_create(threshold=0.0005) if len(sys.argv)>4 and sys.argv[4]=='akaze' else cv2.SIFT_create(15000)
kr,dr=det.detectAndCompute(R,mR)
best=None
for side in [float(s) for s in sys.argv[3].split(',')]:
    f=side*1000/raw.shape[1]  # m per raw px -> to 1 m/px
    A=prep(raw,f); m=np.zeros_like(A); b=int(.06*A.shape[1]); m[b:-b,b:-b]=255
    ka,da=det.detectAndCompute(A,m)
    if isinstance(det,cv2.SIFT): ms=cv2.FlannBasedMatcher(dict(algorithm=1,trees=5),dict(checks=64)).knnMatch(da,dr,k=2)
    else: ms=cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(da,dr,k=2)
    g=[x for x,y in ms if x.distance<0.8*y.distance]
    if len(g)<10: continue
    H,mm=cv2.estimateAffinePartial2D(np.float32([ka[x.queryIdx].pt for x in g]),np.float32([kr[x.trainIdx].pt for x in g]),method=cv2.RANSAC,ransacReprojThreshold=4)
    n=int(mm.sum()) if mm is not None else 0
    sc=np.hypot(H[0,0],H[0,1]) if H is not None else 0; rot=np.degrees(np.arctan2(H[1,0],H[0,0])) if H is not None else 0
    print('side',side,'good',len(g),'inl',n,'scale',round(sc,3),'rot',round(rot,1),flush=True)
    if best is None or n>best[0]: best=(n,side,f,H)
n,side,f,H=best
# express as raw full px -> ortho px (0.5 m): ortho = 2*(H @ [f*x, f*y])
M=np.vstack([H,[0,0,1]]); S=np.diag([f,f,1]); O=np.diag([2,2,1]); Hfull=O@M@S
np.save(sys.argv[1].split('/')[-1][:4]+'_H.npy',Hfull); print('best',n,side)
# guided stage at the best scale
f=best[2]; A=prep(raw,f); m=np.zeros_like(A); b=int(.06*A.shape[1]); m[b:-b,b:-b]=255
ka,da=det.detectAndCompute(A,m); pa=np.float32([k.pt for k in ka]); pr=np.float32([k.pt for k in kr])
Hc=np.vstack([best[3],[0,0,1]])
ms=cv2.FlannBasedMatcher(dict(algorithm=1,trees=5),dict(checks=128)).knnMatch(da,dr,k=15)
ci=np.array([[c.trainIdx for c in x]+[0]*(15-len(x)) for x in ms]); cd=np.array([[c.distance for c in x]+[1e9]*(15-len(x)) for x in ms])
for rad,th in [(40,6),(20,4),(10,3)]:
    pred=cv2.perspectiveTransform(pa[None],Hc)[0]; dd=np.hypot(*(pr[ci]-pred[:,None,:]).transpose(2,0,1)); ok=dd<rad
    j=np.where(ok,cd,1e9).argmin(1); has=ok.any(1)
    Hn,mm=cv2.findHomography(pa[has],pr[ci[has,j[has]]],cv2.RANSAC,th,maxIters=50000)
    print('guided rad',rad,'cands',int(has.sum()),'inl',int(mm.sum()),flush=True)
    if mm.sum()>=15: Hc=Hn
S=np.diag([f,f,1]); O=np.diag([2,2,1]); np.save(sys.argv[1].split('/')[-1][:4]+'_H.npy',O@Hc@S)
