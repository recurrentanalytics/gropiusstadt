import json,cv2,numpy as np
from shapely.geometry import shape, mapping
from shapely.ops import unary_union
from shapely.strtree import STRtree
X0,Y1=395100,5810350
g=json.load(open('pilot/alkis_gebaeude_pilot.json'))['features']
geoms=[shape(f['geometry']) for f in g]
u=unary_union([x.buffer(0.3) for x in geoms]); parts=list(u.geoms)
tree=STRtree(geoms)
Y=['1959','1969','1974','1979']
ims={y:cv2.imread(f'pilot/warp_{y}.jpg',0).astype(np.float32) for y in Y}
ims['2025']=cv2.cvtColor(cv2.imread('pilot/ortho_2025.jpg'),cv2.COLOR_BGR2GRAY).astype(np.float32)
def patch(im,b,pad=16):
    x0,y0,x1,y1=b; c0=int((x0-X0)/.5)-pad; c1=int((x1-X0)/.5)+pad; r0=int((Y1-y1)/.5)-pad; r1=int((Y1-y0)/.5)+pad
    c0=max(c0,0);r0=max(r0,0); return im[r0:r1,c0:c1]
def ncc(a,b):
    a=a-a.mean(); b=b-b.mean(); d=np.sqrt((a*a).sum()*(b*b).sum()); return float((a*b).sum()/d) if d>0 else 0
def valid(p): return p.size>0 and (p>3).mean()>0.95
out=[]
for i,p in enumerate(parts):
    idx=tree.query(p); members=[j for j in idx if geoms[j].intersects(p)]
    aog=max((g[j]['properties']['aog'] or 0) for j in members)
    rec={'id':i,'area':round(p.area),'aog':aog,'members':[g[j]['properties']['uuid'] for j in members],
         'adresse':sorted({g[j]['properties']['namlag'] for j in members if g[j]['properties']['namlag']}),
         'funktion':sorted({g[j]['properties']['bezgfk'] for j in members if g[j]['properties']['bezgfk']})}
    ps={y:patch(ims[y],p.bounds) for y in ims}
    for y in Y:
        rec['v'+y]=bool(valid(ps[y]))
        if valid(ps[y]) and valid(ps['1979']): rec['n'+y]=round(ncc(cv2.GaussianBlur(ps[y],(0,0),1.5),cv2.GaussianBlur(ps['1979'],(0,0),1.5)),3)
    if valid(ps['1979']): rec['n2025']=round(ncc(cv2.GaussianBlur(ps['2025'],(0,0),1.5),cv2.GaussianBlur(ps['1979'],(0,0),1.5)),3)
    rec['geom']=mapping(p); out.append(rec)
json.dump(out,open('pilot/buildings_scores.json','w'))
print(len(out))
