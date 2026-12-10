import cv2,numpy as np,json
d=np.load('pilot/disp69.npy');N1,N2=np.load('pilot/nadir.npy');Bpx=np.linalg.norm(N2-N1)
X0,Y1=395100,5810350
D=json.load(open('pilot/buildings_dated.json'))
allmask=np.zeros(d.shape,np.uint8)
def poly(e):
    g=e['geom'];P=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
    return [np.array([[(x-X0)/.5,(Y1-y)/.5] for x,y in p[0]],np.float32) for p in P]
for e in D: cv2.fillPoly(allmask,[p.astype(np.int32) for p in poly(e)],1)
near=cv2.dilate(allmask,np.ones((9,9),np.uint8))
out=[]
for e in D:
    P=poly(e);c=np.vstack(P).mean(0)
    m0=np.zeros(d.shape,np.uint8);cv2.fillPoly(m0,[p.astype(np.int32) for p in P],1)
    if m0.sum()<40: continue
    ring=cv2.dilate(m0,np.ones((41,41),np.uint8))-cv2.dilate(m0,np.ones((13,13),np.uint8))
    ring=(ring>0)&(near==0)&~np.isnan(d)
    if ring.sum()<50: continue
    g=np.median(d[ring])
    er=cv2.erode(m0,np.ones((3,3),np.uint8)) if m0.sum()>200 else m0
    dd=(e['aog']*2.9)/2100*Bpx  # initial guess in px (H~2100 m)
    for it in range(4):
        sh=(c-N1)*dd/Bpx
        M=np.float32([[1,0,sh[0]],[0,1,sh[1]]]);ms=cv2.warpAffine(er,M,(d.shape[1],d.shape[0]),flags=cv2.INTER_NEAREST)>0
        v=d[ms];v=v[~np.isnan(v)]
        if len(v)<20: dd=None;break
        dd=max(0,float(np.median(v))-g)
    if dd is None: continue
    out.append(dict(id=e['id'],aog=e['aog'],ab=e['ab'],s=e['sicherheit'],dpx=round(float(dd),2),valid=round(float(len(v)/max(1,ms.sum())),2),n=int(ms.sum())))
json.dump(out,open('pilot/h69_raw.json','w'))
# calibrate flight height H: h=H*dm/(B+dm)
B=Bpx*.5
ref=[o for o in out if (o['ab'] or 9999)<=1969 and o['aog']>=4 and o['valid']>.6]
hs=np.array([o['aog']*2.9+1 for o in ref]);dm=np.array([o['dpx']*.5 for o in ref])
Hs=hs*(B+dm)/np.maximum(dm,1e-3);print('n ref',len(ref),'H median',np.median(Hs),'IQR',np.percentile(Hs,[25,75]))
