# Bestand 1959 fürs Spiel: welche heutigen ALKIS-Grundrisse 1959 (vermutlich) schon standen. Schreibt app/bestand1959.json.
import json,sys,numpy as np
from PIL import Image,ImageDraw
from pyproj import Transformer
TH=18  # Schwelle der Körnung im Luftbild (Gradientenmittel im Umkreis von 20 m)
T=Transformer.from_crs(4326,25833,always_xy=True)
A=np.asarray(Image.open('/home/user/gropiusstadt/app/lb_1959_rand.jpg').convert('L')).astype(np.float32)
gx=np.zeros_like(A);gy=np.zeros_like(A);gx[:,1:-1]=A[:,2:]-A[:,:-2];gy[1:-1,:]=A[2:,:]-A[:-2,:];G=np.minimum(np.hypot(gx,gy),120)
def blur(X,r):
    c=np.pad(X.cumsum(0).cumsum(1),((1,0),(1,0)));H,W=X.shape
    y0=np.clip(np.arange(H)-r,0,H);y1=np.clip(np.arange(H)+r+1,0,H);x0=np.clip(np.arange(W)-r,0,W);x1=np.clip(np.arange(W)+r+1,0,W)
    return (c[y1][:,x1]-c[y0][:,x1]-c[y1][:,x0]+c[y0][:,x0])
valid=((A>5)&~((A>=211)&(A<=217))).astype(np.float32)
M=blur(G*valid,20)/np.maximum(blur(valid,20),1)
F=json.load(open('/home/user/gropiusstadt/app/buildings.geojson'))['features']
im=Image.open('/home/user/gropiusstadt/app/lb_1959_rand.jpg').convert('RGB');d=ImageDraw.Draw(im,'RGBA');out={};cnt={'datiert':0,'bild':0}
for f in F:
    p=f['properties'];r=f['geometry']['coordinates'][0];xs,ys=T.transform([c[0] for c in r],[c[1] for c in r]);P=[(x-394180,5810890-y) for x,y in zip(xs,ys)]
    cx=int(np.clip(np.mean([q[0] for q in P]),0,2959));cy=int(np.clip(np.mean([q[1] for q in P]),0,2239));tex=float(M[cy,cx])
    k=None
    if p['ab']<=1959:k='datiert'
    elif p['s'] in('abgeleitet','unbekannt') and tex>=TH:
        ar=abs(sum(P[i][0]*P[i-1][1]-P[i-1][0]*P[i][1] for i in range(len(P)))/2)
        if ar<300 or (p.get('aog') or 9)<=2:k='bild'
    if k:out[p['id']]=[k,round(tex,1)];cnt[k]+=1;d.polygon(P,fill=(230,40,40,150) if k=='datiert' else (255,140,0,150))
    else:d.polygon(P,outline=(80,255,80,255))
print(cnt)
json.dump({'regel':'Bestand 1959 im Spiel: datiert = Baujahr bis 1959 (Sichtprüfung, Stereo, Denkmal oder Blockwert Umweltatlas); geschätzt = unsicher datiert (Blockwert nach 1959 oder unbekannt), Umgebung im Luftbild 1959 (an den Rändern 1969) deutlich bebaut (Gradientenmittel im Umkreis 20 m >= 18) und Grundfläche unter 300 m² oder höchstens 2 Geschosse. Sicher nach 1959 datierte Häuser zählen nie.',
 'd':sorted(i for i,v in out.items() if v[0]=='datiert'),'b':sorted(i for i,v in out.items() if v[0]=='bild')},open('/home/user/gropiusstadt/app/bestand1959.json','w'),separators=(',',':'))
if len(sys.argv)>1: im.resize((1480,1120)).save(sys.argv[1],quality=85)
