# Bäume 1959 fürs Spiel: Baumkronen im Luftbild 1959 (lb_1959_rand.jpg, 1 m je Pixel, UTM-Raster) als dunkle runde Flecken.
# Deutung, keine Zählung: Blob-Suche (Differenz zweier Weichzeichner), Rundheit aus der Hesse-Matrix, Häuser 1959 ausgespart.
# Schreibt app/baeume1959.json: t = flach [x m, y m (Spielraster, Süd = 0, Pixelmitte = +0,5), Kronenradius in dm, ...]
import json,sys,numpy as np,cv2
from pyproj import Transformer
A=cv2.imread('/home/user/gropiusstadt/app/lb_1959_rand.jpg',0).astype(np.float32);H,W=A.shape
valid=((A>5)&~((A>=211)&(A<=217))).astype(np.uint8)
valid=cv2.erode(valid,np.ones((15,15),np.uint8))
inv=255-A
out=[]
def g(s):return cv2.GaussianBlur(inv,(0,0),s)
loc=cv2.GaussianBlur(A,(0,0),12)
for s,rad in[(2.2,3.2),(3.2,4.6),(4.5,6.4)]:
    D=(g(s)-g(s*2.2))*s  # skaliert
    mx=cv2.dilate(D,np.ones((int(2*s)*2+1,)*2,np.uint8))
    # Hesse: Rundheit
    Dxx=cv2.Sobel(g(s),cv2.CV_32F,2,0,ksize=5);Dyy=cv2.Sobel(g(s),cv2.CV_32F,0,2,ksize=5);Dxy=cv2.Sobel(g(s),cv2.CV_32F,1,1,ksize=5)
    tr=Dxx+Dyy;det=Dxx*Dyy-Dxy**2
    dark=cv2.GaussianBlur(A,(0,0),s*.7)
    ok=(D==mx)&(D>float(sys.argv[1]) if len(sys.argv)>1 else D>14)&(valid>0)&(det>0)&(tr*tr/np.maximum(det,1e-3)<6)&(dark<loc-18)&(dark<110)
    ys,xs=np.nonzero(ok)
    for x,y in zip(xs,ys):out.append((int(x),int(y),rad,float(D[y,x])))
# doppelte (über Maßstäbe) entfernen: größere Antwort gewinnt
out.sort(key=lambda t:-t[3]);occ=np.zeros((H//3+1,W//3+1),np.int32)-1;keep=[]
for x,y,r,d in out:
    cx,cy=x//3,y//3;rr=int(r/3)+1
    if (occ[max(0,cy-rr):cy+rr+1,max(0,cx-rr):cx+rr+1]>=0).any():continue
    occ[cy,cx]=len(keep);keep.append((x,y,r,d))
# Häuser 1959 aussparen
T=Transformer.from_crs(4326,25833,always_xy=True)
B=json.load(open('/home/user/gropiusstadt/app/bestand1959.json'));ids=set(B['d'])|set(B['b'])
F=json.load(open('/home/user/gropiusstadt/app/buildings.geojson'))['features']
m=np.zeros((H,W),np.uint8)
for f in F:
    if f['properties']['id'] not in ids:continue
    r=f['geometry']['coordinates'][0];xs,ys=T.transform([c[0] for c in r],[c[1] for c in r])
    cv2.fillPoly(m,[np.array([[x-394180,5810890-y] for x,y in zip(xs,ys)],np.int32)],1)
m=cv2.dilate(m,np.ones((5,5),np.uint8))
keep=[k for k in keep if not m[k[1],k[0]]]
# geschlossene Gehölze: dunkel und körnig über mindestens ~25 m Breite; dort Kronen auf einem gestörten 8-m-Raster ergänzen
mu=cv2.GaussianBlur(A,(0,0),5);sd=np.sqrt(np.maximum(cv2.GaussianBlur(A*A,(0,0),5)-mu*mu,0))
wood=((mu<90)&(sd>14)&(valid>0)).astype(np.uint8)
wood=cv2.morphologyEx(wood,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(25,25)))
wood[m>0]=0
rng=np.random.default_rng(1959);have=np.zeros((H//4+1,W//4+1),bool)
for x,y,r,d in keep:have[y//4,x//4]=True
nw=0
for y in range(0,H,8):
    for x in range(0,W,8):
        xx=int(x+rng.uniform(-2,2));yy=int(y+rng.uniform(-2,2))
        if not(0<=xx<W and 0<=yy<H) or not wood[yy,xx]:continue
        if have[max(0,yy//4-1):yy//4+2,max(0,xx//4-1):xx//4+2].any():continue
        keep.append((xx,yy,round(float(rng.uniform(3,4.6)),1),0));have[yy//4,xx//4]=True;nw+=1
print('Gehölz ergänzt',nw)
rows=[v for x,y,r,d in keep for v in (int(x),int(H-1-y),int(round(r*10)))]
if len(sys.argv)>2:
    im=cv2.cvtColor(A.astype(np.uint8),cv2.COLOR_GRAY2BGR)
    for x,y,r,d in keep:cv2.circle(im,(x,y),int(r),(0,200,0),1)
    cv2.imwrite(sys.argv[2],im)
json.dump({'regel':'Deutung aus dem Luftbild 1959: dunkle, runde Flecken (Blob-Suche, Kronenradius 3 bis 6 m) außerhalb der Häuser von 1959 gelten als Baumkrone. Höhe geschätzt als 2,6 x Kronenradius, höchstens 20 m. Nicht einzeln geprüft; Hecken, Schatten und dunkle Beete können fälschlich darunter sein, dichte Bestände sind unterzählt.','t':rows},open('/home/user/gropiusstadt/app/baeume1959.json','w'),separators=(',',':'),ensure_ascii=False)
print(len(rows)//3,'Bäume')
