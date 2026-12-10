import cv2,numpy as np,sys,json
raw=cv2.imread(sys.argv[1],0); ref=cv2.imread(sys.argv[2],0); H0=np.array(json.load(open(sys.argv[3]))['H_full_to_ortho']) if sys.argv[3].endswith('.json') else np.load(sys.argv[3])
def prep(im,f):
    im=cv2.resize(im,None,fx=f,fy=f,interpolation=cv2.INTER_AREA); im=cv2.GaussianBlur(im,(0,0),1.0); return cv2.createCLAHE(2.0,(8,8)).apply(im)
det=cv2.SIFT_create(20000)
R=prep(ref,0.5); kr,dr=det.detectAndCompute(R,None); pr=np.float32([k.pt for k in kr])
sc=np.sqrt(abs(np.linalg.det(H0[:2,:2])))  # ortho px per raw px
f=sc*0.5  # raw->1m/px
A=prep(raw,f); m=np.zeros_like(A); b=int(.06*A.shape[1]); m[b:-b,b:-b]=255
ka,da=det.detectAndCompute(A,m); pa=np.float32([k.pt for k in ka])
S=np.diag([f,f,1]); O=np.diag([2,2,1]); Hc=np.linalg.inv(O)@H0@np.linalg.inv(S)
ms=cv2.FlannBasedMatcher(dict(algorithm=1,trees=5),dict(checks=128)).knnMatch(da,dr,k=15)
ci=np.array([[c.trainIdx for c in x]+[0]*(15-len(x)) for x in ms]); cd=np.array([[c.distance for c in x]+[1e9]*(15-len(x)) for x in ms])
for rad,th in [(float(sys.argv[5]) if len(sys.argv)>5 else 30,6),(15,4),(8,3)]:
    pred=cv2.perspectiveTransform(pa[None],Hc)[0]; dd=np.hypot(*(pr[ci]-pred[:,None,:]).transpose(2,0,1)); ok=dd<rad
    j=np.where(ok,cd,1e9).argmin(1); has=ok.any(1)
    Hn,mm=cv2.findHomography(pa[has],pr[ci[has,j[has]]],cv2.RANSAC,th,maxIters=50000)
    n=int(mm.sum()); src=pa[has][mm.ravel()==1]; dst=pr[ci[has,j[has]]][mm.ravel()==1]
    print('guided rad',rad,'cands',int(has.sum()),'inl',n,'spread',int(np.ptp(src[:,0])) if n else 0,flush=True)
    if n>=25: Hc=Hn
np.save(sys.argv[4],O@Hc@S)
