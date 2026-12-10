# guided refinement from a rough manual similarity
import cv2, numpy as np, sys, json, os
R=os.environ['R']; P=os.environ['P']; GSD=0.5
ref=cv2.imread(f"{P}/{os.environ.get('REF','ortho_2002.jpg')}", cv2.IMREAD_GRAYSCALE); Hr,Wr=ref.shape
clahe=cv2.createCLAHE(3.0,(8,8)); sift=cv2.SIFT_create(40000,contrastThreshold=0.02)
kr,dr=sift.detectAndCompute(clahe.apply(ref),None); ptr=np.float32([k.pt for k in kr])
fl=cv2.FlannBasedMatcher(dict(algorithm=1,trees=5),dict(checks=96))
job=json.loads(sys.argv[1]); fn=job['file']; pairs=np.float32(job['pairs'])  # [[ix,iy,ox,oy],...]
im=cv2.imread(f'{R}/{fn}',cv2.IMREAD_GRAYSCALE); h,w=im.shape
A,_=cv2.estimateAffinePartial2D(np.ascontiguousarray(pairs[:,:2]).reshape(-1,1,2),np.ascontiguousarray(pairs[:,2:]).reshape(-1,1,2),method=cv2.LMEDS); sc=float(np.hypot(A[0,0],A[0,1]))
s=sc  # resample image to ortho resolution
sm=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)
mk=np.zeros_like(sm); m=int(.06*sm.shape[1]); mk[m:-m,m:-m]=255
S=np.array([[1/s,0,0],[0,1/s,0],[0,0,1]]); H=np.vstack([A,[0,0,1]])@S   # sm px -> ortho px
k,d=sift.detectAndCompute(clahe.apply(sm),mk); pts=np.float32([kk.pt for kk in k])
ms=fl.knnMatch(d,dr,k=12); cidx=np.array([[c.trainIdx for c in mm]+[0]*(12-len(mm)) for mm in ms]); cdist=np.array([[c.distance for c in mm]+[1e9]*(12-len(mm)) for mm in ms])
for rad,th in [(float(job.get('rad',80)),8.0),(30,4.0),(12,2.5)]:
    pred=cv2.perspectiveTransform(pts[None],H)[0]
    dd=np.hypot(*(ptr[cidx]-pred[:,None,:]).transpose(2,0,1)); ok=dd<rad
    cd=np.where(ok,cdist,1e9); j=cd.argmin(1); has=ok.any(1)
    src=pts[has]; dst=ptr[cidx[has,j[has]]]
    Hn,mm=cv2.findHomography(src,dst,cv2.RANSAC,th,maxIters=50000,confidence=0.9999)
    ninl=int(mm.sum()); print(fn,'rad',rad,'cands',len(src),'inliers',ninl,flush=True)
    if ninl>=12: H=Hn
inl=mm.ravel()==1
res=np.hypot(*(cv2.perspectiveTransform(src[inl][None],H)[0]-dst[inl]).T)
# spatial spread of inliers
sp=dst[inl]; print('median residual m',float(np.median(res))*GSD,'spread px x',int(sp[:,0].min()),int(sp[:,0].max()),'y',int(sp[:,1].min()),int(sp[:,1].max()))
warp=cv2.warpPerspective(sm,H,(Wr,Hr),borderValue=0)
cv2.imwrite(f"{P}/warp_{job['year']}.jpg",warp,[cv2.IMWRITE_JPEG_QUALITY,90])
json.dump({'file':fn,'scale':s,'H_sm_to_ortho':H.tolist(),'inliers':ninl,'median_res_m':float(np.median(res))*GSD,'manual_pairs':job['pairs']},open(f"{P}/georef_{job['year']}.json",'w'),indent=1)
