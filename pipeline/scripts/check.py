# warp historic image with homography/similarity from manual pairs, show 3x3 tiles side by side with ortho
import cv2, numpy as np, sys, json, os
P=os.environ['P']; R=os.environ['R']
job=json.load(open(sys.argv[1])); fn=job['file']; pairs=np.float32(job['pairs'])
im=cv2.imread(f'{R}/{fn}',cv2.IMREAD_GRAYSCALE)
src=np.ascontiguousarray(pairs[:,:2]).reshape(-1,1,2); dst=np.ascontiguousarray(pairs[:,2:]).reshape(-1,1,2)
if len(pairs)>=5: H,_=cv2.findHomography(src,dst,0)
elif len(pairs)>=3: A,_=cv2.estimateAffine2D(src,dst); H=np.vstack([A,[0,0,1]])
else: A,_=cv2.estimateAffinePartial2D(src,dst); H=np.vstack([A,[0,0,1]])
ref=cv2.imread(f"{P}/ortho_2025.jpg",cv2.IMREAD_GRAYSCALE); Hr,Wr=ref.shape
warp=cv2.warpPerspective(im,H,(Wr,Hr),flags=cv2.INTER_AREA,borderValue=0)
pr=cv2.perspectiveTransform(src,H).reshape(-1,2); res=np.hypot(*(pr-pairs[:,2:]).T)
print('n',len(pairs),'residuals px',np.round(res,1).tolist())
cv2.imwrite(f"{P}/warp_{job['year']}.jpg",warp,[cv2.IMWRITE_JPEG_QUALITY,90])
json.dump({'file':fn,'H_full_to_ortho':H.tolist(),'pairs':job['pairs']},open(f"{P}/georef_{job['year']}.json",'w'))
tiles=json.loads(sys.argv[2]) if len(sys.argv)>2 else [[x,y] for y in (400,1200,2000) for x in (400,1300,2200)]
T=160; rows=[]
for i,(x,y) in enumerate(tiles):
    a=ref[max(0,y-T):y+T,max(0,x-T):x+T]; b=warp[max(0,y-T):y+T,max(0,x-T):x+T]
    a=cv2.cvtColor(a,cv2.COLOR_GRAY2BGR); b=cv2.cvtColor(b,cv2.COLOR_GRAY2BGR)
    for img in (a,b):
        for g in range(0,img.shape[1],40): cv2.line(img,(g,0),(g,img.shape[0]),(0,0,255),1)
        for g in range(0,img.shape[0],40): cv2.line(img,(0,g),(img.shape[1],g),(0,0,255),1)
        cv2.putText(img,f'{i}:{x},{y}',(3,14),cv2.FONT_HERSHEY_SIMPLEX,0.45,(0,255,255),1)
    rows.append(np.hstack([a,np.full((a.shape[0],6,3),255,np.uint8),b]))
W=max(r.shape[1] for r in rows); rows=[cv2.copyMakeBorder(r,0,6,0,W-r.shape[1],cv2.BORDER_CONSTANT,value=(255,255,255)) for r in rows]
grid=[np.hstack(rows[i:i+3]) if len(rows[i:i+3])==3 else np.hstack(rows[i:i+3]+[np.zeros_like(rows[0])]*(3-len(rows[i:i+3]))) for i in range(0,len(rows),3)]
cv2.imwrite(f"{P}/check_{job['year']}.jpg",np.vstack(grid),[cv2.IMWRITE_JPEG_QUALITY,85])
