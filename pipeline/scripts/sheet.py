import json,cv2,numpy as np,sys,os
X0,Y1=395100,5810350
d=json.load(open('pilot/buildings_scores.json'))
big=[r for r in d if r['area']>350 or r['aog']>=4]
yrs=['1959','1969','1974','1979','2025']
P=1500
ims={y:cv2.copyMakeBorder((cv2.imread(f'pilot/warp_{y}.jpg') if y!='2025' else cv2.imread('pilot/ortho_2025.jpg')),P,P,P,P,cv2.BORDER_CONSTANT) for y in yrs}
T=120; per=int(sys.argv[1]) if len(sys.argv)>1 else 24
def rings(r):
    g=r['geom']; P=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    return [np.array([[(x-X0)/.5,(Y1-y)/.5] for x,y in p[0]]) for p in P]
os.makedirs('pilot/sheets',exist_ok=True)
for si in range(0,len(big),per):
    tiles=[]
    for r in big[si:si+per]:
        R=rings(r); a=np.vstack(R); x0,y0=a.min(0)-30; x1,y1=a.max(0)+30
        sz=max(x1-x0,y1-y0); cx,cy=(x0+x1)/2,(y0+y1)/2; x0,y0=int(cx-sz/2),int(cy-sz/2); sz=int(sz)
        row=[]
        for y in yrs:
            c=ims[y][y0+P:y0+P+sz,x0+P:x0+P+sz]; s=T/sz; c=cv2.resize(c,(T,T),interpolation=cv2.INTER_AREA)
            for rr in R: cv2.polylines(c,[((rr-[x0,y0])*s).astype(np.int32)],True,(0,0,255),1)
            cv2.putText(c,y[2:],(2,T-4),0,.35,(0,255,255),1); row.append(c)
        t=np.hstack(row); hdr=np.zeros((16,t.shape[1],3),np.uint8)
        cv2.putText(hdr,f"#{r['id']} aog{r['aog']} {(r['adresse'] or [''])[0][:30]}",(3,12),0,.4,(255,255,255),1)
        tiles.append(np.vstack([hdr,t]))
    while len(tiles)%3: tiles.append(np.zeros_like(tiles[0]))
    rows=[np.hstack([tiles[i],np.full((tiles[0].shape[0],8,3),80,np.uint8),tiles[i+1],np.full((tiles[0].shape[0],8,3),80,np.uint8),tiles[i+2]]) for i in range(0,len(tiles),3)]
    sheet=np.vstack([np.vstack([rw,np.full((6,rw.shape[1],3),80,np.uint8)]) for rw in rows])
    cv2.imwrite(f'pilot/sheets/s{si//per:02d}.jpg',sheet,[cv2.IMWRITE_JPEG_QUALITY,85])
print(len(big))
