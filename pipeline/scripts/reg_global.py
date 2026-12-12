# Erstausrichtung eines Einzelbilds ohne Nachbarkette: SIFT gegen ein Referenzmosaik im Umkreis der Katalog-Bildmitte.
# Aufruf: reg_global.py REFJAHR SEITE_KM SCHLUESSEL X_UTM Y_UTM [...]  -> schreibt H_<schluessel>.npy (Bild -> Vollraster 0,5 m)
import cv2, numpy as np, sys, json
SP='/tmp/claude-0/s/927773031208/scratchpad/'; FW=SP+'full/work/'; FX0,FY1=394180,5810890
refy=sys.argv[1]; side=float(sys.argv[2])*1000; a=sys.argv[3:]
cl=cv2.createCLAHE(2.0,(8,8)); ref=cv2.imread(FW+f'mos_{refy}.jpg',0); r1=cv2.resize(ref,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA)  # 1 m
sift=cv2.SIFT_create(int(__import__("os").environ.get("NF","40000")),contrastThreshold=.02); bf=cv2.BFMatcher(cv2.NORM_L2); out={}
for i in range(0,len(a),3):
    k,x,y=a[i],float(a[i+1]),float(a[i+2]); im=cv2.imread(SP+'raw/'+k+'.jpg',0); h,w=im.shape
    sc=float(__import__("os").environ.get("MPX",side/max(h,w)))  # Meter je Pixel
    small=cv2.resize(im,None,fx=sc,fy=sc,interpolation=cv2.INTER_AREA); b=int(.05*small.shape[1]); mk=np.zeros_like(small); mk[b:-b,b:-b]=255
    c0,r0=int(x-FX0),int(FY1-y); R=int(max(h,w)*sc*.9+500); x0,y0=max(0,c0-R),max(0,r0-R); x1,y1=min(r1.shape[1],c0+R),min(r1.shape[0],r0+R)
    crop=cl.apply(r1[y0:y1,x0:x1]); cm=(r1[y0:y1,x0:x1]>5).astype(np.uint8)*255
    ka,da=sift.detectAndCompute(cl.apply(small),mk); kb,db=sift.detectAndCompute(crop,cm)
    ms=[m for m,n in bf.knnMatch(da,db,k=2) if m.distance<.78*n.distance]
    if len(ms)<30: out[k]=f'zu wenig Paare ({len(ms)})'; print(k,out[k]); continue
    pa=np.float32([ka[m.queryIdx].pt for m in ms]); pb=np.float32([kb[m.trainIdx].pt for m in ms])
    if __import__('os').environ.get('SIM'):
        A,mm=cv2.estimateAffinePartial2D(pa,pb,method=cv2.RANSAC,ransacReprojThreshold=6,maxIters=50000); H=np.vstack([A,[0,0,1]]) if A is not None else None
    else:
        H,mm=cv2.findHomography(pa,pb,cv2.RANSAC,6,maxIters=50000)
    n=int(mm.sum()) if mm is not None else 0
    if n<25: out[k]=f'zu wenig Inlier ({n})'; print(k,out[k]); continue
    Hf=np.diag([2,2,1])@np.array([[1,0,x0],[0,1,y0],[0,0,1]])@H@np.diag([sc,sc,1])
    cen=cv2.perspectiveTransform(np.float32([[[w/2,h/2]]]),Hf)[0,0]; d=float(np.hypot(cen[0]/2-c0,cen[1]/2-r0))
    np.save(FW+f'H_{k}.npy',Hf); out[k]=dict(paare=len(ms),inlier=n,abstand_katalogmitte_m=round(d))
    print(k,out[k],flush=True)
json.dump(out,open(SP+f'r3/regglobal_{refy}_{a[0]}.json','w'),indent=1)
