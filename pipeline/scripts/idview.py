# idview.py year out ids_json_or_all crop(x0,y0,x1,y1 ortho px) disp
import json,cv2,numpy as np,sys
X0,Y1=395100,5810350
year,out,sel,crop,disp=sys.argv[1],sys.argv[2],sys.argv[3],[int(v) for v in sys.argv[4].split(',')],int(sys.argv[5])
d=json.load(open('pilot/buildings_scores.json'))
big=[r for r in d if r['area']>350 or r['aog']>=4]
if sel!='all': ids=set(json.load(open(sel))); big=[r for r in big if r['id'] in ids]
img=cv2.imread(f'pilot/warp_{year}.jpg') if year!='2025' else cv2.imread('pilot/ortho_2025.jpg')
x0,y0,x1,y1=crop; c=img[y0:y1,x0:x1].copy(); s=disp/c.shape[1]; c=cv2.resize(c,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)
for r in big:
    geom=r['geom']; polys=geom['coordinates'] if geom['type']=='MultiPolygon' else [geom['coordinates']]
    pts_all=[]
    for poly in polys:
        ring=np.array([[((x-X0)/.5-x0)*s,((Y1-y)/.5-y0)*s] for x,y in poly[0]],np.int32); pts_all.append(ring)
        cv2.polylines(c,[ring],True,(0,0,255),1)
    allp=np.vstack(pts_all); cx,cy=allp.mean(0).astype(int)
    if 0<=cx<c.shape[1] and 0<=cy<c.shape[0]:
        cv2.putText(c,str(r['id']),(cx-8,cy+4),0,0.38,(0,0,0),3); cv2.putText(c,str(r['id']),(cx-8,cy+4),0,0.38,(0,255,255),1)
cv2.imwrite(out,c,[cv2.IMWRITE_JPEG_QUALITY,88])
