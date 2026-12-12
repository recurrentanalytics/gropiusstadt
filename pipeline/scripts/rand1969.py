# Füllt die Lücken des Luftbilds 1959 (nur fürs Spiel) mit dem Luftbild 1969.
# Ausgabe: app/lb_1959_rand.jpg (Bild), app/rand1969.png (Maske im Spielraster 296x224, Zeile 0 = Norden),
#          app/rand1969.geojson (Naht als Linie). app/lb_1959.jpg bleibt unverändert (die Karte nutzt es).
# Aufruf aus dem Repo-Wurzelverzeichnis: python3 pipeline/scripts/rand1969.py
import numpy as np,cv2,json
from collections import deque
A='app/'
def gapmask(im):# vom Bildrand her zusammenhängende Flächen ohne Bilddaten (schwarz oder Mosaik-Grau 211–217), wie im Spiel
    H,W=im.shape;bg=(im<32)|((im>=211)&(im<=217));seen=np.zeros(im.shape,bool);q=deque()
    for x in range(W):q.extend([(0,x),(H-1,x)])
    for y in range(H):q.extend([(y,0),(y,W-1)])
    while q:
        y,x=q.pop()
        if seen[y,x] or not bg[y,x]:continue
        seen[y,x]=True
        if x>0:q.append((y,x-1))
        if x<W-1:q.append((y,x+1))
        if y>0:q.append((y-1,x))
        if y<H-1:q.append((y+1,x))
    return seen
a=cv2.imread(A+'lb_1959.jpg',0);b=cv2.imread(A+'lb_1969.jpg',0)
g=gapmask(a).astype(np.uint8);a=a.astype(np.float32);b=b.astype(np.float32)
g=cv2.morphologyEx(g,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8));g=cv2.dilate(g,np.ones((7,7),np.uint8))
valid=(g==0)
band=cv2.dilate(g,np.ones((301,301),np.uint8)).astype(bool)&valid   # Tonwerte nur nahe der Naht angleichen
qs=np.linspace(0,100,101);b2=np.interp(b,np.percentile(b[band],qs),np.percentile(a[band],qs))
d=cv2.distanceTransform(valid.astype(np.uint8),cv2.DIST_L2,5);w=np.clip(1-d/30,0,1)  # 30 px weicher Übergang
cv2.imwrite(A+'lb_1959_rand.jpg',np.clip(a*(1-w)+b2*w,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,86])
m=cv2.resize(g.astype(np.float32),(296,224),interpolation=cv2.INTER_AREA)>.5
cv2.imwrite(A+'rand1969.png',(m*255).astype(np.uint8))
C=np.array(json.load(open(A+'frame.json'))['corners'])  # NW, NE, SE, SW
def ll(x,y):
    u,v=x/2960,y/2240;p=(C[0]*(1-u)+C[1]*u)*(1-v)+(C[3]*(1-u)+C[2]*u)*v;return[round(p[0],6),round(p[1],6)]
lines=[]
for c in cv2.findContours(g,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)[0]:
    c=cv2.approxPolyDP(c,3,True)[:,0,:];seg=[]
    for x,y in c.tolist()+[c[0].tolist()]:
        if 2<x<2957 and 2<y<2237:seg.append(ll(x,y))
        else:
            if len(seg)>1:lines.append(seg)
            seg=[]
    if len(seg)>1:lines.append(seg)
json.dump({'type':'FeatureCollection','features':[{'type':'Feature','properties':{},'geometry':{'type':'MultiLineString','coordinates':lines}}]},open(A+'rand1969.geojson','w'))
print('Anteil 1969:',round(float(g.mean()),3))
