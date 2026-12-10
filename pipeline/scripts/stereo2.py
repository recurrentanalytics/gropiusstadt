import cv2,numpy as np,sys
rl,Hl,rr,Hr,tag=sys.argv[1:6]
H1=np.load(Hl);H2=np.load(Hr);r1=cv2.imread(rl,0);r2=cv2.imread(rr,0)
w1=cv2.warpPerspective(r1,H1,(2600,2400),flags=cv2.INTER_CUBIC);w2=cv2.warpPerspective(r2,H2,(2600,2400),flags=cv2.INTER_CUBIC)
c=lambda H,r:cv2.perspectiveTransform(np.float32([[[r.shape[1]/2,r.shape[0]/2]]]),H)[0,0]
N1,N2=c(H1,r1),c(H2,r2);print(tag,'baseline m',np.linalg.norm(N2-N1)*.5,'angle',np.degrees(np.arctan2(*(N2-N1)[::-1])))
# rotate so baseline is horizontal
ang=np.degrees(np.arctan2(*(N2-N1)[::-1]));R=cv2.getRotationMatrix2D((1300,1200),ang,1.0)
a=cv2.warpAffine(w1,R,(2600,2400));b=cv2.warpAffine(w2,R,(2600,2400))
cl=cv2.createCLAHE(2.0,(8,8));a2=cl.apply(a);b2=cl.apply(b)
sg=cv2.StereoSGBM_create(minDisparity=-16,numDisparities=112,blockSize=7,P1=8*49,P2=32*49,uniquenessRatio=8,speckleWindowSize=80,speckleRange=2,mode=cv2.STEREO_SGBM_MODE_HH)
d=sg.compute(a2,b2).astype(np.float32)/16;d[(a==0)|(b==0)|(d<-15)]=np.nan
Ri=cv2.invertAffineTransform(R);d=cv2.warpAffine(d,Ri,(2600,2400),flags=cv2.INTER_NEAREST,borderValue=np.nan)
np.save(f'pilot/disp{tag}.npy',d);np.save(f'pilot/nadir{tag}.npy',np.array([N1,N2]))
cv2.imwrite(f'pilot/w{tag}a.png',w1);cv2.imwrite(f'pilot/w{tag}b.png',w2)
v=np.nan_to_num(d,nan=-16);vis=cv2.applyColorMap(np.clip((v+5)*4,0,255).astype(np.uint8),cv2.COLORMAP_TURBO);vis[np.isnan(d)]=0
cv2.imwrite(f'pilot/disp{tag}.jpg',cv2.resize(vis,None,fx=.4,fy=.4))
