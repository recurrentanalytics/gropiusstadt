import cv2,numpy as np,json,sys
P='pilot'; w=cv2.imread(sys.argv[1],0); out=sys.argv[2]; crop=json.loads(sys.argv[3]) if len(sys.argv)>3 else [0,0,2600,2400]; disp=int(sys.argv[4]) if len(sys.argv)>4 else 1300
X0,Y1=395100,5810350
g=json.load(open(P+'/alkis_gebaeude_pilot.json'))
img=cv2.cvtColor(w,cv2.COLOR_GRAY2BGR)
for f in g['features']:
    geom=f['geometry']; polys=geom['coordinates'] if geom['type']=='MultiPolygon' else [geom['coordinates']]
    for poly in polys:
        ring=np.array([[(x-X0)/.5,(Y1-y)/.5] for x,y in poly[0]],np.int32)
        cv2.polylines(img,[ring],True,(0,200,255),1)
x0,y0,x1,y1=crop; c=img[y0:y1,x0:x1]; s=disp/c.shape[1]; c=cv2.resize(c,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)
step=100 if (x1-x0)>1200 else 50
for gx in range((x0//step+1)*step,x1,step): cv2.line(c,(int((gx-x0)*s),0),(int((gx-x0)*s),c.shape[0]),(0,0,255),1); cv2.putText(c,str(gx),(int((gx-x0)*s)+2,12),0,0.4,(0,0,255),1)
for gy in range((y0//step+1)*step,y1,step): cv2.line(c,(0,int((gy-y0)*s)),(c.shape[1],int((gy-y0)*s)),(0,0,255),1); cv2.putText(c,str(gy),(2,int((gy-y0)*s)-2),0,0.4,(0,0,255),1)
cv2.imwrite(out,c,[cv2.IMWRITE_JPEG_QUALITY,85])
