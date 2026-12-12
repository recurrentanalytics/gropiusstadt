// Gropiusstadt planen – Spielmodus (Städtebau-Simulation auf dem Luftbild 1959).
// Raster aus 10-m-Feldern im Lagesystem EPSG:25833 (deckungsgleich mit den Luftbildern), Simulation tageweise.
// Alle Zahlen dieser Datei sind Spielwerte, keine historischen Angaben.
'use strict';
(function(){
const $=id=>document.getElementById(id);
const CS=10,GW=296,GH=224,N=GW*GH;            // Feldgröße m, Rastergröße
const T3=window.THREE;
// ---------- Spielregeln ----------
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
const METRO_K=200e3,METRO_U=900,TAXBASE={res:25,shop:40,office:55};// DM je Person/Arbeitsplatz und Monat bei 10 %
const START_MONEY=60e6,DAY_MS=[0,220,90,35];
// ---------- Zustand ----------
let S;
function fresh(){return{road:new Uint8Array(N),zone:new Uint8Array(N),metro:new Uint8Array(N),bld:new Int32Array(N),
 B:[],money:START_MONEY,day:0,tax:10,log:[],hist:[],flags:{},nextId:1}}
const blocked=new Uint8Array(N); // 1 Bestand 1959, 2 jenseits der Landesgrenze
const conn=new Uint8Array(N),mconn=new Uint8Array(N),cov={schule:new Uint8Array(N),kita:new Uint8Array(N),park:new Uint8Array(N),heiz:new Uint8Array(N),feuer:new Uint8Array(N),bahnhof:new Uint8Array(N),laden:new Uint8Array(N)};
const traffic=new Float32Array(N),hmap=new Float32Array(N),noise=new Uint8Array(N);
let speed=1,tool=null,view='normal',sel=null,dirty={roads:1,blds:1,zones:1,cov:1,conn:1},stat={};
const idx=(i,j)=>j*GW+i,inG=(i,j)=>i>=0&&j>=0&&i<GW&&j<GH;
// ---------- Geometrie: Raster <-> Karte ----------
let map,G2L,L2G,rot=0,toL,toLL,origin,MS;
function setupFrame(F){origin=F.origin;const o=maplibregl.MercatorCoordinate.fromLngLat(origin,0);MS=1/o.meterInMercatorCoordinateUnits();
 toL=(lon,lat)=>{const m=maplibregl.MercatorCoordinate.fromLngLat([lon,lat]);return[(m.x-o.x)*MS,-(m.y-o.y)*MS]};
 toLL=(x,y)=>{const m=new maplibregl.MercatorCoordinate(o.x+x/MS,o.y-y/MS,0).toLngLat();return[m.lng,m.lat]};
 const c=F.corners.map(p=>toL(p[0],p[1]));// NW, NE, SE, SW
 const ex=[(c[1][0]-c[0][0])/(GW*CS),(c[1][1]-c[0][1])/(GW*CS)],ey=[(c[0][0]-c[3][0])/(GH*CS),(c[0][1]-c[3][1])/(GH*CS)];
 G2L=(gx,gy)=>[c[3][0]+ex[0]*gx+ey[0]*gy,c[3][1]+ex[1]*gx+ey[1]*gy];
 const det=ex[0]*ey[1]-ex[1]*ey[0];L2G=(x,y)=>{const dx=x-c[3][0],dy=y-c[3][1];return[(dx*ey[1]-dy*ey[0])/det,(ex[0]*dy-ex[1]*dx)/det]};
 rot=Math.atan2(ex[1],ex[0]);S0={c,ex,ey}}
let S0;
// ---------- Masken aus Daten ----------
function masks(G,img){
 const cv=document.createElement('canvas');cv.width=GW;cv.height=GH;const x=cv.getContext('2d',{willReadFrequently:true});
 x.drawImage(img,0,0,GW,GH);const d=x.getImageData(0,0,GW,GH).data;const w=new Uint8Array(N);
 for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){const p=((GH-1-j)*GW+i)*4;if(d[p]>247&&d[p+1]>247&&d[p+2]>247)w[idx(i,j)]=1}
 // nur zusammenhängende weiße Flächen vom Rand her: jenseits der Landesgrenze (dort endet das Orthofoto 2025)
 const q=[];for(let i=0;i<GW;i++)for(const j of[0,GH-1])if(w[idx(i,j)]){blocked[idx(i,j)]=2;q.push(idx(i,j))}
 for(let j=0;j<GH;j++)for(const i of[0,GW-1])if(w[idx(i,j)]&&!blocked[idx(i,j)]){blocked[idx(i,j)]=2;q.push(idx(i,j))}
 while(q.length){const k=q.pop(),i=k%GW,j=(k/GW)|0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const ii=i+a,jj=j+b;if(inG(ii,jj)){const kk=idx(ii,jj);if(w[kk]&&!blocked[kk]){blocked[kk]=2;q.push(kk)}}}}
 // Bestand 1959 (heutige Grundrisse der Gebäude, die die Karte für 1959 zeigt)
 x.clearRect(0,0,GW,GH);x.fillStyle='#000';
 for(const f of G.features){if(f.properties.ab>1959)continue;const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
  for(const pl of polys){x.beginPath();pl[0].forEach((c,n)=>{const l=toL(c[0],c[1]),g=L2G(l[0],l[1]);const px=g[0]/CS,py=GH-g[1]/CS;n?x.lineTo(px,py):x.moveTo(px,py)});x.fill()}}
 const e=x.getImageData(0,0,GW,GH).data;for(let j=0;j<GH;j++)for(let i=0;i<GW;i++){const p=((GH-1-j)*GW+i)*4+3;if(e[p]>60&&!blocked[idx(i,j)])blocked[idx(i,j)]=1}}
// ---------- Bauen ----------
const money=n=>(n/1e6).toLocaleString('de-DE',{maximumFractionDigits:1})+' Mio. DM';
function pay(k){if(S.money-k< -20e6){toast('Nicht genug Geld. Kreditrahmen ausgeschöpft.');return false}S.money-=k;return true}
function clearCell(k){const b=S.bld[k];if(b)removeB(b)}
function removeB(id){const b=S.B.find(x=>x.id===id);if(!b)return;for(const k of cellsOf(b))S.bld[k]=0;S.B.splice(S.B.indexOf(b),1);if(sel===b)select(null);dirty.blds=dirty.cov=1}
function cellsOf(b){const a=[];for(let j=b.j;j<b.j+b.h;j++)for(let i=b.i;i<b.i+b.w;i++)a.push(idx(i,j));return a}
function lineCells(a,b){// gerade oder als L (zuerst längere Achse)
 const out=[];const[i0,j0]=a,[i1,j1]=b;const horizFirst=Math.abs(i1-i0)>=Math.abs(j1-j0);
 const si=Math.sign(i1-i0),sj=Math.sign(j1-j0);let i=i0,j=j0;out.push([i,j]);
 if(horizFirst){while(i!==i1){i+=si;out.push([i,j])}while(j!==j1){j+=sj;out.push([i,j])}}else{while(j!==j1){j+=sj;out.push([i,j])}while(i!==i1){i+=si;out.push([i,j])}}
 return out}
