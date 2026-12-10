import cv2,numpy as np,sys
P=sys.argv[1]; w=cv2.imread(sys.argv[2],0); r=cv2.imread(P+'/ortho_2025.jpg',0)
tiles=[(400,400),(1300,400),(2200,400),(400,1200),(1300,1200),(2200,1200),(400,2000),(1300,2000),(2200,2000)]
T=200; out=[]
for x,y in tiles:
    a=r[y-T:y+T,x-T:x+T]; b=w[y-T:y+T,x-T:x+T]
    m=np.dstack([b,a,a])  # historic red, ortho cyan
    side=np.hstack([cv2.cvtColor(a,cv2.COLOR_GRAY2BGR),cv2.cvtColor(b,cv2.COLOR_GRAY2BGR)])
    cv2.putText(side,f'{x},{y}',(4,16),0,0.5,(0,255,255),1)
    out.append(cv2.resize(side,(400,200)))
rows=[np.hstack(out[i:i+3]) for i in (0,3,6)]
cv2.imwrite(sys.argv[3],np.vstack(rows),[cv2.IMWRITE_JPEG_QUALITY,85])
