import cv2, numpy as np, sys, json, os, math
R=os.environ['R']; P=os.environ['P']
X0,Y1=395100,5810350; GSD=0.5
ref=cv2.imread(f"{P}/{os.environ.get('REF','ortho_2002.jpg')}", cv2.IMREAD_GRAYSCALE)
Hr,Wr=ref.shape
clahe=cv2.createCLAHE(clipLimit=3.0,tileGridSize=(8,8))
sift=cv2.SIFT_create(nfeatures=60000)
kr,dr=sift.detectAndCompute(clahe.apply(ref),None)
ptr=np.float32([k.pt for k in kr])
def utm2px(x,y): return ((x-X0)/GSD,(Y1-y)/GSD)
jobs=json.loads(sys.argv[1]); out={}
for fn,(cx,cy) in jobs.items():
    im=cv2.imread(f'{R}/{fn}',cv2.IMREAD_GRAYSCALE); h,w=im.shape
    mask=np.zeros_like(im); m=int(0.07*w); mask[m:h-m,m:w-m]=255
    best=None
    for side in json.loads(os.environ.get("SIDES","[1.8,2.0,2.3,2.5]")):
        s=side*1000/w/GSD
        sm=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); mk=cv2.resize(mask,None,fx=s,fy=s,interpolation=cv2.INTER_NEAREST)
        k,d=sift.detectAndCompute(clahe.apply(sm),mk)
        pts=np.float32([kk.pt for kk in k]); c0=np.array([sm.shape[1]/2,sm.shape[0]/2]); u,v=utm2px(cx,cy)
        fl=cv2.FlannBasedMatcher(dict(algorithm=1,trees=5),dict(checks=64)); ms=fl.knnMatch(d,dr,k=8)
        cidx=np.array([[c.trainIdx for c in m]+[0]*(8-len(m)) for m in ms])
        for rot in range(-10,11,2):
            th=math.radians(rot); Rm=np.array([[math.cos(th),-math.sin(th)],[math.sin(th),math.cos(th)]])
            pred=(pts-c0)@Rm.T+np.array([u,v])
            rad=90
            dist=np.hypot(*(ptr[cidx]-pred[:,None,:]).transpose(2,0,1))
            ok=dist<rad; has=ok.any(1); first=ok.argmax(1)
            src=list(pts[has]); dst=list(ptr[cidx[has,first[has]]])
            if len(src)<8: continue
            H,mm=cv2.findHomography(np.float32(src),np.float32(dst),cv2.RANSAC,5.0,maxIters=20000)
            inl=int(mm.sum()) if mm is not None else 0
            if best is None or inl>best[0]: best=(inl,side,rot,H,sm,k,d,len(src))
        print(fn,'side',side,'best so far',best[:3] if best else None,flush=True)
    inl,side,rot,H,sm,k,d,nc=best
    # refine: tight radius using H prediction
    pts=np.float32([kk.pt for kk in k]); pred=cv2.perspectiveTransform(pts[None],H)[0]
    fl=cv2.FlannBasedMatcher(dict(algorithm=1,trees=5),dict(checks=64)); ms=fl.knnMatch(d,dr,k=8)
    cidx=np.array([[c.trainIdx for c in m]+[0]*(8-len(m)) for m in ms])
    dist=np.hypot(*(ptr[cidx]-pred[:,None,:]).transpose(2,0,1)); ok=dist<25; has=ok.any(1); first=ok.argmax(1)
    src=list(pts[has]); dst=list(ptr[cidx[has,first[has]]])
    H2,mm=cv2.findHomography(np.float32(src),np.float32(dst),cv2.RANSAC,3.0,maxIters=20000)
    inl2=int(mm.sum()); 
    res=np.hypot(*(cv2.perspectiveTransform(np.float32(src)[mm.ravel()==1][None],H2)[0]-np.float32(dst)[mm.ravel()==1]).T)
    print(fn,'FINAL side',side,'rot',rot,'inliers',inl,'->',inl2,'median residual px',float(np.median(res)),flush=True)
    warp=cv2.warpPerspective(sm,H2,(Wr,Hr),borderValue=0)
    cv2.imwrite(f'{P}/warp_{fn[:4]}.jpg',warp,[cv2.IMWRITE_JPEG_QUALITY,88])
    out[fn]={'side_km':side,'rot':rot,'inliers':inl2,'median_res_m':float(np.median(res))*GSD,'H':H2.tolist()}
json.dump(out,open(f"{P}/georef_{'_'.join(f[:4] for f in jobs)}.json",'w'),indent=1)