function rectCells(a,b){const out=[];for(let j=Math.min(a[1],b[1]);j<=Math.max(a[1],b[1]);j++)for(let i=Math.min(a[0],b[0]);i<=Math.max(a[0],b[0]);i++)out.push([i,j]);return out}
function planFor(t,a,b){// liefert {cells:[[i,j,ok]], cost, label}
 if(!t)return null;let cells=[],cost=0;
 if(t.k==='road'||t.k==='metro'){for(const[i,j]of lineCells(a,b)){if(!inG(i,j))continue;const k=idx(i,j);let ok;
   if(t.k==='road'){ok=!blocked[k]&&S.road[k]!==t.v&&!(S.bld[k]&&isServ(S.bld[k]));if(ok)cost+=ROAD[t.v].k}else{ok=!S.metro[k]&&blocked[k]!==2;if(ok)cost+=METRO_K}
   cells.push([i,j,ok])}}
 else if(t.k==='zone'){for(const[i,j]of rectCells(a,b)){if(!inG(i,j))continue;const k=idx(i,j);const ok=t.v?(!blocked[k]&&!S.road[k]&&!(S.bld[k]&&isServ(S.bld[k]))&&nearRoad(i,j,4)):!!S.zone[k];cells.push([i,j,ok])}}
 else if(t.k==='bull'){for(const[i,j]of rectCells(a,b)){if(!inG(i,j))continue;const k=idx(i,j);cells.push([i,j,!!(S.road[k]||S.bld[k]||S.metro[k])])}}
 else if(t.k==='serv'){const s=SERV[t.v],o=fitServ(s,b);cells=o.cells;cost=s.k}
 return{cells,cost,ok:cells.some(c=>c[2])}}
function isServ(id){const b=S.B.find(x=>x.id===id);return b&&b.s}
function nearRoad(i,j,r){for(let dj=-r;dj<=r;dj++)for(let di=-r;di<=r;di++){if(Math.abs(di)+Math.abs(dj)>r)continue;const ii=i+di,jj=j+dj;if(inG(ii,jj)&&S.road[idx(ii,jj)])return true}return false}
function fitServ(s,c){// rastet bis zu 3 Felder weit an die nächste Straße an
 let best=null;for(const[di,dj]of SNAP){const o=fitServ0(s,[c[0]+di,c[1]+dj]);if(o.ok)return o;if(!best)best=o}return best}
const SNAP=[[0,0]];for(let r=1;r<=3;r++)for(let dj=-r;dj<=r;dj++)for(let di=-r;di<=r;di++)if(Math.max(Math.abs(di),Math.abs(dj))===r)SNAP.push([di,dj]);
function fitServ0(s,c){const rotd=tool&&tool.rot;const w=rotd?s.d:s.w,d=rotd?s.w:s.d;const i0=c[0]-(w>>1),j0=c[1]-(d>>1);const cells=[];
 let ok=true,road=false;for(let j=j0;j<j0+d;j++)for(let i=i0;i<i0+w;i++){const k=inG(i,j)?idx(i,j):-1;const o=k>=0&&!blocked[k]&&!S.road[k]&&!(S.bld[k]&&isServ(S.bld[k]));if(!o)ok=false;cells.push([i,j,o])}
 for(let j=j0-1;j<=j0+d;j++)for(let i=i0-1;i<=i0+w;i++){if((i<i0||i>=i0+w)!==(j<j0||j>=j0+d)||(i<i0||i>=i0+w)&&(j<j0||j>=j0+d))if(inG(i,j)&&S.road[idx(i,j)])road=true}
 if(s.metro){let m=false;for(const[i,j]of cells)if(S.metro[idx(i,j)])m=true;if(!m)ok=false}
 if(!road)ok=false;cells.forEach(c=>c[2]=c[2]&&ok);return{cells,i0,j0,w,d,ok,road}}
function apply(t,a,b){const p=planFor(t,a,b);if(!p||!p.ok){if(t.k==='serv')toast(SERV[t.v].metro?'U-Bahnhof braucht einen U-Bahn-Tunnel darunter und eine Straße daneben.':'Braucht freie Fläche und eine Straße am Rand.');return}
 if(p.cost&&!pay(p.cost))return;
 if(t.k==='road'){for(const[i,j,ok]of p.cells)if(ok){const k=idx(i,j);clearCell(k);S.zone[k]=0;S.road[k]=t.v}dirty.roads=dirty.conn=dirty.zones=1}
 else if(t.k==='metro'){for(const[i,j,ok]of p.cells)if(ok)S.metro[idx(i,j)]=1;dirty.roads=dirty.conn=1}
 else if(t.k==='zone'){for(const[i,j,ok]of p.cells)if(ok){const k=idx(i,j);if(S.zone[k]!==t.v){if(S.bld[k]&&!isServ(S.bld[k]))clearCell(k);S.zone[k]=t.v}}dirty.zones=1}
 else if(t.k==='bull'){let refund=0;for(const[i,j,ok]of p.cells)if(ok){const k=idx(i,j);if(S.bld[k])clearCell(k);if(S.road[k]){refund+=ROAD[S.road[k]].k*.25;S.road[k]=0}if(t.metro&&S.metro[k]){S.metro[k]=0}}S.money+=refund;dirty.roads=dirty.conn=dirty.zones=dirty.blds=1}
 else if(t.k==='serv'){const s=SERV[t.v],o=fitServ(s,b);for(const[i,j]of o.cells){const k=idx(i,j);clearCell(k);S.zone[k]=0}
  addB({s:t.v,i:o.i0,j:o.j0,w:o.w,h:o.d,ax:o.w>=o.d?0:1});note(`${s.n} gebaut (${money(s.k)}).`)}
 sound()}
function addB(b){b.id=S.nextId++;b.age=0;b.occ=b.occ||0;b.lvl=b.lvl||0;b.happy=50;b.bad=0;S.B.push(b);for(const k of cellsOf(b))S.bld[k]=b.id;dirty.blds=dirty.cov=dirty.zones=1;return b}
// ---------- Wachstum ----------
function demand(){const pop=stat.pop||0,work=pop*.5,jobsL=stat.jobsShop||0,jobsO=stat.jobsOffice||0,tax=S.tax;
 const tf=1-(tax-10)*.08;
 // Wohnungsnot in West-Berlin als Grundnachfrage; Arbeitsplätze außerhalb des Spielfelds sind reichlich (Pendler)
 const R=Math.max(-1,Math.min(1,(.85-pop/90000)*tf+ (stat.unhappy>.3?-.4:0)));
 const C=Math.max(-1,Math.min(1,((pop*.07-jobsL)/Math.max(60,pop*.07))*tf));
 const O=Math.max(-1,Math.min(1,((work*.18-jobsO)/Math.max(80,work*.18))*tf));
 return{1:R,2:R,3:C,4:O}}
let cand=[];
function rebuildCand(){cand=[];for(let k=0;k<N;k++)if(S.zone[k]&&!S.bld[k]&&!blocked[k])cand.push(k)}
function roadSide(i,j){// Richtung zur angrenzenden, angebundenen Straße
 for(const[di,dj,ax]of[[0,-1,0],[0,1,0],[-1,0,1],[1,0,1]]){const ii=i+di,jj=j+dj;if(inG(ii,jj)&&S.road[idx(ii,jj)]&&conn[idx(ii,jj)])return{di,dj,ax}}return null}
function tryGrow(D){if(!cand.length)return;for(let n=0;n<14;n++){const k=cand[(Math.random()*cand.length)|0];if(S.bld[k]||!S.zone[k])continue;const z=S.zone[k];if(D[z]<=0||Math.random()>D[z]+.05)continue;
  const i=k%GW,j=(k/GW)|0,rs=roadSide(i,j);if(!rs)continue;const f=FORM[z][0];
  // Grundstück entlang der Straße (lw) und von ihr weg (ld)
  let i0,j0,w,h;if(rs.ax===0){w=f.lw;h=f.ld;i0=i;j0=rs.dj<0?j:j-h+1}else{w=f.ld;h=f.lw;j0=j;i0=rs.di<0?i:i-w+1}
  let ok=true;for(let jj=j0;jj<j0+h&&ok;jj++)for(let ii=i0;ii<i0+w;ii++){const kk=inG(ii,jj)?idx(ii,jj):-1;if(kk<0||S.zone[kk]!==z||S.bld[kk]||blocked[kk]||S.road[kk]){ok=false;break}}
  if(!ok)continue;addB({z,i:i0,j:j0,w,h,ax:rs.ax,side:rs});if(!S.flags['z'+z]){S.flags['z'+z]=1;note(z<=2?'Die ersten Bewohner ziehen ein.':z===3?'Der erste Laden öffnet.':'Das erste Bürohaus ist bezogen.')}}}
