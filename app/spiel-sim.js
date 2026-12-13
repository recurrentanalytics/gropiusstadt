// Gropiusstadt planen – Simulationskern. Läuft im Worker (spiel-worker.js) oder, als Rückfall, im Hauptthread.
// Keine Seite, keine Karte: nur Regeln und Rechnung. Alle Zahlen sind Spielwerte, keine historischen Angaben.
(function(G){'use strict';
const CS=10,GW=296,GH=224,N=GW*GH;
// Zustand kommt von außen: im Hauptthread über Getter (S und stat werden dort neu zugewiesen), im Worker als Kopie.
let E=null,S,stat,cov,noise,hmap,traffic,conn,mconn;
function pull(){S=E.S;stat=E.stat;cov=E.cov;noise=E.noise;hmap=E.hmap;traffic=E.traffic;conn=E.conn;mconn=E.mconn}
const ROAD={1:{n:'Straße',k:40e3,u:150,cap:1,col:0x5b5e66},2:{n:'Hauptstraße',k:90e3,u:300,cap:2.4,col:0x3c3f46}};
const ZONE={1:{n:'Wohnen: Häuser',col:[128,200,120]},2:{n:'Wohnen: Großsiedlung',col:[40,150,90]},3:{n:'Läden',col:[70,130,240]},4:{n:'Büros',col:[40,180,200]}};
// Bauformen je Zone und Stufe: Grundstück (Felder entlang × quer zur Straße), Gebäude (m), Geschosse
const FORM={
 1:[{lw:2,ld:2,bw:10,bd:12,g:2,n:'Einfamilienhaus'},{lw:2,ld:2,bw:16,bd:12,g:2,n:'Doppelhaus'},{lw:2,ld:2,bw:18,bd:12,g:3,n:'Reihenhausgruppe'}],
 2:[{lw:4,ld:4,bw:36,bd:12,g:5,n:'Zeilenbau'},{lw:4,ld:4,bw:38,bd:14,g:11,n:'Hochhausscheibe'},{lw:4,ld:4,bw:22,bd:22,g:18,n:'Punkthochhaus'}],
 3:[{lw:2,ld:2,bw:16,bd:16,g:1,n:'Laden'},{lw:2,ld:2,bw:18,bd:18,g:2,n:'Ladenzeile'},{lw:2,ld:2,bw:18,bd:18,g:4,n:'Geschäftshaus'}],
 4:[{lw:2,ld:2,bw:16,bd:16,g:4,n:'Bürohaus'},{lw:2,ld:2,bw:18,bd:18,g:8,n:'Bürohaus'},{lw:2,ld:2,bw:18,bd:18,g:14,n:'Büroturm'}]};
const SERV={
 schule:{n:'Schule',w:5,d:4,bw:44,bd:30,g:3,k:6e6,u:30e3,r:800,cap:900,col:0xd9b44a},
 kita:{n:'Kita',w:2,d:2,bw:16,bd:14,g:1,k:1.2e6,u:8e3,r:400,cap:120,col:0xe8a0b8},
 park:{n:'Park',w:3,d:3,bw:28,bd:28,g:0,k:0.8e6,u:4e3,r:350,col:0x4f9a4a},
 heiz:{n:'Heizwerk',w:4,d:3,bw:30,bd:22,g:3,k:12e6,u:60e3,r:1300,col:0x6b6f78},
 feuer:{n:'Feuerwache',w:3,d:2,bw:26,bd:16,g:2,k:3e6,u:25e3,r:1100,col:0xb8463c},
 bahnhof:{n:'U-Bahnhof',w:3,d:1,bw:28,bd:8,g:1,k:4e6,u:20e3,r:600,col:0x1f5aa6,metro:1}};
// ---------- Haushalte (Spielregeln, nicht historisch) ----------
// Eine Gruppe g=[Art, Anzahl Haushalte, Monate in der Lebensphase]. Arten: 0 allein, 1 Paar, 2 Familie, 3 Ältere.
const HT=[{n:'Allein',p:1},{n:'Paar',p:2},{n:'Familie',p:2},{n:'Ältere',p:1.6}];
// Gewichte je Art auf die Standortfaktoren (fehlt ein Eintrag: 1). Bewertet wird der Ort, nicht die Menschen.
const HW=[{Schule:0,Kita:0,'U-Bahn':1.5,'Bus und Tram':1.3,Läden:1.1,Park:.7,Lärm:.8},{Schule:.3,Kita:.4,'U-Bahn':1.2,'Bus und Tram':1.1},{Schule:1.6,Kita:1.6,Park:1.3,'U-Bahn':.8,'Bus und Tram':.9,Lärm:1.2},{Schule:0,Kita:0,Läden:1.6,Park:1.2,Lärm:1.4,Feuerwache:1.3,'Bus und Tram':1.5}];
const MIX={1:[.05,.25,.55,.15],2:[.15,.25,.45,.15]},START_M=[60,72,96,120];
const KID=[[1,.9],[4,.9]];// Kinder kommen im 1. und 4. Jahr der Familienphase, je 0,9 im Mittel
function kidsOf(y){const r={baby:0,kita:0,schule:0,jung:0};for(const[o,w]of KID){const a=y-o;if(a<0||a>=20)continue;r[a<1?'baby':a<6?'kita':a<16?'schule':'jung']+=w}return r}
function persons(g){if(g[0]!==2)return HT[g[0]].p*g[1];const k=kidsOf(g[2]/12);return(2+k.baby+k.kita+k.schule+k.jung)*g[1]}
function unitsOf(b){if(b.s||b.z>2)return 0;if(b.z===1)return[1,2,4][b.lvl];const f=FORM[2][b.lvl];return Math.round(f.bw*f.bd*f.g*.75/70)}
const hhN=b=>(b.hh||[]).reduce((a,g)=>a+g[1],0);
const sr=x=>Math.floor(x)+(Math.random()<x%1?1:0);// zufällig gerundet
const idx=(i,j)=>j*GW+i,inG=(i,j)=>i>=0&&j>=0&&i<GW&&j<GH;
function cellsOf(b){const a=[];for(let j=b.j;j<b.j+b.h;j++)for(let i=b.i;i<b.i+b.w;i++)a.push(idx(i,j));return a}
function demand(){const pop=stat.pop||0,work=pop*.5,jobsL=stat.jobsShop||0,jobsO=stat.jobsOffice||0,tax=S.tax;
 const tf=1-(tax-10)*.08;
 // Wohnungsnot in West-Berlin als Grundnachfrage; Arbeitsplätze außerhalb des Spielfelds sind reichlich (Pendler)
 const R=Math.max(-1,Math.min(1,(.85-pop/90000)*tf+ (stat.unhappy>.3?-.4:0)));
 const C=Math.max(-1,Math.min(1,((pop*.07-jobsL)/Math.max(60,pop*.07))*tf));
 const O=Math.max(-1,Math.min(1,((work*.18-jobsO)/Math.max(80,work*.18))*tf));
 const e=S.ev&&S.ev.id;return{1:Math.min(1,R+(e==='zuzug'?.35:0)),2:Math.min(1,R+(e==='zuzug'?.35:0)),3:C,4:Math.min(1,O+(e==='konjunktur'?.35:0))}}
function capOf(b){if(b.s){const s=SERV[b.s];return{res:0,jobs:Math.round(s.bw*s.bd*Math.max(1,s.g)/60)}}const f=FORM[b.z][b.lvl],fl=f.bw*f.bd*f.g;
 if(b.z<=2)return{res:Math.round(unitsOf(b)*3.6),jobs:0};return{res:0,jobs:Math.round(fl/(b.z===3?45:25))}}
const bHeight=b=>b.s?(SERV[b.s].g?SERV[b.s].g*3.6+1:.6):FORM[b.z][b.lvl].g*3+1;
function coverage(){for(const c of Object.values(cov))c.fill(0);
 const at=(arr,ci,cj,R,s)=>{for(let j=Math.max(0,Math.floor(cj-R));j<Math.min(GH,Math.ceil(cj+R));j++)for(let i=Math.max(0,Math.floor(ci-R));i<Math.min(GW,Math.ceil(ci+R));i++){const d=Math.hypot(i+.5-ci,j+.5-cj)/R;if(d<1){const v=Math.round(255*s*(1-d*d*.6));const k=idx(i,j);if(v>arr[k])arr[k]=v}}};
 const stamp=(arr,b,r)=>at(arr,b.i+b.w/2,b.j+b.h/2,r/CS,1);
 // Haltestellen von Bus und Straßenbahn: [Mitte i, Mitte j, Reichweite in Feldern, Stärke 0..1, Linie] (berechnet im Hauptthread)
 for(const q of S.stops||[])at(cov.bus,q[0],q[1],q[2],Math.min(1,q[3]*budC('bus')));
 for(const b of S.B){if(b.s){const s=SERV[b.s];if(b.bt>0||b.s==='bahnhof'&&!stationLive(b)||b.s==='heiz'&&S.ev&&S.ev.id==='heiz')continue;stamp(cov[b.s],b,s.r*budR(b.s))}else if(b.z===3&&b.occ>0)stamp(cov.laden,b,500)}
 for(const t of S.trees){const ci=t[0],cj=t[1];for(let j=Math.max(0,Math.floor(cj-8));j<Math.min(GH,Math.ceil(cj+8));j++)for(let i=Math.max(0,Math.floor(ci-8));i<Math.min(GW,Math.ceil(ci+8));i++){const d=Math.hypot(i+.5-ci,j+.5-cj)/8;if(d<1){const k=idx(i,j);cov.baum[k]=Math.min(255,cov.baum[k]+Math.round(14*(1-d)))}}}
 noise.fill(0);for(let k=0;k<N;k++)if(S.road[k]===2){const i=k%GW,j=(k/GW)|0;for(let dj=-3;dj<=3;dj++)for(let di=-3;di<=3;di++){const ii=i+di,jj=j+dj;if(inG(ii,jj)){const v=255-Math.max(Math.abs(di),Math.abs(dj))*70;const kk=idx(ii,jj);if(v>noise[kk])noise[kk]=v}}}
 if(S.dist&&S.D){const T=new Set(S.D.filter(d=>d.p&&d.p.t30).map(d=>d.id));if(T.size)for(let k=0;k<N;k++)if(noise[k]&&T.has(S.dist[k]))noise[k]>>=1}}
// Bezirksregeln und Ausstattung der Dienste (Spielregeln)
function polOf(b){const d=S.dist&&S.dist[idx(b.i,b.j)];if(!d||!S.D)return null;const o=S.D.find(x=>x.id===d);return o?o.p:null}
function budR(s){const v=S.bud&&S.bud[s];return v?.6+.4*v/100:1}
function budC(s){const v=S.bud&&S.bud[s];return v?.7+.3*v/100:1}
function stationLive(b){for(const k of cellsOf(b))if(mconn[k])return true;return false}
function heights(){hmap.fill(0);for(const b of S.B){const h=bHeight(b);for(const k of cellsOf(b))hmap[k]=h}}
function factors(b){const ks=cellsOf(b);const avg=a=>{let s=0;for(const k of ks)s+=a[k];return s/ks.length/255};
 const f={};
 if(b.z<=2){const sR=stat.seatR==null?1:stat.seatR,kR=stat.kitaR==null?1:stat.kitaR;f.Schule=avg(cov.schule)*16*sR;f.Kita=avg(cov.kita)*8*kR;f.Park=avg(cov.park)*12;f.Läden=avg(cov.laden)*12;f['U-Bahn']=avg(cov.bahnhof)*(b.z===2?16:8);f['Bus und Tram']=Math.max(0,avg(cov.bus)-avg(cov.bahnhof)*.6)*(b.z===2?8:6);f.Feuerwache=avg(cov.feuer)*6;
  f.Fernwärme=b.z===2?(avg(cov.heiz)>.05?10:-14):avg(cov.heiz)*4;f.Bäume=avg(cov.baum)*8;{const P=polOf(b);if(P&&P.gruen){f.Bäume*=1.6;f.Park*=1.3}}f.Lärm=-avg(noise)*12*(1-.4*avg(cov.baum));f.Verschattung=-shade(b)*18}
 else{f.Kundschaft=Math.min(1,(stat.pop||0)/4000)*14;f['U-Bahn']=avg(cov.bahnhof)*12;f['Bus und Tram']=avg(cov.bus)*5;f.Feuerwache=avg(cov.feuer)*6;f.Verkehr=-Math.min(1,jam(b))*14;f.Park=avg(cov.park)*4;{const P=polOf(b);if(P&&P.gew)f.Förderung=8}}
 f.Steuern=-(S.tax-10)*2.5;
 if(!roadOK(b))f['Keine Straße']=-40;return f}
function fitFor(f,t){let h=50;for(const k in f){const w=HW[t][k];h+=f[k]*(w===undefined?1:w)}return Math.max(0,Math.min(100,Math.round(h)))}
function hhMonth(b,f,dz,ok){// Lebenslauf, Auszug, Zuzug für ein Wohnhaus; liefert Kinderzahlen
 const U=unitsOf(b);b.hh=b.hh||[];let H=b.hh;const fit=HT.map((_,t)=>fitFor(f,t));const neu=[];
 for(const g of H){g[2]++;const t=g[0],m=g[2];
  if(t===0){const c=Math.min(g[1],sr(g[1]*.012));if(c){g[1]-=c;neu.push([1,c,0])}}
  else if(t===1){if(m<120){const c=Math.min(g[1],sr(g[1]*.015));if(c){g[1]-=c;neu.push([2,c,0])}}else if(m>=480){g[0]=3;g[2]=0}}
  else if(t===2){if(m===252||m===288)S.out+=.9*g[1];if(m>=288){g[0]=1;g[2]=360}}
  else{const c=Math.min(g[1],sr(g[1]*.005));g[1]-=c}
  // Wegzug, wenn der Ort für diese Art nicht passt
  const ft=fit[g[0]],p=!ok?.2:ft<30?.05:ft<45?.012:.002,c=Math.min(g[1],sr(g[1]*p));g[1]-=c;S.moved+=c}
 H.push(...neu);
 // Zuzug: zuerst ausziehende Kinder aus der Siedlung, dann von außen nach Art des Hauses und wie gut der Ort passt
 let free=U-hhN(b);
 if(ok&&dz>0&&free>0){let a=Math.min(free,Math.max(1,sr(U*.15*dz)));const take=Math.min(a,Math.floor(S.out));if(take){H.push([0,take,0]);S.out-=take;a-=take}
  const w=MIX[b.z].map((x,t)=>x*Math.pow(fit[t]/50,2)),ws=w.reduce((x,y)=>x+y,0)||1,cnt=[0,0,0,0];
  for(let n=0;n<a;n++){let r=Math.random()*ws,t=0;while(t<3&&(r-=w[t])>0)t++;cnt[t]++}
  cnt.forEach((c,t)=>{if(c)H.push([t,c,Math.floor(Math.random()*START_M[t])])})}
 // zusammenfassen und überzählige Haushalte (nach Abstieg) ausziehen lassen
 H=H.filter(g=>g[1]>0).sort((x,y)=>x[0]-y[0]||x[2]-y[2]);const M=[];for(const g of H){const l=M[M.length-1];if(l&&l[0]===g[0]&&Math.abs(l[2]-g[2])<6)l[1]+=g[1];else M.push(g)}
 let over=M.reduce((x,g)=>x+g[1],0)-U;while(over>0&&M.length){const g=M[(Math.random()*M.length)|0];g[1]--;over--;if(!g[1])M.splice(M.indexOf(g),1)}
 b.hh=M;let pp=0,hs=0,hn=0;const k={baby:0,kita:0,schule:0,jung:0};
 for(const g of M){pp+=persons(g);hs+=fit[g[0]]*g[1];hn+=g[1];if(g[0]===2){const q=kidsOf(g[2]/12);for(const x in k)k[x]+=q[x]*g[1]}}
 b.occ=Math.round(pp);b.happy=hn?Math.round(hs/hn):Math.round(MIX[b.z].reduce((x,v,t)=>x+v*fit[t],0));b.fit=fit;return k}
function shade(b){// Licht und Luft: Anteil der Felder südlich, deren Bebauung über einen 22°-Winkel ragt (Erdgeschoss)
 const t=Math.tan(22*Math.PI/180);let n=0,s=0;for(let i=b.i;i<b.i+b.w;i++){n++;for(let d=1;d<=10;d++){const j=b.j-d;if(j<0)break;const h=hmap[idx(i,j)];if(h>(d-.5)*CS*t+1.5){s++;break}}}return n?s/n:0}
function jam(b){let m=0;for(const[di,dj]of[[0,-1],[0,1],[-1,0],[1,0]])for(const k of cellsOf(b)){const i=k%GW+di,j=((k/GW)|0)+dj;if(inG(i,j)){const kk=idx(i,j);if(S.road[kk])m=Math.max(m,traffic[kk]/(30*ROAD[S.road[kk]].cap))}}return m}
function roadOK(b){for(let j=b.j-1;j<=b.j+b.h;j++)for(let i=b.i-1;i<=b.i+b.w;i++){if(!inG(i,j))continue;const ins=i>=b.i&&i<b.i+b.w&&j>=b.j&&j<b.j+b.h;if(!ins&&S.road[idx(i,j)]&&conn[idx(i,j)])return true}return false}
function simMonth(){const ev=[];let pop=0,jobsShop=0,jobsOffice=0,cap=0,unh=0,resB=0,kids=0;
 const D=demand();heights();
 let hsum=0,hw=0,shaded=0,resN=0,reach=0,parkR=0;
 const HHc=[0,0,0,0],K={baby:0,kita:0,schule:0,jung:0};S.moved=0;
 for(const b of S.B){b.age++;const c=capOf(b);
  if(!b.s&&b.bt<=0){const f=factors(b);const capN=c.res||c.jobs,z=b.z,dz=D[z];
   if(z<=2){const q=hhMonth(b,f,dz,roadOK(b));for(const x in K)K[x]+=q[x];for(const g of b.hh)HHc[g[0]]+=g[1]}
   else{let h=50;for(const v of Object.values(f))h+=v;b.happy=Math.max(0,Math.min(100,Math.round(h)))}
   const full=z<=2?hhN(b)>=unitsOf(b)*.9:b.occ>=capN*.9;
   if(z<=2){}else if(roadOK(b)){const tgt=b.happy<25?capN*.4:capN;const step=Math.max(1,Math.round(capN*.18*(dz>0?1:.3)));b.occ=b.occ<tgt?Math.min(tgt,b.occ+step):Math.max(Math.round(tgt),b.occ-step)}else b.occ=Math.max(0,b.occ-Math.ceil(capN*.2));
   // Aufstieg
   const need=[0,58,72][b.lvl+1],P=polOf(b),maxL=P&&P.hoch?(b.z===2?0:b.z>=3?1:2):2;if(b.lvl<maxL&&b.age>(b.lvl+1)*10&&b.happy>=need&&full&&Math.random()<.08&&(b.z!==2||b.lvl<1||cov.bahnhof[idx(b.i,b.j)]>0||b.lvl===0)){b.lvl++;if(b.z===2&&b.lvl===2)ev.push(['punkt'])}
   b.bad=b.happy<18?b.bad+1:0;if(b.bad>8){ev.push(['leer',FORM[b.z][b.lvl].n]);b.occ=0;b.hh=[];b.bad=0;if(b.lvl>0)b.lvl--}
   if(c.res){pop+=b.occ;cap+=capN;resB+=b.occ;if(b.happy<35)unh+=b.occ;hsum+=b.happy*b.occ;hw+=b.occ;resN++;if(shade(b)>.3)shaded++;const k=idx(b.i,b.j);if(cov.schule[k]&&cov.laden[k]&&cov.bahnhof[k])reach+=b.occ;if(cov.park[k])parkR+=b.occ}else if(b.z===3)jobsShop+=b.occ;else jobsOffice+=b.occ}}
 S.out*=.9;// wer keine Wohnung in der Siedlung findet, zieht anderswohin
 kids=K.schule;const ready=s=>S.B.filter(b=>b.s===s&&b.bt<=0).length;
 const seats=Math.round(ready('schule')*SERV.schule.cap*budC('schule')),kitaPl=Math.round(ready('kita')*SERV.kita.cap*budC('kita'));
 const st={hh:HHc,K,kitaPl,seatR:K.schule>1?Math.min(1,seats/K.schule):1,kitaR:K.kita>1?Math.min(1,kitaPl/K.kita):1,pop,jobsShop,jobsOffice,cap,unhappy:pop?unh/pop:0,seats,kids:Math.round(kids),happy:hw?hsum/hw:0,shaded:resN?shaded/resN:0,reach:pop?reach/pop:0,parks:pop?parkR/pop:0};
 return{stat:st,ev,D}}
const ex=f=>function(){pull();return f.apply(null,arguments)};
G.SIM={CS,GW,GH,N,ROAD,ZONE,FORM,SERV,HT,HW,MIX,START_M,KID,idx,inG,kidsOf,persons,unitsOf,hhN,sr,cellsOf,bHeight,
 use(e){E=e;pull()},capOf:ex(capOf),demand:ex(demand),coverage:ex(coverage),stationLive:ex(stationLive),heights:ex(heights),factors:ex(factors),fitFor,
 hhMonth:ex(hhMonth),shade:ex(shade),jam:ex(jam),roadOK:ex(roadOK),simMonth:ex(simMonth)};
})(typeof self!=='undefined'?self:this);
