import cv2,numpy as np
H1=np.load('1969_H2.npy');H2=np.load('h55.npy')
r1=cv2.imread('raw/1969_10_35_954_pan.jpg',0);r2=cv2.imread('raw/1969_10_35_955_pan.jpg',0)
W,Hh=2600,2400
w1=cv2.warpPerspective(r1,H1,(W,Hh),flags=cv2.INTER_CUBIC);w2=cv2.warpPerspective(r2,H2,(W,Hh),flags=cv2.INTER_CUBIC)
c=lambda H,r:cv2.perspectiveTransform(np.float32([[[r.shape[1]/2,r.shape[0]/2]]]),H)[0,0]
N1,N2=c(H1,r1),c(H2,r2);print('nadir px',N1,N2,'baseline m',np.linalg.norm(N2-N1)*.5,'angle',np.degrees(np.arctan2(*(N2-N1)[::-1])))
cv2.imwrite('pilot/w69a.png',w1);cv2.imwrite('pilot/w69b.png',w2)
np.save('pilot/nadir.npy',np.array([N1,N2]))
cl=cv2.createCLAHE(2.0,(8,8));a=cl.apply(w1);b=cl.apply(w2)
# parallax along +x: left=a, right=b; point in a at x appears in b at x-d (d>0 for elevated)
sg=cv2.StereoSGBM_create(minDisparity=-16,numDisparities=96,blockSize=7,P1=8*49,P2=32*49,uniquenessRatio=8,speckleWindowSize=80,speckleRange=2,mode=cv2.STEREO_SGBM_MODE_HH)
d=sg.compute(a,b).astype(np.float32)/16
d[(w1==0)|(w2==0)]=np.nan; d[d<-15]=np.nan
np.save('pilot/disp69.npy',d)
v=np.nan_to_num(d,nan=-16);vis=cv2.applyColorMap(np.clip((v+5)*5,0,255).astype(np.uint8),cv2.COLORMAP_TURBO);vis[np.isnan(d)]=0
cv2.imwrite('pilot/disp69.jpg',cv2.resize(vis,None,fx=.5,fy=.5))
print(np.nanpercentile(d,[5,25,50,75,95,99]))