// Kapazität eines Gebäudes
function capOf(b){if(b.s){const s=SERV[b.s];return{res:0,jobs:Math.round(s.bw*s.bd*Math.max(1,s.g)/60)}}const f=FORM[b.z][b.lvl],fl=f.bw*f.bd*f.g;
 if(b.z<=2)return{res:Math.round(fl*.75/70*2.5),jobs:0};return{res:0,jobs:Math.round(fl/(b.z===3?45:25))}}
const bHeight=b=>b.s?(SERV[b.s].g?SERV[b.s].g*3.6+1:.6):FORM[b.z][b.lvl].g*3+1;
// ---------- Netze und Reichweiten ----------
function connectivity(){conn.fill(0);const q=[];
 for(let i=0;i<GW;i++)for(const j of[0,GH-1])if(S.road[idx(i,j)]&&!conn[idx(i,j)]){conn[idx(i,j)]=1;q.push(idx(i,j))}
 for(let j=0;j<GH;j++)for(const i of[0,GW-1])if(S.road[idx(i,j)]&&!conn[idx(i,j)]){conn[idx(i,j)]=1;q.push(idx(i,j))}
 bfs(q,conn,S.road);mconn.fill(0);const m=[];for(let i=0;i<GW;i++)if(S.metro[idx(i,GH-1)]){mconn[idx(i,GH-1)]=1;m.push(idx(i,GH-1))}// U-Bahn-Anschluss nur am Nordrand (Richtung Innenstadt)
 bfs(m,mconn,S.metro)}
function bfs(q,mark,grid){while(q.length){const k=q.pop(),i=k%GW,j=(k/GW)|0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const ii=i+a,jj=j+b;if(!inG(ii,jj))continue;const kk=idx(ii,jj);if(grid[kk]&&!mark[kk]){mark[kk]=1;q.push(kk)}}}}
function coverage(){for(const c of Object.values(cov))c.fill(0);
 const stamp=(arr,b,r)=>{const ci=b.i+b.w/2,cj=b.j+b.h/2,R=r/CS;for(let j=Math.max(0,Math.floor(cj-R));j<Math.min(GH,Math.ceil(cj+R));j++)for(let i=Math.max(0,Math.floor(ci-R));i<Math.min(GW,Math.ceil(ci+R));i++){const d=Math.hypot(i+.5-ci,j+.5-cj)/R;if(d<1){const v=Math.round(255*(1-d*d*.6));const k=idx(i,j);if(v>arr[k])arr[k]=v}}};
 for(const b of S.B){if(b.s){const s=SERV[b.s];if(b.s==='bahnhof'&&!stationLive(b))continue;stamp(cov[b.s],b,s.r)}else if(b.z===3&&b.occ>0)stamp(cov.laden,b,500)}
 noise.fill(0);for(let k=0;k<N;k++)if(S.road[k]===2){const i=k%GW,j=(k/GW)|0;for(let dj=-3;dj<=3;dj++)for(let di=-3;di<=3;di++){const ii=i+di,jj=j+dj;if(inG(ii,jj)){const v=255-Math.max(Math.abs(di),Math.abs(dj))*70;const kk=idx(ii,jj);if(v>noise[kk])noise[kk]=v}}}}
function stationLive(b){for(const k of cellsOf(b))if(mconn[k])return true;return false}
function heights(){hmap.fill(0);for(const b of S.B){const h=bHeight(b);for(const k of cellsOf(b))hmap[k]=h}}
// ---------- Zufriedenheit ----------
function factors(b){const ks=cellsOf(b);const avg=a=>{let s=0;for(const k of ks)s+=a[k];return s/ks.length/255};
 const f={};
 if(b.z<=2){f.Schule=avg(cov.schule)*16;f.Kita=avg(cov.kita)*6;f.Park=avg(cov.park)*12;f.Läden=avg(cov.laden)*12;f['U-Bahn']=avg(cov.bahnhof)*(b.z===2?16:8);f.Feuerwache=avg(cov.feuer)*6;
  f.Fernwärme=b.z===2?(avg(cov.heiz)>.05?10:-14):avg(cov.heiz)*4;f.Lärm=-avg(noise)*12;f.Verschattung=-shade(b)*18}
 else{f.Kundschaft=Math.min(1,(stat.pop||0)/4000)*14;f['U-Bahn']=avg(cov.bahnhof)*12;f.Feuerwache=avg(cov.feuer)*6;f.Verkehr=-Math.min(1,jam(b))*14;f.Park=avg(cov.park)*4}
 f.Steuern=-(S.tax-10)*2.5;
 if(!roadOK(b))f['Keine Straße']=-40;return f}
function shade(b){// Licht und Luft: Anteil der Felder südlich, deren Bebauung über einen 22°-Winkel ragt (Erdgeschoss)
 const t=Math.tan(22*Math.PI/180);let n=0,s=0;for(let i=b.i;i<b.i+b.w;i++){n++;for(let d=1;d<=10;d++){const j=b.j-d;if(j<0)break;const h=hmap[idx(i,j)];if(h>(d-.5)*CS*t+1.5){s++;break}}}return n?s/n:0}
function jam(b){let m=0;for(const[di,dj]of[[0,-1],[0,1],[-1,0],[1,0]])for(const k of cellsOf(b)){const i=k%GW+di,j=((k/GW)|0)+dj;if(inG(i,j)){const kk=idx(i,j);if(S.road[kk])m=Math.max(m,traffic[kk]/(30*ROAD[S.road[kk]].cap))}}return m}
function roadOK(b){for(let j=b.j-1;j<=b.j+b.h;j++)for(let i=b.i-1;i<=b.i+b.w;i++){if(!inG(i,j))continue;const ins=i>=b.i&&i<b.i+b.w&&j>=b.j&&j<b.j+b.h;if(!ins&&S.road[idx(i,j)]&&conn[idx(i,j)])return true}return false}
// ---------- Monat ----------
function month(){let pop=0,jobsShop=0,jobsOffice=0,cap=0,unh=0,resB=0,kids=0;
 const D=demand();heights();
 for(const b of S.B){b.age++;const c=capOf(b);
  if(!b.s){const f=factors(b);let h=50;for(const v of Object.values(f))h+=v;b.happy=Math.max(0,Math.min(100,Math.round(h)));
   const capN=c.res||c.jobs,z=b.z,dz=D[z];
   if(roadOK(b)){const tgt=b.happy<25?capN*.4:capN;const step=Math.max(1,Math.round(capN*.18*(dz>0?1:.3)));b.occ=b.occ<tgt?Math.min(tgt,b.occ+step):Math.max(Math.round(tgt),b.occ-step)}else b.occ=Math.max(0,b.occ-Math.ceil(capN*.2));
   // Aufstieg
   const need=[0,58,72][b.lvl+1];if(b.lvl<2&&b.age>(b.lvl+1)*10&&b.happy>=need&&b.occ>=capN*.9&&Math.random()<.08&&(b.z!==2||b.lvl<1||cov.bahnhof[idx(b.i,b.j)]>0||b.lvl===0)){b.lvl++;dirty.blds=1;if(b.z===2&&b.lvl===2&&!S.flags.punkt){S.flags.punkt=1;note('Das erste Punkthochhaus steht.')}}
   b.bad=b.happy<18?b.bad+1:0;if(b.bad>8){note(`${FORM[b.z][b.lvl].n} verlassen: zu unzufrieden.`);b.occ=0;b.bad=0;if(b.lvl>0){b.lvl--;dirty.blds=1}}
   if(c.res){pop+=b.occ;cap+=capN;resB+=b.occ;if(b.happy<35)unh+=b.occ}else if(b.z===3)jobsShop+=b.occ;else jobsOffice+=b.occ}}
 kids=pop*.17;
 // Schulplätze
 const seats=S.B.filter(b=>b.s==='schule').length*SERV.schule.cap;
 stat={pop,jobsShop,jobsOffice,cap,unhappy:pop?unh/pop:0,seats,kids:Math.round(kids)};
 // Haushalt
 const tf=S.tax/10,inc={Einkommensteuer:pop*TAXBASE.res*tf,Gewerbesteuer:(jobsShop*TAXBASE.shop+jobsOffice*TAXBASE.office)*tf};
 const roads=S.road.reduce((a,v)=>a+(v?ROAD[v].u:0),0),metro=S.metro.reduce((a,v)=>a+v,0)*METRO_U;
 const serv=S.B.reduce((a,b)=>a+(b.s?SERV[b.s].u:0),0);const debt=S.money<0?-S.money*.006:0;
 const out={Straßen:roads,'U-Bahn':metro,Dienste:serv,Zinsen:debt};
 const ti=Object.values(inc).reduce((a,v)=>a+v,0),to=Object.values(out).reduce((a,v)=>a+v,0);S.money+=ti-to;stat.inc=inc;stat.out=out;stat.bal=ti-to;
 S.hist.push([S.day,pop,Math.round(S.money)]);if(S.hist.length>480)S.hist.shift();
 for(const[p,t]of[[1000,'1.000 Einwohner.'],[5000,'5.000 Einwohner – die Siedlung wächst.'],[20000,'20.000 Einwohner.'],[50000,'50.000 Einwohner.']])if(pop>=p&&!S.flags['p'+p]){S.flags['p'+p]=1;note(t)}
 if(S.money<0&&!S.flags.debt){S.flags.debt=1;note('Die Kasse ist im Minus. Zinsen fallen an.')}
 if(stat.kids>seats*1.05&&pop>3000&&!S.flags.school){S.flags.school=1;note('Es fehlen Schulplätze.')}
 for(let k=0;k<N;k++)traffic[k]*=.55;
 dirty.blds=1;save();ui()}
