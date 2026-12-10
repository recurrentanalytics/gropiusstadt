import cv2,numpy as np,json,sys
tag=sys.argv[1];d=np.load(f'pilot/disp{tag}.npy');N1,N2=np.load(f'pilot/nadir{tag}.npy');Bpx=float(np.linalg.norm(N2-N1));B=Bpx*.5
X0,Y1=395100,5810350
D=json.load(open('pilot/buildings_dated.json'))
h69={r['id']:r for r in json.load(open('pilot/h69.json'))}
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
    ring=(cv2.dilate(m0,np.ones((41,41),np.uint8))-cv2.dilate(m0,np.ones((13,13),np.uint8)))>0
    ring=ring&(near==0)&~np.isnan(d)
    if ring.sum()<50: continue
    g=float(np.median(d[ring]));er=cv2.erode(m0,np.ones((3,3),np.uint8)) if m0.sum()>200 else m0
    dd=(e['aog']*2.9)/2200*Bpx;ok=True
    for it in range(4):
        sh=(c-N1)*dd/Bpx;M=np.float32([[1,0,sh[0]],[0,1,sh[1]]])
        ms=cv2.warpAffine(er,M,(d.shape[1],d.shape[0]),flags=cv2.INTER_NEAREST)>0
        v=d[ms];v=v[~np.isnan(v)]
        if len(v)<20: ok=False;break
        dd=max(0.,float(np.median(v))-g)
    if ok: out.append(dict(id=e['id'],aog=e['aog'],dpx=round(dd,2),valid=round(float(len(v)/max(1,ms.sum())),2)))
# calibrate H on buildings complete in 1969 (measured ~ cadastre)
ref=[o for o in out if o['id'] in h69 and h69[o['id']]['h69'] and o['aog']>=4 and o['valid']>.6 and abs(h69[o['id']]['h69']-(o['aog']*2.9+1))<4]
hs=np.array([o['aog']*2.9+1 for o in ref]);dm=np.array([o['dpx']*.5 for o in ref])
Hs=hs*(B+dm)/np.maximum(dm,1e-3);H=float(np.median(Hs))
for o in out: dmm=o['dpx']*.5;o['h']=round(H*dmm/(B+dmm),1)
res=np.array([o['h']-(o['aog']*2.9+1) for o in ref])
print(tag,'B',round(B,1),'nref',len(ref),'H',round(H),'MAD',np.median(abs(res)))
json.dump(dict(H=H,B=B,items=out),open(f'pilot/h{tag}.json','w'))
for i in (317,273,319,207,99,53,204,36,543,89,471,322,324,312,313):
    o=next((x for x in out if x['id']==i),None);print(i,o)
