import json,numpy as np
from collections import defaultdict
P=np.fromfile('/home/user/gropiusstadt-prototyp/lod2.bin',np.float32).reshape(-1,3,3).astype(float);K=np.fromfile('/home/user/gropiusstadt-prototyp/lod2_kind.bin',np.uint8)
L=json.load(open('/home/user/gropiusstadt-prototyp/lod2.json'))['buildings']
A=defaultdict(float);Z=defaultdict(float);HM=defaultdict(float)
for b in L:
    if b['m']<0: continue
    t=P[b['s']:b['s']+b['n']];k=K[b['s']:b['s']+b['n']];r=t[k==1]
    HM[b['m']]=max(HM[b['m']],b['h'])
    if len(r)==0: continue
    u=r[:,1,:2]-r[:,0,:2];v=r[:,2,:2]-r[:,0,:2];ar=0.5*abs(u[:,0]*v[:,1]-u[:,1]*v[:,0])
    A[b['m']]+=float(ar.sum());Z[b['m']]+=float((ar*r[:,:,2].mean(1)).sum())
hroof={m:Z[m]/A[m] for m in A if A[m]>0}
meas={'1969':{r['id']:dict(h=r['h69'],valid=r['valid']) for r in json.load(open('pilot/h69.json')) if r.get('h69') is not None},
      '1974':{r['id']:r for r in json.load(open('pilot/h74.json'))['items']},
      '1979':{r['id']:r for r in json.load(open('pilot/h79.json'))['items']}}
D={e['id']:e for e in json.load(open('pilot/buildings_dated.json'))}
st={};cnt=defaultdict(int)
for i,e in D.items():
    hr=hroof.get(i);s={}
    for y,M in meas.items():
        r=M.get(i)
        if not r or e['aog']<4 or r['valid']<.4 or hr is None or i==543: continue
        h=float(r['h']);ratio=h/hr
        if r['valid']<.6 and h<2.5: continue
        s[y]=dict(h=round(h,1),z='fertig' if ratio>=.75 else ('Baugrube' if h<2.5 else 'im Bau'))
        cnt[(y,s[y]['z'])]+=1
    st[i]=dict(hroof=round(hr,1) if hr else None,hmax=HM.get(i),m=s)
json.dump(st,open('pilot/bauzustand.json','w'))
print(sorted(cnt.items()))
for y in ('1969','1974','1979'):
    print(y,[(i,(D[i]['adresse'] or [''])[0],v['m'][y]['h'],v['hroof']) for i,v in st.items() if y in v['m'] and v['m'][y]['z']!='fertig' and D[i]['ab']<=int(y)])
# consistency rules
Y=['1969','1974','1979']
for i,v in st.items():
    m=v['m']
    if i==330: v['m']={};continue
    done=False
    for y in Y:
        if y not in m: continue
        if done and m[y]['z']!='fertig': del m[y];continue   # earlier complete, later low -> measurement failure
        if m[y]['z']=='fertig': done=True
    for y in Y:
        if y in m and m[y]['z']!='fertig':
            later=[z for z in Y if z>y and z in m and m[z]['z']=='fertig']
            if not later: m[y]['z']='niedriger als heute'
json.dump(st,open('pilot/bauzustand.json','w'))
c=defaultdict(int)
for v in st.values():
    for y,s in v['m'].items(): c[(y,s['z'])]+=1
print(sorted(c.items()))
for y in Y: print(y,[(i,v['m'][y]) for i,v in st.items() if y in v['m'] and v['m'][y]['z']!='fertig' and D[i]['ab']<=int(y)])