// ---------- Verkehr ----------
const MAXC=500,cars=[];
function spawnTrips(){const pop=stat.pop||0;if(pop<50)return;const n=Math.min(4,1+pop/6000);
 for(let t=0;t<n&&cars.length<MAXC;t++){const homes=S.B.filter(b=>!b.s&&b.z<=2&&b.occ>0);if(!homes.length)return;const h=homes[(Math.random()*homes.length)|0];
  const s=edgeCell(h);if(s<0)continue;let target=-1;
  if(Math.random()<.45){const jobs=S.B.filter(b=>!b.s&&b.z>=3&&b.occ>0);if(jobs.length)target=edgeCell(jobs[(Math.random()*jobs.length)|0])}
  const path=route(s,target);if(path&&path.length>2){cars.push({p:path,k:0,t:0,v:.6+Math.random()*.5,col:CARC[(Math.random()*CARC.length)|0]})}}}
const CARC=[0xe8e3d8,0xb03a2e,0x2f4f7f,0x2d6a4f,0x8c8c8c,0xd4a017,0x222222];
function edgeCell(b){for(let j=b.j-1;j<=b.j+b.h;j++)for(let i=b.i-1;i<=b.i+b.w;i++)if(inG(i,j)&&S.road[idx(i,j)]&&conn[idx(i,j)])return idx(i,j);return-1}
const prev=new Int32Array(N);let stamp=1;const seen=new Int32Array(N);
function route(s,t){// Breitensuche über Straßenfelder; t<0: zum nächsten Rand (Pendler aus der Siedlung hinaus)
 stamp++;const q=[s];seen[s]=stamp;prev[s]=-1;let h=0,end=-1;
 while(h<q.length){const k=q[h++];const i=k%GW,j=(k/GW)|0;if(t<0?(i===0||j===0||i===GW-1||j===GH-1)&&k!==s:k===t){end=k;break}
  for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const ii=i+a,jj=j+b;if(!inG(ii,jj))continue;const kk=idx(ii,jj);if(S.road[kk]&&seen[kk]!==stamp){seen[kk]=stamp;prev[kk]=k;q.push(kk)}}}
 if(end<0)return null;const p=[];for(let k=end;k>=0;k=prev[k])p.push(k);p.reverse();if(Math.random()<.5)p.reverse();return p}
function stepCars(dt){for(let c=cars.length-1;c>=0;c--){const o=cars[c];const k=o.p[Math.min(o.k,o.p.length-1)];const cap=S.road[k]?ROAD[S.road[k]].cap:1;const slow=Math.max(.25,1-traffic[k]/(40*cap));
  o.t+=dt*o.v*slow*1.6;while(o.t>=1){o.t-=1;o.k++;if(o.k<o.p.length){const kk=o.p[o.k];if(!S.road[kk]){o.k=1e9;break}traffic[kk]+=1}}if(o.k>=o.p.length-1)cars.splice(c,1)}}
// ---------- Darstellung (three.js in MapLibre) ----------
let scene,cam,R3,grp,mRoad,mBld,mCar,mMetro,mPrev,zTex,zData,zPlane,dl,shPlane,MT;
const box=new T3.BoxGeometry(1,1,1);box.translate(0,0,.5);
function initScene(){scene=new T3.Scene();cam=new T3.Camera();grp=new T3.Group();scene.add(grp);
 const c=S0.c[3];grp.position.set(c[0],c[1],0);grp.rotation.z=rot;grp.updateMatrixWorld();
 scene.add(new T3.HemisphereLight(0xffffff,0x8a8a80,1.05));dl=new T3.DirectionalLight(0xfff4e0,1.6);dl.castShadow=true;
 const sc=dl.shadow.camera;sc.left=-1700;sc.right=1700;sc.top=1300;sc.bottom=-1300;sc.near=10;sc.far=6000;dl.shadow.mapSize.set(4096,4096);dl.shadow.bias=-.0015;dl.shadow.normalBias=0;
 dl.position.set(-900,-1500,1600);dl.target.position.set(0,0,0);scene.add(dl);scene.add(dl.target);
 shPlane=new T3.Mesh(new T3.PlaneGeometry(GW*CS,GH*CS),new T3.ShadowMaterial({opacity:.45}));shPlane.position.set(GW*CS/2,GH*CS/2,.05);shPlane.receiveShadow=true;grp.add(shPlane);
 zData=new Uint8Array(N*4);zTex=new T3.DataTexture(zData,GW,GH,T3.RGBAFormat);zTex.magFilter=T3.NearestFilter;zTex.minFilter=T3.LinearFilter;zTex.needsUpdate=true;
 zPlane=new T3.Mesh(new T3.PlaneGeometry(GW*CS,GH*CS),new T3.MeshBasicMaterial({map:zTex,transparent:true,depthWrite:false}));zPlane.position.set(GW*CS/2,GH*CS/2,.12);grp.add(zPlane);
 const rg=new T3.BoxGeometry(CS,CS,.3);rg.translate(CS/2,CS/2,.15);mRoad=new T3.InstancedMesh(rg,new T3.MeshLambertMaterial({color:0xffffff}),N/3|0);mRoad.count=0;mRoad.receiveShadow=true;grp.add(mRoad);
 const mg=new T3.BoxGeometry(CS*.5,CS*.5,.4);mg.translate(CS/2,CS/2,.6);mMetro=new T3.InstancedMesh(mg,new T3.MeshBasicMaterial({color:0x2f6fd6,transparent:true,opacity:.85,depthTest:false}),N/4|0);mMetro.count=0;mMetro.renderOrder=5;grp.add(mMetro);
 mBld=new T3.InstancedMesh(box,new T3.MeshLambertMaterial({color:0xffffff}),14000);mBld.count=0;mBld.castShadow=true;mBld.receiveShadow=true;grp.add(mBld);
 const cg=new T3.BoxGeometry(4.4,2,1.5);cg.translate(0,0,.95);mCar=new T3.InstancedMesh(cg,new T3.MeshLambertMaterial({color:0xffffff}),MAXC);mCar.count=0;grp.add(mCar);
 const pg=new T3.BoxGeometry(CS,CS,.5);pg.translate(CS/2,CS/2,.5);mPrev=new T3.InstancedMesh(pg,new T3.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.55,depthTest:false}),4000);mPrev.count=0;mPrev.renderOrder=6;grp.add(mPrev);
 for(const m of[mRoad,mBld,mCar,mPrev,mMetro]){m.frustumCulled=false;m.instanceColor=new T3.InstancedBufferAttribute(new Float32Array(m.count===undefined?0:m.instanceMatrix.count*3),3)}
 const o=maplibregl.MercatorCoordinate.fromLngLat(origin,0);MT=new T3.Matrix4().makeTranslation(o.x,o.y,0).scale(new T3.Vector3(1/MS,-1/MS,1/MS));
 map.addLayer({id:'spiel',type:'custom',renderingMode:'3d',onAdd(m,gl){R3=new T3.WebGLRenderer({canvas:m.getCanvas(),context:gl,antialias:true});R3.autoClear=false;R3.shadowMap.enabled=true;R3.shadowMap.type=T3.PCFSoftShadowMap},
  render(gl,matrix){const p=new T3.Matrix4().fromArray(matrix).multiply(MT);cam.projectionMatrix.copy(p);cam.projectionMatrixInverse.copy(p).invert();R3.resetState();R3.render(scene,cam);R3.resetState()}})}
