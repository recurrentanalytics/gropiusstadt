import cv2, numpy as np, sys, json, os
R=os.environ['R']; P=os.environ['P']
ref=cv2.imread(f'{P}/'+os.environ.get('REF','ortho_2025.jpg'), cv2.IMREAD_GRAYSCALE)  # 2600x2400, 0.5 m/px
H_ref,W_ref=ref.shape
sift=cv2.SIFT_create(nfeatures=40000)
clahe=cv2.createCLAHE(clipLimit=3.0,tileGridSize=(8,8))
def prep(im): return clahe.apply(im)
kr,dr=sift.detectAndCompute(prep(ref),None)
def match(img_path, side_km, ref_kp=kr, ref_des=dr):
    im=cv2.imread(img_path, cv2.IMREAD_GRAYSCALE)
    h,w=im.shape
    # crop film frame borders (~5%)
    m=int(0.06*w); im=im[m:h-m, m:w-m]
    gsd=side_km*1000/w            # m per px approx
    s=gsd/0.5                      # scale to 0.5 m/px
    small=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)
    k,d=sift.detectAndCompute(prep(small),None)
    bf=cv2.BFMatcher()
    ms=bf.knnMatch(d,ref_des,k=2)
    good=[a for a,b in ms if a.distance<0.75*b.distance]
    if len(good)<10: return None,small,0,len(good)
    src=np.float32([k[g.queryIdx].pt for g in good]); dst=np.float32([ref_kp[g.trainIdx].pt for g in good])
    Hm,mask=cv2.findHomography(src,dst,cv2.RANSAC,6.0,maxIters=20000,confidence=0.999)
    inl=int(mask.sum()) if mask is not None else 0
    return Hm,small,inl,len(good)
res={}
for fn,side in json.loads(sys.argv[1]).items():
    Hm,small,inl,ng=match(f'{R}/{fn}',side)
    print(fn,'good',ng,'inliers',inl, flush=True)
    if Hm is None: continue
    warp=cv2.warpPerspective(small,Hm,(W_ref,H_ref),borderValue=0)
    cv2.imwrite(f'{P}/warp_{fn[:4]}.jpg',warp,[cv2.IMWRITE_JPEG_QUALITY,85])
    res[fn]={'inliers':inl,'good':ng,'H':Hm.tolist()}
json.dump(res,open(f'{P}/georef_{os.getpid()}.json','w'))
