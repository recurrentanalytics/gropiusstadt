# Gelände fürs Spiel: ATKIS DGM1 Berlin (Geoportal, Atom-Feed gdi.berlin.de/data/dgm1/atom, DL-DE-Zero 2.0), Stand 2025.
# Liest die 2-km-Kacheln (xyz, 1 m) aus dem Ordner im ersten Argument, schneidet das Spielfeld aus (UTM 33: x 394180..397140, y 5808650..5810890)
# und schreibt app/gelaende.png (Höhenschichten und Höhenlinien, 2 m) und app/gelaende.json (Farbskala, Quelle).
import sys,glob,os,json,zipfile,io,numpy as np,cv2
D=sys.argv[1];X0,Y1,W,H=394180,5810890,2960,2240
Z=np.full((H,W),np.nan,np.float32)
for zp in sorted(glob.glob(os.path.join(D,'DGM1_*.zip'))):
    with zipfile.ZipFile(zp) as z:
        for n in z.namelist():
            if not n.endswith('.xyz'):continue
            a=np.fromstring(z.read(n).decode(),sep=' ',dtype=np.float64).reshape(-1,3)
            c=np.floor(a[:,0]).astype(int)-X0;r=Y1-1-np.floor(a[:,1]).astype(int);m=(c>=0)&(c<W)&(r>=0)&(r<H)
            Z[r[m],c[m]]=a[m,2];print(n,m.sum())
ok=~np.isnan(Z);print('Abdeckung',ok.mean(),'min',np.nanmin(Z),'max',np.nanmax(Z),'p1/p99',np.nanpercentile(Z,1),np.nanpercentile(Z,99))
Z[~ok]=np.nanmedian(Z)
# Höhenschichten mit Höhenlinien (1 m, jede 5. kräftiger) als Ansicht; Raster 2 m, geglättet (Gebäudereste, Hecken)
Zs=cv2.GaussianBlur(Z,(0,0),6)[::2,::2];lo,hi=np.percentile(Zs,1),np.percentile(Zs,99)
stops=[(0,(40,110,130)),(.35,(120,165,120)),(.65,(205,190,120)),(1,(170,110,70))]
t=np.clip((Zs-lo)/(hi-lo),0,1);rgb=np.zeros(Zs.shape+(3,),np.float32)
for (a,ca),(b,cb) in zip(stops[:-1],stops[1:]):
    m=(t>=a)&(t<=b);u=((t-a)/(b-a))[m][:,None];rgb[m]=np.array(ca)*(1-u)+np.array(cb)*u
f=np.floor(Zs);edge=np.zeros(Zs.shape,bool);edge[:,1:]|=f[:,1:]!=f[:,:-1];edge[1:,:]|=f[1:,:]!=f[:-1,:]
f5=np.floor(Zs/5);e5=np.zeros(Zs.shape,bool);e5[:,1:]|=f5[:,1:]!=f5[:,:-1];e5[1:,:]|=f5[1:,:]!=f5[:-1,:];e5=cv2.dilate(e5.astype(np.uint8),np.ones((2,2),np.uint8))>0
rgb[edge]*=.62;rgb[e5]*=.35
a=np.full(Zs.shape,205,np.uint8)
cv2.imwrite('/home/user/gropiusstadt/app/gelaende.png',np.dstack([rgb[...,2],rgb[...,1],rgb[...,0],a]).astype(np.uint8))
json.dump({'quelle':'ATKIS DGM1 Berlin, Stand 2025 (Geoportal Berlin, DL-DE-Zero 2.0). Heutiges Gelände, nicht 1959.','lo':round(float(lo),1),'hi':round(float(hi),1),'min':round(float(np.nanmin(Z)),1),'max':round(float(np.nanmax(Z)),1)},open('/home/user/gropiusstadt/app/gelaende.json','w'),ensure_ascii=False)
print('Spanne p1..p99',lo,hi)