const M4=new T3.Matrix4(),Q=new T3.Quaternion(),V=new T3.Vector3(),SC=new T3.Vector3(),Cc=new T3.Color(),Z=new T3.Vector3(0,0,1);
function drawRoads(){let n=0;for(let k=0;k<N;k++){const v=S.road[k];if(!v)continue;const i=k%GW,j=(k/GW)|0;M4.makeTranslation(i*CS,j*CS,0);mRoad.setMatrixAt(n,M4);
  let col=ROAD[v].col;if(view==='verkehr'){const r=Math.min(1,traffic[k]/(30*ROAD[v].cap));Cc.setRGB(.2+r*.8,.75-r*.55,.3-r*.1)}else{Cc.setHex(col);if(!conn[k])Cc.lerp(new T3.Color(0xb04040),.45)}
  mRoad.setColorAt(n,Cc);n++}mRoad.count=n;mRoad.instanceMatrix.needsUpdate=true;mRoad.instanceColor.needsUpdate=true;
 let m=0;for(let k=0;k<N;k++)if(S.metro[k]){const i=k%GW,j=(k/GW)|0;M4.makeTranslation(i*CS,j*CS,0);mMetro.setMatrixAt(m,M4);Cc.setHex(mconn[k]?0x2f6fd6:0x8a8fa0);mMetro.setColorAt(m,Cc);m++}
 mMetro.count=m;mMetro.instanceMatrix.needsUpdate=true;if(mMetro.instanceColor)mMetro.instanceColor.needsUpdate=true;mMetro.visible=view==='ubahn'||(tool&&(tool.k==='metro'||tool.v==='bahnhof'))}
const BCOL={1:[0xc9714f,0xc4684a,0xb9654a],2:[0xebe6dc,0xe2ddd2,0xf2efe8],3:[0x9db8e6,0x8eaee0,0x7fa3db],4:[0xa9c9d6,0x96bccc,0x86b2c4]};
function drawBlds(){let n=0;for(const b of S.B){const gx=(b.i+b.w/2)*CS,gy=(b.j+b.h/2)*CS;let w,d,h,col;
  if(b.s){const s=SERV[b.s];w=s.bw;d=s.bd;h=bHeight(b);col=s.col;if(b.ax===1)[w,d]=[d,w]}else{const f=FORM[b.z][b.lvl];w=f.bw;d=f.bd;h=bHeight(b);col=BCOL[b.z][b.lvl];
   if(b.ax===1)[w,d]=[d,w];}
  // Grundstück voll nutzen? Großsiedlung: Gebäude zur Straße hin ausrichten
  let ox=0,oy=0;if(!b.s&&b.side){const gap=b.ax===0?(b.h*CS-d)/2-3:(b.w*CS-w)/2-3;if(b.ax===0)oy=b.side.dj<0?-gap:gap;else ox=b.side.di<0?-gap:gap}
  M4.compose(V.set(gx+ox,gy+oy,0),Q.identity(),SC.set(w,d,Math.max(.6,h)));mBld.setMatrixAt(n,M4);
  Cc.setHex(col);if(view==='glueck'&&!b.s){const t=b.happy/100;Cc.setRGB(1-t*.8,.25+t*.6,.3)}else if(!b.s&&b.occ===0)Cc.multiplyScalar(.55);if(sel===b)Cc.setHex(0xff6a1a);
  mBld.setColorAt(n,Cc);n++;
  if(b.s==='heiz'){M4.compose(V.set(gx+w*.3,gy,0),Q.identity(),SC.set(4,4,42));mBld.setMatrixAt(n,M4);Cc.setHex(0x55585f);mBld.setColorAt(n,Cc);n++}
  if(b.s==='park'){for(let t=0;t<7;t++){const a=t*2.4+b.id,r=4+((t*37+b.id*13)%9);M4.compose(V.set(gx+Math.cos(a)*r,gy+Math.sin(a)*r,0),Q.identity(),SC.set(5,5,7+(t%3)*2));mBld.setMatrixAt(n,M4);Cc.setHex(0x2f6b33);mBld.setColorAt(n,Cc);n++}}}
 mBld.count=n;mBld.instanceMatrix.needsUpdate=true;mBld.instanceColor.needsUpdate=true}
const OVL={schule:[217,180,74],kita:[232,160,184],park:[79,154,74],heiz:[230,120,60],feuer:[184,70,60],bahnhof:[47,111,214],laden:[70,130,240]};
function drawZones(){const show=view!=='normal'&&view!=='verkehr'&&view!=='glueck'&&view!=='ubahn'?view:null;
 for(let k=0;k<N;k++){const p=k*4;let r=0,g=0,b=0,a=0;
  if(blocked[k]===2){r=60;g=60;b=70;a=150}
  else if(show){const v=cov[show==='ubahnr'?'bahnhof':show][k];if(v){[r,g,b]=OVL[show==='ubahnr'?'bahnhof':show];a=Math.round(v*.55)}}
  else if(view==='ubahn'){const v=cov.bahnhof[k];if(v){[r,g,b]=OVL.bahnhof;a=Math.round(v*.45)}}
  else if(S.zone[k]&&!S.bld[k]){[r,g,b]=ZONE[S.zone[k]].col;a=conn.length&&roadSideAny(k)?120:70}
  zData[p]=r;zData[p+1]=g;zData[p+2]=b;zData[p+3]=a}zTex.needsUpdate=true}
function roadSideAny(k){const i=k%GW,j=(k/GW)|0;for(let d=-3;d<=3;d++){for(const[ii,jj]of[[i+d,j],[i,j+d]])if(inG(ii,jj)&&S.road[idx(ii,jj)]&&conn[idx(ii,jj)])return true}return false}
function drawCars(){let n=0;for(const o of cars){if(o.k>=o.p.length-1)continue;const a=o.p[o.k],b=o.p[o.k+1];const ai=a%GW,aj=(a/GW)|0,bi=b%GW,bj=(b/GW)|0;
  const x=(ai+(bi-ai)*o.t+.5)*CS,y=(aj+(bj-aj)*o.t+.5)*CS;const dx=bi-ai,dy=bj-aj;const ang=Math.atan2(dy,dx);const off=2.2;// rechts fahren
  M4.compose(V.set(x+Math.sin(ang)*off,y-Math.cos(ang)*off,0),Q.setFromAxisAngle(Z,ang),SC.set(1,1,1));mCar.setMatrixAt(n,M4);Cc.setHex(o.col);mCar.setColorAt(n,Cc);n++}
 mCar.count=n;mCar.instanceMatrix.needsUpdate=true;if(mCar.instanceColor)mCar.instanceColor.needsUpdate=true}
