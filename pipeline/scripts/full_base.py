# Ganze Gropiusstadt: Orthofoto-Mosaik + Gebäudegruppen (wie Pilot), Pilot-Datierung übernehmen
import json,numpy as np,cv2
from shapely.geometry import shape,mapping
from shapely.ops import unary_union
from shapely.strtree import STRtree
F='/tmp/claude-0/s/927773031208/scratchpad/full/'
FX0,FY1,GSD,W,H=394180,5810890,0.5,5920,4480
# Ortho: Kacheln o_i_j: i=x-Index, j=y-Index (j=0 unten)
O=np.zeros((H,W,3),np.uint8)
for i in (0,1):
    for j in (0,1):
        t=cv2.imread(F+f'dl/o_{i}_{j}.jpg'); r0=(1-j)*2240; O[r0:r0+2240,i*2960:i*2960+2960]=t
cv2.imwrite(F+'work/ortho_2025.jpg',O,[cv2.IMWRITE_JPEG_QUALITY,90])
g=json.load(open(F+'dl/geb.json'))['features']
geoms=[shape(f['geometry']) for f in g]
u=unary_union([x.buffer(0.3) for x in geoms]); parts=list(u.geoms)
tree=STRtree(geoms)
pil=json.load(open('/tmp/claude-0/s/927773031208/scratchpad/pilot/buildings_dated.json'))
pm={}
for e in pil:
    for m in e['members']: pm[m]=e['id']
out=[]
for i,p in enumerate(parts):
    idx=tree.query(p); members=[j for j in idx if geoms[j].intersects(p)]
    uu=[g[j]['properties']['uuid'] for j in members]
    pids=sorted({pm[x] for x in uu if x in pm})
    out.append(dict(id=i,area=round(p.area),aog=max((g[j]['properties']['aog'] or 0) for j in members),members=uu,
      adresse=sorted({g[j]['properties']['namlag'] for j in members if g[j]['properties']['namlag']}),
      funktion=sorted({g[j]['properties']['bezgfk'] for j in members if g[j]['properties']['bezgfk']}),pilot=pids,geom=mapping(p)))
json.dump(out,open(F+'work/groups.json','w'))
from collections import Counter
print(len(out),'Gruppen; mit Pilotbezug',sum(1 for o in out if o['pilot']),'; mehrere Pilot-ids',sum(1 for o in out if len(o['pilot'])>1))
print('Flächen',Counter(min(5,o['area']//100) for o in out))
