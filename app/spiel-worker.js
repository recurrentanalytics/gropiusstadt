// Gropiusstadt planen – Rechen-Worker. Bekommt einen Schnappschuss des Spiels, rechnet Reichweiten und den Monatsschritt
// mit demselben Kern wie der Hauptthread (spiel-sim.js) und schickt das Ergebnis zurück. Hält selbst keinen Spielstand.
'use strict';
importScripts('spiel-sim.js');
const N=SIM.N,cov={},noise=new Uint8Array(N),hmap=new Float32Array(N);
for(const k of['schule','kita','park','heiz','feuer','bahnhof','laden','baum','bus'])cov[k]=new Uint8Array(N);
onmessage=e=>{const m=e.data,t0=performance.now();
 SIM.use({S:m.S,stat:m.stat,cov,noise,hmap,traffic:m.traffic,conn:m.conn,mconn:m.mconn});
 SIM.coverage();let month=null;
 if(m.type==='month'){const r=SIM.simMonth();month={stat:r.stat,ev:r.ev,out:m.S.out,moved:m.S.moved,
  B:m.S.B.map(b=>({id:b.id,age:b.age,occ:b.occ,hh:b.hh,happy:b.happy,lvl:b.lvl,bad:b.bad,fit:b.fit}))}}
 const out={},tr=[];for(const k in cov){const a=cov[k].slice();out[k]=a;tr.push(a.buffer)}const nz=noise.slice();tr.push(nz.buffer);
 postMessage({type:m.type,seq:m.seq,cov:out,noise:nz,month,ms:performance.now()-t0},tr)};