function drawPrev(p){if(!p){mPrev.count=0;return}let n=0;for(const[i,j,ok]of p.cells){if(n>=4000)break;M4.makeTranslation(i*CS,j*CS,0);mPrev.setMatrixAt(n,M4);Cc.setHex(ok?(tool.k==='bull'?0xff4040:0x5ad17a):0x999999);mPrev.setColorAt(n,Cc);n++}
 mPrev.count=n;mPrev.instanceMatrix.needsUpdate=true;mPrev.instanceColor.needsUpdate=true}
function sunLight(){// Sonnenstand nach Tageszeit des Spiels (Tageslauf in 1 Spieltag)
 const t=(S.day%1)||.6;const az=(70+t*220)*Math.PI/180,el=Math.max(.15,Math.sin(t*Math.PI))*55*Math.PI/180;dl.position.set(Math.sin(az)*Math.cos(el)*3000,Math.cos(az)*Math.cos(el)*3000,Math.sin(el)*3000)}
// ---------- Eingabe ----------
let drag=null,hover=null;
function cellAt(e){const ll=map.unproject([e.point.x,e.point.y]);const l=toL(ll.lng,ll.lat),g=L2G(l[0],l[1]);return[Math.floor(g[0]/CS),Math.floor(g[1]/CS)]}
function setTool(t){tool=t;drag=null;drawPrev(null);document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',t&&b.dataset.tool===t.id?'true':'false'));
 if(t){map.dragPan.disable();map.getCanvas().style.cursor='crosshair'}else{map.dragPan.enable();map.getCanvas().style.cursor=''}
 $('toolInfo').textContent=t?t.hint:'Mit der Maus verschieben, Mausrad zoomen, rechte Maustaste dreht.';drawRoads();map.triggerRepaint()}
function onMove(e){const c=cellAt(e);hover=c;if(!tool){tip(c,e);return}const p=planFor(tool,drag?drag.a:c,c);drawPrev(p);
 const t=$('tip');if(p&&p.cost){t.hidden=false;t.style.left=e.point.x+16+'px';t.style.top=e.point.y+12+'px';t.textContent=money(p.cost)}else t.hidden=true;map.triggerRepaint()}
function tip(c,e){const t=$('tip');if(!inG(c[0],c[1])){t.hidden=true;return}const k=idx(c[0],c[1]);let s='';
 if(blocked[k]===2)s='Jenseits der Landesgrenze (DDR). Hier endet West-Berlin.';else if(blocked[k]===1)s='Bestand 1959: Hier steht schon ein Haus.';
 else if(S.bld[k]){const b=S.B.find(x=>x.id===S.bld[k]);s=b.s?SERV[b.s].n:FORM[b.z][b.lvl].n}
 else if(S.zone[k])s=ZONE[S.zone[k]].n+(roadSideAny(k)?'':' – keine angebundene Straße in der Nähe');
 if(!s){t.hidden=true;return}t.hidden=false;t.textContent=s;t.style.left=e.point.x+16+'px';t.style.top=e.point.y+12+'px'}
function bind(){map.on('mousemove',onMove);map.on('mouseout',()=>{$('tip').hidden=true;drawPrev(null);map.triggerRepaint()});
 map.on('mousedown',e=>{if(!tool||e.originalEvent.button!==0)return;const c=cellAt(e);if(tool.k==='serv'){apply(tool,c,c);onMove(e);return}drag={a:c}});
 map.on('mouseup',e=>{if(!tool||!drag)return;const c=cellAt(e);apply(tool,drag.a,c);drag=null;onMove(e)});
 map.on('click',e=>{if(tool)return;const c=cellAt(e);if(!inG(c[0],c[1]))return;const id=S.bld[idx(c[0],c[1])];select(id?S.B.find(b=>b.id===id):null)});
 // Touch: Tippen = Anfang, zweites Tippen = Ende
 map.on('touchend',e=>{if(!tool)return;const c=cellAt(e);if(tool.k==='serv'){apply(tool,c,c);return}if(!drag){drag={a:c};drawPrev(planFor(tool,c,c));toast('Endpunkt antippen');}else{apply(tool,drag.a,c);drag=null;drawPrev(null)}map.triggerRepaint()});
 document.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;const k=e.key;
  if(k==='Escape'){setTool(null);select(null)}else if(k===' '){e.preventDefault();setSpeed(speed?0:1)}else if(k==='1'||k==='2'||k==='3')setSpeed(+k);
  else if(k==='r'||k==='R'){if(tool&&tool.k==='serv'){tool.rot=!tool.rot;if(hover)drawPrev(planFor(tool,hover,hover));map.triggerRepaint()}}
  else if('wasd'.includes(k.toLowerCase())&&k.length===1){const v={w:[0,-120],s:[0,120],a:[-120,0],d:[120,0]}[k.toLowerCase()];map.panBy(v,{duration:150})}
  else if(k==='ArrowUp'||k==='ArrowDown'||k==='ArrowLeft'||k==='ArrowRight'){const v={ArrowUp:[0,-120],ArrowDown:[0,120],ArrowLeft:[-120,0],ArrowRight:[120,0]}[k];map.panBy(v,{duration:150})}
  else if(k==='q'||k==='Q')map.easeTo({bearing:map.getBearing()-15,duration:200});else if(k==='e'||k==='E')map.easeTo({bearing:map.getBearing()+15,duration:200})
  else if(k==='b'||k==='B')setTool(TOOLS.find(t=>t.id==='bull'))});
 document.addEventListener('keydown',e=>{if(e.key===' '&&tool)map.dragPan.enable()});document.addEventListener('keyup',e=>{if(e.key===' '&&tool)map.dragPan.disable()})}
// ---------- Werkzeuge ----------
const TOOLS=[
 {id:'road1',cat:'Straßen',k:'road',v:1,n:'Straße',d:'2 Spuren, 40.000 DM je 10 m',hint:'Ziehen: Straße bauen. Gerade oder als Ecke. Am Rand des Spielfelds schließt sie an das Berliner Netz an.'},
 {id:'road2',cat:'Straßen',k:'road',v:2,n:'Hauptstraße',d:'mehr Durchfluss, laut',hint:'Ziehen: Hauptstraße. Trägt mehr Verkehr, ist aber laut für Wohnungen in der Nähe.'},
 {id:'z1',cat:'Zonen',k:'zone',v:1,n:'Wohnen: Häuser',d:'Einfamilien- bis Reihenhäuser',hint:'Fläche aufziehen. Ausweisen geht nur bis 40 m neben Straßen. Gebaut wird, wenn Nachfrage da ist.'},
 {id:'z2',cat:'Zonen',k:'zone',v:2,n:'Wohnen: Großsiedlung',d:'Zeile, Scheibe, Punkthochhaus',hint:'Großsiedlung: wächst von Zeilenbau über Hochhausscheibe zum Punkthochhaus. Braucht Fernwärme, für die höchste Stufe U-Bahn.'},
 {id:'z3',cat:'Zonen',k:'zone',v:3,n:'Läden',d:'Einkauf in der Nähe',hint:'Läden versorgen die Wohnungen im Umkreis von 500 m und brauchen Kundschaft.'},
 {id:'z4',cat:'Zonen',k:'zone',v:4,n:'Büros',d:'Arbeitsplätze',hint:'Büros bringen Arbeitsplätze und Gewerbesteuer.'},
 {id:'z0',cat:'Zonen',k:'zone',v:0,n:'Zone aufheben',d:'',hint:'Fläche aufziehen: Zonen entfernen. Gebäude bleiben stehen.'},
 ...Object.entries(SERV).map(([id,s])=>({id:'s_'+id,cat:s.metro?'U-Bahn':'Dienste',k:'serv',v:id,n:s.n,d:`${money(s.k)}${s.r?', Reichweite '+s.r+' m':''}`,hint:`${s.n} setzen: klicken. R dreht. Braucht eine Straße am Rand.${s.metro?' Muss auf einem U-Bahn-Tunnel stehen.':''}`})),
 {id:'metro',cat:'U-Bahn',k:'metro',n:'U-Bahn-Tunnel',d:'200.000 DM je 10 m',hint:'Ziehen: Tunnel bauen. Anschluss an das Berliner U-Bahn-Netz nur am Nordrand (Richtung Britz und Neukölln).'},
 {id:'bull',cat:'Abriss',k:'bull',n:'Abreißen',d:'Straßen, Gebäude',hint:'Fläche aufziehen: alles darin abreißen. Straßen bringen ein Viertel der Kosten zurück.'},
 {id:'bullm',cat:'Abriss',k:'bull',metro:1,n:'Tunnel entfernen',d:'',hint:'Fläche aufziehen: auch U-Bahn-Tunnel entfernen.'}];
