import json,math,numpy as np
from pyproj import Transformer
T=Transformer.from_crs(25833,4326,always_xy=True)
lon0,lat0=json.load(open('full/out/lod2.json'))['origin']
def merc(lon,lat): return (np.asarray(lon)+180)/360,(1-np.log(np.tan(np.pi/4+np.radians(lat)/2))/np.pi)/2
mx0,my0=merc(lon0,lat0);S=40075016.686*math.cos(math.radians(lat0))
arten=[];ai={};rows=[]
for typ,f in enumerate(['strassenbaeume','anlagenbaeume']):
    for ft in json.load(open(f'full/dl/{f}.json'))['features']:
        p=ft['properties'];x,y=ft['geometry']['coordinates'][:2]
        lon,lat=T.transform(x,y);mx,my=merc(lon,lat)
        h=p.get('baumhoehe');est=0
        if not h:
            u=p.get('stammumfg') or 60;h=min(28,4+0.085*u);est=1
        a=p.get('art_dtsch') or p.get('gattung_deutsch') or 'unbekannt'
        if a not in ai: ai[a]=len(arten);arten.append(a)
        pj=p.get('pflanzjahr');pj=int(pj) if pj and str(pj).isdigit() else 0
        rows.append([round(float((mx-mx0)*S),1),round(float(-(my-my0)*S),1),round(float(h),1),round(float(h)*.55,1),pj,typ,est,ai[a],1 if p.get('art_gruppe')=='Nadelbäume' else 0])
json.dump(dict(cols=['x','y','h','krone','pflanzjahr','typ','h_geschaetzt','art','nadel'],arten=arten,t=rows),open('full/out/trees.json','w'),separators=(',',':'),ensure_ascii=False)
print(len(rows),'Bäume',sum(r[4]>0 for r in rows),'mit Pflanzjahr')
