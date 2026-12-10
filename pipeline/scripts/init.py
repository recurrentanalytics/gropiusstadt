import numpy as np,cv2,sys
f,cx,cy,side,rot,out=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]),float(sys.argv[4]),float(sys.argv[5]),sys.argv[6]
h,w=cv2.imread(f,0).shape; s=side*1000/w/0.5; t=np.radians(rot)
u,v=(cx-395100)/.5,(5810350-cy)/.5
A=np.array([[s*np.cos(t),-s*np.sin(t),0],[s*np.sin(t),s*np.cos(t),0],[0,0,1]])
T1=np.array([[1,0,-w/2],[0,1,-h/2],[0,0,1]]); T2=np.array([[1,0,u],[0,1,v],[0,0,1]])
np.save(out,T2@A@T1)