const VIEWS=[['normal','Normal'],['glueck','Zufriedenheit'],['verkehr','Verkehr'],['schule','Schulen'],['kita','Kitas'],['park','Parks'],['laden','Läden'],['heiz','Fernwärme'],['feuer','Feuerwachen'],['ubahn','U-Bahn']];
// ---------- Oberfläche ----------
function buildUI(){const cats=[...new Set(TOOLS.map(t=>t.cat))];
 $('cats').innerHTML=cats.map(c=>`<button type="button" data-cat="${c}" aria-pressed="false">${c}</button>`).join('');
 $('cats').onclick=e=>{const b=e.target.closest('[data-cat]');if(!b)return;const on=b.getAttribute('aria-pressed')!=='true';document.querySelectorAll('[data-cat]').forEach(x=>x.setAttribute('aria-pressed',x===b&&on));
  $('tools').hidden=!on;$('tools').innerHTML=TOOLS.filter(t=>t.cat===b.dataset.cat).map(t=>`<button type="button" data-tool="${t.id}" aria-pressed="${tool&&tool.id===t.id}"><b>${t.n}</b><span>${t.d}</span></button>`).join('')};
 $('tools').onclick=e=>{const b=e.target.closest('[data-tool]');if(!b)return;const t=TOOLS.find(x=>x.id===b.dataset.tool);setTool(tool&&tool.id===t.id?null:Object.assign({},t))};
 $('views').innerHTML=VIEWS.map(([k,n])=>`<button type="button" data-view="${k}" aria-pressed="${k===view}">${n}</button>`).join('');
 $('views').onclick=e=>{const b=e.target.closest('[data-view]');if(!b)return;view=b.dataset.view;document.querySelectorAll('[data-view]').forEach(x=>x.setAttribute('aria-pressed',x===b));drawZones();drawRoads();drawBlds();map.triggerRepaint()};
 $('speed').onclick=e=>{const b=e.target.closest('[data-s]');if(b)setSpeed(+b.dataset.s)};
 $('tax').oninput=e=>{S.tax=+e.target.value;$('taxL').textContent=S.tax+' %';ui()};
 $('newGame').onclick=()=>{if(confirm('Neues Spiel beginnen? Der jetzige Stand geht verloren.')){S=fresh();cars.length=0;traffic.fill(0);dirty={roads:1,blds:1,zones:1,cov:1,conn:1};select(null);note('Neues Spiel. Januar 1960: Die Felder zwischen Britz, Buckow und Rudow warten.');save();ui()}};
 $('pTog').onclick=()=>document.body.classList.toggle('pc')}
