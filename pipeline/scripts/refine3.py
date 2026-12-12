# Wie refine2, aber nur fuer genannte Rahmen, mit weiterem Suchradius am Anfang, und mit Vorher/Nachher-Messung
# per Phasenkorrelation in 300-m-Kacheln gegen das Referenzmosaik. Speichert nur, wenn der Median sich verbessert.
import cv2, numpy as np, sys, json
SP='/tmp/claude-0/s/927773031208/scratchpad/'; FW=SP+'full/work/'
refy=sys.argv[1]; keys=sys.argv[2:]; save='--save' in keys; keys=[k for k in keys if k!='--save']
W,H=5920,4480; F=.5; cl=cv2.createCLAHE(2.0,(8,8))
ref=cv2.imread(FW+f'mos_{refy}.jpg',0); r1=cl.apply(cv2.resize(ref,None,fx=F,fy=F,interpolation=cv2.INTER_AREA))
sift=cv2.SIFT_create(80000,contrastThreshold=.02)
kr,dr=sift.detectAndCompute(r1,(r1>5).astype(np.uint8)*255); pr=np.float32([k.pt for k in kr])
fl=cv2.FlannBasedMatcher(dict(algorithm=1,trees=5),dict(checks=96)); S=np.diag([F,F,1])
def warp(k,Hm):
    im=cv2.imread(SP+'raw/'+k+'.jpg',0);h,w=im.shape;m=np.zeros_like(im);b=int(.05*w);m[b:h-b,b:w-b]=255
    wi=cv2.warpPerspective(im,S@Hm,(int(W*F),int(H*F)),flags=cv2.INTER_AREA);wm=cv2.warpPerspective(m,S@Hm,(int(W*F),int(H*F)),flags=cv2.INTER_NEAREST)
    return wi,cv2.erode(wm,np.ones((15,15),np.uint8))
def offs(wi,wm):
    a=cl.apply(wi).astype(np.float32);r=r1.astype(np.float32);o=[];T=300
    for y in range(0,a.shape[0]-T,T//2):
        for x in range(0,a.shape[1]-T,T//2):
            if wm[y:y+T,x:x+T].mean()<250 or (r1[y:y+T,x:x+T]>5).mean()<.98:continue
            (dx,dy),c=cv2.phaseCorrelate(cv2.GaussianBlur(a[y:y+T,x:x+T],(0,0),1),cv2.GaussianBlur(r[y:y+T,x:x+T],(0,0),1))
            if c>.08:o.append(np.hypot(dx,dy))
    return (round(float(np.median(o)),1),round(float(np.percentile(o,90)),1),len(o)) if o else (None,None,0)
res={}
for k in keys:
    Hm=np.load(FW+f'H_{k}.npy');wi,wm=warp(k,Hm);before=offs(wi,wm)
    ka,da=sift.detectAndCompute(cl.apply(wi),wm);pa=np.float32([q.pt for q in ka])
    ms=fl.knnMatch(da,dr,k=12)
    ci=np.array([[c.trainIdx for c in x]+[0]*(12-len(x)) for x in ms]);cd=np.array([[c.distance for c in x]+[1e9]*(12-len(x)) for x in ms])
    C=np.eye(3);n=0;log=[]
    for rad,th in [(40,8),(25,5),(18,4),(9,2.5),(5,1.5)]:
        pred=cv2.perspectiveTransform(pa[None],C)[0];dd=np.hypot(*(pr[ci]-pred[:,None,:]).transpose(2,0,1));ok=dd<rad
        j=np.where(ok,cd,1e9).argmin(1);has=ok.any(1)
        if has.sum()<40:log.append((rad,'<40'));break
        if __import__('os').environ.get('SIM'):
            A,mm=cv2.estimateAffinePartial2D(pa[has],pr[ci[has,j[has]]],method=cv2.RANSAC,ransacReprojThreshold=th,maxIters=30000);Cn=np.vstack([A,[0,0,1]]) if A is not None else None
        else:
            Cn,mm=cv2.findHomography(pa[has],pr[ci[has,j[has]]],cv2.RANSAC,th,maxIters=30000)
        if Cn is None:log.append((rad,'none'));break
        nn=int(mm.sum());log.append((rad,nn))
        if nn>=60:C=Cn;n=nn
    after=(None,None,0)
    if n:
        H2=np.linalg.inv(S)@C@S@Hm;wi2,wm2=warp(k,H2);after=offs(wi2,wm2)
        if save and after[0] is not None and (before[0] is None or after[0]<before[0] or after[2]>=2*before[2]):np.save(FW+f'H_{k}.npy',H2);log.append('gespeichert')
    res[k]=dict(vorher=before,nachher=after,inlier=n,log=log);print(k,res[k],flush=True)
json.dump(res,open(SP+f'r3/refine3_{refy}.json','w'),indent=1)
