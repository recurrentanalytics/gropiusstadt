import glob,json,math,numpy as np
from lxml import etree
from pyproj import Transformer
import mapbox_earcut as ec
T=Transformer.from_crs(25833,4326,always_xy=True)
X0,X1,Y0,Y1=395100,396400,5809150,5810350
lon0,lat0=T.transform((X0+X1)/2,(Y0+Y1)/2)
def merc(lon,lat): return (np.asarray(lon)+180)/360,(1-np.log(np.tan(np.pi/4+np.radians(lat)/2))/np.pi)/2
mx0,my0=merc(lon0,lat0); S=40075016.686*math.cos(math.radians(lat0))
NS={'gml':'http://www.opengis.net/gml','bldg':'http://www.opengis.net/citygml/building/1.0'}
D=json.load(open('pilot/buildings_dated.json'));mem={}
for e in D:
    for m in e['members']: mem[m]=e['id']
pos=[];kind=[];bl=[]
def tri(ring):
    P=np.array(ring);
    if len(P)<4: return None
    P=P[:-1]
    n=np.zeros(3)
    for i in range(len(P)):
        a,b=P[i],P[(i+1)%len(P)]; n+=np.cross(a,b)
    if np.linalg.norm(n)<1e-9: return None
    n/=np.linalg.norm(n); ax=np.argmax(abs(n)); keep=[i for i in range(3) if i!=ax]
    t=ec.triangulate_float64(P[:,keep],np.array([len(P)],dtype=np.uint32))
    return P[t.reshape(-1)] if len(t) else None
for f in sorted(glob.glob('dl/lod2/*/*.xml')):
    root=etree.parse(f).getroot()
    for b in root.iter('{%s}Building'%NS['bldg']):
        gid=b.get('{%s}id'%NS['gml'])
        parts=[b]+list(b.iter('{%s}BuildingPart'%NS['bldg']))
        surfs=[]
        for p in parts:
            for tag,k in (('RoofSurface',1),('WallSurface',0),('GroundSurface',2)):
                for s in p.findall('bldg:boundedBy/bldg:%s'%tag,NS):
                    for pl in s.iter('{%s}posList'%NS['gml']):
                        v=np.array(pl.text.split(),float).reshape(-1,3); surfs.append((k,v))
        if not surfs: continue
        allv=np.vstack([v for k,v in surfs]);cx,cy=allv[:,0].mean(),allv[:,1].mean()
        if not (X0<=cx<=X1 and Y0<=cy<=Y1): continue
        g=[v for k,v in surfs if k==2]; z0=min(v[:,2].min() for v in g) if g else allv[:,2].min()
        start=len(pos)
        for k,v in surfs:
            if k==2: continue
            lon,lat=T.transform(v[:,0],v[:,1]);mx,my=merc(lon,lat)
            L=np.stack([(mx-mx0)*S,-(my-my0)*S,v[:,2]-z0],1)
            t=tri(L)
            if t is None: continue
            pos.extend(t.tolist());kind.extend([k]*(len(t)//3))
        if len(pos)>start:
            bl.append(dict(g=gid,m=mem.get(gid,-1),s=start//3,n=(len(pos)-start)//3,h=round(float(allv[:,2].max()-z0),1)))
P=np.array(pos,np.float32);print('tris',len(P)//3,'buildings',len(bl),'unmapped',sum(1 for b in bl if b['m']<0))
P.tofile('/home/user/gropiusstadt-prototyp/lod2.bin');np.array(kind,np.uint8).tofile('/home/user/gropiusstadt-prototyp/lod2_kind.bin')
json.dump(dict(origin=[lon0,lat0],buildings=bl),open('/home/user/gropiusstadt-prototyp/lod2.json','w'),separators=(',',':'))