function setSpeed(s){speed=s;document.querySelectorAll('[data-s]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.s===s))}
const MON=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
function dateOf(d){const m=Math.floor(d/30),y=1960+Math.floor(m/12);return{m:m%12,y,day:Math.floor(d%30)+1}}
function ui(){const dt=dateOf(S.day);$('date').textContent=`${MON[dt.m]} ${dt.y}`;$('pop').textContent=(stat.pop||0).toLocaleString('de-DE');
 $('money').textContent=money(S.money);$('money').classList.toggle('neg',S.money<0);$('bal').textContent=(stat.bal>=0?'+':'')+money(stat.bal||0)+' / Monat';$('bal').classList.toggle('neg',(stat.bal||0)<0);
 const D=demand();for(const[z,id]of[[1,'dR'],[3,'dC'],[4,'dO']]){const v=D[z];const e=$(id);e.style.height=Math.abs(v)*100+'%';e.classList.toggle('neg',v<0)}
 $('jobs').textContent=((stat.jobsShop||0)+(stat.jobsOffice||0)).toLocaleString('de-DE');
 const inc=stat.inc||{},out=stat.out||{};
 $('budget').innerHTML=Object.entries(inc).map(([k,v])=>`<span>${k}</span><b class="pos">+${money(v)}</b>`).join('')+Object.entries(out).map(([k,v])=>`<span>${k}</span><b>−${money(v)}</b>`).join('');
 $('stats').innerHTML=`<span>Wohnungen belegt</span><b>${S.B.filter(b=>!b.s&&b.z<=2&&b.occ>0).length.toLocaleString('de-DE')} Häuser</b><span>Schulplätze</span><b>${(stat.seats||0).toLocaleString('de-DE')} für ${(stat.kids||0).toLocaleString('de-DE')} Kinder</b><span>Unzufrieden</span><b>${Math.round((stat.unhappy||0)*100)} %</b><span>Autos unterwegs</span><b>${cars.length}</b>`;
 $('log').innerHTML=S.log.slice(-8).reverse().map(l=>`<li><span>${l[0]}</span> ${l[1]}</li>`).join('');spark();if(sel)select(sel)}
function spark(){const c=$('spark'),x=c.getContext('2d'),h=S.hist;x.clearRect(0,0,c.width,c.height);if(h.length<2)return;const m=Math.max(100,...h.map(r=>r[1]));
 x.strokeStyle=getComputedStyle(document.body).getPropertyValue('--acc')||'#2e9e5b';x.lineWidth=2;x.beginPath();h.forEach((r,n)=>{const px=n/(h.length-1)*c.width,py=c.height-r[1]/m*(c.height-4)-2;n?x.lineTo(px,py):x.moveTo(px,py)});x.stroke()}
function note(t){const d=dateOf(S.day);S.log.push([`${MON[d.m].slice(0,3)} ${d.y}`,t]);if(S.log.length>60)S.log.shift();toast(t);if($('log'))ui()}
function toast(t){const e=$('toast');e.textContent=t;e.style.opacity=1;clearTimeout(toast.t);toast.t=setTimeout(()=>e.style.opacity=0,3200)}
function select(b){sel=b;const e=$('sel');dirty.blds=1;if(!b){e.hidden=true;return}e.hidden=false;
 if(b.s){const s=SERV[b.s];e.innerHTML=`<button class="x" type="button" aria-label="Schließen">×</button><h3>${s.n}</h3><p class="mute">Unterhalt ${money(s.u)} im Monat${s.r?', Reichweite '+s.r+' m':''}.${b.s==='bahnhof'?(stationLive(b)?' Am Netz.':' <b>Nicht am Netz:</b> Der Tunnel muss bis zum Nordrand führen.'):''}</p><button class="btn" type="button" data-del>Abreißen</button>`}
 else{const f=FORM[b.z][b.lvl],c=capOf(b),fs=factors(b);e.innerHTML=`<button class="x" type="button" aria-label="Schließen">×</button><h3>${f.n}</h3><p class="mute">${ZONE[b.z].n}, Stufe ${b.lvl+1} von 3, ${f.g} Geschoss${f.g>1?'e':''}</p>
  <p>${c.res?`${b.occ} von ${c.res} Bewohnern`:`${b.occ} von ${c.jobs} Arbeitsplätzen`} · Zufriedenheit <b>${b.happy}</b></p>
  <ul class="fac">${Object.entries(fs).filter(([,v])=>Math.abs(v)>=.5).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<li><span>${k}</span><b class="${v<0?'neg':'pos'}">${v>0?'+':''}${Math.round(v)}</b></li>`).join('')}</ul>
  <button class="btn" type="button" data-del>Abreißen</button>`}
 e.querySelector('.x').onclick=()=>select(null);e.querySelector('[data-del]').onclick=()=>{removeB(b.id);select(null)};map.triggerRepaint()}
function sound(){}
// ---------- Speichern ----------
const KEY='gs-spiel-v2';
function b64(a){let s='';const u=new Uint8Array(a.buffer);for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)}
function ub64(s,T){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new T(u.buffer)}
function rle(a){const o=[];let v=a[0],n=0;for(let i=0;i<a.length;i++){if(a[i]===v&&n<65535)n++;else{o.push(v,n);v=a[i];n=1}}o.push(v,n);return o.join(',')}
function unrle(s,T){const p=s.split(',').map(Number),a=new T(N);let k=0;for(let i=0;i<p.length;i+=2){a.fill(p[i],k,k+p[i+1]);k+=p[i+1]}return a}
let lastSave=0;function save(){if(performance.now()-lastSave<2000)return;lastSave=performance.now();try{localStorage.setItem(KEY,JSON.stringify({v:2,road:rle(S.road),zone:rle(S.zone),metro:rle(S.metro),B:S.B.map(b=>[b.id,b.z||0,b.s||'',b.i,b.j,b.w,b.h,b.ax,b.lvl,b.occ,b.age,b.side?b.side.di:0,b.side?b.side.dj:0]),money:S.money,day:S.day,tax:S.tax,log:S.log,hist:S.hist,flags:S.flags,nextId:S.nextId}))}catch(e){}}
function load(){try{const j=JSON.parse(localStorage.getItem(KEY));if(!j||j.v!==2)return false;S=fresh();S.road=unrle(j.road,Uint8Array);S.zone=unrle(j.zone,Uint8Array);S.metro=unrle(j.metro,Uint8Array);
 for(const r of j.B){const b={id:r[0],i:r[3],j:r[4],w:r[5],h:r[6],ax:r[7],lvl:r[8],occ:r[9],age:r[10],happy:50,bad:0};if(r[2])b.s=r[2];else{b.z=r[1];b.side={di:r[11],dj:r[12],ax:r[7]}}S.B.push(b);for(const k of cellsOf(b))S.bld[k]=b.id}
 Object.assign(S,{money:j.money,day:j.day,tax:j.tax,log:j.log||[],hist:j.hist||[],flags:j.flags||{},nextId:j.nextId});return true}catch(e){console.warn(e);return false}}
// ---------- Hauptschleife ----------
let last=performance.now(),acc=0,lastMonth=-1,tickAcc=0;
function frame(now){const dt=Math.min(.1,(now-last)/1000);last=now;
 if(dirty.conn){connectivity();dirty.conn=0;dirty.cov=1;dirty.zones=1;dirty.roads=1}
 if(dirty.cov){coverage();dirty.cov=0;dirty.zones=1}
 if(dirty.zones){rebuildCand();drawZones();dirty.zones=0}
 if(dirty.roads){drawRoads();dirty.roads=0}
 if(speed){acc+=dt*1000;const ms=DAY_MS[speed];let steps=0;while(acc>=ms&&steps<6){acc-=ms;steps++;S.day+=1;tryGrow(demand());if(S.day%2===0)spawnTrips();
   const m=Math.floor(S.day/30);if(m!==lastMonth){lastMonth=m;month();if(view==='verkehr')dirty.roads=1}
   chron()}
  stepCars(dt*(speed===3?2.2:speed===2?1.5:1));drawCars();tickAcc+=dt;if(tickAcc>1){tickAcc=0;$('date').textContent=`${MON[dateOf(S.day).m]} ${dateOf(S.day).y}`}}
 if(dirty.blds){drawBlds();dirty.blds=0}
 map.triggerRepaint();requestAnimationFrame(frame)}
// Chronik: belegte Ereignisse als Hinweise (mit Quelle auf der Karte)
function chron(){const d=dateOf(S.day);
 if(d.y===1961&&d.m===7&&d.day>=13&&!S.flags.mauer){S.flags.mauer=1;note('13. August 1961: Bau der Berliner Mauer. Das Spielfeld endet im Süden an der Grenze zur DDR (historisch).')}}
// ---------- Start ----------
const getJSON=u=>fetch(u).then(r=>{if(!r.ok)throw new Error(u);return r.json()});
const img=src=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src});
Promise.all([getJSON('frame.json'),getJSON('buildings.geojson'),img('lb_2025.jpg')]).then(([F,G,I])=>{
 setupFrame(F);masks(G,I);const dark=matchMedia('(prefers-color-scheme:dark)').matches;
 map=new maplibregl.Map({container:'map',maxPitch:75,attributionControl:false,antialias:true,dragRotate:true,
  style:{version:8,sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':dark?'#1d1f24':'#c9c5bc'}}]},
  center:[13.4645,52.4280],zoom:15.4,pitch:55,bearing:-15,maxBounds:[[F.corners[0][0]-.015,F.corners[2][1]-.012],[F.corners[1][0]+.015,F.corners[0][1]+.012]]});
 map.addControl(new maplibregl.AttributionControl({compact:true,customAttribution:'Luftbild 1959, Orthofoto, ALKIS: Geoportal Berlin, DL-DE-Zero 2.0'}),'bottom-right');
 map.on('load',()=>{img('lb_1959.jpg').then(L=>{// schwarze Ränder ohne Bilddaten durchsichtig machen
   const c=document.createElement('canvas');c.width=L.width;c.height=L.height;const x=c.getContext('2d');x.drawImage(L,0,0);const d=x.getImageData(0,0,c.width,c.height),a=d.data;
   const W=c.width,H=c.height,isBg=p=>{const v=a[p];return a[p+1]===v&&a[p+2]===v&&(v<32||v>=211&&v<=217)},seen=new Uint8Array(W*H),q=[];
   for(let x=0;x<W;x++)q.push(x,(H-1)*W+x);for(let y=0;y<H;y++)q.push(y*W,y*W+W-1);
   while(q.length){const k=q.pop();if(seen[k])continue;seen[k]=1;if(!isBg(k*4))continue;a[k*4+3]=0;const x=k%W;if(x>0)q.push(k-1);if(x<W-1)q.push(k+1);if(k>=W)q.push(k-W);if(k<W*(H-1))q.push(k+W)}x.putImageData(d,0,0);
   map.addSource('lb',{type:'canvas',canvas:c,animate:false,coordinates:F.corners});map.addLayer({id:'lb',type:'raster',source:'lb',paint:{'raster-fade-duration':0,'raster-saturation':-.2}},'spiel')});
  if(!load()){S=fresh();note('Januar 1960. Die Felder zwischen Britz, Buckow und Rudow warten. Ziehe eine Straße vom Rand ins Feld.')}
  lastMonth=Math.floor(S.day/30);$('tax').value=S.tax;$('taxL').textContent=S.tax+' %';
  initScene();buildUI();bind();setTool(null);setSpeed(1);connectivity();coverage();heights();month();$('load').remove();requestAnimationFrame(frame)});
}).catch(e=>{$('load').textContent='Spiel konnte nicht geladen werden.';console.error(e)});
window.GS={cellLL:(i,j)=>{const l=G2L((i+.5)*CS,(j+.5)*CS);return toLL(l[0],l[1])},select:b=>select(b),get map(){return map},get grp(){return grp},get S(){return S},get stat(){return stat},apply:(id,a,b)=>apply(TOOLS.find(t=>t.id===id),a,b),setSpeed,cars,blocked};
})();
