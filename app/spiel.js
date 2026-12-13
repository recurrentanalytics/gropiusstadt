// Gropiusstadt planen – Spielmodus (Städtebau-Simulation auf dem Luftbild 1959).
// Raster aus 10-m-Feldern im Lagesystem EPSG:25833 (deckungsgleich mit den Luftbildern), Simulation tageweise.
// Alle Zahlen dieser Datei sind Spielwerte, keine historischen Angaben.
'use strict';
(function(){
const $=id=>document.getElementById(id);
const {CS,GW,GH,N,ROAD,ZONE,FORM,SERV,HT,HW,MIX,START_M,KID,idx,inG,kidsOf,persons,unitsOf,hhN,sr,cellsOf,bHeight,capOf,demand,coverage,stationLive,heights,factors,fitFor,hhMonth,shade,jam,roadOK}=SIM;// Regeln und Rechnung: spiel-sim.js
const T3=window.THREE;
// ---------- Spielregeln ----------
const TREE_K=1500,METRO_K=200e3,METRO_U=900,TAXBASE={res:25,shop:40,office:55};// DM je Person/Arbeitsplatz und Monat bei 10 %
const START_MONEY=60e6,DAY_MS=[0,40000,8000,1500,220,90,35];
// ---------- Zustand ----------
let S;
function fresh(){return{out:0,moved:0,road:new Uint8Array(N),zone:new Uint8Array(N),metro:new Uint8Array(N),tram:new Uint8Array(N),lines:[],gone:[],cut:[],nextLine:1,stops:[],bld:new Int32Array(N),
 B:[],segs:[],trees:[],dist:new Uint8Array(N),D:[],sig:[],ach:[],bud:budDef(),money:START_MONEY,day:0,tax:10,log:[],hist:[],flags:{},nextId:1,sc:'frei',ms:0,ev:null,over:null}}
const blocked=new Uint8Array(N); // 1 Bestand 1959, 2 jenseits der Landesgrenze
const conn=new Uint8Array(N),mconn=new Uint8Array(N),cov={schule:new Uint8Array(N),kita:new Uint8Array(N),park:new Uint8Array(N),heiz:new Uint8Array(N),feuer:new Uint8Array(N),bahnhof:new Uint8Array(N),laden:new Uint8Array(N),baum:new Uint8Array(N),bus:new Uint8Array(N)};
const traffic=new Float32Array(N),hmap=new Float32Array(N),noise=new Uint8Array(N),cellTan=new Float32Array(N);
let speed=1,tool=null,view='normal',sel=null,dirty={roads:1,blds:1,zones:1,cov:1,conn:1},stat={};
SIM.use({get S(){return S},get stat(){return stat},cov,noise,hmap,traffic,conn,mconn});// Hauptthread: Kern liest den aktuellen Zustand über Getter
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
}
// ---------- Bestand 1959 ----------
// Häuser, die 1959 (vermutlich) schon standen: heutige ALKIS-Grundrisse, Auswahl in bestand1959.json (pipeline/scripts/bestand1959.py).
// d = Baujahr bis 1959 datiert; b = unsicher datiert, aber im Luftbild bebaute Umgebung (geschätzt). Abriss kostet (Spielwert).
const BEST=[],bestCell=new Int32Array(N);let B59=null,bestMesh=null,bestPos=null;
function prepBest(G,J){if(!J)J={d:G.features.filter(f=>f.properties.ab<=1959).map(f=>f.properties.id),b:[]};
 B59=new Map();for(const id of J.d)B59.set(id,'d');for(const id of J.b)B59.set(id,'b');
 for(const f of G.features){const p=f.properties,k=B59.get(p.id);if(!k||f.geometry.type!=='Polygon')continue;
  const r=f.geometry.coordinates[0].map(c=>{const l=toL(c[0],c[1]);return L2G(l[0],l[1])});if(r.length>3&&r[0][0]===r[r.length-1][0]&&r[0][1]===r[r.length-1][1])r.pop();
  let A=0,x0=1e9,y0=1e9,x1=-1e9,y1=-1e9,cx=0,cy=0;for(let n=0,m=r.length-1;n<r.length;m=n++){A+=(r[m][0]*r[n][1]-r[n][0]*r[m][1])/2;x0=Math.min(x0,r[n][0]);x1=Math.max(x1,r[n][0]);y0=Math.min(y0,r[n][1]);y1=Math.max(y1,r[n][1]);cx+=r[n][0];cy+=r[n][1]}
  A=Math.abs(A);cx/=r.length;cy/=r.length;if(x1<0||y1<0||x0>GW*CS||y0>GH*CS)continue;
  const g=Math.max(1,p.aog||1),o={n:BEST.length,id:p.id,k,poly:r,A,g,h:p.h>2?p.h:g*3+1,fn:p.fn||'',adr:p.adr||'',cells:[],cost:Math.round((30e3+A*g*120)/1e3)*1e3};
  const inside=(x,y)=>{let c=false;for(let n=0,m=r.length-1;n<r.length;m=n++){const a=r[n],b=r[m];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
  for(let j=Math.max(0,Math.floor(y0/CS));j<=Math.min(GH-1,Math.floor(y1/CS));j++)for(let i=Math.max(0,Math.floor(x0/CS));i<=Math.min(GW-1,Math.floor(x1/CS));i++){
   let hit=0;for(const[u,v]of[[.25,.25],[.75,.25],[.25,.75],[.75,.75],[.5,.5]])if(inside((i+u)*CS,(j+v)*CS)){hit=1;break}
   const q=idx(i,j);if(hit&&blocked[q]!==2&&!bestCell[q]){bestCell[q]=o.n+1;o.cells.push(q)}}
  if(!o.cells.length){const i=Math.floor(cx/CS),j=Math.floor(cy/CS);if(inG(i,j)&&blocked[idx(i,j)]!==2&&!bestCell[idx(i,j)]){bestCell[idx(i,j)]=o.n+1;o.cells.push(idx(i,j))}}
  if(o.cells.length)BEST.push(o)}}
const bestAt=k=>bestCell[k]?BEST[bestCell[k]-1]:null;
function refreshBest(){const gone=new Set(S&&S.gone||[]);for(const o of BEST){o.gone=gone.has(o.id);for(const c of o.cells)if(blocked[c]!==2)blocked[c]=o.gone?0:1}updBestMesh()}
// Putz- und Dachtöne der 1950er, als Farbe, nicht als Fassade (Fenster wären erfunden)
const hx=h=>[(h>>16&255)/255,(h>>8&255)/255,(h&255)/255],BWALL=[0xe8dcc4,0xdccfb4,0xd6c9ad,0xe2d6c6,0xcdbfa6,0xe6d2b0,0xd2c6b8,0xc9b79c].map(hx),BROOF=[0x4d3a33,0x5a3d32,0x45403c,0x553229,0x3f3d3b].map(hx);
// Luftbild als Bodenplatte im 3D-Renderer: mit Mipmaps und anisotroper Filterung bleibt es auch schräg und in Bewegung ruhig.
let lbCanvas=null,lbTint=null,photoMesh=null,tintOn=true;
// Einfärbung als Deutung: aus Helligkeit und Körnung des Luftbilds geschätzt, nicht aus Quellen.
// glatt = Acker (hell: Getreide/Stoppel, dunkel: Erde), körnig = Gärten und Siedlung, körnig und dunkel = Bäume und Wald.
function tintLand(d,W,H){const a=d.data,n=W*H,L=new Float32Array(n),Gr=new Float32Array(n);for(let i=0;i<n;i++)L[i]=(a[i*4]+a[i*4+1]+a[i*4+2])/3;
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;Gr[i]=Math.min(60,Math.abs(L[i+1]-L[i-1])+Math.abs(L[i+W]-L[i-W]))}
 const box=(S,r)=>{const T=new Float32Array(n),O=new Float32Array(n),k=2*r+1;for(let y=0;y<H;y++){let s=0;const o=y*W;for(let x=-r;x<=r;x++)s+=S[o+Math.min(W-1,Math.max(0,x))];for(let x=0;x<W;x++){T[o+x]=s/k;s+=S[o+Math.min(W-1,x+r+1)]-S[o+Math.max(0,x-r)]}}
  for(let x=0;x<W;x++){let s=0;for(let y=-r;y<=r;y++)s+=T[Math.min(H-1,Math.max(0,y))*W+x];for(let y=0;y<H;y++){O[y*W+x]=s/k;s+=T[Math.min(H-1,y+r+1)*W+x]-T[Math.max(0,y-r)*W+x]}}return O};
 const Tx=box(Gr,6),M=box(L,7),ss=(e0,e1,v)=>{const t=Math.min(1,Math.max(0,(v-e0)/(e1-e0)));return t*t*(3-2*t)};
 const WHEAT=[214,198,150],SOIL=[158,138,104],GARD=[146,162,118],WOOD=[78,102,70];
 for(let i=0;i<n;i++){if(!a[i*4+3])continue;const wt=ss(15,30,Tx[i]),wd=ss(105,65,M[i]),bf=ss(60,190,M[i]),C=[0,0,0];
  for(let c=0;c<3;c++){const fld=SOIL[c]+(WHEAT[c]-SOIL[c])*bf,grn=GARD[c]+(WOOD[c]-GARD[c])*wd;C[c]=fld+(grn-fld)*wt}
  const l=L[i]/255,m=(C[0]+C[1]+C[2])/3;for(let c=0;c<3;c++){const col=C[c]/m*L[i];a[i*4+c]=L[i]+(col-L[i])*.5}}}
function setTint(v){tintOn=v;if(photoMesh){photoMesh.material.map=v&&lbTint?photoMesh.userData.t2:photoMesh.userData.t1;photoMesh.material.needsUpdate=true;applyLight(1);map.triggerRepaint()}const b=document.querySelector('[data-tint]');if(b)b.setAttribute('aria-pressed',v)}
function sharpen(d,W,H){const a=d.data,n=W*H,L=new Float32Array(n),B=new Float32Array(n),T=new Float32Array(n),r=2,k=2*r+1;
 for(let i=0;i<n;i++)L[i]=(a[i*4]+a[i*4+1]+a[i*4+2])/3;
 for(let y=0;y<H;y++){let s=0;const o=y*W;for(let x=-r;x<=r;x++)s+=L[o+Math.min(W-1,Math.max(0,x))];for(let x=0;x<W;x++){T[o+x]=s/k;s+=L[o+Math.min(W-1,x+r+1)]-L[o+Math.max(0,x-r)]}}
 for(let x=0;x<W;x++){let s=0;for(let y=-r;y<=r;y++)s+=T[Math.min(H-1,Math.max(0,y))*W+x];for(let y=0;y<H;y++){B[y*W+x]=s/k;s+=T[Math.min(H-1,y+r+1)*W+x]-T[Math.max(0,y-r)*W+x]}}
 for(let i=0;i<n;i++){if(!a[i*4+3])continue;const dl=(L[i]-B[i])*.7;for(let c=0;c<3;c++){const v=(a[i*4+c]+dl-128)*1.1+134;a[i*4+c]=v<0?0:v>255?255:v}}}
function photoPlane(){if(!lbCanvas||!grp||photoMesh)return;const mkT=cv=>{const t=new T3.CanvasTexture(cv);t.anisotropy=16;t.colorSpace=T3.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=T3.LinearMipmapLinearFilter;return t},t=mkT(lbCanvas);
 photoMesh=new T3.Mesh(new T3.PlaneGeometry(GW*CS,GH*CS),new T3.MeshBasicMaterial({map:t,color:0xf4e6cf,alphaTest:.5,toneMapped:false}));photoMesh.position.set(GW*CS/2,GH*CS/2,0);photoMesh.renderOrder=-2;photoMesh.userData={t1:t,t2:lbTint?mkT(lbTint):t};grp.add(photoMesh);setTint(tintOn)}
function snowy(m){m.onBeforeCompile=sh=>{sh.uniforms.uSnow=SNOW;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying float vUp;').replace('#include <begin_vertex>','#include <begin_vertex>\nvUp=normal.z;');
 sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float vUp;uniform float uSnow;').replace('#include <color_fragment>','#include <color_fragment>\nif(vUp>.3)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.94,.96),uSnow*.8*smoothstep(.3,.7,vUp));')};return m}
function buildBestMesh(){// Grundrisse schlicht hochgezogen (Höhe aus ALKIS), ohne ausgedachte Fassaden
 const P=[],Nn=[],Ccol=[];for(const o of BEST){const sh=new T3.Shape(o.poly.map(q=>new T3.Vector2(q[0],q[1])));const g=new T3.ExtrudeGeometry(sh,{depth:o.h,bevelEnabled:false});
  const a=g.attributes.position.array,nm=g.attributes.normal.array;o.r=[P.length/3,a.length/3];for(let i=0;i<a.length;i++){P.push(a[i]);Nn.push(nm[i])}
  const r=((o.id*2654435761)>>>0)/4294967296,wc=BWALL[(r*BWALL.length)|0],rc=BROOF[((r*7.3)%1*BROOF.length)|0];
  for(let i=0;i<a.length;i+=3){if(nm[i+2]>.5){Ccol.push(rc[0],rc[1],rc[2])}else{const t=Math.min(1,a[i+2]/Math.max(3,o.h)),f=.62+.38*Math.sqrt(t);Ccol.push(wc[0]*f,wc[1]*f,wc[2]*f)}}g.dispose()}
 bestPos=new Float32Array(P);const geo=new T3.BufferGeometry();geo.setAttribute('position',new T3.BufferAttribute(bestPos.slice(),3));geo.setAttribute('normal',new T3.Float32BufferAttribute(Nn,3));geo.setAttribute('color',new T3.Float32BufferAttribute(Ccol,3));
 bestMesh=new T3.Mesh(geo,snowy(new T3.MeshLambertMaterial({vertexColors:true})));bestMesh.castShadow=true;bestMesh.receiveShadow=true;bestMesh.frustumCulled=false;grp.add(bestMesh);updBestMesh()}
function updBestMesh(){if(!bestMesh)return;const a=bestMesh.geometry.attributes.position.array;for(const o of BEST){if(!o.r)continue;const s=o.r[0]*3,e=s+o.r[1]*3;if(o.gone)a.fill(0,s,e);else a.set(bestPos.subarray(s,e),s)}
 bestMesh.geometry.attributes.position.needsUpdate=true;bestMesh.geometry.computeBoundingSphere();if(map)map.triggerRepaint()}
function bestText(o){return`Bestand 1959${o.k==='b'?' (geschätzt aus dem Luftbild)':''}: ${esc((o.fn||'Gebäude').split(';').pop().trim())}, ${o.g} Geschoss${o.g>1?'e':''}${o.adr?' · '+esc(o.adr.split(';').pop().trim()):''}<br>Abriss ${dm(o.cost)} – mit dem Werkzeug „Abreißen“`}
// ---------- Echte Bebauung zum Vergleich ----------
// Grundrisse: ALKIS (heutiger Stand, abgerissene Häuser fehlen). Baujahr als Zeitraum [von, bis]:
// Blockwert Umweltatlas → Dekade; Luftbild-Sichtprüfung/Stereo → zwischen vorigem und erstem Bild mit Haus; Denkmaldatenbank → deren Angabe.
const REAL=[],realCell=new Int32Array(N),rand69=new Uint8Array(N);// rand69: Feld liegt im Bildteil von 1969
function loadRand(){img('rand1969.png').then(im=>{const c=document.createElement('canvas');c.width=GW;c.height=GH;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);const d=x.getImageData(0,0,GW,GH).data;for(let j=0;j<GH;j++)for(let i=0;i<GW;i++)rand69[idx(i,j)]=d[((GH-1-j)*GW+i)*4]>127?1:0}).catch(()=>{});}let realGJ=null,cmpMode='jahr';
const PHOTO=[1959,1969,1974,1979];
function realSpan(p){if(p.ab<=1959)return null;
 const dd=(p.dd||'').match(/(\d{4})(?:\D+(\d{4}))?/);if(dd)return[+dd[1],+(dd[2]||dd[1]),'Denkmaldatenbank Berlin'];
 if(p.s==='abgeleitet'){const d=(p.bd||'').match(/(\d{4})-(\d{4})/);if(d)return[Math.max(1960,+d[1]),Math.max(1960,+d[2]),'Umweltatlas: überwiegendes Jahrzehnt im Block']}
 if(p.s==='rekonstruiert'||p.s==='belegt'){let pr=1959;for(const y of PHOTO)if(y<p.ab)pr=y;return[Math.min(pr+1,p.ab),p.ab,/Stereo/.test(p.m)?'Stereo-Höhenmessung Luftbilder':'Sichtprüfung Luftbilder']}
 return[1960,2025,'nicht datiert']}
function prepReal(G){const feats=[];
 for(const f of G.features){const p=f.properties,sp=B59&&B59.has(p.id)?null:realSpan(p);const rings=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
  const gp=rings.map(pl=>pl[0].map(c=>{const l=toL(c[0],c[1]);return L2G(l[0],l[1])}));
  let A=0;for(const r of gp)for(let n=0,m=r.length-1;n<r.length;m=n++)A+=(r[m][0]*r[n][1]-r[n][0]*r[m][1])/2;A=Math.abs(A);
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const r of gp)for(const q of r){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1])}
  if(x1<0||y1<0||x0>GW*CS||y0>GH*CS)continue;
  const o={id:REAL.length,von:sp?sp[0]:0,bis:sp?sp[1]:0,q:sp?sp[2]:'Bestand 1959',undat:sp&&sp[2]==='nicht datiert',best:!sp,A,g:p.aog||1,fn:p.fn||'',adr:p.adr||'',cells:[]};REAL.push(o);
  if(sp){const inside=(x,y)=>{let c=false;for(const r of gp)for(let n=0,m=r.length-1;n<r.length;m=n++){const a=r[n],b=r[m];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
   for(let j=Math.max(0,Math.floor(y0/CS));j<=Math.min(GH-1,Math.floor(y1/CS));j++)for(let i=Math.max(0,Math.floor(x0/CS));i<=Math.min(GW-1,Math.floor(x1/CS));i++){
    let hit=0;for(const[u,v]of[[.25,.25],[.75,.25],[.25,.75],[.75,.75]])if(inside((i+u)*CS,(j+v)*CS)){hit=1;break}
    const k=idx(i,j);if(hit&&blocked[k]!==1){o.cells.push(k);if(!realCell[k])realCell[k]=o.id+1}}}
  feats.push({type:'Feature',geometry:f.geometry,properties:{rid:o.id,von:o.von,bis:o.bis,best:o.best?1:0,undat:o.undat?1:0,firm:sp&&!/Umweltatlas|nicht datiert/.test(sp[2])?1:0}})}
 realGJ={type:'FeatureCollection',features:feats}}
function cmpYear(){if(RP&&RP.real)return dateOf(Math.floor(RP.t)).y;return cmpMode==='heute'?2025:dateOf(S.day).y}
function realSure(o,Y){return!o.best&&!o.undat&&o.bis<=Y}
function realMaybe(o,Y){return!o.best&&(o.undat?Y>=2025:o.von<=Y&&o.bis>Y)}
function echtLayers(){if(!map||!realGJ)return;
 if(!map.getSource('echt')){map.addSource('echt',{type:'geojson',data:realGJ});
  map.addLayer({id:'echt-fill',type:'fill',source:'echt',paint:{'fill-color':'#ffffff','fill-opacity':.14}});
  map.addLayer({id:'echt-case',type:'line',source:'echt',paint:{'line-color':'#15171c','line-width':3.4,'line-opacity':.55}});
  map.addLayer({id:'echt-line',type:'line',source:'echt',paint:{'line-color':'#ffffff','line-width':1.6}});
  map.addLayer({id:'echt-dash',type:'line',source:'echt',paint:{'line-color':'#ffffff','line-width':1.6,'line-dasharray':[2,1.6]}});
  map.addLayer({id:'echt-best',type:'line',source:'echt',filter:['==',['get','best'],1],paint:{'line-color':'#ffffff','line-width':.8,'line-opacity':.45}})}
 const gh=PL.ghost&&view!=='echt'&&!RP,on=view==='echt'||gh,Y=gh?PL.gY:cmpYear();for(const id of['echt-fill','echt-case','echt-line','echt-dash','echt-best'])map.setLayoutProperty(id,'visibility',on?'visible':'none');
 if(!on)return;const sure=['all',['==',['get','best'],0],['==',['get','undat'],0],['<=',['get','bis'],Y]];
 const maybe=['all',['==',['get','best'],0],Y>=2025?['any',['==',['get','undat'],1],['all',['<=',['get','von'],Y],['>',['get','bis'],Y]]]:['all',['==',['get','undat'],0],['<=',['get','von'],Y],['>',['get','bis'],Y]]];
 map.setFilter('echt-fill',['any',sure,maybe]);map.setFilter('echt-case',['any',sure,maybe]);map.setFilter('echt-line',['all',sure,['==',['get','firm'],1]]);map.setFilter('echt-dash',['any',maybe,['all',sure,['==',['get','firm'],0]]])}
function playerCells(){const P=new Map();// Feld → Gebäude, nur wo der Grundriss die Feldmitte (±2 m) deckt
 for(const b of S.B){if(b.s==='park')continue;for(const k of cellsOf(b)){const x=(k%GW+.5)*CS,y=(((k/GW)|0)+.5)*CS;if(!b._fp||inFoot(b,x,y,2))P.set(k,b)}}return P}
function compare(){const Y=cmpYear(),P=playerCells();let nS=0,nM=0,aS=0,aM=0,gS=0,gM=0,hS=0,rc=0,rcHit=0;const surec=new Uint8Array(N);
 for(const o of REAL){if(realSure(o,Y)){nS++;aS+=o.A;gS+=o.A*o.g;hS=Math.max(hS,o.g);for(const k of o.cells)surec[k]=1}else if(realMaybe(o,Y)){nM++;aM+=o.A;gM+=o.A*o.g}}
 for(let k=0;k<N;k++)if(surec[k]){rc++;if(P.has(k))rcHit++}
 let pc=0,pcHit=0;for(const k of P.keys()){pc++;if(surec[k])pcHit++}
 let nB=0,aB=0,gB=0,hB=0;for(const b of S.B){if(b.s==='park')continue;nB++;const f=b.s?SERV[b.s]:FORM[b.z][b.lvl],g=Math.max(1,f.g);aB+=f.bw*f.bd;gB+=f.bw*f.bd*g;hB=Math.max(hB,g)}
 return{Y,nS,nM,aS,aM,gS,gM,hS,rc,rcHit,pc,pcHit,nB,aB,gB,hB,surec,P}}
let cmpLast=null;
function cmpUI(){const e=$('cmp');if(!e||!realGJ)return;const c=cmpLast=compare();
 const ha=a=>(a/1e4).toLocaleString('de-DE',{maximumFractionDigits:1})+' ha',plus=(v,f)=>v?` <span class="mute">+ ${f(v)} möglich</span>`:'';
 $('cmpY').textContent=cmpMode==='heute'?'heute (2025)':'Ende '+c.Y;
 e.innerHTML=`<span></span><b class="mute">echt</b><b class="mute">dein Spiel</b>
 <span>Neue Gebäude seit 1959</span><b>${fmtN(c.nS)}${plus(c.nM,fmtN)}</b><b>${fmtN(c.nB)}</b>
 <span>Grundfläche</span><b>${ha(c.aS)}${plus(c.aM,ha)}</b><b>${ha(c.aB)}</b>
 <span>Geschossfläche</span><b>${ha(c.gS)}${plus(c.gM,ha)}</b><b>${ha(c.gB)}</b>
 <span>Höchstes Haus</span><b>${c.hS?c.hS+' Geschosse':'–'}</b><b>${c.hB?c.hB+' Geschosse':'–'}</b>`;
 $('cmpM').innerHTML=c.rc?`<b>${Math.round(c.rcHit/c.rc*100)} %</b> der echten Grundfläche ist auch bei dir bebaut. <b>${c.pc?Math.round(c.pcHit/c.pc*100):0} %</b> deiner Gebäudefläche liegt dort, wo echt gebaut wurde.`:'Bis zu diesem Jahr ist echt noch kein neues Gebäude sicher belegt.';
 if(view==='echt')dirty.blds=1}
// ---------- Bauen ----------
const money=n=>(n/1e6).toLocaleString('de-DE',{maximumFractionDigits:1})+' Mio. DM';
function pay(k){if(S.money-k< -20e6){toast('Nicht genug Geld. Kreditrahmen ausgeschöpft.');return false}S.money-=k;return true}
function clearCell(k){const b=S.bld[k];if(b)removeB(b)}
function removeB(id){const b=S.B.find(x=>x.id===id);if(!b)return;for(const k of cellsOf(b))S.bld[k]=0;S.B.splice(S.B.indexOf(b),1);if(sel===b)select(null);dirty.blds=dirty.cov=dirty.zones=1}
function lineCells(a,b){// gerade oder als L (zuerst längere Achse)
 const out=[];const[i0,j0]=a,[i1,j1]=b;const horizFirst=Math.abs(i1-i0)>=Math.abs(j1-j0);
 const si=Math.sign(i1-i0),sj=Math.sign(j1-j0);let i=i0,j=j0;out.push([i,j]);
 if(horizFirst){while(i!==i1){i+=si;out.push([i,j])}while(j!==j1){j+=sj;out.push([i,j])}}else{while(j!==j1){j+=sj;out.push([i,j])}while(i!==i1){i+=si;out.push([i,j])}}
 return out}
// Straßen sind Linienzüge in Feldeinheiten (Mittelpunkt eines Feldes = i+.5). Das Raster S.road wird daraus berechnet.
function densify(P,step){const o=[P[0]];for(let n=1;n<P.length;n++){const a=P[n-1],b=P[n],L=Math.hypot(b[0]-a[0],b[1]-a[1]),m=Math.max(1,Math.ceil(L/step));for(let t=1;t<=m;t++)o.push([a[0]+(b[0]-a[0])*t/m,a[1]+(b[1]-a[1])*t/m])}return o}
function segPoints(a,b,c){const m=q=>[q[0]+.5,q[1]+.5];return segPointsF(m(a),m(b),c&&m(c))}
function rasterSeg(P,f){// ruft f(i,j,winkel) für jedes Feld entlang des Linienzugs, 4-zusammenhängend
 let pi=null,pj=null;const D=densify(P,.2);if(P.length===1){f(Math.floor(P[0][0]),Math.floor(P[0][1]),0);return}
 for(let n=0;n<D.length;n++){const i=Math.floor(D[n][0]),j=Math.floor(D[n][1]);if(i===pi&&j===pj)continue;
  const a=D[Math.max(0,n-1)],b=D[Math.min(D.length-1,n+1)],ang=Math.atan2(b[1]-a[1],b[0]-a[0]);
  if(pi!==null&&i!==pi&&j!==pj)f(i,pj,ang);f(i,j,ang);pi=i;pj=j}}
function rebuildRoad(){S.road.fill(0);for(const sg of S.segs)rasterSeg(sg.p,(i,j,a)=>{if(!inG(i,j))return;const k=idx(i,j);if(S.road[k]<sg.v)S.road[k]=sg.v;cellTan[k]=a});jn=null;dirty.roads=dirty.conn=dirty.zones=1}
function splitSeg(P,bad){// teilt einen Linienzug dort, wo bad(i,j) gilt
 const out=[];let cur=[];for(const q of P){const i=Math.floor(q[0]),j=Math.floor(q[1]);if(bad(i,j)){if(cur.length>1)out.push(cur);cur=[]}else cur.push(q)}if(cur.length>1)out.push(cur);return out}
// ---------- Straßen planen: Einrasten, Vorschau, Bauen ----------
// Punkte in Feldeinheiten (Kommazahlen). Eingerastet wird an Enden und Linien bestehender Straßen, am Rand des Spielfelds
// und auf Winkel in 15°-Schritten oder quer/längs zur angeschlossenen Straße. Umschalt hält das Einrasten an.
const angD=(a,b)=>Math.abs(((a-b)%(2*Math.PI)+3*Math.PI)%(2*Math.PI)-Math.PI);
function nearSeg(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],L=dx*dx+dy*dy||1;const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/L));const q=[a[0]+dx*t,a[1]+dy*t];return{p:q,d:Math.hypot(q[0]-p[0],q[1]-p[1])}}
const clampF=p=>[Math.max(.5,Math.min(GW-.5,p[0])),Math.max(.5,Math.min(GH-.5,p[1]))];
function snapRoad(p,from,free,ang){p=clampF(p);if(free)return{p:[Math.floor(p[0])+.5,Math.floor(p[1])+.5],kind:''};
 let best=null,bd=1.6;
 for(const sg of S.segs){const P=sg.p;for(const e of[P[0],P[P.length-1]]){const d=Math.hypot(e[0]-p[0],e[1]-p[1]);if(d<bd&&(!from||Math.hypot(e[0]-from[0],e[1]-from[1])>.6)){bd=d;best={p:e.slice(),kind:'ende',ang:P.length>1?(e===P[0]?Math.atan2(P[1][1]-P[0][1],P[1][0]-P[0][0]):Math.atan2(P[P.length-1][1]-P[P.length-2][1],P[P.length-1][0]-P[P.length-2][0])):null}}}}
 if(!best){bd=1.15;for(const sg of S.segs){const P=sg.p;for(let n=1;n<P.length;n++){const q=nearSeg(p,P[n-1],P[n]);if(q.d<bd&&(!from||Math.hypot(q.p[0]-from[0],q.p[1]-from[1])>.6)){bd=q.d;best={p:q.p,kind:'straße',ang:Math.atan2(P[n][1]-P[n-1][1],P[n][0]-P[n-1][0])}}}}}
 if(best)return best;
 const q=[Math.floor(p[0])+.5,Math.floor(p[1])+.5];let kind='';
 if(p[0]<1.6){q[0]=.5;kind='rand'}else if(p[0]>GW-1.6){q[0]=GW-.5;kind='rand'}
 if(p[1]<1.6){q[1]=.5;kind='rand'}else if(p[1]>GH-1.6){q[1]=GH-.5;kind='rand'}
 if(kind||!from)return{p:q,kind};
 const dx=p[0]-from[0],dy=p[1]-from[1],L=Math.hypot(dx,dy);if(L<1.5)return{p:q,kind:''};const a=Math.atan2(dy,dx),C=[];for(let k=0;k<24;k++)C.push(k*Math.PI/12);if(ang!=null)for(let k=0;k<4;k++)C.push(ang+k*Math.PI/2);
 let ba=null,bdf=.07;for(const c of C){const d=angD(a,c);if(d<bdf){bdf=d;ba=c}}
 if(ba!=null){const e=clampF([from[0]+Math.cos(ba)*L,from[1]+Math.sin(ba)*L]);return{p:e,kind:'winkel'}}
 return{p,kind:''}}
function segPointsF(A,B,C){if(!C)return densify([A,B],.5);const L=Math.hypot(C[0]-A[0],C[1]-A[1])+Math.hypot(B[0]-C[0],B[1]-C[1]),m=Math.max(2,Math.ceil(L/.5)),o=[];
 for(let t=0;t<=m;t++){const u=t/m,v=1-u;o.push([v*v*A[0]+2*v*u*C[0]+u*u*B[0],v*v*A[1]+2*v*u*C[1]+u*u*B[1]])}return o}
const WHY={bestand:'Hier steht ein Haus von 1959. Erst abreißen (Werkzeug „Abreißen“).',grenze:'Jenseits der Grenze kann nicht gebaut werden.',dienst:'Eine Einrichtung steht im Weg.'};
function roadPlan(t,A,B,C,strict){const P=segPointsF(A,B,C),seen=new Set(),cells=[];let cost=0,bad=0,why='';
 rasterSeg(P,(i,j)=>{if(!inG(i,j))return;const k=idx(i,j);if(seen.has(k))return;seen.add(k);const ok=!roadBad(i,j);if(!ok){bad++;why=why||(blocked[k]===2?WHY.grenze:blocked[k]===1?WHY.bestand:WHY.dienst)}if(ok&&S.road[k]<t.v)cost+=ROAD[t.v].k*costF();cells.push([i,j,ok])});
 let len=0;for(let n=1;n<P.length;n++)len+=Math.hypot(P[n][0]-P[n-1][0],P[n][1]-P[n-1][1]);
 return{cells,cost,P,len:len*CS,bad,why,ok:strict?!bad&&cells.length>0:cells.some(x=>x[2]),segs:splitSeg(P,roadBad)}}
function buildRoad(t,p){if(!unlocked(t.id)){toast('Noch nicht freigeschaltet.');return false}if(p.len<CS*.9)return false;if(p.bad){toast(p.why);return false}undoPush();if(p.cost&&!pay(p.cost)){undoPop();return false}
 const rc=new Set();for(const[i,j,ok]of p.cells)if(ok){const k=idx(i,j);clearCell(k);S.zone[k]=0;rc.add(k)}clearTreesIn((i,j)=>rc.has(idx(i,j)));
 S.segs.push({v:t.v,p:p.P.map(q=>[Math.round(q[0]*100)/100,Math.round(q[1]*100)/100]),d:S.day});rebuildRoad();sound();undoPost();return true}
const endAng=P=>{const n=P.length-1;return Math.atan2(P[n][1]-P[n-1][1],P[n][0]-P[n-1][0])};
let prevMesh=null;
function drawRoadPrev(p,marks){if(prevMesh){grp.remove(prevMesh);prevMesh.geometry.dispose();prevMesh=null}if(!p&&!(marks&&marks.length)){map.triggerRepaint();return}
 const pos=[],col=[],ix=[];let vi=0;const put=(x,y,z,c)=>{pos.push(x,y,z);col.push(c.r,c.g,c.b);return vi++};
 const OK=new T3.Color(0x5ad17a),BAD=new T3.Color(0xe0453a),W=new T3.Color(0xffffff);
 if(p&&p.P.length>1){const P=p.P,w=RW[tool.v]/2;for(let n=0;n<P.length;n++){const a=P[Math.max(0,n-1)],b=P[Math.min(P.length-1,n+1)];let tx=b[0]-a[0],ty=b[1]-a[1];const l=Math.hypot(tx,ty)||1;tx/=l;ty/=l;
   const i=Math.floor(P[n][0]),j=Math.floor(P[n][1]),c=!inG(i,j)||roadBad(i,j)?BAD:OK,x=P[n][0]*CS,y=P[n][1]*CS,L=put(x-ty*w,y+tx*w,.9,c);put(x+ty*w,y-tx*w,.9,c);if(n)ix.push(L-2,L-1,L,L-1,L+1,L)}}
 for(const m of marks||[]){if(!m||!m.p)continue;const x=m.p[0]*CS,y=m.p[1]*CS,c=m.kind&&m.kind!=='winkel'?W:OK,r=m.kind&&m.kind!=='winkel'?7:5,c0=vi;
  for(let n=0;n<=24;n++){const a=n/24*Math.PI*2;put(x+Math.cos(a)*r,y+Math.sin(a)*r,1,c);put(x+Math.cos(a)*(r-1.8),y+Math.sin(a)*(r-1.8),1,c);if(n){const q=c0+n*2;ix.push(q-2,q-1,q,q-1,q+1,q)}}}
 const g=new T3.BufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute(pos,3));g.setAttribute('color',new T3.Float32BufferAttribute(col,3));g.setIndex(ix);
 prevMesh=new T3.Mesh(g,new T3.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.8,depthTest:false,side:T3.DoubleSide}));prevMesh.renderOrder=7;prevMesh.frustumCulled=false;grp.add(prevMesh);map.triggerRepaint()}
function rectCells(a,b){const out=[];for(let j=Math.min(a[1],b[1]);j<=Math.max(a[1],b[1]);j++)for(let i=Math.min(a[0],b[0]);i<=Math.max(a[0],b[0]);i++)out.push([i,j]);return out}
function roadBad(i,j){if(!inG(i,j))return true;const k=idx(i,j);return!!(blocked[k]||(S.bld[k]&&isServ(S.bld[k])))}
function planFor(t,a,b,c){// liefert {cells:[[i,j,ok]], cost, ok}
 if(!t)return null;let cells=[],cost=0;
 if(t.k==='road'){const P=segPoints(a,b,c),seen=new Set();rasterSeg(P,(i,j)=>{const k=idx(i,j);if(seen.has(k)||!inG(i,j))return;seen.add(k);const ok=!roadBad(i,j);if(ok&&S.road[k]<t.v)cost+=ROAD[t.v].k*costF();cells.push([i,j,ok])});
  return{cells,cost,ok:cells.some(x=>x[2]),segs:splitSeg(P,roadBad)}}
 if(t.k==='metro'){for(const[i,j]of lineCells(a,b)){if(!inG(i,j))continue;const k=idx(i,j);const ok=!S.metro[k]&&blocked[k]!==2;if(ok)cost+=METRO_K*costF();cells.push([i,j,ok])}}
 else if(t.k==='zone'){for(const[i,j]of rectCells(a,b)){if(!inG(i,j))continue;const k=idx(i,j);const ok=t.v?(!blocked[k]&&!S.road[k]&&!(S.bld[k]&&isServ(S.bld[k]))&&nearRoad(i,j,4)):!!S.zone[k];cells.push([i,j,ok])}}
 else if(t.k==='bull'){const tc=new Set(S.trees.map(t=>idx(Math.floor(t[0]),Math.floor(t[1])))),bo=new Set();if(t59Cell)for(const[i,j]of rectCells(a,b))if(inG(i,j)&&t59Cell[idx(i,j)]&&!cutS().has(idx(i,j)))tc.add(idx(i,j));for(const[i,j]of rectCells(a,b)){if(!inG(i,j))continue;const k=idx(i,j),o=blocked[k]===1&&bestAt(k);if(o)bo.add(o);cells.push([i,j,!!(S.road[k]||S.bld[k]||S.metro[k]||tc.has(k)||o)])}
  for(const o of bo)cost+=o.cost*costF();const r={cells,cost,ok:cells.some(c=>c[2]),best:[...bo]};return r}
 else if(t.k==='tree'){for(const[i,j]of rectCells(a,b)){if(!inG(i,j))continue;const k=idx(i,j);const ok=!blocked[k]&&!S.road[k]&&!S.bld[k]&&!S.zone[k];if(ok)cost+=TREE_K*1.6*costF();cells.push([i,j,ok])}}
 else if(t.k==='serv'){const s=SERV[t.v],o=fitServ(s,b);cells=o.cells;cost=s.k*costF()}
 else if(t.k==='pruef'||t.k==='dist'){for(const[i,j]of rectCells(a,b)){if(!inG(i,j))continue;cells.push([i,j,blocked[idx(i,j)]!==2])}}
 else if(t.k==='up'){const RS=new Set();for(const[i,j]of rectCells(a,b))if(inG(i,j))RS.add(idx(i,j));const from=t.v===-1?2:1,to=3-from,sg=[];
  S.segs.forEach((g,n)=>{if(g.v!==from||g.p.length<2)return;const cs=new Set();let hit=false,tr=false;rasterSeg(g.p,(i,j)=>{if(!inG(i,j))return;const k=idx(i,j);cs.add(k);if(RS.has(k))hit=true;if(S.tram[k])tr=true});if(!hit)return;
   if(to===1&&tr){for(const k of cs)cells.push([k%GW,(k/GW)|0,false]);return}sg.push(n);for(const k of cs)cells.push([k%GW,(k/GW)|0,true]);if(to===2)cost+=cs.size*(ROAD[2].k-ROAD[1].k)*costF()});
  return{cells,cost,ok:sg.length>0,segs:sg,to}}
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
function apply(t,a,b,c){if(!t||!unlocked(t.id)){toast('Noch nicht freigeschaltet.');return}if(t.k==='sig'){sigClick(a);return}// Ampel wie per Klick; sonst Kosten ohne Ampel
 const p=planFor(t,a,b,c);if(!p||!p.ok){if(t.k==='up')toast('Kein passender Straßenabschnitt'+(t.v===-1?' (Straßen mit Straßenbahngleis bleiben Hauptstraßen).':'.'));else if(t.k==='serv')toast(SERV[t.v].metro?'U-Bahnhof braucht einen U-Bahn-Tunnel darunter und eine Straße daneben.':'Braucht freie Fläche und eine Straße am Rand.');return}
 const NS=t.k==='pruef';if(!NS)undoPush();if(p.cost&&!pay(p.cost)){if(!NS)undoPop();return}
 if(t.k==='pruef'){analyse(a,b);return}
 if(t.k==='up'){for(const n of p.segs)S.segs[n].v=p.to;rebuildRoad();dirty.cov=1;toast(p.segs.length+(p.segs.length>1?' Abschnitte ':' Abschnitt ')+(p.to===2?'zur Hauptstraße aufgewertet.':'zur Straße abgestuft.'));undoPost();sound();return}
 if(t.k==='dist'){let id=distSel;if(!(id>0)&&id!==-1){id=distSel=distNew();if(!id){undoPop();return}toolOpts()}const v=id===-1?0:id;for(const[i,j,ok]of p.cells)if(ok)S.dist[idx(i,j)]=v;distChanged();dirty.cov=1;undoPost();if(PL.on)distUI();return}
 if(t.k==='road'){const rc=new Set();for(const[i,j,ok]of p.cells)if(ok){const k=idx(i,j);clearCell(k);S.zone[k]=0;rc.add(k)}clearTreesIn((i,j)=>rc.has(idx(i,j)));for(const P of p.segs)S.segs.push({v:t.v,p:P,d:S.day});rebuildRoad()}
 else if(t.k==='metro'){for(const[i,j,ok]of p.cells)if(ok)S.metro[idx(i,j)]=1;dirty.roads=dirty.conn=1}
 else if(t.k==='tree'){let n=0;for(const[i,j,ok]of p.cells)if(ok)for(let q=0;q<2;q++)if(Math.random()<.8){S.trees.push([i+.2+Math.random()*.6,j+.2+Math.random()*.6,S.day]);n++}dirty.blds=dirty.cov=1;if(n)toast(n+' Bäume gepflanzt.')}
 else if(t.k==='zone'){for(const[i,j,ok]of p.cells)if(ok){const k=idx(i,j);if(S.zone[k]!==t.v){if(S.bld[k]&&!isServ(S.bld[k]))clearCell(k);S.zone[k]=t.v}}dirty.zones=1}
 else if(t.k==='bull'){let refund=0;const rm=new Set();for(const[i,j,ok]of p.cells)if(ok){const k=idx(i,j);if(S.bld[k])clearCell(k);if(S.road[k]){refund+=ROAD[S.road[k]].k*.25;rm.add(k);S.tram[k]=0}if(t.metro&&S.metro[k]){S.metro[k]=0}}
  if(rm.size){const bad=(i,j)=>inG(i,j)&&rm.has(idx(i,j));S.segs=S.segs.flatMap(sg=>sg.p.length===1?(bad(Math.floor(sg.p[0][0]),Math.floor(sg.p[0][1]))?[]:[sg]):splitSeg(sg.p,bad).map(P=>({v:sg.v,p:P,d:sg.d})));rebuildRoad()}
  {const bc=new Set(p.cells.map(([i,j])=>idx(i,j)));clearTreesIn((i,j)=>bc.has(idx(i,j)));if(t59Cell)for(const k of bc)if(t59Cell[k]&&!cutS().has(k)){cutS().add(k);S.cut.push(k)}}S.money+=refund;
  if(p.best&&p.best.length){for(const o of p.best)if(!S.gone.includes(o.id))S.gone.push(o.id);refreshBest();note(p.best.length===1?`Haus von 1959 abgerissen (${dm(p.cost)}).`:`${p.best.length} Häuser von 1959 abgerissen (${dm(p.cost)}).`)}dirty.roads=dirty.conn=dirty.zones=dirty.blds=1;dirty.cov=1}
 else if(t.k==='serv'){const s=SERV[t.v],o=fitServ(s,b);for(const[i,j]of o.cells){const k=idx(i,j);clearCell(k);S.zone[k]=0}{const sc=new Set(o.cells.map(([i,j])=>idx(i,j)));clearTreesIn((i,j)=>sc.has(idx(i,j)))}
  addB({s:t.v,i:o.i0,j:o.j0,w:o.w,h:o.d,ax:o.w>=o.d?0:1,bt:30});note(`${s.n} wird gebaut (${money(p.cost)}).`)}
 sound();undoPost()}
function addB(b){b.id=S.nextId++;if(b.d0==null)b.d0=S.day;b.age=0;b.bt=b.bt||0;b.occ=b.occ||0;b.lvl=b.lvl||0;b.happy=50;b.bad=0;S.B.push(b);for(const k of cellsOf(b))S.bld[k]=b.id;dirty.blds=dirty.cov=dirty.zones=1;return b}
// ---------- Wachstum ----------
let cand=[];
function rebuildCand(){cand=[];for(let k=0;k<N;k++)if(S.zone[k]&&!S.bld[k]&&!blocked[k])cand.push(k)}
function roadSide(i,j){// Richtung zur angrenzenden, angebundenen Straße
 for(const[di,dj,ax]of[[0,-1,0],[0,1,0],[-1,0,1],[1,0,1]]){const ii=i+di,jj=j+dj;if(inG(ii,jj)&&S.road[idx(ii,jj)]&&conn[idx(ii,jj)])return{di,dj,ax}}return null}
function tryGrow(D){if(!cand.length)return;const nt=Math.round(14*growthF());for(let n=0;n<nt;n++){const k=cand[(Math.random()*cand.length)|0];if(S.bld[k]||!S.zone[k])continue;if(DM.gruen[k]&&Math.random()<.35)continue;const z=S.zone[k];if(D[z]<=0||Math.random()>D[z]+.05)continue;
  const i=k%GW,j=(k/GW)|0,rs=roadSide(i,j);if(!rs)continue;const f=FORM[z][0];
  // Grundstück entlang der Straße (lw) und von ihr weg (ld)
  let i0,j0,w,h;if(rs.ax===0){w=f.lw;h=f.ld;i0=i;j0=rs.dj<0?j:j-h+1}else{w=f.ld;h=f.lw;j0=j;i0=rs.di<0?i:i-w+1}
  let ok=true;for(let jj=j0;jj<j0+h&&ok;jj++)for(let ii=i0;ii<i0+w;ii++){const kk=inG(ii,jj)?idx(ii,jj):-1;if(kk<0||S.zone[kk]!==z||S.bld[kk]||blocked[kk]||S.road[kk]){ok=false;break}}
  if(!ok)continue;addB({z,i:i0,j:j0,w,h,ax:rs.ax,side:rs,ang:lotAngle(i+rs.di,j+rs.dj,rs.ax),bt:z===2?45:20});if(!S.flags['z'+z]){S.flags['z'+z]=1;note(z<=2?'Die ersten Bewohner ziehen ein.':z===3?'Der erste Laden öffnet.':'Das erste Bürohaus ist bezogen.')}}}
function lotAngle(i,j,ax){// Drehung des Gebäudes nach der Richtung der angrenzenden Straße, kleine Winkel werden gerade gezogen
 let a=cellTan[idx(i,j)]-(ax===1?Math.PI/2:0);while(a>Math.PI/2)a-=Math.PI;while(a<-Math.PI/2)a+=Math.PI;return Math.abs(a)<.21?0:a}
function growthF(){return S.ev&&S.ev.id==='winter'?.4:1}
// Kapazität eines Gebäudes
// ---------- Netze und Reichweiten ----------
function connectivity(){conn.fill(0);const q=[];
 for(let i=0;i<GW;i++)for(const j of[0,GH-1])if(S.road[idx(i,j)]&&!conn[idx(i,j)]){conn[idx(i,j)]=1;q.push(idx(i,j))}
 for(let j=0;j<GH;j++)for(const i of[0,GW-1])if(S.road[idx(i,j)]&&!conn[idx(i,j)]){conn[idx(i,j)]=1;q.push(idx(i,j))}
 bfs(q,conn,S.road);mconn.fill(0);const m=[];for(let i=0;i<GW;i++)if(S.metro[idx(i,GH-1)]){mconn[idx(i,GH-1)]=1;m.push(idx(i,GH-1))}// U-Bahn-Anschluss nur am Nordrand (Richtung Innenstadt)
 bfs(m,mconn,S.metro);relines()}
function bfs(q,mark,grid){while(q.length){const k=q.pop(),i=k%GW,j=(k/GW)|0;for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const ii=i+a,jj=j+b;if(!inG(ii,jj))continue;const kk=idx(ii,jj);if(grid[kk]&&!mark[kk]){mark[kk]=1;q.push(kk)}}}}
// ---------- Zufriedenheit ----------
// ---------- Monat ----------
function month(){// Monatsschritt im Hauptthread (Rückfall ohne Worker, Tests mit GS.ff)
 const r=SIM.simMonth();finishMonth(r)}
// ---------- Worker: Reichweiten und Monatsschritt im Hintergrund ----------
// Der Hauptthread schickt einen Schnappschuss, rechnet Tage, Autos und Bild weiter und übernimmt das Ergebnis, sobald es da ist.
// Gebäude, die inzwischen abgerissen wurden, fallen weg; neue behalten ihren Stand bis zum nächsten Monat.
let worker=null,wJob=null,wOwed=0,wCovOwed=0,wEpoch=0,wSync=0,wStat={n:0,ms:0,max:0};
function initWorker(){if(typeof Worker==='undefined'||location.protocol==='file:')return;try{worker=new Worker('spiel-worker.js');worker.onmessage=onWorker;
 worker.onerror=e=>{console.warn('Rechen-Worker nicht verfügbar, rechne im Hauptthread.',e.message||'');worker=null;const j=wJob;wJob=null;if(j&&j.type==='month'&&j.epoch===wEpoch)month();dirty.cov=1}}catch(e){worker=null}}
function snapshot(type){return{type,S:{B:S.B.map(b=>({id:b.id,z:b.z,s:b.s,i:b.i,j:b.j,w:b.w,h:b.h,lvl:b.lvl,occ:b.occ,age:b.age,bt:b.bt,hh:b.hh,happy:b.happy,bad:b.bad})),road:S.road,trees:S.trees,stops:S.stops,tax:S.tax,ev:S.ev,out:S.out,moved:0,dist:S.dist,D:S.D,bud:S.bud},stat,traffic,conn,mconn}}
function requestMonth(){if(!worker||wSync){month();return}if(wJob){wOwed++;return}wJob={type:'month',epoch:wEpoch,t:performance.now()};worker.postMessage(snapshot('month'))}
function requestCov(){if(!worker||wSync){coverage();dirty.zones=1;return}if(wJob){wCovOwed=1;return}wJob={type:'cov',epoch:wEpoch,t:performance.now()};worker.postMessage(snapshot('cov'))}
function onWorker(e){const m=e.data,j=wJob;wJob=null;if(!j)return;const ms=performance.now()-j.t;wStat.n++;wStat.ms+=m.ms;wStat.max=Math.max(wStat.max,ms);
 if(j.epoch===wEpoch){for(const k in m.cov)cov[k].set(m.cov[k]);noise.set(m.noise);dirty.zones=1;if(view==='echt'||sel)dirty.blds=1;
  if(m.month){const by=new Map(S.B.map(b=>[b.id,b]));for(const u of m.month.B){const b=by.get(u.id);if(!b)continue;if(b.lvl!==u.lvl)dirty.blds=1;Object.assign(b,u)}
   S.out=m.month.out;S.moved=m.month.moved;finishMonth(m.month)}}
 if(wOwed>0){wOwed--;requestMonth()}else if(wCovOwed){wCovOwed=0;requestCov()}}
function newEpoch(){wEpoch++;wOwed=0;wCovOwed=0}
function finishMonth(r){const st=r.stat;stat=st;heights();const {pop,jobsShop,jobsOffice,K,kitaPl,seats}=st;
 for(const e of r.ev){if(e[0]==='punkt'&&!S.flags.punkt){S.flags.punkt=1;note('Das erste Punkthochhaus steht.')}else if(e[0]==='leer')note(e[1]+' verlassen: zu unzufrieden.')}
 const rid=riders();relines();stat.riders=rid;
 // Haushalt
 const tf=S.tax/10,inc={Einkommensteuer:pop*TAXBASE.res*tf,Gewerbesteuer:(jobsShop*TAXBASE.shop+jobsOffice*TAXBASE.office)*tf};
 const roads=S.road.reduce((a,v)=>a+(v?ROAD[v].u:0),0),metro=S.metro.reduce((a,v)=>a+v,0)*METRO_U;
 const serv=S.B.reduce((a,b)=>a+(b.s?SERV[b.s].u*budF(b.s):0),0);const debt=S.money<0?-S.money*.006:0;
 const out={Straßen:roads,'U-Bahn':metro,Dienste:serv,Zinsen:debt};{const gw=S.B.filter(b=>!b.s&&b.z>=3&&polB(b,'gew')).length;if(gw)out.Bezirke=gw*2000}if(S.lines.length||S.tram.some(v=>v)){inc.Fahrgeld=rid*FARE;out['Bus und Tram']=lineCost()*budF('bus')}
 const ti=Object.values(inc).reduce((a,v)=>a+v,0),to=Object.values(out).reduce((a,v)=>a+v,0);S.money+=ti-to;stat.inc=inc;stat.out=out;stat.bal=ti-to;
 S.hist.push([S.day,pop,Math.round(S.money),Math.round(K.kita),Math.round(K.schule)]);if(S.hist.length>480)S.hist.shift();
 for(const[p,t]of[[1000,'1.000 Einwohner.'],[5000,'5.000 Einwohner – die Siedlung wächst.'],[20000,'20.000 Einwohner.'],[50000,'50.000 Einwohner.']])if(pop>=p&&!S.flags['p'+p]){S.flags['p'+p]=1;note(t)}
 if(S.money<0&&!S.flags.debt){S.flags.debt=1;note('Die Kasse ist im Minus. Zinsen fallen an.')}
 if(stat.kids>seats*1.05&&pop>3000&&!S.flags.school){S.flags.school=1;note('Es fehlen Schulplätze.')}
 if(K.kita>kitaPl*1.1&&K.kita>150&&!S.flags.kita){S.flags.kita=1;note('Viele junge Familien: es fehlen Kita-Plätze.')}
 if(S.out>=1&&!S.flags.auszug){S.flags.auszug=1;note('Die ersten Kinder ziehen von zu Hause aus und suchen eine eigene Wohnung.')}
 S.flags.peakS=Math.max(S.flags.peakS||0,K.schule);if(S.flags.peakS>500&&K.schule<S.flags.peakS*.8&&!S.flags.sinkt){S.flags.sinkt=1;note('Die Schülerzahl sinkt: die Kinder der ersten Familien werden groß.')}
 for(let k=0;k<N;k++)traffic[k]*=.55;
 milestones();events();goals();
 dirty.blds=1;achCheck();jamUI();if(PL.on)planerUI();idle(()=>save());ui()}
const idle=f=>typeof requestIdleCallback==='function'?requestIdleCallback(f,{timeout:1500}):setTimeout(f,50);
// ---------- Verkehr ----------
const MAXC=500,cars=[];
function spawnTrips(){const pop=stat.pop||0;if(pop<50||cars.length>(pop-(stat.riders||0))/6)return;// etwa ein Auto auf sechs Bewohner unterwegs (Spielwert)
const n=Math.min(4,1+pop/6000);
 for(let t=0;t<n&&cars.length<MAXC;t++){const homes=S.B.filter(b=>!b.s&&b.z<=2&&b.occ>0);if(!homes.length)return;const h=homes[(Math.random()*homes.length)|0];if(h._oev&&Math.random()<h._oev)continue;// fährt Bus oder Bahn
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
  o.t+=dt*o.v*slow*1.6*carGate(o,k);while(o.t>=1){o.t-=1;o.k++;if(o.k<o.p.length){const kk=o.p[o.k];if(!S.road[kk]){o.k=1e9;break}traffic[kk]+=1}}if(o.k>=o.p.length-1)cars.splice(c,1)}}
// ---------- Bus und Straßenbahn (Spielregeln, Zahlen ausgedacht) ----------
// Eine Linie: Haltestellen nacheinander (Feldindex auf einer Straße). Weg, Fahrzeuge, Anschluss und Stärke werden daraus berechnet.
// Straßenbahn nur auf Hauptstraßen mit Gleis (S.tram); das Gleis bleibt liegen, wenn die Linie eingestellt wird.
const LINE={bus:{n:'Bus',k:20e3,r:300,veh:9e3,cap:250,v:18,mult:1,vc:1.1,sz:[11,2.5,3.1]},tram:{n:'Straßenbahn',k:50e3,r:400,veh:14e3,cap:650,v:20,mult:1.15,vc:1.2,sz:[26,2.4,3.4],track:150e3,tu:250}};
const TAKT={1:20,2:10,3:5},TAKTS={1:.55,2:.8,3:1},FARE=22,LCOL=[0xb3261e,0x138a7e,0x6a4ccc,0x3f8f3a,0x8d5a2b,0x23468c],D4=[[1,0],[-1,0],[0,1],[0,-1]];
let selL=null,lclock=0;
const lname=L=>(L.t==='tram'?'Straßenbahn ':'Bus ')+L.no;
const hex=c=>'#'+c.toString(16).padStart(6,'0');
const dm=n=>Math.abs(n)<1e6?fmtN(n)+' DM':money(n);
const fmtKm=v=>v.toLocaleString('de-DE',{maximumFractionDigits:1})+' km';
function legPath(s,t,allow){if(s===t)return[s];stamp++;const q=[s];seen[s]=stamp;prev[s]=-1;let h=0;
 while(h<q.length){const k=q[h++];if(k===t)break;const i=k%GW,j=(k/GW)|0;for(const[a,b]of D4){const ii=i+a,jj=j+b;if(!inG(ii,jj))continue;const kk=idx(ii,jj);if(seen[kk]!==stamp&&allow(kk)){seen[kk]=stamp;prev[kk]=k;q.push(kk)}}}
 if(seen[t]!==stamp)return null;const p=[];for(let k=t;k>=0;k=prev[k])p.push(k);return p.reverse()}
const allowPlan=t=>t==='tram'?k=>S.road[k]===2:k=>S.road[k]>0;
const allowRun=t=>t==='tram'?k=>S.road[k]===2&&S.tram[k]===1:k=>S.road[k]>0;
function linePath(L){const allow=allowRun(L.t);if(!allow(L.stops[0]))return null;const P=[L.stops[0]];
 for(let n=1;n<L.stops.length;n++){const q=legPath(L.stops[n-1],L.stops[n],allow);if(!q)return null;for(const k of q.slice(1))P.push(k)}return P}
function relines(){// Wege, Anschluss, Fahrzeuge und Haltestellen-Reichweite neu
 S.lines=S.lines||[];const st=[];const live=S.B.filter(b=>b.s==='bahnhof'&&b.bt<=0&&stationLive(b));
 for(const L of S.lines){const P=linePath(L),was=L.ok;L.path=P||[];L.ok=!!P&&P.length>1;
  if(was===true&&!L.ok)note(`${lname(L)} ist unterbrochen: eine Straße${L.t==='tram'?' oder ein Gleis':''} fehlt.`);
  if(!L.ok){L.veh=0;L.riders=0;continue}
  L.edge=P.some(k=>{const i=k%GW,j=(k/GW)|0;return i===0||j===0||i===GW-1||j===GH-1});
  L.ub=live.some(b=>L.stops.some(k=>{const i=k%GW,j=(k/GW)|0;return i>=b.i-3&&i<b.i+b.w+3&&j>=b.j-3&&j<b.j+b.h+3}));
  const D=LINE[L.t];L.km=P.length*CS/1000;L.veh=Math.max(1,Math.ceil((L.km*2/D.v*60+L.stops.length)/TAKT[L.takt]));
  L.s=Math.min(1,TAKTS[L.takt]*(L.edge||L.ub?1:.5)*D.mult*(L.full?.75:1));
  for(const k of L.stops)st.push([k%GW+.5,((k/GW)|0)+.5,D.r/CS,+L.s.toFixed(3),L.id])}
 S.stops=st;const key=JSON.stringify(st);if(key!==relines.k){relines.k=key;dirty.cov=1}drawVeh()}
function riders(){// Fahrgäste je Linie: Bewohner und Beschäftigte in Reichweite der besten Haltestelle, begrenzt durch die Plätze
 const act=new Map(S.lines.filter(L=>L.ok).map(L=>[L.id,L]));for(const L of act.values())L.r0=0;
 for(const b of S.B){b._oev=0;if(b.s||!b.occ||!act.size)continue;const ci=b.i+b.w/2,cj=b.j+b.h/2;let best=0,bl=0;
  for(const q of S.stops){const d=Math.hypot(q[0]-ci,q[1]-cj);if(d>=q[2])continue;const v=q[3]*(1-(d/q[2])**2*.6);if(v>best){best=v;bl=q[4]}}
  if(!bl)continue;const sh=(b.z<=2?.3:.15)*best*(1-.6*cov.bahnhof[idx(b.i,b.j)]/255);b._oev=sh;b._ol=bl;act.get(bl).r0+=b.occ*sh}
 let tot=0;for(const L of act.values()){const cap=L.veh*LINE[L.t].cap;L.full=L.r0>cap;L.riders=Math.round(Math.min(L.r0,cap));L.load=cap?L.r0/cap:0;tot+=L.riders;
  if(L.full&&!L.fullN){L.fullN=1;note(`${lname(L)} ist überfüllt. Ein dichterer Takt hilft.`)}}
 for(const b of S.B)if(b._oev){const L=act.get(b._ol);if(L&&L.full&&L.r0)b._oev*=L.riders/L.r0}
 return tot}
function lineCost(){let v=0,tr=0;for(const L of S.lines||[])if(L.ok)v+=L.veh*LINE[L.t].veh;for(let k=0;k<N;k++)if(S.tram[k])tr++;return v+tr*LINE.tram.tu}
function snapStop(c,t){const ok=allowPlan(t);let best=-1,bd=9;for(let dj=-2;dj<=2;dj++)for(let di=-2;di<=2;di++){const i=c[0]+di,j=c[1]+dj;if(!inG(i,j))continue;const k=idx(i,j);if(ok(k)){const d=di*di+dj*dj;if(d<bd){bd=d;best=k}}}return best}
function planLine(c){const t=tool.v,st=tool.stops||[],allow=allowPlan(t),path=[],cells=[];let ok=true;
 const add=q=>{for(const k of q)if(path[path.length-1]!==k)path.push(k)};
 if(st.length)add([st[0]]);for(let n=1;n<st.length;n++){const q=legPath(st[n-1],st[n],allow);if(q)add(q)}
 const last=st[st.length-1];let hk=-1;if(c){hk=snapStop(c,t);if(hk>=0&&st.length&&hk!==last){const q=legPath(last,hk,allow);if(q)add(q);else ok=false}}
 const ss=new Set(st);if(hk>=0)ss.add(hk);let cost=(st.length+(hk>=0&&hk!==last?1:0))*LINE[t].k;
 if(t==='tram'){const nw=new Set();for(const k of path)if(!S.tram[k])nw.add(k);cost+=nw.size*LINE.tram.track}
 for(const k of new Set(path))cells.push([k%GW,(k/GW)|0,true,ss.has(k)]);if(hk>=0&&!path.includes(hk))cells.push([hk%GW,(hk/GW)|0,ok,true]);if(c&&hk<0)cells.push([c[0],c[1],false]);
 return{cells,cost:cost*costF(),ok:hk>=0&&ok,path}}
function lineClick(c){const t=tool.v,k=snapStop(c,t);tool.stops=tool.stops||[];const st=tool.stops;
 if(k<0){toast(t==='tram'?'Die Straßenbahn fährt nur auf Hauptstraßen.':'Haltestellen gehören an eine Straße.');return}
 if(st.length&&k===st[st.length-1]){finishLine();return}
 if(st.length&&!legPath(st[st.length-1],k,allowPlan(t))){toast('Dorthin führt keine '+(t==='tram'?'Hauptstraße':'Straße')+'.');return}
 if(st.length>=40){toast('Höchstens 40 Haltestellen je Linie.');return}
 st.push(k);$('toolInfo').textContent=`${st.length} Haltestelle${st.length>1?'n':''} gesetzt. Weiter klicken; zum Abschließen die letzte noch einmal klicken oder Enter. Esc verwirft.`}
function finishLine(){const st=tool&&tool.stops;if(!st||st.length<2){toast('Eine Linie braucht mindestens zwei Haltestellen.');return}
 const t=tool.v,p=planLine(null);undoPush();if(!pay(p.cost)){undoPop();return}if(t==='tram')for(const k of p.path)S.tram[k]=1;
 const no=1+S.lines.filter(L=>L.t===t).reduce((m,L)=>Math.max(m,L.no),0),used=new Set(S.lines.map(L=>L.col));let col=0;while(used.has(col)&&col<LCOL.length-1)col++;if(used.has(col))col=S.lines.length%LCOL.length;
 const L={id:S.nextLine++,t,no,takt:2,col,stops:st.slice()};S.lines.push(L);tool.stops=[];relines();
 note(`${lname(L)} fährt: ${L.stops.length} Haltestellen, ${fmtKm(L.km||0)} (${money(p.cost)}).${L.edge||L.ub?'':' Noch ohne Anschluss an Rand oder U-Bahn: halber Nutzen.'}`);
 dirty.roads=dirty.blds=1;$('toolInfo').textContent=tool.hint;drawPrev(null);selectLine(L);undoPost()}
function lineAt(c){if(!S.lines)return null;for(const L of S.lines)for(const k of L.stops){if(Math.abs(k%GW-c[0])<=1&&Math.abs(((k/GW)|0)-c[1])<=1)return L}
 if(view==='bus'){const k=idx(c[0],c[1]);for(const L of S.lines)if(L.path&&L.path.includes(k))return L}return null}
function selectLine(L){select(null);selL=L;const e=$('sel');e.hidden=false;dirty.roads=1;const D=LINE[L.t],cap=L.veh*D.cap;
 e.innerHTML=`<button class="x" type="button" aria-label="Schließen">×</button><h3><i class="sw" style="background:${hex(LCOL[L.col])}"></i>${lname(L)}</h3>
 <p class="mute">${L.stops.length} Haltestellen · ${fmtKm(L.km||0)} · ${L.ok?`${L.veh} ${L.t==='tram'?(L.veh>1?'Züge':'Zug'):(L.veh>1?'Busse':'Bus')}`:'<b class="neg">unterbrochen</b>'}</p>
 <p class="mute" style="margin:8px 0 4px">Takt</p><div class="seg" data-takt>${[1,2,3].map(v=>`<button type="button" data-t="${v}" aria-pressed="${L.takt===v}">alle ${TAKT[v]} Min.</button>`).join('')}</div>
 <ul class="fac" style="margin-top:8px"><li><span>Fahrgäste</span><b${L.full?' class="neg"':''}>${fmtN(L.riders||0)}${L.full?' · voll':''}</b></li><li><span>Platz für</span><b>${fmtN(cap)}</b></li>
 <li><span>Fahrgeld im Monat</span><b class="pos">+${dm((L.riders||0)*FARE)}</b></li><li><span>Betrieb im Monat</span><b>−${dm(L.ok?L.veh*D.veh:0)}</b></li></ul>
 <p class="mute">${!L.ok?'Eine Straße'+(L.t==='tram'?' oder ein Gleis':'')+' auf dem Weg fehlt. Stelle die Linie ein und lege sie neu an.':L.edge?'Fährt bis an den Rand: Anschluss an das übrige Berliner Netz.':L.ub?'Hält an einem U-Bahnhof: Umsteigen möglich.':'<b>Ohne Anschluss:</b> fährt nur innerhalb der Siedlung und bringt halben Nutzen. Führe sie bis an den Rand oder zu einem U-Bahnhof.'}${L.full?' Überfüllt: Ein dichterer Takt bringt mehr Fahrzeuge.':''}</p>
 <button class="btn" type="button" data-del>Linie einstellen</button>`;
 e.querySelector('.x').onclick=()=>select(null);
 e.querySelector('[data-takt]').onclick=ev=>{const b=ev.target.closest('[data-t]');if(!b)return;L.takt=+b.dataset.t;L.fullN=0;relines();selectLine(L);map.triggerRepaint()};
 e.querySelector('[data-del]').onclick=()=>{S.lines.splice(S.lines.indexOf(L),1);relines();note(`${lname(L)} eingestellt.`);select(null);dirty.roads=dirty.blds=1};map.triggerRepaint()}
function posOn(P,s){// Lage auf einem Feldweg, quadratisch geglättet wie bei den Autos
 const L=P.length-1,j=Math.max(0,Math.min(L,Math.floor(s))),u=Math.max(0,Math.min(1,s-j));
 const c0=cxy(P[Math.max(0,j-1)]),c1=cxy(P[j]),c2=cxy(P[Math.min(L,j+1)]),A=[(c0[0]+c1[0])/2,(c0[1]+c1[1])/2],E=[(c1[0]+c2[0])/2,(c1[1]+c2[1])/2],v=1-u;
 const x=v*v*A[0]+2*v*u*c1[0]+u*u*E[0],y=v*v*A[1]+2*v*u*c1[1]+u*u*E[1],dx=2*v*(c1[0]-A[0])+2*u*(E[0]-c1[0]),dy=2*v*(c1[1]-A[1])+2*u*(E[1]-c1[1]);return[x,y,Math.atan2(dy,dx)]}
function drawVeh(){if(!mVeh)return;let n=0;for(const L of S.lines||[]){if(!L.ok||L.path.length<3)continue;const P=L.path,D=LINE[L.t],len=P.length-1,per=2*len/D.vc,nv=Math.min(L.veh,8,Math.max(1,Math.ceil(len/12)));
  for(let q=0;q<nv&&n<300;q++){const ph=((lclock/per+q/nv+L.id*.137)%1)*2,fw=ph<1,s=(fw?ph:2-ph)*len;let[x,y,a]=posOn(P,s);if(!fw)a+=Math.PI;
   M4.compose(V.set(x+Math.sin(a)*2.3,y-Math.cos(a)*2.3,0),Q.setFromAxisAngle(Z,a),SC.set(D.sz[0],D.sz[1],D.sz[2]));mVeh.setMatrixAt(n,M4);Cc.setHex(LCOL[L.col]);mVeh.setColorAt(n,Cc);n++}}
 mVeh.count=n;mVeh.instanceMatrix.needsUpdate=true;if(mVeh.instanceColor)mVeh.instanceColor.needsUpdate=true}
// ---------- Darstellung (three.js in MapLibre) ----------
let mHead=null,mVeh,mRoof,mCrown,mTrunk,scene,cam,R3,grp,mRoad,mBld,mCar,mMetro,mPrev,zTex,zData,zPlane,dl,shPlane,MT;
const box=new T3.BoxGeometry(1,1,1);box.translate(0,0,.5);
function facadeMat(){// Fensterraster im Shader: Maße kommen aus der Skalierung jeder Instanz, nicht aus Texturen
 const m=new T3.MeshLambertMaterial({color:0xffffff});
 m.onBeforeCompile=sh=>{
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 aStyle;varying vec3 vF;varying vec3 vSc;varying vec3 vNo;varying vec2 vSt;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvSc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vF=position*vSc;vNo=normal;vSt=aStyle;');
  sh.uniforms.uNight=NIGHT;sh.uniforms.uSnow=SNOW;sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vF;varying vec3 vSc;varying vec3 vNo;varying vec2 vSt;uniform float uNight;uniform float uSnow;\nfloat hh(float n){return fract(sin(n)*43758.5453);}')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.74,.4)*lit*uNight*.9;')
   .replace('#include <color_fragment>',`#include <color_fragment>
   float lit=0.;
   {int sty=int(vSt.x+.5);float z=vF.z,H=vSc.z;
    if(sty>0){
     if(vNo.z>.5){ if(sty!=1) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.5,.48),.75); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.94,.96),uSnow*.85); }
     else if(vNo.z>-.5){
      bool ax=abs(vNo.x)>.5;float W=ax?vSc.y:vSc.x;float u=(ax?vF.y:vF.x)+W*.5;
      float sh=sty==1?2.9:(sty==4||sty==5||sty==6?3.4:2.8);float sp=sty==1?3.4:sty==3?2.7:sty==5?1.8:sty==6?3.6:3.0;
      float nW=max(1.,floor(W/sp));float spE=W/nW;float fx=fract(u/spE),col=floor(u/spE);float fy=fract(z/sh),row=floor(z/sh);
      float rows=floor((H-.6)/sh);bool inH=row<rows&&z>.4;bool edge=u<.6||u>W-.6;
      vec3 glass=vec3(.17,.2,.25)+.06*hh(col*7.3+row*3.1+vSt.y*91.);
      if(hh(col*12.9+row*78.2+vSt.y*37.)>.94)glass=vec3(.62,.55,.38);
      if(sty==7){ if(fract(u/2.)<.08||fract(z/2.)<.08)diffuseColor.rgb*=.62; }
      else if(inH&&!edge){
       bool win=false;
       if(sty==1)win=fy>.3&&fy<.78&&fx>.28&&fx<.72;
       else if(sty==2){float c4=mod(col,4.);if(c4<1.){diffuseColor.rgb*=.78;win=fy>.12&&fy<.86&&fx>.1&&fx<.9;if(fy<.4&&fx>.06&&fx<.94){vec3 acc=vSt.y<.33?vec3(.47,.6,.73):vSt.y<.66?vec3(.62,.7,.52):vec3(.7,.45,.4);diffuseColor.rgb=acc;win=false;}}else win=fy>.3&&fy<.82&&fx>.18&&fx<.82;}
       else if(sty==3){win=fy>.28&&fy<.84&&fx>.14&&fx<.86;if(fract(u/(W/3.))<.06)win=false;}
       else if(sty==4){if(row<1.){win=fy>.08&&fy<.85&&fx>.04&&fx<.96;}else win=fy>.3&&fy<.8&&fx>.22&&fx<.78;}
       else if(sty==5)win=fy>.3&&fy<.86&&fx>.04;
       else if(sty==6)win=fy>.25&&fy<.85&&fx>.12&&fx<.88;
       else if(sty==8)win=fy>.55&&fy<.85&&fx>.3&&fx<.7&&row>0.;
       if(win){diffuseColor.rgb=glass;if(hh(col*3.7+row*11.3+vSt.y*53.)>.42)lit=1.;}
       else if((sty==2||sty==3)&&fy<.06)diffuseColor.rgb*=.86;
      }
      diffuseColor.rgb*=mix(.72,1.,clamp(z/4.,0.,1.));
     }}}`);};
 return m}
const roofGeo=(()=>{const P=[-.5,-.5,0,.5,-.5,0,.5,0,1, -.5,-.5,0,.5,0,1,-.5,0,1, .5,.5,0,-.5,.5,0,-.5,0,1, .5,.5,0,-.5,0,1,.5,0,1, -.5,-.5,0,-.5,0,1,-.5,.5,0, .5,.5,0,.5,0,1,.5,-.5,0];const g=new T3.BufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute(P,3));g.computeVertexNormals();return g})();
const crownGeo=new T3.IcosahedronGeometry(1,1),trunkGeo=new T3.CylinderGeometry(.18,.24,1,6);trunkGeo.rotateX(Math.PI/2);trunkGeo.translate(0,0,.5);
function initScene(){scene=new T3.Scene();cam=new T3.Camera();grp=new T3.Group();scene.add(grp);
 const c=S0.c[3];grp.position.set(c[0],c[1],0);grp.rotation.z=rot;grp.updateMatrixWorld();
 hemi=new T3.HemisphereLight(0xdfe9ff,0x8a7f6a,1.0);scene.add(hemi);dl=new T3.DirectionalLight(0xffe7c4,2.0);dl.castShadow=true;
 const sc=dl.shadow.camera;sc.left=-1700;sc.right=1700;sc.top=1300;sc.bottom=-1300;sc.near=10;sc.far=6000;dl.shadow.mapSize.set(4096,4096);dl.shadow.bias=-.0015;dl.shadow.normalBias=0;
 dl.position.set(-900,-1500,1600);dl.target.position.set(0,0,0);scene.add(dl);scene.add(dl.target);
 shPlane=new T3.Mesh(new T3.PlaneGeometry(GW*CS,GH*CS),new T3.ShadowMaterial({opacity:.52}));shPlane.position.set(GW*CS/2,GH*CS/2,.05);shPlane.receiveShadow=true;grp.add(shPlane);
 zData=new Uint8Array(N*4);zTex=new T3.DataTexture(zData,GW,GH,T3.RGBAFormat);zTex.magFilter=T3.NearestFilter;zTex.minFilter=T3.LinearFilter;zTex.needsUpdate=true;
 zPlane=new T3.Mesh(new T3.PlaneGeometry(GW*CS,GH*CS),new T3.MeshBasicMaterial({map:zTex,transparent:true,depthWrite:false}));zPlane.position.set(GW*CS/2,GH*CS/2,.12);grp.add(zPlane);
  const mg=new T3.BoxGeometry(CS*.5,CS*.5,.4);mg.translate(CS/2,CS/2,.6);mMetro=new T3.InstancedMesh(mg,new T3.MeshBasicMaterial({color:0x2f6fd6,transparent:true,opacity:.85,depthTest:false}),N/4|0);mMetro.count=0;mMetro.renderOrder=5;grp.add(mMetro);
 box.setAttribute('aStyle',new T3.InstancedBufferAttribute(new Float32Array(14000*2),2));mBld=new T3.InstancedMesh(box,facadeMat(),14000);mBld.count=0;mBld.castShadow=true;mBld.receiveShadow=true;grp.add(mBld);
 mRoof=new T3.InstancedMesh(roofGeo,new T3.MeshLambertMaterial({color:0xffffff,side:T3.DoubleSide}),8000);mRoof.count=0;mRoof.castShadow=true;mRoof.receiveShadow=true;grp.add(mRoof);
 mCrown=new T3.InstancedMesh(crownGeo,new T3.MeshLambertMaterial({color:0xffffff,flatShading:true}),MAXT);mCrown.count=0;mCrown.castShadow=true;grp.add(mCrown);
 mTrunk=new T3.InstancedMesh(trunkGeo,new T3.MeshLambertMaterial({color:0x5a4634}),MAXT);mTrunk.count=0;mTrunk.frustumCulled=false;grp.add(mTrunk);
 const cb=new T3.BoxGeometry(4.3,1.8,.8);cb.translate(0,0,.65);const cc=new T3.BoxGeometry(2.2,1.6,.62);cc.translate(-.3,0,1.35);const cg=mergeG([cb,cc]);mCar=new T3.InstancedMesh(cg,new T3.MeshLambertMaterial({color:0xffffff}),MAXC);mCar.count=0;grp.add(mCar);
 {const hl=mergeG([new T3.BoxGeometry(.15,.38,.22).translate(2.17,.55,.7),new T3.BoxGeometry(.15,.38,.22).translate(2.17,-.55,.7),new T3.BoxGeometry(.12,.3,.18).translate(-2.17,.6,.75),new T3.BoxGeometry(.12,.3,.18).translate(-2.17,-.6,.75)]);const cl=new Float32Array(hl.attributes.position.count*3);for(let q=0;q<cl.length/3;q++){const back=q>=hl.attributes.position.count/2;cl.set(back?[1,.15,.1]:[1,.95,.75],q*3)}hl.setAttribute('color',new T3.BufferAttribute(cl,3));mHead=new T3.InstancedMesh(hl,new T3.MeshBasicMaterial({vertexColors:true,toneMapped:false}),MAXC);mHead.count=0;mHead.frustumCulled=false;grp.add(mHead)}
 buildBestMesh();photoPlane();
 {const pb=new T3.CylinderGeometry(.2,.26,1.3,6);pb.rotateX(Math.PI/2);pb.translate(0,0,.7);const ph=new T3.IcosahedronGeometry(.15,0);ph.translate(0,0,1.53);mPed=new T3.InstancedMesh(mergeG([pb,ph]),new T3.MeshLambertMaterial({color:0xffffff}),MAXP+400);mPed.count=0;mPed.castShadow=true;grp.add(mPed)}
 mVeh=new T3.InstancedMesh(box,new T3.MeshLambertMaterial({color:0xffffff}),300);mVeh.count=0;mVeh.castShadow=true;grp.add(mVeh);
 const pg=new T3.BoxGeometry(CS,CS,.5);pg.translate(CS/2,CS/2,.5);mPrev=new T3.InstancedMesh(pg,new T3.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.55,depthTest:false}),4000);mPrev.count=0;mPrev.renderOrder=6;grp.add(mPrev);
 for(const m of[mBld,mCar,mPrev,mMetro,mRoof,mCrown,mVeh,mPed]){m.frustumCulled=false;m.instanceColor=new T3.InstancedBufferAttribute(new Float32Array(m.count===undefined?0:m.instanceMatrix.count*3),3)}
 const o=maplibregl.MercatorCoordinate.fromLngLat(origin,0);MT=new T3.Matrix4().makeTranslation(o.x,o.y,0).scale(new T3.Vector3(1/MS,-1/MS,1/MS));
 map.addLayer({id:'spiel',type:'custom',renderingMode:'3d',onAdd(m,gl){R3=new T3.WebGLRenderer({canvas:m.getCanvas(),context:gl,antialias:true});R3.autoClear=false;R3.shadowMap.enabled=true;R3.shadowMap.type=T3.PCFSoftShadowMap;R3.toneMapping=T3.ACESFilmicToneMapping;R3.toneMappingExposure=1.18},
  render(gl,matrix){const p=new T3.Matrix4().fromArray(matrix).multiply(MT);cam.projectionMatrix.copy(p);cam.projectionMatrixInverse.copy(p).invert();R3.resetState();R3.render(scene,cam);R3.resetState()}})}
const M4=new T3.Matrix4(),Q=new T3.Quaternion(),V=new T3.Vector3(),SC=new T3.Vector3(),Cc=new T3.Color(),Z=new T3.Vector3(0,0,1);
const RW={1:7,2:11},RED=new T3.Color(0xb04040),roadMat=new T3.MeshLambertMaterial({vertexColors:true,side:T3.DoubleSide});let roadMesh=null;
function drawRoads(){if(roadMesh){grp.remove(roadMesh);roadMesh.geometry.dispose()}
 const pos=[],col=[],ix=[];let vi=0;const put=(x,y,z)=>{pos.push(x,y,z);col.push(Cc.r,Cc.g,Cc.b);return vi++};
 const tint=(gx,gy,v,line,col)=>{if(col!=null){Cc.setHex(col);return}const i=Math.floor(gx),j=Math.floor(gy),k=inG(i,j)?idx(i,j):-1;
  if(line){Cc.setHex(0xd9d3c3);return}
  if(view==='verkehr'&&k>=0&&S.road[k]){const r=Math.min(1,traffic[k]/(30*ROAD[S.road[k]].cap));Cc.setRGB(.2+r*.8,.75-r*.55,.3-r*.1);return}
  Cc.setHex(ROAD[v].col)};
 const disc=(x,y,r,z)=>{const c=put(x,y,z);for(let n=0;n<=12;n++){const a=n/12*Math.PI*2;put(x+Math.cos(a)*r,y+Math.sin(a)*r,z);if(n)ix.push(c,c+n,c+n+1)}};
 const ribbon=(P,w,z,v,line,col)=>{for(let n=0;n<P.length;n++){const a=P[Math.max(0,n-1)],b=P[Math.min(P.length-1,n+1)];let tx=b[0]-a[0],ty=b[1]-a[1];const l=Math.hypot(tx,ty)||1;tx/=l;ty/=l;
   tint(P[n][0],P[n][1],v,line,col);const x=P[n][0]*CS,y=P[n][1]*CS,L=put(x-ty*w,y+tx*w,z);put(x+ty*w,y-tx*w,z);if(n)ix.push(L-2,L-1,L,L-1,L+1,L)}};
 // Straßen in Schichten: Gehweg, Fahrbahn, Markierung. Kreuzungen sind runde Platten an den Enden; Markierungen setzen dort aus.
 const SIDE=0xc9c3b6,JP=[];for(const sg of S.segs)if(sg.p.length>1)JP.push([sg.p[0][0]*CS,sg.p[0][1]*CS],[sg.p[sg.p.length-1][0]*CS,sg.p[sg.p.length-1][1]*CS]);
 const nearJ=(x,y,r)=>{for(const q of JP)if((q[0]-x)**2+(q[1]-y)**2<r*r)return true;return false};
 const strip=(P,off,hw,z,c,on,gap,r)=>{Cc.setHex(c);let s=0;for(let n=1;n<P.length;n++){const ax=P[n-1][0]*CS,ay=P[n-1][1]*CS,bx=P[n][0]*CS,by=P[n][1]*CS,L=Math.hypot(bx-ax,by-ay);if(L<1e-6)continue;
   const tx=(bx-ax)/L,ty=(by-ay)/L,nx=-ty,ny=tx;let u=0;while(u<L-1e-6){let u2=L;if(gap){const per=on+gap,ph=(s+u)%per;if(ph>=on){u+=per-ph;continue}u2=Math.min(L,u+on-ph)}else u2=Math.min(L,u+1.5);
    const mx=ax+tx*(u+u2)/2,my=ay+ty*(u+u2)/2;if(!nearJ(mx,my,r)){const x0=ax+tx*u,y0=ay+ty*u,x1=ax+tx*u2,y1=ay+ty*u2,a=put(x0+nx*(off-hw),y0+ny*(off-hw),z);put(x1+nx*(off-hw),y1+ny*(off-hw),z);put(x1+nx*(off+hw),y1+ny*(off+hw),z);put(x0+nx*(off+hw),y0+ny*(off+hw),z);ix.push(a,a+1,a+2,a,a+2,a+3)}u=u2}s+=L}};
 const order=(RP?S.segs.filter(g=>(g.d||0)<=RP.t):[...S.segs]).sort((a,b)=>a.v-b.v);
 for(const sg of order){const P=sg.p,w=RW[sg.v]/2,zs=sg.v===2?.12:.08;
  if(P.length===1){tint(P[0][0],P[0][1],sg.v);const x=Math.floor(P[0][0])*CS,y=Math.floor(P[0][1])*CS,a=put(x,y,.24);put(x+CS,y,.24);put(x+CS,y+CS,.24);put(x,y+CS,.24);ix.push(a,a+1,a+2,a,a+2,a+3);continue}
  ribbon(P,w+1.6,zs,sg.v,false,SIDE);for(const e of[P[0],P[P.length-1]]){Cc.setHex(SIDE);disc(e[0]*CS,e[1]*CS,w+1.6,zs)}}
 for(const sg of order){const P=sg.p,w=RW[sg.v]/2,z=sg.v===2?.42:.3;if(P.length===1)continue;
  ribbon(P,w,z,sg.v);for(const e of[P[0],P[P.length-1]]){tint(e[0],e[1],sg.v);disc(e[0]*CS,e[1]*CS,w,z)}}
 if(view!=='verkehr')for(const sg of order){const P=sg.p,w=RW[sg.v]/2;if(P.length<2)continue;
  {const m=P[P.length>>1],k=idx(Math.floor(m[0]),Math.floor(m[1]));if(inG(Math.floor(m[0]),Math.floor(m[1]))&&!conn[k]){strip(P,-(w+1.6),.35,.58,0xe0453a,1.5,1.5,0);strip(P,w+1.6,.35,.58,0xe0453a,1.5,1.5,0)}}
  if(sg.v===1)strip(P,0,.09,.5,0xe9e6de,2.5,4,w+2.2);
  else{strip(P,-.22,.1,.54,0xe2c46a,0,0,7.8);strip(P,.22,.1,.54,0xe2c46a,0,0,7.8);strip(P,-(w-.45),.09,.54,0xe9e6de,0,0,7.8);strip(P,w-.45,.09,.54,0xe9e6de,0,0,7.8);strip(P,-(w/2+.1),.08,.54,0xe9e6de,3,6,7.8);strip(P,w/2+.1,.08,.54,0xe9e6de,3,6,7.8)}}
 // Straßenbahngleise: zwei Schienen je Feld in Richtung der Straße
 Cc.setHex(0x85878d);for(let k=0;k<N;k++)if(S.tram[k]){const a=cellTan[k],c=Math.cos(a),s=Math.sin(a),[x,y]=cxy(k),h=CS*.56,w=.13;for(const o of[-.75,.75]){const cx=x-s*o,cy=y+c*o,p0=put(cx-c*h-s*w,cy-s*h+c*w,.6);put(cx+c*h-s*w,cy+s*h+c*w,.6);put(cx+c*h+s*w,cy+s*h-c*w,.6);put(cx-c*h+s*w,cy-s*h-c*w,.6);ix.push(p0,p0+1,p0+2,p0,p0+2,p0+3)}}
 // Linienverlauf und Haltestellen (Ansicht „Bus und Tram“, beim Planen und für die gewählte Linie)
 const showL=!RP&&(view==='bus'||(tool&&tool.k==='line'));
 (S.lines||[]).forEach((L,li)=>{if(!L.ok||!(showL||selL===L))return;const P=L.path.map(k=>[k%GW+.5,((k/GW)|0)+.5]),M=[P[0]];for(let n=1;n<P.length;n++)M.push([(P[n-1][0]+P[n][0])/2,(P[n-1][1]+P[n][1])/2]);M.push(P[P.length-1]);
  const off=((li%4)-1.5)*.17,O=M.map((p,n)=>{const a=M[Math.max(0,n-1)],b=M[Math.min(M.length-1,n+1)];const tx=b[0]-a[0],ty=b[1]-a[1],l=Math.hypot(tx,ty)||1;return[p[0]-ty/l*off,p[1]+tx/l*off]});
  ribbon(O,selL===L?1.4:.9,.6+li*.01,1,false,LCOL[L.col]);
  for(const k of L.stops){const[x,y]=cxy(k);Cc.setHex(LCOL[L.col]);disc(x,y,3.4,.7+li*.01);Cc.setHex(0xffffff);disc(x,y,1.9,.72+li*.01)}});
 const g=new T3.BufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute(pos,3));g.setAttribute('color',new T3.Float32BufferAttribute(col,3));g.setIndex(ix);g.computeVertexNormals();
 roadMesh=new T3.Mesh(g,roadMat);roadMesh.receiveShadow=true;roadMesh.frustumCulled=false;grp.add(roadMesh);
 let m=0;for(let k=0;k<N;k++)if(S.metro[k]){const i=k%GW,j=(k/GW)|0;M4.makeTranslation(i*CS,j*CS,0);mMetro.setMatrixAt(m,M4);Cc.setHex(mconn[k]?0x2f6fd6:0x8a8fa0);mMetro.setColorAt(m,Cc);m++}
 mMetro.count=m;mMetro.instanceMatrix.needsUpdate=true;if(mMetro.instanceColor)mMetro.instanceColor.needsUpdate=true;mMetro.visible=view==='ubahn'||(tool&&(tool.k==='metro'||tool.v==='bahnhof'))}
const BCOL={1:[0xc9714f,0xc4684a,0xb9654a],2:[0xebe6dc,0xe2ddd2,0xf2efe8],3:[0x9db8e6,0x8eaee0,0x7fa3db],4:[0xa9c9d6,0x96bccc,0x86b2c4]};
// Fassaden: Stil je Bautyp (1 Haus, 2 Zeile/Scheibe, 3 Punkthochhaus, 4 Laden, 5 Büro, 6 Dienst, 7 Baustelle, 8 Industrie, 0 schlicht)
const WALL={1:[0xe9e1d0,0xddd3bf,0xefe7d8],2:[0xece6da,0xe3ddd0,0xf1eee8],3:[0xd9d4c7,0xcfcabd,0xdedbd2],4:[0xa9b6bf,0x9eacb6,0x93a3ae]};
const HHEX=[0x2f6fd0,0x1b9e8f,0x8a5fd1,0xa66a2c];
const ROOFC=[0xa4482e,0x8e3b2a,0x9a5a3c,0x6e6a66];
const hash=(a)=>{const x=Math.sin(a*127.1+311.7)*43758.5453;return x-Math.floor(x)};
function drawBlds(){let n=0,nr=0;const st=mBld.geometry.attributes.aStyle;
 const put=(x,y,z,ang,w,d,h,col,style,seed)=>{if(n>=13990)return;M4.compose(V.set(x,y,z),Q.setFromAxisAngle(Z,ang),SC.set(w,d,h));mBld.setMatrixAt(n,M4);Cc.setHex(col);mBld.setColorAt(n,Cc);st.setXY(n,style,seed);n++};
 for(const b of S.B){if(RP&&(b.d0||0)>RP.t)continue;const gx=(b.i+b.w/2)*CS,gy=(b.j+b.h/2)*CS,seed=hash(b.id);let w,d,h,col,style;
  if(b.s){const s=SERV[b.s];w=s.bw;d=s.bd;h=bHeight(b);col=s.col;style=b.s==='heiz'?8:b.s==='park'?0:6;if(b.ax===1)[w,d]=[d,w]}
  else{const f=FORM[b.z][b.lvl];w=f.bw;d=f.bd;h=bHeight(b);const pal=WALL[b.z];col=pal[(seed*pal.length)|0];style=b.z===1?1:b.z===2?(b.lvl===2?3:2):b.z===3?4:5;if(b.ax===1)[w,d]=[d,w]}
  // zur Straße hin rücken; schräge Straßen: Gebäude mitdrehen und so verkleinern, dass es aufs Grundstück passt
  let ox=0,oy=0;const ang=b.ang||0;
  if(ang){const c=Math.abs(Math.cos(ang)),s=Math.abs(Math.sin(ang)),W=b.w*CS-4,D=b.h*CS-4,f=Math.min(1,W/(w*c+d*s),D/(w*s+d*c));w*=f;d*=f}
  else if(!b.s&&b.side){const gap=b.ax===0?(b.h*CS-d)/2-3:(b.w*CS-w)/2-3;if(b.ax===0)oy=b.side.dj<0?-gap:gap;else ox=b.side.di<0?-gap:gap}
  b._fp=[gx+ox,gy+oy,ang,w,d];// Grundriss für Bäume
  const build=b.bt>0;let bp=1;if(build){bp=Math.max(0,1-b.bt/(b.s?30:b.z===2?45:20));h=bp<.2?.5:Math.max(1.2,h*Math.min(1,(bp-.2)/.65));col=bp<.2?0x8a7458:0xc9c1b1;style=bp<.2?0:7}
  if(b.s==='park')continue;
  if(view==='echt'&&cmpLast&&b.s!=='park'){let n=0,h=0;for(const k of cellsOf(b))if(cmpLast.P.get(k)===b){n++;if(cmpLast.surec[k])h++}col=n&&h/n>=.5?0x2e9e5b:0x9a9a9a}else if(view==='hh'&&!b.s&&b.z<=2){const c=[0,0,0,0];for(const g of b.hh||[])c[g[0]]+=g[1];const m=Math.max(...c);col=m?HHEX[c.indexOf(m)]:0x9a9a9a}else if(view==='glueck'&&!b.s){const t=b.happy/100;Cc.setRGB(1-t*.8,.25+t*.6,.3);col=Cc.getHex()}else if(!b.s&&b.occ===0&&!build){Cc.setHex(col).multiplyScalar(.7);col=Cc.getHex()}if(sel===b)col=0xff6a1a;
  put(gx+ox,gy+oy,0,ang,w,d,Math.max(.6,h),col,style,seed);
  if(build){// Baustelle: Grube mit Aushub, dann Rohbau; Kran bei großen Bauten, Baustoffe und Bauwagen daneben (Spielbild)
   const c=Math.cos(ang),sn=Math.sin(ang),at=(u,v)=>[gx+ox+u*c-v*sn,gy+oy+u*sn+v*c];
   if(bp<.2){const[mx,my]=at(w/2+3,-d*.2);put(mx,my,0,ang,5,Math.max(4,d*.5),2.2*(.4+bp*3),0x9b8566,0,0)}
   {const[px,py]=at(-w/2-2.5,d/2-2);put(px,py,0,ang,2.4,2.4,.9,0xa89470,0,0);const[qx,qy]=at(-w/2-3,-d/2+2.5);put(qx,qy,0,ang+1.57,5,2.3,2.4,0x5f7c58,0,0)}
   if(b.s||b.z>=2){const ch=bHeight(b)+12,ca=seed*6.283,[kx,ky]=at(w*.42,d*.5+2.5),jl=Math.max(24,Math.min(48,w*.9)),ux=Math.cos(ca),uy=Math.sin(ca);
    put(kx,ky,0,0,1.7,1.7,ch,0xa2412f,0,0);put(kx+ux*(jl*.35),ky+uy*(jl*.35),ch-1.3,ca,jl,1.1,1.1,0xa2412f,0,0);put(kx-ux*7,ky-uy*7,ch-2.6,ca,3.2,2,2,0x5a5d63,0,0);
    const hd=jl*(.3+.5*hash(b.id+3));put(kx+ux*hd,ky+uy*hd,Math.max(2,h+2),0,.12,.12,ch-1.3-Math.max(2,h+2),0x2a2a2a,0,0);put(kx+ux*hd,ky+uy*hd,Math.max(1.4,h+1.4),0,1.4,1.4,.6,0x6b5a40,0,0)}
   continue}
  // Satteldach für Häuser, Dachaufbau für Hochhäuser
  if(b.z===1&&nr<8000){M4.compose(V.set(gx+ox,gy+oy,h),Q.setFromAxisAngle(Z,ang),SC.set(w*1.06,d*1.14,d*.42));mRoof.setMatrixAt(nr,M4);Cc.setHex(sel===b?0xff6a1a:view==='hh'||view==='glueck'||view==='echt'?col:ROOFC[(seed*7|0)%ROOFC.length]);if(SNOW.value)Cc.lerp(WHITE,SNOW.value*.8);mRoof.setColorAt(nr,Cc);nr++}
  if(style===2||style===3||style===5){const c=Math.cos(ang),sn=Math.sin(ang),dx=-w*.25;put(gx+ox+dx*c,gy+oy+dx*sn,h,ang,Math.min(8,w*.3),Math.min(6,d*.5),2.6,0xb9b4aa,0,0)}
  if(b.s==='heiz')put(gx+w*.3,gy,0,0,4,4,42,0x55585f,0,0);
  if(b.s==='bahnhof')put(gx,gy,0,ang,6,4,4.5,0x1f5aa6,0,0)}
 for(const L of S.lines||[])if(L.ok)for(const k of L.stops){const a=cellTan[k],[cx,cy]=cxy(k),o=(RW[S.road[k]]||7)/2+1.3,x=cx-Math.sin(a)*o,y=cy+Math.cos(a)*o;put(x,y,0,a,.25,.25,2.7,0x3b3d42,0,0);put(x,y,2.1,a,.95,.12,.6,LCOL[L.col],0,0)}
 mRoof.count=nr;mRoof.instanceMatrix.needsUpdate=true;if(mRoof.instanceColor)mRoof.instanceColor.needsUpdate=true;st.needsUpdate=true;drawTrees();
 mBld.count=n;mBld.instanceMatrix.needsUpdate=true;mBld.instanceColor.needsUpdate=true}
const LOTC={garten:[104,140,72,150],rasen:[118,158,86,140],pflaster:[168,166,158,150],park:[96,148,70,175],hof:[184,176,158,150]};
const OVL={baum:[60,130,60],schule:[217,180,74],kita:[232,160,184],park:[79,154,74],heiz:[230,120,60],feuer:[184,70,60],bahnhof:[47,111,214],laden:[70,130,240],bus:[19,138,126]};
function drawZones(){const kinds=new Map();for(const b of S.B)kinds.set(b.id,b.s?b.s==='park'?'park':b.s==='schule'||b.s==='kita'?'hof':'pflaster':b.z===1?'garten':b.z===2?'rasen':'pflaster');const show=view!=='normal'&&view!=='verkehr'&&view!=='glueck'&&view!=='ubahn'&&view!=='hh'&&view!=='echt'&&view!=='gelaende'&&view!=='plan'&&!DV[view]?view:null;const dv=DV[view]||(tool&&tool.k==='dist'?DV.bezirk:null);if(dv)derive();const plan=view==='plan';let fA=0,fB=0,bA=0;
 for(let k=0;k<N;k++){const p=k*4;let r=0,g=0,b=0,a=0;
  if(blocked[k]===2){r=60;g=60;b=70;a=plan?90:40}
  else if(dv){const v=dv(k);if(v){r=v[0];g=v[1];b=v[2];a=v[3]}}
  else if(plan&&!S.bld[k]&&!S.zone[k]){if(S.road[k]){r=38;g=40;b=46;a=210}else if(blocked[k]===1){r=150;g=112;b=84;a=190;bA++}else if(conn.length&&roadSideAny(k)){r=70;g=200;b=115;a=150;fA++}else{r=226;g=236;b=214;a=120;fB++}}
  else if(show){const v=cov[show==='ubahnr'?'bahnhof':show][k];if(v){[r,g,b]=OVL[show==='ubahnr'?'bahnhof':show];a=Math.round(v*.55)}}
  else if(view==='ubahn'){const v=cov.bahnhof[k];if(v){[r,g,b]=OVL.bahnhof;a=Math.round(v*.45)}}
  else if(S.bld[k]&&!RP){const bb=kinds.get(S.bld[k])||'pflaster';[r,g,b,a]=LOTC[bb]}
  else if(S.zone[k]&&!RP){[r,g,b]=ZONE[S.zone[k]].col;a=conn.length&&roadSideAny(k)?120:70}
  else if(bestCell[k]&&!blocked[k]&&!S.road[k]){r=128;g=112;b=88;a=130}// Abrissfläche
  zData[p]=r;zData[p+1]=g;zData[p+2]=b;zData[p+3]=a}zTex.needsUpdate=true;if(plan){PLAN={fA,fB,bA};legend()}gridUpd()}
function roadSideAny(k){const i=k%GW,j=(k/GW)|0;for(let d=-3;d<=3;d++){for(const[ii,jj]of[[i+d,j],[i,j+d]])if(inG(ii,jj)&&S.road[idx(ii,jj)]&&conn[idx(ii,jj)])return true}return false}
const cxy=k=>[(k%GW+.5)*CS,(((k/GW)|0)+.5)*CS];
function drawCars(){let n=0;for(const o of cars){if(o.k>=o.p.length-1)continue;const P=o.p,L=P.length-1,s=o.k+o.t+.5,j=Math.min(L,Math.floor(s)),u=s-j;
  // quadratische Glättung: von der Mitte zwischen zwei Feldern über die Feldmitte zur nächsten Mitte
  const c0=cxy(P[Math.max(0,j-1)]),c1=cxy(P[j]),c2=cxy(P[Math.min(L,j+1)]),A=[(c0[0]+c1[0])/2,(c0[1]+c1[1])/2],E=[(c1[0]+c2[0])/2,(c1[1]+c2[1])/2],v=1-u;
  const x=v*v*A[0]+2*v*u*c1[0]+u*u*E[0],y=v*v*A[1]+2*v*u*c1[1]+u*u*E[1],dx=2*v*(c1[0]-A[0])+2*u*(E[0]-c1[0]),dy=2*v*(c1[1]-A[1])+2*u*(E[1]-c1[1]);const ang=Math.atan2(dy,dx);const off=2.2;// rechts fahren
  M4.compose(V.set(x+Math.sin(ang)*off,y-Math.cos(ang)*off,0),Q.setFromAxisAngle(Z,ang),SC.set(1,1,1));mCar.setMatrixAt(n,M4);Cc.setHex(o.col);mCar.setColorAt(n,Cc);n++}
 mCar.count=n;mCar.instanceMatrix.needsUpdate=true;if(mCar.instanceColor)mCar.instanceColor.needsUpdate=true;
 if(mHead){let h=0;if(NIGHT.value>.3)for(let q=0;q<n;q++){mCar.getMatrixAt(q,M4);mHead.setMatrixAt(h++,M4)}mHead.count=h;mHead.instanceMatrix.needsUpdate=true}}
// Leben: Fußgänger auf den Gehwegen und Wartende an den Haltestellen (Anzahl nach Einwohnern und Fahrgästen, Spielwerte)
function mergeG(list){const gs=list.map(g=>g.index?g.toNonIndexed():g),n=gs.reduce((a,g)=>a+g.attributes.position.count,0),pos=new Float32Array(n*3),nor=new Float32Array(n*3);let o=0;
 for(const g of gs){pos.set(g.attributes.position.array,o*3);nor.set(g.attributes.normal.array,o*3);o+=g.attributes.position.count}const r=new T3.BufferGeometry();r.setAttribute('position',new T3.BufferAttribute(pos,3));r.setAttribute('normal',new T3.BufferAttribute(nor,3));return r}
const MAXP=700,peds=[],PEDC=[0x2f3a4a,0x6b4f3a,0x4a5a3a,0x8a2f2f,0x3a3a3a,0x9a8a6a,0x2a4a7a,0xb8a888,0x5a2f4a];let mPed=null;
function stepPeds(dt){const pop=stat.pop||0,want=Math.min(MAXP,Math.round(pop/28*(1-.75*nightF())));
 while(peds.length>want)peds.splice((Math.random()*peds.length)|0,1);
 if(peds.length<want&&S.segs.length){const occ=new Set(S.B.filter(b=>b.occ>0||b.s&&b.bt<=0).map(b=>b.id));
  for(let t=0;t<6&&peds.length<want;t++){const sg=S.segs[(Math.random()*S.segs.length)|0];if(!sg||sg.p.length<2)continue;const n=(Math.random()*(sg.p.length-1))|0,a=sg.p[n];
   let near=false;for(let di=-3;di<=3&&!near;di++)for(let dj=-3;dj<=3;dj++){const i=Math.floor(a[0])+di,j=Math.floor(a[1])+dj;if(inG(i,j)&&occ.has(S.bld[idx(i,j)])){near=true;break}}if(!near)continue;
   peds.push({sg,n,u:Math.random(),d:Math.random()<.5?1:-1,side:Math.random()<.5?1:-1,v:1.1+Math.random()*.5,col:PEDC[(Math.random()*PEDC.length)|0],life:60+Math.random()*240})}}
 for(let q=peds.length-1;q>=0;q--){const o=peds[q],P=o.sg.p;o.life-=dt;if(o.life<0||!S.segs.includes(o.sg)||o.n>=P.length-1){peds.splice(q,1);continue}
  const a=P[o.n],b=P[o.n+1],L=Math.hypot(b[0]-a[0],b[1]-a[1])*CS||1;o.u+=o.d*o.v*dt/L;
  if(o.u>1){if(o.n<P.length-2){o.n++;o.u-=1}else{o.u=1;o.d=-1}}else if(o.u<0){if(o.n>0){o.n--;o.u+=1}else{o.u=0;o.d=1}}}}
function drawPeds(){if(!mPed)return;let n=0;
 for(const o of peds){const P=o.sg.p,a=P[o.n],b=P[o.n+1];if(!b)continue;const dx=(b[0]-a[0])*CS,dy=(b[1]-a[1])*CS,L=Math.hypot(dx,dy)||1,off=RW[o.sg.v]/2+.9;
  const x=(a[0]+(b[0]-a[0])*o.u)*CS-dy/L*off*o.side,y=(a[1]+(b[1]-a[1])*o.u)*CS+dx/L*off*o.side;
  M4.compose(V.set(x,y,.1),Q.setFromAxisAngle(Z,Math.atan2(dy,dx)*o.d),SC.set(1,1,1));mPed.setMatrixAt(n,M4);Cc.setHex(o.col);mPed.setColorAt(n,Cc);n++}
 for(const L of S.lines||[]){if(!L.ok||!L.stops.length)continue;const per=Math.min(10,Math.ceil((L.riders||0)/L.stops.length/50));
  for(const k of L.stops){const cx=(k%GW+.5)*CS,cy=(((k/GW)|0)+.5)*CS;for(let w=0;w<per&&n<mPed.instanceMatrix.count;w++){const h1=hash(k*.13+w*7.7+L.id),h2=hash(k*.71+w*3.3),an=h1*6.283,r=4.2+h2*1.6;
   M4.compose(V.set(cx+Math.cos(an)*r,cy+Math.sin(an)*r,.1),Q.setFromAxisAngle(Z,h2*6),SC.set(1,1,.9+.2*h1));mPed.setMatrixAt(n,M4);Cc.setHex(PEDC[(h1*PEDC.length)|0]);mPed.setColorAt(n,Cc);n++}}}
 mPed.count=n;mPed.instanceMatrix.needsUpdate=true;if(mPed.instanceColor)mPed.instanceColor.needsUpdate=true}
function drawPrev(p){if(!p){mPrev.count=0;return}let n=0;for(const[i,j,ok]of p.cells){if(n>=4000)break;M4.makeTranslation(i*CS,j*CS,0);mPrev.setMatrixAt(n,M4);Cc.setHex(ok?(tool.k==='bull'?0xff4040:p.cells[n][3]?0x23468c:0x5ad17a):0x999999);mPrev.setColorAt(n,Cc);n++}
 mPrev.count=n;mPrev.instanceMatrix.needsUpdate=true;mPrev.instanceColor.needsUpdate=true}
// ---------- Tageszeit und Jahreszeit (Spielbild, kein Wetterbericht) ----------
// Tageszeit ist vom Spieltag entkoppelt (ein Spieltag dauert Bruchteile einer Sekunde): fest Tag, Abend, Nacht oder ein langsamer Ablauf (ein Tag in drei Minuten).
const NIGHT={value:0},SNOW={value:0};let hemi=null,todMode='tag',todT=.55,seasOn=true,snowMesh=null,lastLight='';
const TOD={tag:.55,abend:.73,nacht:.95};
function nightF(){return NIGHT.value}
function setTod(m){todMode=m;if(TOD[m]!=null)todT=TOD[m];applyLight(1);document.querySelectorAll('[data-tod]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tod===m))}
function setSeason(v){seasOn=v;applyLight(1);wxUI();drawOld(1);dirty.blds=1;const b=document.querySelector('[data-seas]');if(b)b.setAttribute('aria-pressed',v)}
// Echtes Wetter: DWD-Tageswerte Berlin-Tempelhof 1960–1999 (app/wetter.json, pipeline/scripts/wetter.py). Spieltag = Kalendertag seit 1.1.1960.
let WX=null;
function wxDay(){if(!WX||!S)return null;const k=Math.floor(S.day),t=D0+k*864e5;if(k<0||k>=WX.tage)return null;
 const g=f=>WX[f][k];return{k,date:new Date(t),snow:g('schnee_cm'),rain:g('nied_mm10')/10,form:g('form'),cloud:g('wolken8'),sun:g('sonne_h10'),t:g('tmit10')/10,tx:g('tmax10')/10,tn:g('tmin10')/10}}
function snowF(){if(!seasOn||!S)return 0;const w=wxDay();if(w)return w.snow>0?Math.min(1,.45+w.snow/12):0;const d=dateOf(S.day);return d.m===0||d.m===1?1:d.m===11&&d.day>15?.5:d.m===2&&d.day<10?.5:0}
function cloudF(){if(!seasOn)return 0;const w=wxDay();return w&&w.cloud!=null?Math.max(0,Math.min(1,w.cloud/8)):0}
function precip(){if(!seasOn)return null;const w=wxDay();if(!w||!(w.rain>=.3))return null;const sn=w.form===7||(w.form===4||w.form===0)&&w.t<=0,mix=w.form===8;return{n:Math.min(1,w.rain/12),snow:sn,mix}}
function wxUI(){const e=$('wxBox');if(!e)return;const w=seasOn&&wxDay();if(!w){e.hidden=true;return}e.hidden=false;
 const p=precip(),c=w.cloud;const sky=p?(p.snow?'Schneefall':p.mix?'Schneeregen':'Regen')+` ${w.rain.toLocaleString('de-DE',{maximumFractionDigits:1})} mm`:c==null?'':c<2?'heiter':c<5?'wolkig':c<7?'stark bewölkt':'bedeckt';
 const wt=`${Math.round(w.t)} °C · ${sky}${w.snow>0?` · ${w.snow} cm Schnee`:''}${frostDay()?' · Frost, Bau ruht':''}`;$('wx').textContent=wt;e.title=`${wt}. Echter Tageswert vom ${w.date.toLocaleDateString('de-DE',{timeZone:'UTC'})}: DWD, Station Berlin-Tempelhof (CC BY 4.0). Mittel ${w.t.toLocaleString('de-DE')} °C, max ${w.tx.toLocaleString('de-DE')} °C, min ${w.tn.toLocaleString('de-DE')} °C, Bedeckung ${c} Achtel. Niederschlag zeigt das Spiel den ganzen Tag lang, auch wenn er nur kurz fiel.`}
// Niederschlag als Teilchen über der Karte
const WXP=[];let wxLast='';
function wxDraw(dt){const cv=$('wxc');if(!cv)return;const p=precip(),key=p?JSON.stringify(p):'';if(!p&&!WXP.length&&wxLast===''){return}wxLast=key;
 const W=innerWidth,H=innerHeight;if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}const x=cv.getContext('2d');x.clearRect(0,0,W,H);if(!p){WXP.length=0;wxLast='';return}
 const want=Math.round((p.snow?160:220)+p.n*(p.snow?520:700));while(WXP.length<want)WXP.push({x:Math.random()*W,y:Math.random()*H,v:.6+Math.random()*.8,s:Math.random(),sn:p.snow||p.mix&&Math.random()<.5});WXP.length=Math.min(WXP.length,want);
 const wind=(map?Math.sin(map.getBearing()*Math.PI/180):0)*30+40,night=NIGHT.value;x.lineCap='round';
 for(const q of WXP){if(q.sn){q.y+=dt*(45+30*q.v);q.x+=dt*(wind*.4+Math.sin(q.y*.02+q.s*9)*18)}else{q.y+=dt*(820*q.v);q.x+=dt*wind*2.2}
  if(q.y>H){q.y=-10;q.x=Math.random()*W}if(q.x>W)q.x-=W;if(q.x<0)q.x+=W;
  if(q.sn){x.fillStyle=`rgba(255,255,255,${(.55+.35*q.s)*(1-.4*night)})`;x.beginPath();x.arc(q.x,q.y,1.1+q.s*1.6,0,6.283);x.fill()}
  else{x.strokeStyle=`rgba(${night>.5?'170,185,215':'205,215,230'},${.28+.25*q.s})`;x.lineWidth=1;x.beginPath();x.moveTo(q.x,q.y);x.lineTo(q.x-wind*.02,q.y-14*q.v);x.stroke()}}}
// Himmelsrichtungen am Bildrand: drehen mit der Kamera
function cmp4(){const e=$('cmp4');if(!e||!map)return;const W=innerWidth,H=innerHeight,top=96,bot=H-104,lft=46,rgt=W-46,cx=W/2,cy=(top+bot)/2,br=map.getBearing();
 for(const b of e.children){const a=(+b.dataset.d-br)*Math.PI/180,dx=Math.sin(a),dy=-Math.cos(a);let t=1e9;if(dx>1e-6)t=Math.min(t,(rgt-cx)/dx);if(dx<-1e-6)t=Math.min(t,(lft-cx)/dx);if(dy>1e-6)t=Math.min(t,(bot-cy)/dy);if(dy<-1e-6)t=Math.min(t,(top-cy)/dy);
  b.style.left=(cx+dx*t)+'px';b.style.top=(cy+dy*t)+'px'}}
function todStep(dt){if(speed&&speed<=2&&!RP&&S)todT=Math.min(.9999,acc/DAY_MS[speed]);else if(todMode==='lauf')todT=(todT+dt/180)%1;applyLight()}
function applyLight(force){if(!dl||!hemi)return;const t=todT,e=Math.sin((t-.25)*2*Math.PI),day=Math.max(0,e),sn=snowF();
 const nf=Math.min(1,Math.max(0,(.12-e)/.3)),cl=cloudF();const key=t.toFixed(3)+sn+'|'+cl;if(!force&&key===lastLight)return;lastLight=key;
 const az=(90+(t-.25)/.5*180)*Math.PI/180,el=Math.max(.12,day)*58*Math.PI/180;dl.position.set(Math.sin(az)*Math.cos(el)*3000,Math.cos(az)*Math.cos(el)*3000,Math.sin(el)*3000);
 const low=1-Math.min(1,day*2.2);dl.color.setHex(0xffe7c4).lerp(new T3.Color(0xff9a58),low*.8).lerp(new T3.Color(0x9fb4ff),nf);dl.intensity=(2.0*(1-nf)*Math.min(1,.35+day*2)+.6*nf)*(1-.55*cl);
 hemi.color.setHex(0xdfe9ff).lerp(new T3.Color(0xffc9a0),low*.5*(1-nf)).lerp(new T3.Color(0x5a6ca8),nf);hemi.groundColor.setHex(0x8a7f6a).lerp(new T3.Color(0x2a2c3a),nf);hemi.intensity=(1.0-.2*nf)*(1+.12*cl);if(cl)hemi.color.lerp(new T3.Color(0xc8ccd2),cl*.5*(1-nf));
 NIGHT.value=Math.max(0,Math.min(1,(.05-e)/.25));SNOW.value=sn;if(shPlane)shPlane.material.opacity=.52*(1-nf*.8)*(1-.65*cl);if(zPlane)zPlane.material.color.setScalar(1-.68*nf);
 if(photoMesh){const c=new T3.Color(tintOn?0xfaf3e8:0xf4e6cf);c.lerp(new T3.Color(0xffb784),low*.25*(1-nf)*(1-cl));c.lerp(new T3.Color(0xd9dcdf),cl*.35);c.multiplyScalar(1-.72*nf);c.lerp(new T3.Color(0x1d2540),nf*.25);photoMesh.material.color.copy(c)}
 if(!snowMesh&&grp){snowMesh=new T3.Mesh(new T3.PlaneGeometry(GW*CS,GH*CS),new T3.MeshBasicMaterial({color:0xf3f5f8,transparent:true,opacity:0,depthWrite:false,toneMapped:false}));snowMesh.position.set(GW*CS/2,GH*CS/2,.03);snowMesh.renderOrder=-1;grp.add(snowMesh)}
 if(snowMesh){snowMesh.material.opacity=.5*sn;snowMesh.visible=sn>0&&!!photoMesh&&photoMesh.visible;snowMesh.material.color.setHex(0xf3f5f8).multiplyScalar(1-.7*nf)}
 if(map){try{map.setPaintProperty('bg','background-color',nf>.5?'#14171f':'#c9c5bc')}catch(e){}map.triggerRepaint()}document.body.classList.toggle('nacht',nf>.5)}
// ---------- Bäume ----------
const MAXT=24000,TREEC=[0x3f6b34,0x4a7a3a,0x35602f,0x56803f,0x2f5a33,0x617f3a];
function inFoot(b,x,y,m){const f=b._fp;if(!f)return false;const c=Math.cos(-f[2]),s=Math.sin(-f[2]),dx=x-f[0],dy=y-f[1],u=dx*c-dy*s,v=dx*s+dy*c;return Math.abs(u)<f[3]/2+m&&Math.abs(v)<f[4]/2+m}
function treeList(){const T=[];// [x m, y m, Größe 0..1, Saat]
 for(const t of S.trees)if(!RP||t[2]<=RP.t)T.push([t[0]*CS,t[1]*CS,Math.min(1,.45+(S.day-t[2])/1800),hash(t[0]*13+t[1])]);
 // Alleebäume an Hauptstraßen, alle 12 m beidseitig, nur wo frei
 for(const sg of S.segs){if(sg.v!==2||sg.p.length<2)continue;let acc=0;for(let n=1;n<sg.p.length;n++){const a=sg.p[n-1],b=sg.p[n],L=Math.hypot(b[0]-a[0],b[1]-a[1])*CS;acc+=L;if(acc<12)continue;acc=0;
   const tx=(b[0]-a[0])*CS/L,ty=(b[1]-a[1])*CS/L,off=RW[2]/2+2.6;for(const sd of[-1,1]){const x=b[0]*CS-ty*off*sd,y=b[1]*CS+tx*off*sd,i=Math.floor(x/CS),j=Math.floor(y/CS);if(!inG(i,j))continue;const k=idx(i,j);if(S.road[k]||blocked[k]||S.bld[k]&&isServ(S.bld[k])&&!isPark(S.bld[k]))continue;const bb=S.bld[k]&&S.B.find(q=>q.id===S.bld[k]);if(bb&&inFoot(bb,x,y,1.5))continue;T.push([x,y,.85,hash(x*.7+y)])}}}
 // Gärten, Rasen zwischen den Zeilen, Parks
 for(const b of S.B){if(b.bt>0&&!b.s)continue;const want=b.s==='park'?14:b.s==='schule'?5:b.s?0:b.z===1?2:b.z===2?5:b.z===3?0:1;if(!want)continue;
  const W=b.w*CS,D=b.h*CS,x0=b.i*CS,y0=b.j*CS,age=Math.min(1,.4+(b.age||0)/60);let got=0;
  for(let t=0;t<want*6&&got<want;t++){const r1=hash(b.id*31+t*7.1),r2=hash(b.id*17+t*3.7);const x=x0+2.5+r1*(W-5),y=y0+2.5+r2*(D-5);if(!b.s||b.s==='schule'){if(inFoot(b,x,y,2.2))continue}
   if(b.side&&!b.ang){const front=b.side.dj?(b.side.dj<0?y-y0<7:y0+D-y<7):(b.side.di<0?x-x0<7:x0+W-x<7);if(front&&b.z!==2)continue}
   T.push([x,y,b.s==='park'?.6+.4*hash(t+b.id):age*(.7+.3*r1),hash(b.id+t)]);got++}}
 return T}
function drawTrees(){if(!mCrown)return;const T=treeList(),wf=winF();let n=0;
 for(const[x,y,g,sd]of T){if(n>=MAXT)break;const r=(2.2+1.6*sd)*g,h=(3+3*sd)*g;
  M4.compose(V.set(x,y,0),Q.identity(),SC.set(1.2*g+.3,1.2*g+.3,h));mTrunk.setMatrixAt(n,M4);
  M4.compose(V.set(x,y,h+r*.7),Q.setFromAxisAngle(Z,sd*6),SC.set(r,r*(.9+.2*sd),r*(1.05+.35*sd)));mCrown.setMatrixAt(n,M4);Cc.setHex(TREEC[(sd*TREEC.length)|0]);if(wf)Cc.lerp(BARE,wf*.45);mCrown.setColorAt(n,Cc);n++}
 drawOld();mCrown.count=mTrunk.count=n;mCrown.instanceMatrix.needsUpdate=mTrunk.instanceMatrix.needsUpdate=true;if(mCrown.instanceColor)mCrown.instanceColor.needsUpdate=true}
// ---------- Bäume 1959 (Deutung aus dem Luftbild, pipeline/scripts/baeume1959.py) ----------
const BARE=new T3.Color(0x6e6658),WHITE=new T3.Color(0xf2f4f7);let lastWin=-1;function winF(){if(!S||!seasOn)return 0;const m=dateOf(S.day).m;return m===11||m===0||m===1?1:m===10||m===2?.5:0}// Laub: Winter kahl
let T59=null,t59Cell=null,mC59=null,mT59=null,cutSet=new Set(),cutS=()=>{if(!S.cut)S.cut=[];if(cutSet._s!==S.cut){cutSet=new Set(S.cut);cutSet._s=S.cut}return cutSet},t59Vis=null,oldOn=true;const T59C=[0x3a5f31,0x46693a,0x2f5230,0x52703c,0x3d5a2a,0x4b6236];
function prepT59(J){if(!J||!J.t)return;const a=J.t,n=a.length/3|0;T59=new Float32Array(n*3);t59Cell=new Uint8Array(N);t59Vis=new Uint8Array(n);t59Vis.fill(2);
 for(let q=0;q<n;q++){const x=a[q*3]+.5,y=a[q*3+1]+.5;T59[q*3]=x;T59[q*3+1]=y;T59[q*3+2]=a[q*3+2]/10;const i=Math.floor(x/CS),j=Math.floor(y/CS);if(inG(i,j))t59Cell[idx(i,j)]=1}}
function drawOld(force){if(!T59||!grp)return;const n=T59.length/3;
 if(!mC59){mC59=new T3.InstancedMesh(crownGeo,new T3.MeshLambertMaterial({color:0xffffff,flatShading:true}),n);mC59.castShadow=true;mC59.receiveShadow=true;mT59=new T3.InstancedMesh(trunkGeo,new T3.MeshLambertMaterial({color:0x4a3a2c}),n);mT59.castShadow=true;mC59.frustumCulled=mT59.frustumCulled=false;grp.add(mC59,mT59);force=1}
 if(winF()!==lastWin){lastWin=winF();force=1}const parks=new Set(S.B.filter(b=>b.s==='park').map(b=>b.id)),vis=new Uint8Array(n);let ch=force;
 for(let q=0;q<n;q++){const i=Math.floor(T59[q*3]/CS),j=Math.floor(T59[q*3+1]/CS);if(!inG(i,j))continue;const k=idx(i,j);vis[q]=oldOn&&!S.road[k]&&!(S.bld[k]&&!parks.has(S.bld[k]))&&!cutS().has(k)&&blocked[k]!==1?1:0;if(vis[q]!==t59Vis[q])ch=1}
 if(!ch)return;t59Vis=vis;let m=0;const win=winF();
 for(let q=0;q<n;q++){if(!vis[q])continue;const x=T59[q*3],y=T59[q*3+1],r=T59[q*3+2],sd=hash(x*.37+y*1.31),H=Math.max(5,Math.min(20,r*2.5*(.85+.3*sd))),cz=H-r*1.05,th=Math.max(1.4,cz-r*.5);
  M4.compose(V.set(x,y,0),Q.identity(),SC.set(1.4+r*.25,1.4+r*.25,th));mT59.setMatrixAt(m,M4);
  M4.compose(V.set(x,y,cz),Q.setFromAxisAngle(Z,sd*6),SC.set(r,r*(.88+.24*sd),r*1.1));mC59.setMatrixAt(m,M4);Cc.setHex(T59C[(sd*T59C.length)|0]);if(win)Cc.lerp(BARE,win*.45);mC59.setColorAt(m,Cc);m++}
 mC59.count=mT59.count=m;mC59.instanceMatrix.needsUpdate=mT59.instanceMatrix.needsUpdate=true;if(mC59.instanceColor)mC59.instanceColor.needsUpdate=true;map&&map.triggerRepaint()}
// ---------- Raster, DDR und Mauer ----------
// Raster und Schraffur der DDR-Fläche in einem Shader (Linienbreite nach Bildschirm), Mauer nach dem Verlauf 1989 (app/mauer.json, pipeline/scripts/mauer.py)
let PLAN={fA:0,fB:0,bA:0},gridMesh=null,maskTex=null,MAUER=null,wallGrp=null,wallKey='';
function gridInit(){if(gridMesh||!grp)return;const m=new Uint8Array(N*4);for(let k=0;k<N;k++)m[k*4]=blocked[k]===2?255:0;maskTex=new T3.DataTexture(m,GW,GH,T3.RGBAFormat);maskTex.magFilter=maskTex.minFilter=T3.NearestFilter;maskTex.needsUpdate=true;
 const mat=new T3.ShaderMaterial({transparent:true,depthWrite:false,extensions:{derivatives:true},uniforms:{uMask:{value:maskTex},uGrid:{value:0},uNight:NIGHT,uSize:{value:new T3.Vector2(GW*CS,GH*CS)}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 vUv;uniform sampler2D uMask;uniform float uGrid;uniform float uNight;uniform vec2 uSize;
  float ln(vec2 p,float s){vec2 w=fwidth(p)/s;vec2 d=abs(fract(p/s-.5)-.5);vec2 l=1.-smoothstep(vec2(0.),w*1.3,d);return max(l.x,l.y);}
  void main(){vec2 p=vUv*uSize;vec4 c=vec4(0.);float ddr=texture2D(uMask,vUv).r;
   if(ddr>.5){float s=step(.5,fract((p.x+p.y)/9.));c=mix(vec4(.36,.17,.15,.34),vec4(.2,.12,.12,.5),s);}
   if(uGrid>0.){float w=fwidth(p.x);float mi=ln(p,10.)*(1.-smoothstep(1.2,3.5,w));float ma=ln(p,100.);vec3 gc=mix(vec3(1.),vec3(.75,.85,1.),uNight);
    float a=max(mi*.32,ma*.6)*uGrid;c.rgb=mix(c.rgb,gc,a/(c.a+a+1e-4));c.a=max(c.a,a);}
   if(c.a<.01)discard;gl_FragColor=c;}`});
 gridMesh=new T3.Mesh(new T3.PlaneGeometry(GW*CS,GH*CS),mat);gridMesh.position.set(GW*CS/2,GH*CS/2,.14);gridMesh.renderOrder=1;grp.add(gridMesh)}
function gridUpd(){gridInit();if(!gridMesh)return;gridMesh.material.uniforms.uGrid.value=view==='plan'||PL.on?1:tool&&tool.k!=='line'?.55:0}
function wallsUpd(){if(!MAUER||!grp)return;const d=dateOf(S.day),up=d.y>1961||d.y===1961&&(d.m>7||d.m===7&&d.day>=13),key=up?'m':'g';if(key===wallKey)return;wallKey=key;
 if(wallGrp){grp.remove(wallGrp);wallGrp.traverse(o=>{if(o.geometry)o.geometry.dispose()})}wallGrp=new T3.Group();grp.add(wallGrp);
 const near=(x,y)=>x>-400&&y>-400&&x<GW*CS+400&&y<GH*CS+400;
 const wall=(f,h,t,col)=>{const P=[],I=[];for(const L of f){for(let i=0;i+3<L.length;i+=2){const x0=L[i],y0=L[i+1],x1=L[i+2],y1=L[i+3];if(!near(x0,y0)&&!near(x1,y1))continue;const dx=x1-x0,dy=y1-y0,l=Math.hypot(dx,dy)||1,nx=-dy/l*t/2,ny=dx/l*t/2,b=P.length/3;
   P.push(x0+nx,y0+ny,0,x1+nx,y1+ny,0,x1+nx,y1+ny,h,x0+nx,y0+ny,h,x0-nx,y0-ny,0,x1-nx,y1-ny,0,x1-nx,y1-ny,h,x0-nx,y0-ny,h);
   I.push(b,b+1,b+2,b,b+2,b+3,b+5,b+4,b+7,b+5,b+7,b+6,b+3,b+2,b+6,b+3,b+6,b+7)}}
  const g=new T3.BufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();const m=new T3.Mesh(g,new T3.MeshLambertMaterial({color:col,side:T3.DoubleSide}));m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;wallGrp.add(m)};
 if(up){// Grenzstreifen als Fläche (geharkter Sand), Mauern als Wände
  const sh=[];for(const L of MAUER.streifen){const pts=[];for(let i=0;i<L.length;i+=2)pts.push(new T3.Vector2(L[i],L[i+1]));sh.push(new T3.Shape(pts))}
  const sm=new T3.Mesh(new T3.ShapeGeometry(sh),new T3.MeshLambertMaterial({color:0xd8ccb0,transparent:true,opacity:.92,depthWrite:false}));sm.position.z=.2;sm.renderOrder=1;sm.receiveShadow=true;sm.frustumCulled=false;wallGrp.add(sm);
  wall(MAUER.vorder,3.6,.3,0xdcd8cf);wall(MAUER.hinter,2.9,.3,0xc4bfb4)}
 else wall(MAUER.vorder,.35,.9,0xf4f2ee);// davor: die Grenze als flache weiße Linie
 map&&map.triggerRepaint()}
// Gelände heute: Höhenschichten aus dem DGM1 (pipeline/scripts/dgm.py), nur als Ansicht, das Spiel bleibt eben
let GEO=null,geoMesh=null;
function geoView(){if(!grp)return;if(view!=='gelaende'){if(geoMesh)geoMesh.visible=false;return}
 if(!geoMesh){geoMesh=new T3.Mesh(new T3.PlaneGeometry(GW*CS,GH*CS),new T3.MeshBasicMaterial({transparent:true,opacity:.85,depthWrite:false,toneMapped:false}));geoMesh.position.set(GW*CS/2,GH*CS/2,.06);geoMesh.renderOrder=-1;grp.add(geoMesh);
  getJSON('gelaende.json').then(j=>{GEO=j;legend()}).catch(()=>{});img('gelaende.png').then(im=>{const t=new T3.Texture(im);t.colorSpace=T3.SRGBColorSpace;t.anisotropy=8;t.needsUpdate=true;geoMesh.material.map=t;geoMesh.material.needsUpdate=true;map.triggerRepaint()}).catch(()=>{})}
 geoMesh.visible=true}
function setOld(v){oldOn=v;drawOld(1);const b=document.querySelector('[data-old]');if(b)b.setAttribute('aria-pressed',v)}
function isPark(id){const b=S.B.find(x=>x.id===id);return b&&b.s==='park'}
function clearTreesIn(test){const n=S.trees.length;S.trees=S.trees.filter(t=>!test(Math.floor(t[0]),Math.floor(t[1])));return n-S.trees.length}
// ---------- Beschriftung ----------
// Straßen, die 1959 belegt schon da waren (heutige Namen), und Ortsteile. Flach auf dem Boden, drehen mit der Karte,
// je nach Zoom gestuft: große Straßen früh, Wohnwege erst von nahem.
let LBL=[],lblOn=true;
function initLabels(J){if(!J)return;const mk=(html,cls,ll,rot)=>{const e=document.createElement('div');e.className='lbl '+cls;e.innerHTML=html;
  const m=new maplibregl.Marker({element:e,rotationAlignment:'map',pitchAlignment:'map',rotation:rot||0}).setLngLat(ll).addTo(map);return{m,e,rot:rot||0}};
 for(const st of J.strassen){const P=st.p,cl=Math.cos(P[0][1]*Math.PI/180),seg=[];let L=0;for(let i=1;i<P.length;i++){const dx=(P[i][0]-P[i-1][0])*cl,dy=P[i][1]-P[i-1][1],l=Math.hypot(dx,dy);seg.push(l);L+=l}
  let h=L/2,i=0;while(i<seg.length-1&&h>seg[i]){h-=seg[i];i++}const a=P[i],b=P[i+1],u=seg[i]?h/seg[i]:0,ll=[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];
  const ang=90-Math.atan2(b[1]-a[1],(b[0]-a[0])*cl)*180/Math.PI;LBL.push(Object.assign(mk(esc(st.n),'st k'+(st.k<=3?'1':'2'),ll,ang-90),{street:1}))}
 for(const o of J.orte)LBL.push(mk(`${esc(o.n)}${o.sub?`<small>${esc(o.sub)}</small>`:''}`,'ort',o.p,0));
 {// DDR-Beschriftung: Felder tief in der DDR-Fläche, weit auseinander
  const cand=[];for(let j=5;j<GH-5;j+=2)for(let i=5;i<GW-5;i+=2){let ok=true;for(let d=-5;d<=5&&ok;d++)for(const[a,b]of[[i+d,j-5],[i+d,j+5],[i-5,j+d],[i+5,j+d]])if(blocked[idx(a,b)]!==2){ok=false;break}if(ok)cand.push([i,j])}
  const pick=[];while(cand.length&&pick.length<3){let best=null,bd=-1;for(const c of cand){const d=pick.length?Math.min(...pick.map(q=>Math.hypot(q[0]-c[0],q[1]-c[1]))):1e9-c[1];if(d>bd){bd=d;best=c}}if(pick.length&&bd<60)break;pick.push(best)}
  for(const[i,j]of pick){const l=G2L((i+.5)*CS,(j+.5)*CS);LBL.push(mk('DDR<small>nicht bebaubar</small>','ort ddr',toLL(l[0],l[1]),0))}}
 const upd=()=>{const b=map.getBearing(),z=map.getZoom(),c=map.getContainer();c.classList.toggle('lz1',z>=14.9);c.classList.toggle('lz2',z>=16.3);c.classList.toggle('lz3',z>=17.3);
  for(const o of LBL)if(o.street){let r=o.rot;let d=((r-b)%360+540)%360-180;if(d>90||d<-90)r+=180;o.m.setRotation(r)}else o.m.setRotation(b)};
 map.on('rotate',upd);map.on('zoom',upd);upd();setLabels(lblOn)}
function setLabels(v){lblOn=v;map.getContainer().classList.toggle('nolbl',!v);const b=document.querySelector('[data-lbl]');if(b)b.setAttribute('aria-pressed',v)}
// ---------- Kamera ----------
// Gehaltene Tasten bewegen die Kamera gleichmäßig je Bild, statt in Sprüngen.
const NAVK={w:1,a:1,s:1,d:1,q:1,e:1,t:1,g:1,ArrowUp:1,ArrowDown:1,ArrowLeft:1,ArrowRight:1},held=new Set(),PANOPT={linearity:.3,easing:t=>1-Math.pow(1-t,3),maxSpeed:900,deceleration:4200};
function navStep(dt){const h=k=>held.has(k),f=(window.event&&window.event.shiftKey)||navStep.sh?2.4:1;navStep.ramp=Math.min(1,(navStep.ramp||0)+dt*4);const v=620*f*dt*(.35+.65*navStep.ramp)*(1-.45*Math.min(1,map.getPitch()/75));let x=0,y=0;
 if(h('w')||h('ArrowUp'))y-=v;if(h('s')||h('ArrowDown'))y+=v;if(h('a')||h('ArrowLeft'))x-=v;if(h('d')||h('ArrowRight'))x+=v;
 if(x||y)map.panBy([x,y],{duration:0});let b=0;if(h('q'))b-=95*dt*f;if(h('e'))b+=95*dt*f;if(b)map.setBearing(map.getBearing()+b);
 let p=0;if(h('t'))p+=60*dt;if(h('g'))p-=60*dt;if(p)map.setPitch(Math.max(0,Math.min(75,map.getPitch()+p)))}
addEventListener('keydown',e=>{navStep.sh=e.shiftKey});addEventListener('keyup',e=>{navStep.sh=e.shiftKey});
// Blickwinkel: Plan (senkrecht), Vogel, Iso (fast parallel, schräg über Eck), Nah
// Ausrichtung am Spielfeld: dann laufen Feldränder und Raster waagerecht und senkrecht über den Bildschirm
const fieldB=()=>{if(fieldB.v!=null)return fieldB.v;const L=(x,y)=>{const l=G2L(x,y);return toLL(l[0],l[1])},a=L(0,GH*CS/2),b=L(GW*CS,GH*CS/2),dx=(b[0]-a[0])*Math.cos(a[1]*Math.PI/180),dy=b[1]-a[1];return fieldB.v=-Math.atan2(dy,dx)*180/Math.PI};
const FOV0=36.87,PRESET={plan:{pitch:0,fov:FOV0},vogel:{pitch:48,fov:FOV0},iso:{pitch:55,fov:6,diag:1},nah:{pitch:72,fov:FOV0,zoom:18.3},strasse:{pitch:84,fov:58,zoom:18.9}};
function setFov(f){if(map.transform.fov===f)return;const z=map.getZoom();map.transform.fov=f;map.setZoom(z);map.triggerRepaint()}
function camPreset(n){flyStop();const P=PRESET[n];setFov(P.fov);const f=fieldB();let b=map.getBearing();if(P.diag)b=f+Math.round((b-f-45)/90)*90+45;
 camPreset.anim=true;map.once('moveend',()=>{camPreset.anim=false});map.easeTo({pitch:P.pitch,bearing:b,zoom:P.zoom?Math.max(map.getZoom(),P.zoom):map.getZoom(),duration:550,easing:t=>1-Math.pow(1-t,3)});
 document.querySelectorAll('#nav [data-n]').forEach(x=>{if(PRESET[x.dataset.n])x.setAttribute('aria-pressed',x.dataset.n===n)});camPreset.cur=n}
function navUI(){const e=$('nav');if(!e)return;$('sndBtn').onclick=()=>sndToggle();const H={rl:'q',rr:'e',tu:'t',td:'g'};
 e.addEventListener('pointerdown',ev=>{const b=ev.target.closest('[data-n]');if(!b)return;ev.preventDefault();const n=b.dataset.n;
  if(H[n]){held.add(H[n]);const up=()=>{held.delete(H[n]);removeEventListener('pointerup',up);removeEventListener('pointercancel',up)};addEventListener('pointerup',up);addEventListener('pointercancel',up)}
  else if(n==='zi')map.easeTo({zoom:map.getZoom()+.8,duration:220});else if(n==='zo')map.easeTo({zoom:map.getZoom()-.8,duration:220});
  else if(n==='nn')map.easeTo({bearing:fieldB(),duration:450});else if(n==='flug')flyToggle();else if(n==='undo')undoGo(true);else if(n==='redo')undoGo(false);else if(PRESET[n])camPreset(n);else if(n==='hh')$('navHelp').hidden=!$('navHelp').hidden});
 map.on('rotate',()=>{const c=e.querySelector('.cmp');if(c)c.style.transform=`rotate(${-map.getBearing()}deg)`});
 $('navHelp').onclick=ev=>{if(ev.target.closest('[data-close]'))$('navHelp').hidden=true};
 map.getCanvasContainer().addEventListener('pointerdown',()=>{$('navHelp').hidden=true});map.on('pitch',()=>{if(!camPreset.anim&&camPreset.cur&&Math.abs(map.getPitch()-PRESET[camPreset.cur].pitch)>3){if(camPreset.cur==='iso'||camPreset.cur==='strasse')setFov(FOV0);document.querySelectorAll('#nav [aria-pressed]').forEach(x=>x.setAttribute('aria-pressed','false'));camPreset.cur=null}});
 try{if(!localStorage.getItem('gs-navtip')){const h=$('navHelp');h.hidden=false;localStorage.setItem('gs-navtip','1');const t=setInterval(()=>{if(h.hidden){clearInterval(t);return}if(!h.matches(':hover')){h.hidden=true;clearInterval(t)}},12000)}}catch(_){}}
function tuneNav(){navUI();map.keyboard.disable();map.scrollZoom.disable();map.dragPan.enable(PANOPT);map.setMinZoom(13.6);map.setMaxZoom(19.2);
 {// Kamera bleibt beim Spielfeld (1,5 km Rand)
  const c=S0.c,xs=c.map(q=>q[0]),ys=c.map(q=>q[1]),a=toLL(Math.min(...xs)-1500,Math.min(...ys)-1500),b=toLL(Math.max(...xs)+1500,Math.max(...ys)+1500);map.setMaxBounds([a,b])}
 // eigenes Mausrad-Zoomen: weich (Ziel-Zoom, gedämpft im Bildtakt), zur Maus hin nur, wenn der Punkt unter der Maus nah ist; nahe am Horizont um die Bildmitte
 const cv=map.getCanvasContainer();cv.addEventListener('wheel',e=>{e.preventDefault();flyStop();const r=map.getCanvas().getBoundingClientRect(),px=[e.clientX-r.left,e.clientY-r.top];
  let d=e.deltaY*(e.deltaMode===1?33:e.deltaMode===2?400:1);d=Math.max(-160,Math.min(160,d));const z0=ZM.t==null?map.getZoom():ZM.t;ZM.t=Math.max(map.getMinZoom(),Math.min(map.getMaxZoom(),z0-d*(e.ctrlKey?.012:.0042)));
  let around=null;// Punkt unter der Maus nur, wenn er höchstens 1,6 Bildschirmhöhen (in Metern der Bildmitte) entfernt ist; sonst Bildmitte
  try{const ll=map.unproject(px),cl=map.getCenter(),a=toL(ll.lng,ll.lat),b=toL(cl.lng,cl.lat),dist=Math.hypot(a[0]-b[0],a[1]-b[1]),mpp=40075016*Math.cos(cl.lat*Math.PI/180)/(512*2**map.getZoom());
   if(dist<mpp*r.height*1.6)around=ll}catch(x){}
  ZM.a=around;ZM.p=px},{passive:false})}
const ZM={t:null,a:null};
function zoomStep(dt){if(ZM.t==null)return;const z=map.getZoom(),dz=ZM.t-z;if(Math.abs(dz)<.002){ZM.t=null;return}const nz=z+dz*Math.min(1,dt*14);
 if(ZM.a)map.easeTo({zoom:nz,around:ZM.a,duration:0});else map.setZoom(nz)}
// ---------- Eingabe ----------
let drag=null,hover=null;
// Zeiger: Ziehen oder Klick-Klick. Die Geste läuft fensterweit weiter, auch über den Leisten.
let gst=null;
function posAt(x,y){const r=map.getCanvas().getBoundingClientRect(),ll=map.unproject([x-r.left,y-r.top]),l=toL(ll.lng,ll.lat),g=L2G(l[0],l[1]);return[g[0]/CS,g[1]/CS]}
const cellOf=p=>[Math.floor(p[0]),Math.floor(p[1])];
function showTip(e,html){const t=$('tip');if(!html){t.hidden=true;return}t.hidden=false;t.innerHTML=html;t.style.left=e.clientX+16+'px';t.style.top=e.clientY+14+'px'}
function clearPrev(){drawPrev(null);if(prevMesh)drawRoadPrev(null);$('tip').hidden=true;map.triggerRepaint()}
function cancelGesture(){if(undoHold){undoHold=0;undoPost()}if(tool&&tool.k==='mess')messClear();gst=null;if(tool&&tool.stops)tool.stops=[];clearPrev();if(tool)$('toolInfo').textContent=tool.hint}
const KIND={rand:'Rand: Anschluss an das Berliner Netz',ende:'schließt an die Straße an',straße:'schließt an die Straße an'};
function updPrev(e){if(!tool)return;const p=posAt(e.clientX,e.clientY),c=cellOf(p);hover=c;
 if(tool.k==='road'){const free=e.shiftKey;
  if(!gst||!gst.a){const s=snapRoad(p,null,free);drawRoadPrev(null,[s]);showTip(e,s.kind&&KIND[s.kind]?KIND[s.kind]:'');return}
  let pl,marks;if(gst.phase==='bend'){pl=roadPlan(tool,gst.a,gst.b,clampF(p),true);marks=[{p:gst.a,kind:gst.ka},{p:gst.b,kind:gst.kb}]}
  else{const s=snapRoad(p,gst.a,free,gst.ang);pl=roadPlan(tool,gst.a,s.p,null,true);marks=[{p:gst.a,kind:gst.ka},s];gst.end=s}
  drawRoadPrev(pl,marks);const end=gst.phase==='bend'?null:gst.end;
  showTip(e,`<b>${fmtN(pl.len)} m</b> · ${dm(pl.cost)}${pl.bad?`<br><span class="bad">${pl.why}</span>`:end&&KIND[end.kind]?`<br>${KIND[end.kind]}`:''}${gst.phase==='bend'?'<br>Biegen, dann klicken':''}`);return}
 let pl;if(tool.k==='line')pl=planLine(c);else if(tool.k==='mess'){messMove(p,e);return}else if(tool.k==='sig')pl=sigPlan(c);else if(tool.brush&&BRUSHK[tool.k]){const R=brushRect(c);pl=planFor(tool,R[0],R[1])}else pl=planFor(tool,gst&&gst.a||c,c);drawPrev(pl);
 if(tool.k==='pruef'||tool.k==='dist'){const n=pl?pl.cells.filter(x=>x[2]).length:0;showTip(e,n?fmtHa(n)+(tool.k==='pruef'?(gst&&gst.a?' · loslassen: auswerten':' · ziehen'):''):'');map.triggerRepaint();return}
 showTip(e,pl&&pl.cost?dm(pl.cost)+(pl.best&&pl.best.length?` · ${pl.best.length} Haus${pl.best.length>1?'häuser':''} von 1959`.replace('Haushäuser','Häuser'):''):'');map.triggerRepaint()}
function roadUp(p,e,moved){const free=e.shiftKey;
 if(gst.phase==='bend'){const pl=roadPlan(tool,gst.a,gst.b,clampF(p),true);if(buildRoad(tool,pl))gst=null;return}
 const s=snapRoad(p,gst.a,free,gst.ang);
 if(!moved&&!gst.sticky){gst.sticky=true;$('toolInfo').textContent='Endpunkt klicken. Weiterklicken setzt die Straße fort; Esc oder Rechtsklick beendet.';return}
 if(Math.hypot(s.p[0]-gst.a[0],s.p[1]-gst.a[1])<.6){if(!moved){gst=null;$('toolInfo').textContent=tool.hint}return}
 if(tool.curve){gst.b=s.p;gst.kb=s.kind;gst.phase='bend';$('toolInfo').textContent='Jetzt die Maus bewegen, um die Straße zu biegen, und klicken. Esc bricht ab.';return}
 const pl=roadPlan(tool,gst.a,s.p,null,true);
 if(buildRoad(tool,pl)){const chain=gst.sticky&&!(s.kind&&s.kind!=='winkel');gst=chain?{a:s.p,ka:s.kind,ang:endAng(pl.P),sticky:true}:null;if(!gst)$('toolInfo').textContent=tool.hint}
 else if(!gst.sticky)gst=null}
function bindPointer(){const cv=map.getCanvasContainer(),cvs=map.getCanvas();
 cv.addEventListener('pointerdown',e=>{flyStop();if(!tool||e.button!==0||!e.isPrimary)return;const p=posAt(e.clientX,e.clientY);
  if(tool.k==='serv'||tool.k==='line'||tool.k==='mess'||tool.k==='sig'){gst={tap:[e.clientX,e.clientY]};return}
  if(gst&&(gst.sticky||gst.phase==='bend')){gst.down=[e.clientX,e.clientY];gst.moved=false;return}
  if(tool.k==='road'){const s=snapRoad(p,null,e.shiftKey);gst={a:s.p,ka:s.kind,ang:s.ang,down:[e.clientX,e.clientY],moved:false}}
  else if(tool.brush&&BRUSHK[tool.k]){gst={brush:1,last:null};undoPush();undoHold=1;brushAt(cellOf(p))}
  else gst={a:cellOf(p),down:[e.clientX,e.clientY],moved:false};updPrev(e)});
 addEventListener('pointermove',e=>{if(!tool||!e.isPrimary)return;if(gst&&gst.brush){brushAt(cellOf(posAt(e.clientX,e.clientY)));updPrev(e);return}if(gst&&gst.down&&Math.hypot(e.clientX-gst.down[0],e.clientY-gst.down[1])>6)gst.moved=true;
  if(gst&&gst.tap&&Math.hypot(e.clientX-gst.tap[0],e.clientY-gst.tap[1])>10)gst=null;
  if(e.target===cvs||gst&&(gst.a||gst.phase))updPrev(e);else if(!gst){clearPrev()}});
 addEventListener('pointerup',e=>{if(!tool||!gst||e.button!==0||!e.isPrimary)return;const p=posAt(e.clientX,e.clientY),c=cellOf(p);if(gst.brush){gst=null;undoHold=0;undoPost();updPrev(e);return}
  if(gst.tap){gst=null;if(!inG(c[0],c[1]))return;if(tool.k==='serv')apply(tool,c,c);else if(tool.k==='mess')messClick(p);else if(tool.k==='sig')sigClick(c);else lineClick(c);if(tool)updPrev(e);return}
  if(!gst.down)return;const moved=gst.moved;gst.down=null;
  if(tool.k==='road')roadUp(p,e,moved);
  else{if(!moved&&!gst.sticky){gst.sticky=true;$('toolInfo').textContent='Zweiten Eckpunkt klicken. Esc bricht ab.';return}apply(tool,gst.a,c);gst=null;$('toolInfo').textContent=tool.hint}
  if(tool)updPrev(e)});
 addEventListener('pointercancel',()=>{if(gst&&!gst.sticky)cancelGesture()});
 cv.addEventListener('contextmenu',e=>{if(tool&&(gst||tool.stops&&tool.stops.length)){e.preventDefault();cancelGesture()}})}

function cellAt(e){const ll=map.unproject([e.point.x,e.point.y]);const l=toL(ll.lng,ll.lat),g=L2G(l[0],l[1]);return[Math.floor(g[0]/CS),Math.floor(g[1]/CS)]}
function setTool(t){if(t&&!unlocked(t.id)){toast('Noch nicht freigeschaltet: '+lockText(t.id));return}if(t&&BRUSHK[t.k]&&t.brush==null)t.brush=brushPref[t.k]||0;if(tool&&tool.k==='mess'&&(!t||t.k!=='mess'))messClear();tool=t;gridUpd();dirty.zones=1;drag=null;gst=null;clearPrev();document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',t&&b.dataset.tool===t.id?'true':'false'));
 if(map.doubleClickZoom)map.doubleClickZoom[t?'disable':'enable']();
 if(t){map.dragPan.disable();map.getCanvas().style.cursor='crosshair'}else{map.dragPan.enable(PANOPT);map.getCanvas().style.cursor=''}
 $('toolInfo').textContent=t?t.hint:'';toolOpts();drawRoads();map.triggerRepaint();if(t&&(t.k==='pruef'||t.k==='mess'||t.k==='dist')&&!PL.on)planer(true);else if(PL.on)planerUI()}
function onMove(e){const c=cellAt(e);if(!tool){hover=c;tip(c,e)}}
function tip(c,e){const t=$('tip');if(!inG(c[0],c[1])){t.hidden=true;return}const k=idx(c[0],c[1]);let s='';
 if(view==='echt'&&realCell[k]){const o=REAL[realCell[k]-1],Y=cmpYear();if(realSure(o,Y)||realMaybe(o,Y)){t.hidden=false;t.innerHTML=`<b>Echt:</b> ${esc(o.fn||'Gebäude')}, ${o.g} Geschoss${o.g>1?'e':''}<br>${o.undat?'Baujahr unbekannt':o.von===o.bis?'gebaut '+o.von:'gebaut zwischen '+o.von+' und '+o.bis} <span class="mute">(${o.q})</span>${o.adr?'<br><span class="mute">'+esc(o.adr.split(';')[0])+'</span>':''}`;t.style.left=e.point.x+16+'px';t.style.top=e.point.y+12+'px';return}}
 if(blocked[k]===2)s='Jenseits der Landesgrenze (DDR). Hier endet West-Berlin.';else if(blocked[k]===1){const o=bestAt(k);if(o){t.hidden=false;t.innerHTML=bestText(o);t.style.left=e.point.x+16+'px';t.style.top=e.point.y+12+'px';return}s='Bestand 1959: Hier steht schon ein Haus.'}
 else if(S.bld[k]){const b=S.B.find(x=>x.id===S.bld[k]);s=b.s?SERV[b.s].n:FORM[b.z][b.lvl].n}
 else if(S.zone[k])s=ZONE[S.zone[k]].n+(roadSideAny(k)?'':' – keine angebundene Straße in der Nähe');
 {const L=lineAt(c);if(L&&(view==='bus'||!S.bld[k]))s=lname(L)+(L.stops.some(q=>Math.abs(q%GW-c[0])<=1&&Math.abs(((q/GW)|0)-c[1])<=1)?' · Haltestelle':'')+(L.ok?'':' · unterbrochen')+' – klicken für Takt und Fahrgäste'}
 if(view==='luecke'&&resCell(k)){const m=DER.miss[k],f=MISS.filter((_,x)=>m>>x&1).map(x=>x[1]);s=(s?s+' · ':'')+(f.length?'fehlt: '+f.join(', '):'gut versorgt')}
 if(view==='wert'&&blocked[k]!==2)s=(s?s+' · ':'')+'Bodenwert '+DER.wert[k]+' von 100 (Spielwert)';
 {const d=distOf(k);if(d&&(view==='bezirk'||PL.on))s=(s?s+' · ':'')+d.n+Object.keys(POL).filter(p=>d.p[p]).map(p=>', '+POL[p].n).join('')}
 if(rand69[k]&&blocked[k]!==2)s=(s?s+' · ':'')+'Luftbild hier von 1969, nicht 1959';
 if(!s){t.hidden=true;return}t.hidden=false;t.textContent=s;t.style.left=e.point.x+16+'px';t.style.top=e.point.y+12+'px'}
function bind(){map.on('mousemove',onMove);map.on('mouseout',()=>{$('tip').hidden=true;drawPrev(null);map.triggerRepaint()});
 bindPointer();tuneNav();
 map.on('click',e=>{if(tool)return;const c=cellAt(e);if(!inG(c[0],c[1]))return;const lh=lineAt(c);if(lh&&(view==='bus'||!S.bld[idx(c[0],c[1])])){selectLine(lh);return}const id=S.bld[idx(c[0],c[1])];select(id?S.B.find(b=>b.id===id):null)});
 document.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;const k=e.key;if(FLY&&!e.ctrlKey&&!e.metaKey&&k!=='Shift')flyStop();if((e.ctrlKey||e.metaKey)&&(k==='z'||k==='Z'||k==='y'||k==='Y')){e.preventDefault();undoGo(!(k==='y'||k==='Y'||e.shiftKey));return}if((k==='p'||k==='P')&&!e.ctrlKey&&!e.metaKey&&!e.altKey){planer();return}
  if(k==='Escape'){if(tool&&(gst||tool.stops&&tool.stops.length))cancelGesture();else{setTool(null);select(null)}}
  else if((k==='c'||k==='C')&&tool&&tool.k==='road'){setCurve(!tool.curve)}else if(k==='Enter'&&tool&&tool.k==='line'){e.preventDefault();finishLine()}else if(k===' '){e.preventDefault();setSpeed(speed?0:(setSpeed.last||4))}else if(k.length===1&&k>='1'&&k<='6')setSpeed(+k);else if(k==='m'||k==='M')sndToggle();
  else if(k==='r'||k==='R'){if(tool&&tool.k==='serv'){tool.rot=!tool.rot;if(hover)drawPrev(planFor(tool,hover,hover));map.triggerRepaint()}}
  else if(NAVK[k.length===1?k.toLowerCase():k]){if(!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();held.add(k.length===1?k.toLowerCase():k)}}
  else if(k==='b'||k==='B')setTool(TOOLS.find(t=>t.id==='bull'))});
 document.addEventListener('keyup',e=>{const k=e.key;held.delete(k.length===1?k.toLowerCase():k);if(k==='Shift')held.delete('shift')});addEventListener('blur',()=>held.clear());
 // Mittlere Maustaste verschiebt immer, auch mit Werkzeug
 {const cv=map.getCanvasContainer();let mm=null;cv.addEventListener('pointerdown',e=>{if(e.button===1){e.preventDefault();mm=[e.clientX,e.clientY];cv.setPointerCapture(e.pointerId)}});
  cv.addEventListener('pointermove',e=>{if(!mm)return;map.panBy([mm[0]-e.clientX,mm[1]-e.clientY],{duration:0});mm=[e.clientX,e.clientY]});
  cv.addEventListener('pointerup',e=>{if(e.button===1)mm=null});cv.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault()})}
 document.addEventListener('keydown',e=>{if(e.key===' '&&tool)map.dragPan.enable(PANOPT)});document.addEventListener('keyup',e=>{if(e.key===' '&&tool)map.dragPan.disable()})}
// ---------- Werkzeuge ----------
const TOOLS=[
 {id:'pruef',cat:'Planen',k:'pruef',n:'Fläche prüfen',d:'Was passt hierhin?',hint:'Fläche aufziehen: Größe, freies Bauland und wie viele Wohnungen und Menschen je Bauform hineinpassen (Spielregeln). Ergebnis im Planer.'},
 {id:'mess',cat:'Planen',k:'mess',n:'Messen',d:'Strecke und Fläche',hint:'Punkte klicken: Strecke. Den Startpunkt wieder anklicken: Fläche. Esc löscht.'},
 {id:'dist',cat:'Planen',k:'dist',n:'Bezirke',d:'Gebiete mit eigenen Regeln',hint:'Fläche aufziehen oder mit dem Pinsel malen: Bezirk zuweisen. Regeln wie Tempo 30 oder keine Hochhäuser im Planer setzen.'},
 {id:'road1',cat:'Straßen',k:'road',v:1,n:'Straße',d:'40.000 DM je 10 m',hint:'Ziehen oder Anfang und Ende klicken, weiterklicken setzt fort. Rastet an Straßen und am Rand ein (Umschalt: frei). Anschluss nur über den Rand des Spielfelds.'},
 {id:'curve1',hide:1,cat:'Straßen',k:'road',v:1,curve:1,n:'Straße, geschwungen',d:'ziehen, dann biegen',hint:'Ziehen von Anfang bis Ende, loslassen, dann die Maus bewegen, um die Straße zu biegen, und klicken.'},
 {id:'road2',cat:'Straßen',k:'road',v:2,n:'Hauptstraße',d:'90.000 DM je 10 m · mehr Verkehr, laut',hint:'Hauptstraße: trägt mehr Verkehr, ist aber laut. Ziehen oder Anfang und Ende klicken; rastet an Straßen und am Rand ein (Umschalt: frei).'},
 {id:'curve2',hide:1,cat:'Straßen',k:'road',v:2,curve:1,n:'Hauptstraße, geschwungen',d:'ziehen, dann biegen',hint:'Ziehen, loslassen, biegen, klicken.'},
 {id:'up',cat:'Straßen',k:'up',v:1,n:'Aufwerten',d:'Straße ↔ Hauptstraße',hint:'Über Straßen ziehen oder klicken: ganze Abschnitte zur Hauptstraße aufwerten (Preisunterschied) oder abstufen. Hauptstraßen tragen mehr als doppelt so viel Verkehr, sind aber laut.'},
 {id:'sig',cat:'Straßen',k:'sig',n:'Ampel',d:'60.000 DM je Kreuzung',hint:'Kreuzung anklicken: Ampel setzen oder entfernen. Mit Ampel staut es sich an vollen Kreuzungen weniger, dafür warten Autos bei Rot.'},
 {id:'z1',cat:'Zonen',k:'zone',v:1,n:'Wohnen: Häuser',d:'Einfamilien- bis Reihenhäuser',hint:'Fläche aufziehen. Ausweisen geht nur bis 40 m neben Straßen. Gebaut wird, wenn Nachfrage da ist.'},
 {id:'z2',cat:'Zonen',k:'zone',v:2,n:'Wohnen: Großsiedlung',d:'Zeile, Scheibe, Punkthochhaus',hint:'Großsiedlung: wächst von Zeilenbau über Hochhausscheibe zum Punkthochhaus. Braucht Fernwärme, für die höchste Stufe U-Bahn.'},
 {id:'z3',cat:'Zonen',k:'zone',v:3,n:'Läden',d:'Einkauf in der Nähe',hint:'Läden versorgen die Wohnungen im Umkreis von 500 m und brauchen Kundschaft.'},
 {id:'z4',cat:'Zonen',k:'zone',v:4,n:'Büros',d:'Arbeitsplätze',hint:'Büros bringen Arbeitsplätze und Gewerbesteuer.'},
 {id:'z0',cat:'Zonen',k:'zone',v:0,n:'Zone aufheben',d:'',hint:'Fläche aufziehen: Zonen entfernen. Gebäude bleiben stehen.'},
 ...Object.entries(SERV).map(([id,s])=>({id:'s_'+id,cat:s.metro?'U-Bahn':id==='park'?'Grün':'Dienste',k:'serv',v:id,n:s.n,d:`${money(s.k)}${s.r?', Reichweite '+s.r+' m':''}`,hint:`${s.n} setzen: klicken. R dreht. Braucht eine Straße am Rand.${s.metro?' Muss auf einem U-Bahn-Tunnel stehen.':''}`})),
 {id:'tree',cat:'Grün',k:'tree',n:'Bäume pflanzen',d:'1.500 DM je Baum',hint:'Fläche aufziehen: Bäume auf freie Felder setzen (nicht auf Zonen). Sie wachsen mit der Zeit, dämpfen Lärm und machen Wohnungen in der Nähe beliebter.'},
 {id:'metro',cat:'U-Bahn',k:'metro',n:'U-Bahn-Tunnel',d:'200.000 DM je 10 m',hint:'Ziehen: Tunnel bauen. Anschluss an das Berliner U-Bahn-Netz nur am Nordrand (Richtung Britz und Neukölln).'},
 {id:'bus',cat:'Bus und Tram',k:'line',v:'bus',n:'Buslinie',d:'20.000 DM je Haltestelle',hint:'Haltestellen nacheinander auf Straßen klicken. Zum Abschließen die letzte noch einmal klicken oder Enter. Esc verwirft. Volle Wirkung nur mit Anschluss: bis an den Rand oder zu einem U-Bahnhof.'},
 {id:'tram',cat:'Bus und Tram',k:'line',v:'tram',n:'Straßenbahnlinie',d:'nur Hauptstraßen · Gleis 150.000 DM je 10 m',hint:'Haltestellen nacheinander auf Hauptstraßen klicken, das Gleis wird mitgebaut. Zum Abschließen die letzte noch einmal klicken oder Enter. Esc verwirft.'},
 {id:'bull',cat:'Abriss',k:'bull',n:'Abreißen',d:'Straßen, Gebäude, Bestand 1959',hint:'Fläche aufziehen oder zwei Ecken klicken: alles darin abreißen. Häuser von 1959 kosten je nach Größe; Straßen bringen ein Viertel der Kosten zurück.'},
 {id:'bullm',cat:'Abriss',k:'bull',metro:1,n:'Tunnel entfernen',d:'',hint:'Fläche aufziehen: auch U-Bahn-Tunnel entfernen.'}];
const VIEWS=[['normal','Normal'],['echt','Echte Bebauung'],['hh','Haushalte'],['baum','Bäume'],['glueck','Zufriedenheit'],['verkehr','Verkehr'],['schule','Schulen'],['kita','Kitas'],['park','Parks'],['laden','Läden'],['heiz','Fernwärme'],['feuer','Feuerwachen'],['ubahn','U-Bahn'],['bus','Bus und Tram'],['gelaende','Gelände (heute)'],['plan','Planung'],['wert','Bodenwert'],['laerm','Lärm'],['fuss','Zu Fuß'],['luecke','Versorgungslücken'],['bezirk','Bezirke']];
// ---------- Oberfläche ----------
const ICP={'Planen':'M4 4h16v16H4zM4 9.3h16M4 14.6h16M9.3 4v16M14.6 4v16','Straßen':'M8 21 10.5 3M16 21 13.5 3M12 6v1.5M12 11v2M12 17v2','Zonen':'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z','Dienste':'M3 21h18M5 21V10l7-5 7 5v11M10 21v-5h4v5M12 5V2.5h3',
 'Grün':'M12 22v-7M12 2.5c-3.2 0-5.5 2.6-5.5 5.6 0 .8.2 1.6.5 2.3A3.8 3.8 0 0 0 8.5 17h7a3.8 3.8 0 0 0 1.5-6.6c.3-.7.5-1.5.5-2.3 0-3-2.3-5.6-5.5-5.6z','U-Bahn':'M7 3h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM4 10h16M8 21l2-4M16 21l-2-4M8 13.5h.01M16 13.5h.01',
 'Bus und Tram':'M6 3h12a2 2 0 0 1 2 2v12H4V5a2 2 0 0 1 2-2zM4 11h16M7 20v-3M17 20v-3M7.5 14h.01M16.5 14h.01','Abriss':'M3 20h12M5 20v-4h8v4M13 16l3-7 4 1-1 4M9 16l2-6h3','tree':'M12 22v-7M12 2.5c-3.2 0-5.5 2.6-5.5 5.6 0 .8.2 1.6.5 2.3A3.8 3.8 0 0 0 8.5 17h7a3.8 3.8 0 0 0 1.5-6.6c.3-.7.5-1.5.5-2.3 0-3-2.3-5.6-5.5-5.6z',
 'x':'M5 5l14 14M19 5 5 19','metro':'M3 14h18M6 14V9a6 6 0 0 1 12 0v5M3 19h18','park':'M5 20h14M8 20v-5M16 20v-6M8 6a3.5 3.5 0 1 0 0 9 3.5 3.5 0 0 0 0-9zM16 5a4 4 0 1 0 0 9 4 4 0 0 0 0-9z'};
const icon=(k,c)=>`<svg class="ic" viewBox="0 0 24 24"${c?` style="color:${c}"`:''}><path d="${ICP[k]||ICP.Dienste}"/></svg>`;
function toolSw(t){if(t.k==='zone')return t.v?`<i class="tsw" style="background:rgb(${ZONE[t.v].col});border-color:rgba(0,0,0,.15)"></i>`:`<i class="tsw">${icon('x')}</i>`;
 if(t.k==='road')return`<i class="tsw" style="background:${t.v===2?'#e8c15a':'#cfd3da'};color:#2a2d33">${icon('Straßen')}</i>`;
 if(t.k==='tree')return`<i class="tsw">${icon('tree','#2e9e5b')}</i>`;if(t.k==='metro')return`<i class="tsw">${icon('metro','#1f62b8')}</i>`;
 if(t.k==='line'){const c=t.v==='tram'?'#c0392b':'#a6206a';return`<i class="tsw">${icon(t.v==='tram'?'U-Bahn':'Bus und Tram',c)}</i>`}
 if(t.k==='serv'){const k=t.v==='park'?'park':SERV[t.v].metro?'U-Bahn':'Dienste';return`<i class="tsw">${icon(k)}</i>`}
 if(t.k==='bull')return`<i class="tsw">${icon(t.metro?'metro':'Abriss','#c0392b')}</i>`;return`<i class="tsw">${icon(t.cat)}</i>`}
function setTab(k){document.querySelectorAll('#side [data-tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===k));document.querySelectorAll('#side [data-pane]').forEach(p=>p.hidden=p.dataset.pane!==k);if(k==='log'&&$('logDot'))$('logDot').hidden=true;$('side').querySelector('.panes').scrollTop=0}
function buildUI(){const cats=[...new Set(TOOLS.map(t=>t.cat))];
 $('cats').innerHTML=cats.map(c=>`<button type="button" data-cat="${c}" aria-pressed="false">${icon(c)}${c}</button>`).join('');
 $('side').querySelector('.tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b)setTab(b.dataset.tab)};
 {const T=$('top'),f=()=>document.documentElement.style.setProperty('--topH',T.offsetHeight+'px');f();new ResizeObserver(f).observe(T)}
 $('cats').onclick=e=>{const b=e.target.closest('[data-cat]');if(!b)return;const on=b.getAttribute('aria-pressed')!=='true';document.querySelectorAll('[data-cat]').forEach(x=>x.setAttribute('aria-pressed',x===b&&on));
  $('tools').hidden=!on;renderTools(b.dataset.cat);if(on&&b.dataset.cat==='Planen'&&!PL.on)planer(true)};
 $('tools').onclick=e=>{const b=e.target.closest('[data-tool]');if(!b)return;const t=TOOLS.find(x=>x.id===b.dataset.tool);setTool(tool&&tool.id===t.id?null:Object.assign({},t))};
 $('views').innerHTML=VIEWS.map(([k,n])=>`<button type="button" data-view="${k}" aria-pressed="${k===view}">${n}</button>`).join('');
 $('views').onclick=e=>{const b=e.target.closest('[data-view]');if(b)setView(b.dataset.view)};
 $('speed').onclick=e=>{const b=e.target.closest('[data-s]');if(b)setSpeed(+b.dataset.s)};
 $('cmpMode').onclick=e=>{const b=e.target.closest('[data-m]');if(!b)return;cmpMode=b.dataset.m;document.querySelectorAll('#cmpMode [data-m]').forEach(x=>x.setAttribute('aria-pressed',x===b));cmpUI();echtLayers();map.triggerRepaint()};
 $('kidc').onmousemove=kidHover;$('kidc').onmouseleave=kidHover;
 $('tax').oninput=e=>{S.tax=+e.target.value;$('taxL').textContent=S.tax+' %';ui()};
 $('newGame').onclick=()=>chooser(true);$('slotsBtn').onclick=()=>saveDialog();$('shareBtn').onclick=()=>shareDialog();
 $('pTog').onclick=()=>document.body.classList.toggle('pc');
 $('viewBox').insertAdjacentHTML('beforeend','<p class="vopt seg"><button type="button" data-lbl aria-pressed="true">Namen</button><button type="button" data-tint aria-pressed="true" title="Acker, Gärten, Wald: aus dem Luftbild geschätzt, nicht historisch">Einfärbung (Deutung)</button><button type="button" data-old aria-pressed="true" title="Baumkronen aus dem Luftbild 1959 erkannt, Höhe geschätzt">Bäume 1959 (Deutung)</button></p>');document.querySelector('[data-old]').onclick=()=>setOld(!oldOn);$('viewBox').insertAdjacentHTML('beforeend','<p class="vopt seg" aria-label="Tageszeit"><button type="button" data-tod="tag" aria-pressed="true">Tag</button><button type="button" data-tod="abend" aria-pressed="false">Abend</button><button type="button" data-tod="nacht" aria-pressed="false">Nacht</button><button type="button" data-tod="lauf" aria-pressed="false" title="Ein Tag in drei Minuten">Ablauf</button><button type="button" data-seas aria-pressed="true" title="Echte Tageswerte 1960–1999, DWD Berlin-Tempelhof: Schnee, Regen, Wolken, Temperatur">Wetter (echt)</button></p>');document.querySelectorAll('[data-tod]').forEach(b=>b.onclick=()=>setTod(b.dataset.tod));document.querySelector('[data-seas]').onclick=()=>setSeason(!seasOn);document.querySelector('[data-lbl]').onclick=()=>setLabels(!lblOn);document.querySelector('[data-tint]').onclick=()=>setTint(!tintOn);
 $('goalChip').onclick=()=>{document.body.classList.add('pc');setTab('stadt')}}
function renderTools(cat){$('tools').innerHTML=TOOLS.filter(t=>t.cat===cat&&!t.hide).map(t=>{const u=unlocked(t.id);return`<button type="button" data-tool="${t.id}" aria-pressed="${tool&&tool.id===t.id}"${u?'':' aria-disabled="true"'}>${toolSw(t)}<b>${t.n}</b><span>${u?t.d:lockText(t.id)}</span></button>`}).join('')}
const LEG0=document.getElementById('legend')?document.getElementById('legend').innerHTML:'';
function legend(){const e=$('legend');if(!e)return;const DL=derLegend();const ha=n=>(n*CS*CS/1e4).toLocaleString('de-DE',{maximumFractionDigits:0})+' ha';e.innerHTML=DL[view]?DL[view]:view==='verkehr'?`<span style="flex-basis:100%"><i style="background:linear-gradient(90deg,rgb(51,191,77),rgb(230,140,60),rgb(255,51,51));width:70px"></i> frei bis voll</span><span style="flex-basis:100%">${jamUI.n?jamUI.n+(jamUI.n>1?' Engstellen':' Engstelle')+' markiert. ':''}Abhilfe: zur Hauptstraße aufwerten, Ampel an vollen Kreuzungen, zweite Zufahrt vom Rand, Bus und U-Bahn.</span>`:view==='plan'?`<span><i style="background:rgb(70,200,115)"></i>frei, an Straße: sofort bebaubar · ${ha(PLAN.fA)}</span><span><i style="background:rgb(226,236,214)"></i>frei, ohne Straße · ${ha(PLAN.fB)}</span><span><i style="background:rgb(150,112,84)"></i>Häuser von 1959 (Abriss kostet) · ${ha(PLAN.bA)}</span><span><i style="background:rgb(38,40,46)"></i>Straße</span><span><i style="background:repeating-linear-gradient(45deg,#6b2f2a 0 3px,#3a2422 3px 6px)"></i>DDR, nicht bebaubar</span><span style="flex-basis:100%">Raster: dünn 10 m (ein Feld), kräftig 100 m. Bäume von 1959 stehen nicht im Weg, sie werden beim Bauen abgeräumt.</span>`:view==='gelaende'?`<span style="flex-basis:100%"><i style="background:linear-gradient(90deg,#286e82,#78a578,#cdbe78,#aa6e46);width:60px"></i> ${GEO?GEO.lo.toLocaleString('de-DE'):'35'} bis ${GEO?GEO.hi.toLocaleString('de-DE'):'46'} m über NHN</span><span style="flex-basis:100%">Höhenlinien alle 1 m, kräftig alle 5 m. Heutiges Gelände (DGM1 2025, Geoportal Berlin), geglättet; nicht der Stand von 1959.</span>`:view==='echt'?'<span><i class="ol"></i>echt, Baujahr aus Luftbild oder Denkmalliste</span><span><i class="ol dash"></i>Baujahr abgeleitet oder noch offen</span><span><i style="background:#2e9e5b"></i>dein Haus steht wie echt</span><span><i style="background:#9a9a9a"></i>woanders</span>':view==='hh'?HT.map((h,i)=>`<span><i style="background:var(${HCOL[i]})"></i>${h.n}</span>`).join('')+'<span><i style="background:#9a9a9a"></i>leer</span><span style="flex-basis:100%">Farbe: häufigste Haushaltsart im Haus</span>':view==='bus'?'<span><i style="background:rgb(19,138,126)"></i>Haltestelle in der Nähe (kräftiger: dichter Takt, mit Anschluss)</span>'+(S.lines||[]).map(L=>`<span><i style="background:${hex(LCOL[L.col])}"></i>${lname(L)}${L.ok?'':' (unterbrochen)'}</span>`).join(''):LEG0;const pl=$('plLeg');if(pl)pl.innerHTML=e.innerHTML}
function setCurve(v){if(!tool||tool.k!=='road')return;tool.curve=!!v;gst=null;clearPrev();toolOpts()}
function toolOpts(){const e=$('toolOpts');if(!e)return;if(!tool){e.hidden=true;return}let h='';
 if(tool.k==='road')h=`<button type="button" data-o="0" aria-pressed="${!tool.curve}">Gerade</button><button type="button" data-o="1" aria-pressed="${!!tool.curve}">Geschwungen <kbd>C</kbd></button>`;
 else if(tool.k==='up')h=`<button type="button" data-u="1" aria-pressed="${tool.v!==-1}">Aufwerten</button><button type="button" data-u="-1" aria-pressed="${tool.v===-1}">Abstufen</button>`;
 if(tool.k==='dist')h=distOpts();
 if(BRUSHK[tool.k])h+=(h?'<i class="osep"></i>':'')+[[0,'Fläche aufziehen'],[1,'Pinsel 10 m'],[3,'30 m'],[5,'50 m'],[9,'90 m']].map(([v,n])=>`<button type="button" data-b="${v}" aria-pressed="${(tool.brush||0)===v}">${n}</button>`).join('');
 if(!h){e.hidden=true;return}e.hidden=false;e.innerHTML=h;
 e.onclick=ev=>{const b=ev.target.closest('button');if(!b||!tool)return;if(b.dataset.o!=null)setCurve(b.dataset.o==='1');else if(b.dataset.b!=null){tool.brush=+b.dataset.b;brushPref[tool.k]=tool.brush;gst=null;clearPrev();toolOpts()}else if(b.dataset.u!=null){tool.v=+b.dataset.u;clearPrev();toolOpts()}else distClick(b)}}
function setSpeed(s){if(s&&!DAY_MS[s])return;if(s)setSpeed.last=s;const was=speed;speed=s;if(was&&was<=2&&!(s&&s<=2)&&TOD[todMode]!=null){todT=TOD[todMode];applyLight(1)}if(S&&$('date'))$('date').textContent=dateTxt();document.querySelectorAll('[data-s]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.s===s))}
const MON=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
function dateOf(d){const t=new Date(D0+Math.floor(d)*864e5);return{m:t.getUTCMonth(),y:t.getUTCFullYear(),day:t.getUTCDate()}}
function ui(){const dt=dateOf(S.day);$('date').textContent=dateTxt();$('pop').textContent=(stat.pop||0).toLocaleString('de-DE');
 $('money').textContent=money(S.money);$('money').classList.toggle('neg',S.money<0);$('bal').textContent=(stat.bal>=0?'+':'')+money(stat.bal||0)+' / Monat';$('bal').classList.toggle('neg',(stat.bal||0)<0);
 const D=demand();for(const[z,id]of[[1,'dR'],[3,'dC'],[4,'dO']]){const v=D[z];const e=$(id);e.style.width=Math.min(50,Math.abs(v)*50)+'%';e.classList.toggle('neg',v<0)}
 $('jobs').textContent=((stat.jobsShop||0)+(stat.jobsOffice||0)).toLocaleString('de-DE');
 const inc=stat.inc||{},out=stat.out||{};
 $('budget').innerHTML=Object.entries(inc).map(([k,v])=>`<span>${k}</span><b class="pos">+${dm(v)}</b>`).join('')+Object.entries(out).map(([k,v])=>`<span>${k}</span><b>−${dm(v)}</b>`).join('');
 $('stats').innerHTML=`<span>Wohnungen belegt</span><b>${S.B.filter(b=>!b.s&&b.z<=2&&b.occ>0).length.toLocaleString('de-DE')} Häuser</b><span>Schulplätze</span><b>${(stat.seats||0).toLocaleString('de-DE')} für ${(stat.kids||0).toLocaleString('de-DE')} Kinder</b><span>Unzufrieden</span><b>${Math.round((stat.unhappy||0)*100)} %</b><span>Autos unterwegs</span><b>${cars.length}</b>${S.lines&&S.lines.length?`<span>Fahrgäste Bus und Tram</span><b>${fmtN(stat.riders||0)}</b>`:''}`;
 hhUI();if(!ui.y||ui.y!==cmpYear()||S.day%90<30){ui.y=cmpYear();cmpUI();echtLayers()}goalUI();$('log').innerHTML=S.log.slice(-8).reverse().map(l=>`<li><span>${l[0]}</span> ${l[1]}</li>`).join('');spark();if(sel)select(sel);else if(selL&&S.lines.includes(selL))selectLine(selL);mileUI();budUI()}
const HCOL=['--h0','--h1','--h2','--h3'];
function hhBar(c){const t=c.reduce((a,v)=>a+v,0);if(!t)return'<div class="hhbar empty"></div>';return'<div class="hhbar">'+c.map((v,i)=>v?`<i style="flex:${v};background:var(${HCOL[i]})" title="${HT[i].n}: ${fmtN(v)} Haushalte (${Math.round(v/t*100)} %)"></i>`:'').join('')+'</div>'}
function hhUI(){const c=stat.hh||[0,0,0,0],K=stat.K||{},t=c.reduce((a,v)=>a+v,0);
 $('hhBar').innerHTML=hhBar(c);$('hhLeg').innerHTML=c.map((v,i)=>`<span><i style="background:var(${HCOL[i]})"></i>${HT[i].n} <b>${t?Math.round(v/t*100):0} %</b></span>`).join('');
 $('hhStats').innerHTML=`<span>Haushalte</span><b>${fmtN(t)}</b><span>Personen je Haushalt</span><b>${t?((stat.pop||0)/t).toLocaleString('de-DE',{maximumFractionDigits:1}):'–'}</b><span>Kinder im Kita-Alter</span><b${(K.kita||0)>(stat.kitaPl||0)*1.05&&K.kita>20?' class="neg"':''}>${fmtN(K.kita||0)} für ${fmtN(stat.kitaPl||0)} Plätze</b><span>Kinder im Schulalter</span><b${(K.schule||0)>(stat.seats||0)*1.05&&K.schule>20?' class="neg"':''}>${fmtN(K.schule||0)} für ${fmtN(stat.seats||0)} Plätze</b><span>Weggezogen im Monat</span><b>${fmtN(S.moved||0)} Haushalte</b>`;kidChart()}
function kidChart(){const c=$('kidc'),x=c.getContext('2d'),h=S.hist.filter(r=>r.length>4),W=c.width,Hh=c.height;x.clearRect(0,0,W,Hh);const lg=$('kidLeg');
 const cs=getComputedStyle(document.body),col=[cs.getPropertyValue('--k0').trim(),cs.getPropertyValue('--k1').trim()],last=h[h.length-1]||[0,0,0,0,0];
 lg.innerHTML=[['Kita-Alter',3],['Schulalter',4]].map(([n,i],j)=>`<span><i style="background:${col[j]}"></i>${n} <b>${fmtN(last[i])}</b></span>`).join('');
 kidChart.h=h;if(h.length<2)return;const m=Math.max(50,...h.map(r=>Math.max(r[3],r[4])));
 x.strokeStyle=cs.getPropertyValue('--rule');x.lineWidth=1;x.beginPath();x.moveTo(0,Hh-1);x.lineTo(W,Hh-1);x.stroke();
 [3,4].forEach((i,j)=>{x.strokeStyle=col[j];x.lineWidth=4;x.lineJoin='round';x.beginPath();h.forEach((r,n)=>{const px=n/(h.length-1)*(W-8)+4,py=Hh-4-r[i]/m*(Hh-12);n?x.lineTo(px,py):x.moveTo(px,py)});x.stroke()});
 if(kidChart.hx!=null){const n=Math.round(kidChart.hx*(h.length-1)),px=n/(h.length-1)*(W-8)+4;x.strokeStyle=cs.getPropertyValue('--mute');x.lineWidth=2;x.beginPath();x.moveTo(px,0);x.lineTo(px,Hh);x.stroke();
  [3,4].forEach((i,j)=>{const py=Hh-4-h[n][i]/m*(Hh-12);x.fillStyle=col[j];x.strokeStyle=cs.getPropertyValue('--panel2');x.lineWidth=4;x.beginPath();x.arc(px,py,8,0,7);x.stroke();x.fill()})}}
function kidHover(e){const c=$('kidc'),r=c.getBoundingClientRect(),h=kidChart.h||[],t=$('kidTip');if(e.type==='mouseleave'||h.length<2){kidChart.hx=null;t.hidden=true;kidChart();return}
 kidChart.hx=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));const n=Math.round(kidChart.hx*(h.length-1)),d=dateOf(h[n][0]);
 t.hidden=false;t.style.left=Math.min(r.width-150,Math.max(0,e.clientX-r.left-70))+'px';t.innerHTML=`<b>${MON[d.m]} ${d.y}</b><br>Kita-Alter ${fmtN(h[n][3])}<br>Schulalter ${fmtN(h[n][4])}`;kidChart()}
function spark(){const c=$('spark'),x=c.getContext('2d'),h=S.hist;x.clearRect(0,0,c.width,c.height);if(h.length<2)return;const m=Math.max(100,...h.map(r=>r[1]));
 x.strokeStyle=getComputedStyle(document.body).getPropertyValue('--acc')||'#2e9e5b';x.lineWidth=2;x.beginPath();h.forEach((r,n)=>{const px=n/(h.length-1)*c.width,py=c.height-r[1]/m*(c.height-4)-2;n?x.lineTo(px,py):x.moveTo(px,py)});x.stroke()}
function note(t){const d=dateOf(S.day);S.log.push([`${MON[d.m].slice(0,3)} ${d.y}`,t]);{const dt=$('logDot'),lb=document.querySelector('[data-tab=log]');if(dt&&lb&&lb.getAttribute('aria-selected')!=='true')dt.hidden=false}if(S.log.length>60)S.log.shift();toast(t);if($('log'))ui()}
function toast(t){const e=$('toast');e.textContent=t;e.style.opacity=1;clearTimeout(toast.t);toast.t=setTimeout(()=>e.style.opacity=0,3200)}
function select(b){if(selL){selL=null;dirty.roads=1}sel=b;const e=$('sel');dirty.blds=1;if(!b){e.hidden=true;return}e.hidden=false;
 if(b.s){const s=SERV[b.s];e.innerHTML=`<button class="x" type="button" aria-label="Schließen">×</button><h3>${s.n}</h3><p class="mute">Unterhalt ${money(s.u)} im Monat${s.r?', Reichweite '+s.r+' m':''}.${b.s==='bahnhof'?(stationLive(b)?' Am Netz.':' <b>Nicht am Netz:</b> Der Tunnel muss bis zum Nordrand führen.'):''}</p><button class="btn" type="button" data-del>Abreißen</button>`}
 else{const f=FORM[b.z][b.lvl],c=capOf(b),fs=factors(b);e.innerHTML=`<button class="x" type="button" aria-label="Schließen">×</button><h3>${f.n}</h3><p class="mute">${ZONE[b.z].n}, Stufe ${b.lvl+1} von 3, ${f.g} Geschoss${f.g>1?'e':''}</p>
  ${c.res?selHH(b):`<p>${b.occ} von ${c.jobs} Arbeitsplätzen · Zufriedenheit <b>${b.happy}</b></p>`}
  <ul class="fac">${Object.entries(fs).filter(([,v])=>Math.abs(v)>=.5).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<li><span>${k}</span><b class="${v<0?'neg':'pos'}">${v>0?'+':''}${Math.round(v)}</b></li>`).join('')}</ul>
  <button class="btn" type="button" data-del>Abreißen</button>`}
 e.querySelector('.x').onclick=()=>select(null);e.querySelector('[data-del]').onclick=()=>{removeB(b.id);select(null)};map.triggerRepaint()}
function selHH(b){const U=unitsOf(b),H=b.hh||[],c=[0,0,0,0];for(const g of H)c[g[0]]+=g[1];const n=c.reduce((a,v)=>a+v,0);const fit=b.fit||(()=>{const f=factors(b);return HT.map((_,t)=>fitFor(f,t))})();
 let kk={kita:0,schule:0};for(const g of H)if(g[0]===2){const q=kidsOf(g[2]/12);kk.kita+=q.kita*g[1];kk.schule+=q.schule*g[1]}
 return`<p>${n} von ${U} Wohnung${U>1?'en':''} belegt, ${b.occ} Bewohner${kk.kita+kk.schule>=.5?`, davon ${Math.round(kk.kita)} im Kita- und ${Math.round(kk.schule)} im Schulalter`:''} · Zufriedenheit <b>${b.happy}</b></p>${hhBar(c)}
 <p class="mute" style="margin:8px 0 2px">Wie gut der Ort passt für</p><ul class="fac">${HT.map((h,i)=>`<li><span><i class="sw" style="background:var(${HCOL[i]})"></i>${h.n}${c[i]?` (${c[i]})`:''}</span><b class="${fit[i]<45?'neg':fit[i]>=60?'pos':''}">${fit[i]}</b></li>`).join('')}</ul>
 <p class="mute" style="margin:8px 0 2px">Standort</p>`}
// ---------- Geräusche: alles im Browser erzeugt (keine Aufnahmen), Lautstärke nach Verkehr, Baustellen, Bäumen und Nähe der Kamera ----------
const SND={on:false,ac:null};
function noiseBuf(ac,brown){const n=ac.sampleRate*2,b=ac.createBuffer(1,n,ac.sampleRate),d=b.getChannelData(0);let l=0;for(let i=0;i<n;i++){const w=Math.random()*2-1;l=brown?(l+.02*w)/1.02:w;d[i]=brown?l*3.5:w}return b}
function sndInit(){if(SND.ac)return;const ac=new (window.AudioContext||window.webkitAudioContext)();SND.ac=ac;const out=ac.createGain();out.gain.value=.0;out.connect(ac.destination);SND.out=out;
 const loop=(buf,f,q)=>{const s=ac.createBufferSource();s.buffer=buf;s.loop=true;const fl=ac.createBiquadFilter();fl.type='lowpass';fl.frequency.value=f;fl.Q.value=q||.7;const g=ac.createGain();g.gain.value=0;s.connect(fl).connect(g).connect(out);s.start();return g};
 SND.wind=loop(noiseBuf(ac,false),420);SND.traf=loop(noiseBuf(ac,true),260);SND.next={bird:0,clank:0}}
function sndToggle(v){SND.on=v===undefined?!SND.on:v;$('sndBtn').setAttribute('aria-pressed',SND.on);try{localStorage.setItem('gs-snd',SND.on?'1':'0')}catch(e){}
 if(SND.on){sndInit();SND.ac.resume();SND.out.gain.setTargetAtTime(.9,SND.ac.currentTime,.3)}else if(SND.ac)SND.out.gain.setTargetAtTime(0,SND.ac.currentTime,.15)}
function chirp(t,f,vol){const ac=SND.ac,o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*(1.3+Math.random()*.5),t+.06);o.frequency.exponentialRampToValueAtTime(f*.9,t+.12);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.01);g.gain.exponentialRampToValueAtTime(.0005,t+.14);o.connect(g).connect(SND.out);o.start(t);o.stop(t+.16)}
function clank(t,vol){const ac=SND.ac,o=ac.createOscillator(),g=ac.createGain(),f=ac.createBiquadFilter();o.type='square';o.frequency.value=140+Math.random()*260;f.type='bandpass';f.frequency.value=900+Math.random()*900;f.Q.value=6;
 g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0005,t+.18);o.connect(f).connect(g).connect(SND.out);o.start(t);o.stop(t+.2)}
function sndStep(){if(!SND.on||!SND.ac||!map)return;const ac=SND.ac,t=ac.currentTime,z=map.getZoom(),near=Math.max(0,Math.min(1,(z-14.6)/3)),run=speed?1:.35,nf=NIGHT.value,w=winF();
 const traffic=Math.min(1,cars.length/160)*(1-.6*nf),build=Math.min(1,S.B.filter(b=>b.bt>0).length/8),green=T59?Math.min(1,(t59Vis?t59Vis.reduce((a,v)=>a+v,0):0)/6000):.5;
 SND.wind.gain.setTargetAtTime(.025+.02*(1-near),t,.5);SND.traf.gain.setTargetAtTime(traffic*(.05+.12*near)*run,t,.5);
 if(t>SND.next.bird){SND.next.bird=t+.4+Math.random()*(5-3*green);if(nf<.5&&w<1&&Math.random()<.4+.5*green){const f=2600+Math.random()*2400;for(let q=0;q<1+(Math.random()*4|0);q++)chirp(t+q*.17,f,.012+.02*near)}}
 if(t>SND.next.clank){SND.next.clank=t+.25+Math.random()*(2.5-1.8*build);if(build&&speed&&Math.random()<build)clank(t,.02+.05*near)}}
function sound(){if(!SND.on||!SND.ac)return;const ac=SND.ac,t=ac.currentTime,s=ac.createBufferSource(),g=ac.createGain(),f=ac.createBiquadFilter();s.buffer=SND.th||(SND.th=noiseBuf(ac,false));f.type='lowpass';f.frequency.value=700;
 g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+.12);s.connect(f).connect(g).connect(SND.out);s.start(t);s.stop(t+.14)}
// ---------- Fortschritt: Freischaltungen, Ereignisse, Ziele (alles Spielregeln, nicht historisch) ----------
const MILE=[{pop:0,n:'Siedlungsanfang',t:['road1','curve1','z1','z3','z0','s_kita','s_park','s_schule','bull','tree']},
 {pop:1500,n:'Kleine Siedlung',t:['road2','curve2','z2','s_heiz','bus','up','sig'],g:5e6},
 {pop:5000,n:'Stadtteil',t:['z4','s_feuer','tram'],g:10e6},
 {pop:10000,n:'Großsiedlung',t:['metro','s_bahnhof','bullm'],g:20e6},
 {pop:20000,n:'Trabantenstadt',t:[],g:30e6}];
const fmtN=n=>Math.round(n).toLocaleString('de-DE');
function mileOf(id){return MILE.findIndex(m=>m.t.includes(id))}
function unlocked(id){if(!S||S.sc==='frei')return true;const m=mileOf(id);return m<0||m<=S.ms}
function lockText(id){const m=MILE[mileOf(id)];return m?'ab '+fmtN(m.pop)+' Einwohnern':''}
function milestones(){if(S.sc==='frei')return;while(S.ms+1<MILE.length&&(stat.pop||0)>=MILE[S.ms+1].pop){S.ms++;const m=MILE[S.ms];S.money+=m.g||0;
  const names=m.t.map(id=>TOOLS.find(t=>t.id===id).n).join(', ');note(`Stufe „${m.n}“ erreicht: ${money(m.g)} Zuschuss.${names?' Neu: '+names+'.':''}`);const c=document.querySelector('[data-cat][aria-pressed=true]');if(c)renderTools(c.dataset.cat)}}
function costF(){return S&&S.ev&&S.ev.id==='bau'?1.2:1}
const EVENTS={winter:{n:'Harter Winter',d:'Es wird kaum gebaut.',m:2},bau:{n:'Baukosten steigen',d:'Bauen kostet 20 % mehr.',m:12},zuzug:{n:'Zuzugswelle',d:'Viele suchen eine Wohnung.',m:6},
 heiz:{n:'Heizwerk gestört',d:'Fernwärme fällt aus.',m:1},konjunktur:{n:'Gute Konjunktur',d:'Firmen suchen Büros.',m:6}};
function events(){const d=dateOf(S.day);if(S.ev&&S.day>=S.ev.until){note(EVENTS[S.ev.id].n+': vorbei.');S.ev=null;dirty.cov=1}
 if(S.ev||S.sc==='frei'&&!S.flags.evAll||(stat.pop||0)<800||Math.random()>.05)return;
 const pool=['bau','zuzug','konjunktur'];if((d.m===11||d.m<2)&&!wxDay())pool.push('winter','winter');if(S.B.some(b=>b.s==='heiz'))pool.push('heiz');
 const id=pool[(Math.random()*pool.length)|0],e=EVENTS[id];S.ev={id,until:S.day+e.m*30};dirty.cov=1;note(`${e.n}: ${e.d} (${e.m} Monat${e.m>1?'e':''})`)}
const pct=v=>Math.round(v*100)+' %';
const SCEN={
 wohnungsnot:{n:'Wohnungsnot',d:'West-Berlin braucht Wohnungen. Bringe bis Ende 1972 15.000 Menschen unter.',money:60e6,until:1972,
  main:[{n:'Einwohner',v:()=>stat.pop||0,t:15000,f:fmtN}],
  extra:[{n:'Unzufriedene höchstens 15 %',v:()=>1-(stat.unhappy||0),t:.85,f:v=>pct(1-v)},{n:'Kasse nicht im Minus',v:()=>S.money>=0?1:0,t:1,f:()=>money(S.money)},{n:'Genug Schulplätze',v:()=>stat.kids?Math.min(1,(stat.seats||0)/stat.kids):0,t:1,f:v=>pct(v)}]},
 licht:{n:'Licht und Luft',d:'Wohnen im Grünen und in der Sonne: 8.000 Einwohner bis Ende 1975, zufrieden und ohne verschattete Wohnungen.',money:60e6,until:1975,
  main:[{n:'Einwohner',v:()=>stat.pop||0,t:8000,f:fmtN},{n:'Zufriedenheit im Mittel 70',v:()=>stat.happy||0,t:70,f:v=>Math.round(v)},{n:'Verschattete Häuser höchstens 5 %',v:()=>1-(stat.shaded||0),t:.95,f:v=>pct(1-v)}],
  extra:[{n:'80 % mit Park in der Nähe',v:()=>stat.parks||0,t:.8,f:pct},{n:'Kasse nicht im Minus',v:()=>S.money>=0?1:0,t:1,f:()=>money(S.money)}]},
 kurz:{n:'Stadt der kurzen Wege',d:'10.000 Einwohner bis Ende 1978, und vier von fünf haben Schule, Laden und U-Bahn in der Nähe.',money:70e6,until:1978,
  main:[{n:'Einwohner',v:()=>stat.pop||0,t:10000,f:fmtN},{n:'Schule, Laden und U-Bahn nah',v:()=>stat.reach||0,t:.8,f:pct}],
  extra:[{n:'Zufriedenheit im Mittel 65',v:()=>stat.happy||0,t:65,f:v=>Math.round(v)},{n:'Kasse nicht im Minus',v:()=>S.money>=0?1:0,t:1,f:()=>money(S.money)}]},
 wiees:{n:'Wie es kam',d:'Bis Ende 1975 mindestens die Hälfte der Geschossfläche bauen, die hier nach unseren Daten bis dahin wirklich entstand (alles für einen Stern mehr). Am Ende: Vergleich mit der echten Bebauung.',money:120e6,until:1975,
  main:[{n:'Geschossfläche: die Hälfte von 1975',v:()=>cmpG().gB,t:()=>realG(1975)/2,f:v=>fmtN(Math.round(v/1000))+' Tsd. m²'}],
  extra:[{n:'So viel wie wirklich bis 1975',v:()=>cmpG().gB,t:()=>realG(1975),f:v=>fmtN(Math.round(v/1000))+' Tsd. m²'},{n:'Mindestens 40 % deiner Häuser stehen, wo wirklich gebaut wurde',v:()=>{const c=cmpG();return c.pc?c.pcHit/c.pc:0},t:.4,f:pct},{n:'Kasse nicht im Minus',v:()=>S.money>=0?1:0,t:1,f:()=>money(S.money)}]},
 frei:{n:'Freies Bauen',d:'Alles freigeschaltet, 150 Mio. DM, kein Ziel, keine Frist.',money:150e6,main:[],extra:[]}};
function realG(Y){if(realG[Y]==null){let g=0;for(const o of REAL)if(realSure(o,Y))g+=o.A*o.g;realG[Y]=g}return realG[Y]}
function cmpG(){const t=S.day+'|'+S.B.length;if(cmpG.k!==t){cmpG.k=t;const Y=cmpMode;cmpMode='spiel';cmpG.c=compare();cmpMode=Y}return cmpG.c}
function goalState(){const sc=SCEN[S.sc];const tv=t=>typeof t==='function'?t():t;const m=sc.main.map(g=>({n:g.n,v:g.v(),t:tv(g.t),f:g.f})),x=sc.extra.map(g=>({n:g.n,v:g.v(),t:tv(g.t),f:g.f}));
 const ok=g=>g.v>=g.t;return{sc,main:m,extra:x,done:m.length>0&&m.every(ok),stars:1+x.filter(ok).length}}
function goals(){if(S.over||S.sc==='frei')return;const g=goalState();
 if(g.done){S.over='won';S.stars=Math.min(3,g.stars);note(`Ziel erreicht: ${g.sc.n}.`);endDialog(true,g)}
 else if(g.sc.until&&dateOf(S.day).y>g.sc.until){S.over='lost';note(`Frist abgelaufen: ${g.sc.n}.`);endDialog(false,g)}}
function goalUI(){const box=$('goal');if(!box)return;const g=goalState();
 if(!g.main.length){box.innerHTML=`<p class="gname">${g.sc.n}</p><p class="mute">${g.sc.d}</p>`;$('goalChip').textContent='Freies Bauen';return}
 const bar=(x,m)=>{const r=Math.max(0,Math.min(1,x.v/x.t));return`<div class="gl"><span>${x.n}</span><b>${x.f(x.v)}${m===true||typeof m==='number'?` <small class="mute">/ ${x.f(x.t)}</small>`:''}</b></div><div class="gb${r>=1?' ok':''}"><i style="width:${r*100}%"></i></div>`};
 box.innerHTML=`<p class="gname">${g.sc.n}${g.sc.until?` <span class="mute">· bis Ende ${g.sc.until}</span>`:''}${S.over==='won'?' <span class="pos">· geschafft</span>':S.over==='lost'?' <span class="neg">· Frist vorbei</span>':''}</p>${g.main.map(x=>bar(x,true)).join('')}<p class="mute" style="margin:8px 0 2px">Für Sterne:</p>${g.extra.map(bar).join('')}
  ${S.ev?`<p class="evt"><b>${EVENTS[S.ev.id].n}</b> – ${EVENTS[S.ev.id].d} Noch ${Math.max(1,Math.ceil((S.ev.until-S.day)/30))} Monat(e). <span class="mute">(ausgedacht)</span></p>`:''}
  ${S.sc!=='frei'&&S.ms+1<MILE.length?`<p class="mute" style="margin-top:6px">Nächste Stufe „${MILE[S.ms+1].n}“ ab ${fmtN(MILE[S.ms+1].pop)} Einwohnern.</p>`:''}`;
 const r=Math.min(...g.main.map(x=>Math.min(1,x.v/x.t)));$('goalChip').textContent=S.over==='won'?'Ziel erreicht':`Ziel ${Math.round(r*100)} %`}
function dlg(html){const d=$('dlg');d.innerHTML=`<div class="dlgBox glass">${html}</div>`;d.hidden=false;setSpeed(0);return d}
function chooser(cancel){const d=dlg(`<h2>Neues Spiel</h2><p class="mute">Januar 1960, die Felder zwischen Britz, Buckow und Rudow. Wähle eine Aufgabe. Alle Regeln und Zahlen sind ausgedacht.</p>
 <div class="scs">${Object.entries(SCEN).map(([id,s])=>`<button type="button" class="sc" data-sc="${id}"><b>${s.n}</b><span>${s.d}</span></button>`).join('')}</div><p class="row">${cancel?'<button type="button" class="btn" data-x>Abbrechen</button>':''}<label class="btn">Spielstand aus Datei<input type="file" accept=".json,application/json" hidden data-imp></label></p>`);
 d.querySelector('[data-imp]').onchange=e=>importFile(e.target.files[0]);
 d.onclick=e=>{const b=e.target.closest('[data-sc]');if(b){startGame(b.dataset.sc);return}if(e.target.closest('[data-x]')){d.hidden=true;setSpeed(4)}}}
function startGame(id){newEpoch();if(S&&slot)save(true);if(slots().length>=MAXSLOT){toast(`Höchstens ${MAXSLOT} Spielstände. Lösche zuerst einen alten.`);saveDialog();return}slot=newSlotId();S=fresh();undoClear();jn=null;distChanged();refreshBest();S.sc=id;S.money=SCEN[id].money;cars.length=0;traffic.fill(0);rebuildRoad();dirty={roads:1,blds:1,zones:1,cov:1,conn:1};select(null);lastMonth=0;stat={};
 $('dlg').hidden=true;note(`${SCEN[id].n}: ${SCEN[id].d} Ziehe zuerst eine Straße vom Rand ins Feld.`);$('tax').value=S.tax;$('taxL').textContent=S.tax+' %';
 document.querySelectorAll('[data-cat]').forEach(x=>x.setAttribute('aria-pressed','false'));$('tools').hidden=true;setTool(null);lastSave=0;save(true);ui();setSpeed(4)}
function resetRun(){newEpoch();undoClear();jn=null;distChanged();refreshBest();cars.length=0;traffic.fill(0);dirty={roads:1,blds:1,zones:1,cov:1,conn:1};select(null);setTool(null);lastMonth=monKey(S.day);
 $('tax').value=S.tax;$('taxL').textContent=S.tax+' %';connectivity();coverage();heights();dirty.conn=0;if(stat.pop==null)month();ui()}
function useSlot(id){if(id===slot)return;save(true);const j=JSON.parse(localStorage.getItem(SLOT(id))||'null');const keep=S,ks=stat;
 if(!applyData(j)){S=keep;stat=ks;toast('Dieser Spielstand lässt sich nicht lesen.');return}slot=id;try{localStorage.setItem(LAST,id)}catch(e){}
 resetRun();$('dlg').hidden=true;note('Spielstand geladen: '+(slots().find(q=>q.id===id)||{}).name);setSpeed(4)}
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function ago(ts){const d=(Date.now()-ts)/1000;if(d<60)return'gerade eben';if(d<3600)return`vor ${Math.round(d/60)} Min.`;const t=new Date(ts),n=new Date();
 const hm=t.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});return t.toDateString()===n.toDateString()?'heute '+hm:t.toLocaleDateString('de-DE')+' '+hm}
function usage(){let n=0;for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith('gs-spiel'))n+=(localStorage.getItem(k)||'').length+k.length}return n*2}// UTF-16
function saveDialog(){save(true);const L=slots().sort((a,b)=>b.ts-a.ts),u=usage(),cap=5*1024*1024;
 const row=m=>{const d=dateOf(m.day||0),cur=m.id===slot;return`<li class="slot${cur?' cur':''}" data-id="${m.id}">${m.thumb?`<img src="${m.thumb}" alt="">`:'<span class="noimg"></span>'}
  <div class="si"><div class="sh"><b class="sn">${esc(m.name)}</b>${cur?'<span class="tag">läuft</span>':''}${m.over==='won'?'<span class="tag ok">Ziel erreicht</span>':m.over==='lost'?'<span class="tag">Frist abgelaufen</span>':''}</div>
  <span class="mute">${SCEN[m.sc]?SCEN[m.sc].n:''} · ${MON[d.m]} ${d.y} · ${fmtN(m.pop||0)} Einwohner · ${money(m.money||0)}</span><span class="mute">gespeichert ${ago(m.ts)}</span>
  <span class="acts">${cur?'':'<button type="button" class="btn" data-a="load">Laden</button>'}<button type="button" class="lnk" data-a="ren">Umbenennen</button><button type="button" class="lnk" data-a="copy">Kopie</button><button type="button" class="lnk" data-a="exp">Datei</button><button type="button" class="lnk del" data-a="del">Löschen</button></span></div></li>`};
 const d=dlg(`<h2>Spielstände</h2><p class="mute">Gespeichert wird von selbst, jeden Spielmonat, in diesem Browser. Mit „Datei“ nimmst du einen Stand mit auf ein anderes Gerät.</p>
  <ul class="slots">${L.map(row).join('')||'<li class="mute">Noch keine Spielstände.</li>'}</ul>
  <div class="use"><i style="width:${Math.min(100,u/cap*100).toFixed(1)}%"></i></div><p class="mute" style="font-size:12px;margin:4px 0 12px">${u<1048576?Math.max(1,Math.round(u/1024))+' KB':(u/1048576).toLocaleString('de-DE',{maximumFractionDigits:1})+' MB'} von etwa 5 MB belegt · ${L.length} von ${MAXSLOT} Ständen</p>
  <p class="row"><button type="button" class="btn" data-a="new">Neues Spiel</button><label class="btn">Datei laden<input type="file" accept=".json,application/json" hidden data-a="imp"></label><button type="button" class="btn" data-x>Schließen</button></p>`);
 d.onclick=e=>{const b=e.target.closest('[data-a],[data-x]');if(!b)return;if(b.hasAttribute('data-x')){d.hidden=true;setSpeed(4);return}
  const a=b.dataset.a,li=b.closest('[data-id]'),id=li&&li.dataset.id,L2=slots(),m=L2.find(q=>q.id===id);
  if(a==='new'){chooser(true);return}if(a==='imp')return;
  if(a==='load')useSlot(id);
  else if(a==='ren'){const sn=li.querySelector('.sn'),inp=document.createElement('input');inp.value=m.name;inp.maxLength=40;inp.className='ren';sn.replaceWith(inp);inp.focus();inp.select();
   let fin=0;const done=ok=>{if(fin)return;fin=1;if(ok&&inp.value.trim()){m.name=inp.value.trim();setSlots(L2)}saveDialog()};inp.onkeydown=ev=>{ev.stopPropagation();if(ev.key==='Enter')done(true);if(ev.key==='Escape')done(false)};inp.onblur=()=>done(true)}
  else if(a==='copy'){if(L2.length>=MAXSLOT){toast(`Höchstens ${MAXSLOT} Spielstände.`);return}const raw=localStorage.getItem(SLOT(id)),nid=newSlotId();
   try{localStorage.setItem(SLOT(nid),raw)}catch(err){toast('Speicher im Browser voll.');return}L2.push(Object.assign({},m,{id:nid,name:(m.name+' (Kopie)').slice(0,40),ts:Date.now()}));setSlots(L2);saveDialog()}
  else if(a==='exp'){const blob=new Blob([JSON.stringify({app:'gropiusstadt-spiel',name:m.name,meta:{sc:m.sc,day:m.day,pop:m.pop,thumb:m.thumb||null},data:JSON.parse(localStorage.getItem(SLOT(id)))})],{type:'application/json'});
   const u=URL.createObjectURL(blob),l=document.createElement('a');l.href=u;l.download='gropiusstadt-spiel-'+m.name.replace(/[^\wäöüÄÖÜß-]+/g,'-').slice(0,40)+'.json';document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}
  else if(a==='del'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Wirklich löschen?';b.classList.add('sure');return}
   localStorage.removeItem(SLOT(id));setSlots(L2.filter(q=>q.id!==id));if(id===slot){slot=null;const R=slots().sort((x,y)=>y.ts-x.ts);if(R.length){const j=JSON.parse(localStorage.getItem(SLOT(R[0].id))||'null');if(applyData(j)){slot=R[0].id;resetRun()}}else{chooser(false);return}}saveDialog()}};
 d.querySelector('[data-a=imp]').onchange=e=>importFile(e.target.files[0])}
function importFile(f){if(!f)return;const r=new FileReader();r.onload=()=>{try{const o=JSON.parse(r.result);if(o.app!=='gropiusstadt-spiel'||!o.data||(o.data.v!==3&&o.data.v!==2))throw 0;
  const L=slots();if(L.length>=MAXSLOT){toast(`Höchstens ${MAXSLOT} Spielstände.`);return}const id=newSlotId(),raw=JSON.stringify(o.data);localStorage.setItem(SLOT(id),raw);
  const st=o.data.stat||{};L.push({id,name:String(o.name||'Importiert').slice(0,40),sc:SCEN[o.data.sc]?o.data.sc:'frei',day:o.data.day||0,pop:st.pop||0,money:o.data.money||0,ts:Date.now(),size:raw.length,thumb:o.meta&&typeof o.meta.thumb==='string'&&o.meta.thumb.startsWith('data:image/png;base64,')?o.meta.thumb:undefined});setSlots(L);
  if(!S||!slot){useSlotBoot(id)}else{toast('Spielstand übernommen.');saveDialog()}}catch(e){toast('Das ist keine Spielstand-Datei.')}};r.readAsText(f)}
function useSlotBoot(id){const j=JSON.parse(localStorage.getItem(SLOT(id))||'null');if(applyData(j)){slot=id;try{localStorage.setItem(LAST,id)}catch(e){}resetRun();$('dlg').hidden=true;setSpeed(4)}}
// ---------- Spielstand teilen per Link ----------
// Der Link trägt den Stadtplan selbst (Straßen, Zonen, U-Bahn, Gebäude, Bäume, Datum, Kasse, Aufgabe), gepackt und komprimiert hinter #s=.
// Es gibt keinen Server: nichts wird hochgeladen. Haushalte werden beim Öffnen neu ausgewürfelt, die Statistik neu gerechnet.
const SK=Object.keys(SERV),SHARE_WARN=30000;
const b64u=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const ub64u=s=>{const b=atob(s.replace(/-/g,'+').replace(/_/g,'/')),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u};
async function zip(txt,dir){const st=dir?new CompressionStream('deflate-raw'):new DecompressionStream('deflate-raw');
 const r=new Response(new Blob([txt]).stream().pipeThrough(st));return dir?new Uint8Array(await r.arrayBuffer()):await r.text()}
function packShare(name){const r10=x=>Math.round(x*10);
 return{v:1,n:String(name||'').slice(0,40),sc:S.sc,day:S.day,money:Math.round(S.money),tax:S.tax,ms:S.ms,flags:S.flags,
  segs:S.segs.map(g=>[g.v,...g.p.flat().map(r10)]),zone:rle(S.zone),metro:rle(S.metro),
  B:S.B.map(b=>[b.s?10+SK.indexOf(b.s):b.z,b.i,b.j,b.w,b.h,b.ax?1:0,b.lvl|0,Math.round((b.ang||0)*1000),b.bt|0,b.side?b.side.di:0,b.side?b.side.dj:0,Math.round(b.occ||0),Math.round(b.age||0)]),
  T:packTrees(),G:S.gone,C:S.cut||[],tram:rle(S.tram),L:S.lines.map(L=>[L.t==='tram'?1:0,L.no,L.takt,L.col,...L.stops])}}
function packTrees(){// Bäume nach Lage sortiert: Abstände auf einem 1-m-Raster, dazu der Pflanzmonat (Spalten packen sich besser)
 const W=GW*10,a=S.trees.map(t=>[Math.max(0,Math.min(GH*10-1,Math.round(t[1]*10)))*W+Math.max(0,Math.min(W-1,Math.round(t[0]*10))),Math.round(t[2]/30)]).sort((x,y)=>x[0]-y[0]);
 let l=0;return{k:a.map(x=>{const d=x[0]-l;l=x[0];return d}),m:a.map(x=>x[1])}}
async function shareLink(name){const txt=JSON.stringify(packShare(name));let d;
 try{d='z'+b64u(await zip(txt,1))}catch(e){d='j'+b64u(new TextEncoder().encode(txt))}// ohne CompressionStream: ungepackt
 return location.origin+location.pathname+'#s='+d}
async function readShare(h){// liefert ein geprüftes Paket oder wirft
 if(!/^[zj][A-Za-z0-9_-]{8,}$/.test(h))throw 0;const u=ub64u(h.slice(1));const txt=h[0]==='z'?await zip(u,0):new TextDecoder().decode(u);
 if(txt.length>4e6)throw 0;const p=JSON.parse(txt),int=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
 if(!p||p.v!==1||!SCEN[p.sc]||!int(p.day,0,1e6)||typeof p.money!=='number'||!isFinite(p.money)||!int(p.tax,0,30))throw 0;
 const rl=s=>{if(typeof s!=='string'||!/^[0-9,]+$/.test(s))throw 0;const q=s.split(',').map(Number);let n=0;for(let i=0;i<q.length;i+=2){if(q[i]>255)throw 0;n+=q[i+1]}if(n!==N)throw 0};rl(p.zone);rl(p.metro);
 const T=p.T;if(!Array.isArray(p.segs)||!Array.isArray(p.B)||!T||!Array.isArray(T.k)||!Array.isArray(T.m)||T.k.length!==T.m.length)throw 0;
 for(const g of p.segs){if(!Array.isArray(g)||!ROAD[g[0]]||g.length<3||g.length%2!==1)throw 0;for(let i=1;i<g.length;i++)if(!int(g[i],-100,Math.max(GW,GH)*10+100))throw 0}
 for(const r of p.B){if(!Array.isArray(r)||r.length!==13||!r.every(Number.isInteger))throw 0;const[c,i,j,w,h,,lvl]=r;
  if(!(c>=1&&c<=4||c>=10&&c<10+SK.length)||!int(i,0,GW-1)||!int(j,0,GH-1)||!int(w,1,8)||!int(h,1,8)||i+w>GW||j+h>GH||!int(lvl,0,2)||!int(r[11],0,1e5)||!int(r[8],0,1e4))throw 0}
 if(p.tram!=null)rl(p.tram);
 if(p.G!=null){const ids=new Set(BEST.map(o=>o.id));if(!Array.isArray(p.G)||p.G.length>BEST.length||!p.G.every(x=>Number.isInteger(x)&&ids.has(x)))throw 0}
 if(p.L!=null){if(!Array.isArray(p.L)||p.L.length>60)throw 0;for(const r of p.L){if(!Array.isArray(r)||r.length<6||r.length>44||!r.every(Number.isInteger)||!int(r[0],0,1)||!int(r[1],1,999)||!int(r[2],1,3)||!int(r[3],0,LCOL.length-1))throw 0;for(let i=4;i<r.length;i++)if(!int(r[i],0,N-1))throw 0}}
 let K=0;for(let i=0;i<T.k.length;i++){if(!int(T.k[i],0,GW*GH*100)||!int(T.m[i],-1e5,1e5))throw 0;K+=T.k[i]}if(K>=GW*GH*100)throw 0;
 const fl={};if(p.flags&&typeof p.flags==='object')for(const[k,v]of Object.entries(p.flags))if(/^\w{1,24}$/.test(k)&&(typeof v==='number'||typeof v==='boolean'))fl[k]=v;p.flags=fl;
 p.n=String(p.n||'').slice(0,40);p.ms=int(p.ms,0,50)?p.ms:0;return p}
function shareToData(p){// Paket → gewöhnlicher Spielstand (v3); Haushalte nach Art des Hauses ausgewürfelt (Spielregel, nicht historisch)
 const B=p.B.map((r,n)=>{const[c,i,j,w,h,ax,lvl,ang,bt,di,dj,occ,age]=r,s=c>=10?SK[c-10]:'',z=s?0:c,b={z,s,lvl},hh=[];
  if(!s&&z<=2){const U=unitsOf(b);let pp=0,k=0;while(k<U&&pp<occ){let x=Math.random(),t=0;while(t<3&&(x-=MIX[z][t])>0)t++;const g=[t,1,Math.floor(Math.random()*START_M[t])];hh.push(...g);pp+=persons(g);k++}}
  return[n+1,z,s,i,j,w,h,ax,lvl,s||z<=2?0:occ,age,di,dj,ang/1000,bt,hh]});
 const segs=p.segs.map(g=>[g[0],g.slice(1).map(x=>x/10)]),trees=[],W=GW*10;let K=0;for(let i=0;i<p.T.k.length;i++){K+=p.T.k[i];trees.push([(K%W)/10,Math.floor(K/W)/10,p.T.m[i]*30])}
 return{v:3,segs,sc:p.sc,ms:p.ms,ev:null,over:null,trees,zone:p.zone,metro:p.metro,B,money:p.money,day:p.day,tax:p.tax,log:[],hist:[],flags:p.flags,nextId:B.length+1,out:0,stars:0,stat:{},gone:p.G||[],cut:p.C||[],tram:p.tram||undefined,lines:(p.L||[]).map((r,n)=>[n+1,r[0]?'tram':'bus',r[1],r[2],r[3],r.slice(4),0]),nextLine:(p.L||[]).length+1}}
function clearHash(){try{history.replaceState(null,'',location.pathname+location.search)}catch(e){location.hash=''}}
async function openShare(h,fresh){let p;try{p=await readShare(h)}catch(e){clearHash();toast('Dieser Link enthält keinen lesbaren Spielstand.');if(fresh)chooser(false);return false}
 const d0=dateOf(p.day),nb=p.B.filter(r=>r[0]<10).length,ns=p.B.length-nb;
 const d=dlg(`<h2>Geteilte Stadt öffnen?</h2><p>${p.n&&p.n!==SCEN[p.sc].n?`„${esc(p.n)}“, `:''}${SCEN[p.sc].n} · ${MON[d0.m]} ${d0.y}</p>
  <div class="grid2"><span>Straßenzüge</span><b>${fmtN(p.segs.length)}</b><span>Häuser</span><b>${fmtN(nb)}</b><span>Einrichtungen</span><b>${fmtN(ns)}</b><span>Bäume</span><b>${fmtN(p.T.k.length)}</b><span>Bus- und Bahnlinien</span><b>${fmtN((p.L||[]).length)}</b><span>Kasse</span><b>${money(p.money)}</b></div>
  <p class="mute">Der Link enthält nur den Stadtplan. Die Haushalte werden beim Öffnen neu ausgewürfelt, darum weichen Einwohnerzahl und Zufriedenheit etwas vom Original ab. Dein eigenes Spiel bleibt, wie es ist.</p>
  <p class="row"><button type="button" class="btn pri" data-ok>Als neuen Spielstand öffnen</button><button type="button" class="btn" data-x>Abbrechen</button></p>`);
 return new Promise(res=>{d.onclick=e=>{if(e.target.closest('[data-x]')){clearHash();if(fresh&&!S.B.length&&!slot)chooser(false);else{d.hidden=true;setSpeed(4)}res(false);return}
  if(!e.target.closest('[data-ok]'))return;clearHash();const L=slots();if(L.length>=MAXSLOT){toast(`Höchstens ${MAXSLOT} Spielstände. Lösche zuerst einen alten, dann öffne den Link noch einmal.`);saveDialog();res(false);return}
  const id=newSlotId(),raw=JSON.stringify(shareToData(p));try{localStorage.setItem(SLOT(id),raw)}catch(err){toast('Speicher im Browser voll.');res(false);return}
  L.push({id,name:('Geteilt: '+(p.n||SCEN[p.sc].n)).slice(0,40),sc:p.sc,day:p.day,pop:0,money:p.money,ts:Date.now(),size:raw.length});setSlots(L);
  if(slot)useSlot(id);else{useSlotBoot(id)}save(true);note('Geteilte Stadt geöffnet. Die Haushalte sind neu ausgewürfelt.');ui();res(true)}})}
async function shareDialog(){save(true);const m=slots().find(q=>q.id===slot)||{name:SCEN[S.sc].n},url=await shareLink(m.name),big=url.length>SHARE_WARN;
 const d=dlg(`<h2>Link teilen</h2><p class="mute">Wer den Link öffnet, bekommt deine Stadt als eigenen Spielstand: Straßen, Zonen, U-Bahn, Bus- und Bahnlinien, Gebäude, Bäume, Datum, Kasse und Aufgabe. Die Bewohner werden dort neu ausgewürfelt. Der Plan steckt im Link selbst, hochgeladen wird nichts.</p>
  <input id="shareUrl" class="ren" readonly value="${esc(url)}" style="width:100%;font:12px ui-monospace,monospace" aria-label="Link zum Spielstand">
  <p class="mute" style="font-size:12px;margin:4px 0 10px">${fmtN(url.length)} Zeichen${big?' – sehr lang. Manche Messenger kürzen so lange Links; nimm dann lieber „Datei“ unter „Spielstände“.':''}</p>
  <p class="row"><button type="button" class="btn pri" data-a="copy">Kopieren</button>${navigator.share?'<button type="button" class="btn" data-a="share">Teilen …</button>':''}<button type="button" class="btn" data-x>Schließen</button></p>`);
 const inp=d.querySelector('#shareUrl');inp.onfocus=()=>inp.select();
 d.onclick=async e=>{const b=e.target.closest('[data-a],[data-x]');if(!b)return;if(b.hasAttribute('data-x')){d.hidden=true;setSpeed(4);return}
  if(b.dataset.a==='copy'){try{await navigator.clipboard.writeText(url);b.textContent='Kopiert'}catch(err){inp.focus();inp.select();try{document.execCommand('copy');b.textContent='Kopiert'}catch(e2){toast('Bitte den Link markieren und selbst kopieren.')}}}
  else if(b.dataset.a==='share'){try{await navigator.share({title:'Gropiusstadt – '+m.name,url})}catch(err){}}}}
function shareHash(){const m=/^#s=(.+)$/.exec(location.hash);return m&&m[1]}
function wieesBox(){const Y=1975,c=cmpG(),r=realG(Y),hit=c.pc?c.pcHit/c.pc:0,cov=c.rc?c.rcHit/c.rc:0;
 return `<h3>Vergleich mit der echten Bebauung (Stand Ende ${Y})</h3><div class="grid2"><span>Deine Geschossfläche</span><b>${fmtN(Math.round(c.gB/1000))} Tsd. m²</b><span>Wirklich gebaut (datiert)</span><b>${fmtN(Math.round(r/1000))} Tsd. m²</b><span>Deine Häuser auf echten Bauflächen</span><b>${pct(hit)}</b><span>Echte Bauflächen, die du auch bebaut hast</span><b>${pct(cov)}</b><span>Höchstes Haus: du / echt</span><b>${c.hB} / ${c.hS} Geschosse</b></div><p class="mute">Echte Daten: heutige ALKIS-Grundrisse, Geschosse aus ALKIS, Baujahr datiert (Luftbilder, Stereo, Denkmaldaten, Umweltatlas). Unsicher datierte Häuser zählen nicht mit.</p><p><button type="button" class="btn" data-cmpv>Auf der Karte vergleichen</button></p>`}
function endDialog(won,g){const st=won?'★'.repeat(S.stars)+'☆'.repeat(3-S.stars):'';
 const d=dlg(`<h2>${won?'Geschafft':'Frist abgelaufen'}</h2>${won?`<p class="stars" aria-label="${S.stars} von 3 Sternen">${st}</p>`:''}<p>${g.sc.n}, ${MON[dateOf(S.day).m]} ${dateOf(S.day).y}.</p>
 <div class="grid2"><span>Einwohner</span><b>${fmtN(stat.pop||0)}</b><span>Arbeitsplätze</span><b>${fmtN((stat.jobsShop||0)+(stat.jobsOffice||0))}</b><span>Zufriedenheit im Mittel</span><b>${Math.round(stat.happy||0)}</b><span>Kasse</span><b>${money(S.money)}</b></div>
 ${S.sc==='wiees'?wieesBox():''}
 ${g.extra.length?`<ul class="fac">${g.extra.map(x=>`<li><span>${x.n}</span><b class="${x.v>=x.t?'pos':'neg'}">${x.v>=x.t?'✓':'–'}</b></li>`).join('')}</ul>`:''}
 <p><button type="button" class="btn pri" data-x>Weiterbauen</button> <button type="button" class="btn" data-new>Neues Spiel</button></p>`);
 d.onclick=e=>{if(e.target.closest('[data-cmpv]')){d.hidden=true;const v=document.querySelector('[data-view=echt]');if(v)v.click();return}if(e.target.closest('[data-x]')){d.hidden=true;setSpeed(4)}else if(e.target.closest('[data-new]'))chooser(true)}}
// ---------- Speichern ----------
const KEY='gs-spiel-v3',KEY2='gs-spiel-v2';
function b64(a){let s='';const u=new Uint8Array(a.buffer);for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)}
function ub64(s,T){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new T(u.buffer)}
function rle(a){const o=[];let v=a[0],n=0;for(let i=0;i<a.length;i++){if(a[i]===v&&n<65535)n++;else{o.push(v,n);v=a[i];n=1}}o.push(v,n);return o.join(',')}
function unrle(s,T){const p=s.split(',').map(Number),a=new T(N);let k=0;for(let i=0;i<p.length;i+=2){a.fill(p[i],k,k+p[i+1]);k+=p[i+1]}return a}
// ---------- Spielstände ----------
// Jedes Spiel ist ein eigener Stand im Browser (localStorage). Verzeichnis IDX mit Kurzinfos und Vorschaubild, Daten je Stand unter SLOT(id).
const IDX='gs-spiel-staende',SLOT=id=>'gs-spiel-stand-'+id,LAST='gs-spiel-zuletzt',MAXSLOT=12;
let slot=null,lastThumb=0,fullWarn=0;
function slots(){try{return JSON.parse(localStorage.getItem(IDX)||'[]')}catch(e){return[]}}
function setSlots(a){try{localStorage.setItem(IDX,JSON.stringify(a))}catch(e){}}
function newSlotId(){return Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function serialize(){return {v:3,segs:S.segs.map(g=>[g.v,g.p.flat().map(x=>Math.round(x*100)/100),g.d||0]),sc:S.sc,ms:S.ms,ev:S.ev,over:S.over,trees:S.trees.map(t=>[Math.round(t[0]*100)/100,Math.round(t[1]*100)/100,t[2]]),zone:rle(S.zone),metro:rle(S.metro),B:S.B.map(b=>[b.id,b.z||0,b.s||'',b.i,b.j,b.w,b.h,b.ax,b.lvl,b.occ,b.age,b.side?b.side.di:0,b.side?b.side.dj:0,+(b.ang||0).toFixed(3),b.bt||0,(b.hh||[]).flat(),b.d0||0]),money:S.money,day:S.day,tax:S.tax,log:S.log,hist:S.hist,flags:S.flags,nextId:S.nextId,out:S.out,stars:S.stars||0,stat,gone:S.gone.slice(),cut:(S.cut||[]).slice(),tram:rle(S.tram),lines:S.lines.map(L=>[L.id,L.t,L.no,L.takt,L.col,L.stops,L.fullN?1:0]),nextLine:S.nextLine,dist:rle(S.dist),D:JSON.parse(JSON.stringify(S.D||[])),sig:(S.sig||[]).slice(),bud:Object.assign({},S.bud),ach:(S.ach||[]).slice()}}
function thumb(){// kleines Bild vom Spielfeld: Zonen, Gebäude, Straßen (Norden oben im Raster)
 const c=document.createElement('canvas');c.width=GW;c.height=GH;const x=c.getContext('2d'),im=x.createImageData(GW,GH),a=im.data;
 const byId=new Map(S.B.map(q=>[q.id,q]));for(let k=0;k<N;k++){const i=k%GW,j=(k/GW)|0,p=((GH-1-j)*GW+i)*4;let col=[233,230,223];
  if(blocked[k]===2)col=[150,150,158];else if(blocked[k])col=[205,200,190];
  if(S.zone[k])col=ZONE[S.zone[k]].col.map(v=>Math.round(v*.45+233*.55));
  const b=S.bld[k];if(b){const o=byId.get(b);col=o&&o.s?[150,140,120]:o?ZONE[o.z].col:col}
  if(S.road[k])col=S.road[k]===2?[50,52,58]:[95,98,106];a[p]=col[0];a[p+1]=col[1];a[p+2]=col[2];a[p+3]=255}
 x.putImageData(im,0,0);const t=document.createElement('canvas');t.width=148;t.height=112;const y=t.getContext('2d');y.imageSmoothingEnabled=true;y.drawImage(c,0,0,148,112);return t.toDataURL('image/png')}
function metaOf(){return{sc:S.sc,day:S.day,pop:stat.pop||0,money:Math.round(S.money),over:S.over||null,ts:Date.now()}}
let lastSave=0;function save(force){if(!S||(!force&&performance.now()-lastSave<2000))return false;lastSave=performance.now();
 const L=slots();if(!slot)return false;/* erst speichern, wenn ein Spiel gewählt ist */let m=L.find(q=>q.id===slot);if(!m){m={id:slot,name:SCEN[S.sc].n};L.unshift(m)}
 const data=JSON.stringify(serialize());
 try{localStorage.setItem(SLOT(slot),data)}catch(e){if(performance.now()-fullWarn>60000){fullWarn=performance.now();toast('Speicher im Browser voll. Lösche alte Spielstände unter „Spielstände“.')}return false}
 Object.assign(m,metaOf(),{size:data.length});if(force||!m.thumb||performance.now()-lastThumb>30000){lastThumb=performance.now();try{m.thumb=thumb()}catch(e){}}
 setSlots(L);try{localStorage.setItem(LAST,slot)}catch(e){}return true}
function migrate(){// alter Einzelstand (v2/v3) wird einmalig zum ersten Eintrag
 if(localStorage.getItem(IDX))return;const raw=localStorage.getItem(KEY)||localStorage.getItem(KEY2);if(!raw){setSlots([]);return}
 try{const j=JSON.parse(raw),id=newSlotId();localStorage.setItem(SLOT(id),raw);setSlots([{id,name:'Mein Spiel',sc:j.sc||'frei',day:j.day||0,pop:0,money:j.money||0,ts:Date.now(),size:raw.length}]);localStorage.setItem(LAST,id);localStorage.removeItem(KEY);localStorage.removeItem(KEY2)}catch(e){setSlots([])}}
function load(){try{migrate();const L=slots();if(!L.length)return false;let id=localStorage.getItem(LAST);if(!L.find(q=>q.id===id))id=L.slice().sort((a,b)=>b.ts-a.ts)[0].id;
 const j=JSON.parse(localStorage.getItem(SLOT(id))||'null');if(!applyData(j))return false;slot=id;return true}catch(e){console.warn(e);return false}}
function applyData(j){try{if(!j||(j.v!==2&&j.v!==3))return false;S=fresh();S.zone=unrle(j.zone,Uint8Array);S.metro=unrle(j.metro,Uint8Array);
 if(j.v===3){S.segs=j.segs.map(([v,f,d])=>{const p=[];for(let i=0;i<f.length;i+=2)p.push([f[i],f[i+1]]);return{v,p,d:d||0}});Object.assign(S,{sc:j.sc||'frei',ms:j.ms||0,ev:j.ev||null,over:j.over||null,trees:j.trees||[]})}
 else{const r=unrle(j.road,Uint8Array);for(let k=0;k<N;k++)if(r[k])S.segs.push({v:r[k],p:[[k%GW+.5,((k/GW)|0)+.5]]});S.sc='frei'}// alter Stand: Felder als Einzelstücke, freies Spiel
 rebuildRoad();
 for(const r of j.B){const b={id:r[0],i:r[3],j:r[4],w:r[5],h:r[6],ax:r[7],lvl:r[8],occ:r[9],age:r[10],happy:50,bad:0,ang:r[13]||0,bt:r[14]||0,d0:r[16]||0};if(r[2])b.s=r[2];else{b.z=r[1];b.side={di:r[11],dj:r[12],ax:r[7]};b.hh=[];const f=r[15];if(f)for(let i=0;i+2<f.length;i+=3)b.hh.push([f[i],f[i+1],f[i+2]]);else if(b.occ&&b.z<=2){const n=Math.min(unitsOf(b),Math.round(b.occ/2.8));if(n)b.hh.push([2,n,Math.floor(Math.random()*96)])}}S.B.push(b);for(const k of cellsOf(b))S.bld[k]=b.id}
 S.gone=Array.isArray(j.gone)?j.gone.filter(Number.isInteger):[];S.cut=Array.isArray(j.cut)?j.cut.filter(Number.isInteger):[];S.tram=j.tram?unrle(j.tram,Uint8Array):new Uint8Array(N);S.lines=(j.lines||[]).map(r=>({id:r[0],t:r[1]==='tram'?'tram':'bus',no:r[2],takt:r[3],col:r[4],stops:r[5],fullN:r[6]}));S.nextLine=j.nextLine||S.lines.reduce((m,L)=>Math.max(m,L.id),0)+1;
 Object.assign(S,{money:j.money,day:j.day,tax:j.tax,log:j.log||[],hist:j.hist||[],flags:j.flags||{},nextId:j.nextId,out:j.out||0,stars:j.stars||0});S.dist=j.dist?unrle(j.dist,Uint8Array):new Uint8Array(N);S.D=Array.isArray(j.D)?j.D:[];S.sig=Array.isArray(j.sig)?j.sig.filter(Number.isInteger):[];S.bud=Object.assign(budDef(),j.bud||{});S.ach=Array.isArray(j.ach)?j.ach:[];stat=j.stat||{};return true}catch(e){console.warn(e);return false}}
// ---------- Hauptschleife ----------
let last=performance.now(),acc=0,lastMonth=-1,tickAcc=0;
function dayStep(trips){S.day+=1;const fr=frostDay();frostNote(fr);if(!fr)for(const b of S.B)if(b.bt>0&&--b.bt===0){dirty.blds=1;if(b.s)dirty.cov=1}if(S.day%5===0)dirty.blds=1;if(!fr)tryGrow(demand());if(trips&&S.day%2===0)spawnTrips();
 const m=monKey(S.day);if(m!==lastMonth){lastMonth=m;requestMonth();if(view==='verkehr')dirty.roads=1}
 chron()}
function fastForward(days){// nur für Tests: rechnet ohne Zeichnen weiter, im Hauptthread
 newEpoch();wSync=1;for(let d=0;d<days;d++){if(dirty.conn){connectivity();dirty.conn=0;dirty.cov=1}if(dirty.cov){coverage();dirty.cov=0;dirty.zones=1}if(dirty.zones){rebuildCand();dirty.zones=0;dirty.zd=1}dayStep(false)}wSync=0;if(dirty.zd){dirty.zones=1;dirty.zd=0}}
function frame(now){const dt=Math.min(.1,(now-last)/1000);last=now;if(held.size)navStep(dt);else navStep.ramp=0;zoomStep(dt);flyStep(dt);replayStep(dt);sigDraw();todStep(dt);wxDraw(dt);cmp4();frame.k=(frame.k||0)+1;if(SND.on&&frame.k%10===0)sndStep();if(S.day!==frame.d){frame.d=S.day;wxUI();wallsUpd();applyLight()}
 if(dirty.conn){connectivity();dirty.conn=0;dirty.cov=1;dirty.zones=1;dirty.roads=1}
 if(dirty.cov){requestCov();dirty.cov=0}
 if(dirty.zones){rebuildCand();drawZones();dirty.zones=0}
 if(dirty.roads){drawRoads();dirty.roads=0}
 if(speed){acc+=dt*1000;const ms=DAY_MS[speed];let steps=0;while(acc>=ms&&steps<6){acc-=ms;steps++;dayStep(true)}
  stepCars(dt*VM[speed]);drawCars();stepPeds(dt*VM[speed]);drawPeds();lclock+=dt*VM[speed];drawVeh();tickAcc+=dt;if(tickAcc>1){tickAcc=0;$('date').textContent=dateTxt();wxUI();wallsUpd()}}
 if(dirty.blds){drawBlds();dirty.blds=0}
 map.triggerRepaint();requestAnimationFrame(frame)}
// Chronik: belegte Ereignisse als Hinweise (mit Quelle auf der Karte)
// ========== Ausbau: Planer, Rückgängig, Verkehr, Bezirke, Haushalt je Dienst, Rückblick, Kamera, Erfolge ==========
// Alle Zahlen hier sind Spielwerte, keine historischen Angaben.
// ---------- Rückgängig / Wiederholen ----------
const UNDO=[],REDO=[];let undoHold=0;
function undoPush(){if(undoHold)return;UNDO.push({d:serialize(),c:null});if(UNDO.length>40)UNDO.shift();REDO.length=0;undoUI()}
function undoPop(){if(undoHold)return;UNDO.pop();undoUI()}
function undoPost(){if(undoHold)return;const e=UNDO[UNDO.length-1];if(e&&e.c==null)e.c=e.d.money-S.money}
function undoClear(){UNDO.length=0;REDO.length=0;undoUI()}
function undoGo(back){const A=back?UNDO:REDO,B=back?REDO:UNDO;if(!A.length){toast(back?'Nichts zum Rückgängigmachen.':'Nichts zum Wiederherstellen.');return}
 const e=A.pop(),cur=serialize(),m=S.money,keep={day:S.day,log:S.log,hist:S.hist,flags:S.flags,ev:S.ev,over:S.over,ms:S.ms,stars:S.stars,ach:S.ach,tax:S.tax,bud:S.bud,sc:S.sc},ks=stat;
 if(!applyData(e.d)){toast('Das ließ sich nicht zurücknehmen.');return}Object.assign(S,keep);stat=ks;S.money=m+(back?1:-1)*(e.c||0);B.push({d:cur,c:e.c});
 newEpoch();refreshBest();cars.length=0;dirty={roads:1,blds:1,zones:1,cov:1,conn:1};select(null);gst=null;clearPrev();connectivity();relines();heights();distChanged();drawOld(1);ui();undoUI();planerUI();toast(back?'Rückgängig gemacht.':'Wiederhergestellt.')}
function undoUI(){const a=$('undoB'),b=$('redoB');if(a)a.disabled=!UNDO.length;if(b)b.disabled=!REDO.length}
// ---------- Pinsel ----------
const BRUSHK={zone:1,bull:1,tree:1,dist:1},brushPref={};
function brushRect(c){const r=tool.brush>>1;return[[c[0]-r,c[1]-r],[c[0]+r,c[1]+r]]}
function brushAt(c){if(!gst||!inG(c[0],c[1]))return;const key=c[0]+','+c[1];if(gst.last===key)return;gst.last=key;const R=brushRect(c);apply(tool,R[0],R[1])}
// ---------- Verkehr: Kreuzungen, Ampeln, Engstellen ----------
const SIG_K=60e3,VM=[0,.6,.8,1,1,1.5,2.2];let jn=null;
function jnOf(k){if(!jn){jn=new Uint8Array(N);for(let q=0;q<N;q++){if(!S.road[q])continue;const i=q%GW,j=(q/GW)|0;let n=0;for(const[a,b]of D4)if(inG(i+a,j+b)&&S.road[idx(i+a,j+b)])n++;jn[q]=n}}return jn[k]}
function sigNear(c){let best=-1,bd=9;for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const i=c[0]+di,j=c[1]+dj;if(!inG(i,j))continue;const k=idx(i,j);if(S.road[k]&&jnOf(k)>=3){const d=di*di+dj*dj;if(d<bd){bd=d;best=k}}}return best}
function sigPlan(c){const k=sigNear(c);return{cells:k<0?[[c[0],c[1],false]]:[[k%GW,(k/GW)|0,true]],cost:k<0||S.sig.includes(k)?0:SIG_K*costF(),ok:k>=0}}
function sigClick(c){const k=sigNear(c);if(k<0){toast('Hier ist keine Kreuzung. Eine Ampel braucht mindestens drei Straßenarme.');return}const on=S.sig.indexOf(k);undoPush();
 if(on>=0){S.sig.splice(on,1);toast('Ampel entfernt.')}else{if(!pay(SIG_K*costF())){undoPop();return}S.sig.push(k);toast('Ampel gesetzt ('+dm(SIG_K*costF())+').')}undoPost();sigDraw(1);sound()}
function sigPhase(){return Math.floor(lclock/7)%2}// 0: Ost-West grün, 1: Nord-Süd grün
let mSig=null;
function sigDraw(force){if(!grp||!S)return;if(!mSig){mSig=new T3.InstancedMesh(box,new T3.MeshBasicMaterial(),900);mSig.frustumCulled=false;mSig.count=0;grp.add(mSig)}
 const ph=sigPhase(),key=S.sig.length+'|'+ph+'|'+S.sig.join(',');if(!force&&key===sigDraw.k)return;sigDraw.k=key;let m=0;
 for(const k of S.sig){if(m>=897||!S.road[k])continue;const[x,y]=cxy(k),X=x+4.6,Y=y+4.6;
  M4.compose(V.set(X,Y,0),Q.identity(),SC.set(.32,.32,4.8));mSig.setMatrixAt(m,M4);Cc.setHex(0x2b2d31);mSig.setColorAt(m++,Cc);
  M4.compose(V.set(X,Y-.5,4.3),Q.identity(),SC.set(.55,.55,.9));mSig.setMatrixAt(m,M4);Cc.setHex(ph===0?0x2fbf5a:0xd8332a);mSig.setColorAt(m++,Cc);
  M4.compose(V.set(X-.5,Y,4.3),Q.identity(),SC.set(.55,.55,.9));mSig.setMatrixAt(m,M4);Cc.setHex(ph===1?0x2fbf5a:0xd8332a);mSig.setColorAt(m++,Cc)}
 mSig.count=m;mSig.instanceMatrix.needsUpdate=true;if(mSig.instanceColor)mSig.instanceColor.needsUpdate=true}
// Wie stark ein Auto auf Feld k vor der nächsten Kreuzung bremst (1 = gar nicht, 0 = steht)
function carGate(o,k){let f=1;if(DM.t30[k])f*=.65;const nk=o.p[o.k+1];if(nk==null||jnOf(nk)<3)return f;
 if(S.sig.includes(nk)){const ew=Math.abs(nk-k)===1;if(o.t>.5&&(sigPhase()===0)!==ew)return 0;return f}
 const cap=S.road[nk]?ROAD[S.road[nk]].cap:1;return f*Math.max(.3,1-traffic[nk]/(22*cap))}
let jamMk=[];
function jamSpots(){const c=[],out=[];for(let k=0;k<N;k++)if(S.road[k]){const r=traffic[k]/(30*ROAD[S.road[k]].cap);if(r>.75)c.push([r,k])}c.sort((a,b)=>b[0]-a[0]);
 for(const[r,k]of c){const i=k%GW,j=(k/GW)|0;if(out.some(o=>Math.abs(o.i-i)<12&&Math.abs(o.j-j)<12))continue;out.push({i,j,k,r:Math.min(r,9)});if(out.length>=6)break}return out}
function jamUI(){for(const m of jamMk)m.remove();jamMk=[];jamUI.n=0;if(view!=='verkehr'||!map||RP)return;const J=jamSpots();jamUI.n=J.length;
 for(const o of J){const e=document.createElement('div');e.className='jam';e.innerHTML=`Engstelle<small>${Math.round(Math.min(o.r,2)*100)} % ausgelastet${S.sig.includes(o.k)?' · mit Ampel':jnOf(o.k)>=3?' · Kreuzung ohne Ampel':''}</small>`;
  const[x,y]=cxy(o.k),l=G2L(x,y);jamMk.push(new maplibregl.Marker({element:e,anchor:'bottom'}).setLngLat(toLL(l[0],l[1])).addTo(map))}}
// ---------- Bezirke ----------
const DCOL=['#3b6fb6','#2a9d8f','#8e6cc0','#5a8f29','#b5651d','#4a6a8a','#a0522d','#2f7f6f'];
const POL={hoch:{n:'Keine Hochhäuser',d:'Großsiedlung höchstens Zeilenbau (5 Geschosse), Läden und Büros höchstens Stufe 2. Gilt fürs Aufstocken, Bestehendes bleibt.'},
 gruen:{n:'Mehr Grün',d:'Bäume und Parks wirken stärker auf die Wohnlage; es wird etwas langsamer gebaut.'},
 t30:{n:'Tempo 30',d:'Lärm von Hauptstraßen halbiert, Autos fahren langsamer.'},
 gew:{n:'Gewerbe fördern',d:'Läden und Büros zufriedener; kostet 2.000 DM je Laden oder Büro im Monat.'}};
let distSel=0;const DM={t30:new Uint8Array(N),gruen:new Uint8Array(N)};
function distNew(){const id=S.D.reduce((m,d)=>Math.max(m,d.id),0)+1;if(id>250){toast('Höchstens 250 Bezirke.');return 0}S.D.push({id,n:'Bezirk '+(id<=26?String.fromCharCode(64+id):id),col:(id-1)%DCOL.length,p:{}});return id}
function distOf(k){const d=S.dist[k];return d?S.D.find(x=>x.id===d):null}
function polB(b,key){const d=distOf(idx(b.i,b.j));return!!(d&&d.p[key])}
function distChanged(){const T=new Set(S.D.filter(d=>d.p.t30).map(d=>d.id)),G=new Set(S.D.filter(d=>d.p.gruen).map(d=>d.id));for(let k=0;k<N;k++){const d=S.dist[k];DM.t30[k]=d&&T.has(d)?1:0;DM.gruen[k]=d&&G.has(d)?1:0}dirty.zones=1}
function distOpts(){return S.D.map(d=>`<button type="button" data-d="${d.id}" aria-pressed="${distSel===d.id}"><i class="tsw" style="background:${DCOL[d.col]}"></i>${esc(d.n)}</button>`).join('')+`<button type="button" data-d="new">+ Neuer Bezirk</button><button type="button" data-d="-1" aria-pressed="${distSel===-1}">Radierer</button>`}
function distClick(b){const v=b.dataset.d;if(v==null)return;if(v==='new'){distSel=distNew();if(distSel)toast('Neuer Bezirk: Fläche aufziehen oder malen.')}else distSel=+v;toolOpts();planerUI()}
function distUI(){const e=$('plDist');if(!e)return;if(!S.D.length){e.innerHTML='<p class="mute">Noch keine Bezirke. Werkzeug „Bezirke“ wählen und Fläche aufziehen; dann hier Regeln setzen.</p>';return}
 const cnt=new Map();for(let k=0;k<N;k++)if(S.dist[k])cnt.set(S.dist[k],(cnt.get(S.dist[k])||0)+1);
 e.innerHTML=S.D.map(d=>`<div class="dist" data-id="${d.id}"><div class="dh"><i class="tsw" style="background:${DCOL[d.col]}"></i><input value="${esc(d.n)}" maxlength="24" aria-label="Name des Bezirks"><span class="mute">${fmtHa(cnt.get(d.id)||0)}</span><button type="button" class="x" data-del title="Bezirk auflösen" aria-label="Bezirk auflösen">×</button></div><div class="pols">${Object.entries(POL).map(([k,p])=>`<label title="${esc(p.d)}"><input type="checkbox" data-pol="${k}"${d.p[k]?' checked':''}> ${p.n}</label>`).join('')}</div></div>`).join('');
 e.oninput=ev=>{const w=ev.target.closest('.dist'),d=w&&S.D.find(x=>x.id===+w.dataset.id);if(!d)return;if(ev.target.matches('input[type=text],input:not([type])')){d.n=ev.target.value.slice(0,24)||d.n;if(tool&&tool.k==='dist')toolOpts()}};
 e.onchange=ev=>{const w=ev.target.closest('.dist'),d=w&&S.D.find(x=>x.id===+w.dataset.id);if(!d||!ev.target.dataset.pol)return;d.p[ev.target.dataset.pol]=ev.target.checked;distChanged();dirty.cov=1;requestCov();toast(`${d.n}: ${POL[ev.target.dataset.pol].n} ${ev.target.checked?'gilt':'aufgehoben'}.`)};
 e.onclick=ev=>{if(!ev.target.closest('[data-del]'))return;const w=ev.target.closest('.dist'),id=+w.dataset.id;undoPush();for(let k=0;k<N;k++)if(S.dist[k]===id)S.dist[k]=0;S.D=S.D.filter(d=>d.id!==id);undoPost();if(distSel===id)distSel=0;distChanged();dirty.cov=1;planerUI();if(tool&&tool.k==='dist')toolOpts()}}
// ---------- abgeleitete Karten: Bodenwert, Lärm, zu Fuß, Versorgungslücken ----------
const DER={wert:new Uint8Array(N),laerm:new Uint8Array(N),fuss:new Uint8Array(N),miss:new Uint8Array(N),res:new Uint8Array(N)};
const MISS=[['schule','Schule'],['kita','Kita'],['laden','Läden'],['park','Park'],['oev','Bus oder U-Bahn']];
function derive(){const L=DER.laerm;L.set(noise);const R=DER.res;R.fill(0);for(let k=0;k<N;k++)if(S.zone[k]===1||S.zone[k]===2)R[k]=1;for(const b of S.B)if(!b.s&&b.z<=2)for(const k of cellsOf(b))R[k]=1;
 for(let k=0;k<N;k++){if(!S.road[k]||traffic[k]<3)continue;const v=Math.min(200,traffic[k]*3)*(DM.t30[k]?.5:1),i=k%GW,j=(k/GW)|0;for(let dj=-2;dj<=2;dj++)for(let di=-2;di<=2;di++){const ii=i+di,jj=j+dj;if(!inG(ii,jj))continue;const q=idx(ii,jj),w=v*(1-Math.max(Math.abs(di),Math.abs(dj))*.3);if(w>L[q])L[q]=w}}
 const nr=new Uint8Array(N);for(let k=0;k<N;k++)if(S.road[k]&&conn[k]){const i=k%GW,j=(k/GW)|0;for(let dj=-4;dj<=4;dj++)for(let di=-4;di<=4;di++)if(inG(i+di,j+dj))nr[idx(i+di,j+dj)]=1}
 for(let k=0;k<N;k++){if(blocked[k]===2){DER.wert[k]=0;DER.fuss[k]=0;DER.miss[k]=0;continue}
  let w=30+cov.schule[k]*.06+cov.kita[k]*.04+cov.park[k]*.06+cov.laden[k]*.06+cov.bahnhof[k]*.09+cov.bus[k]*.04+cov.baum[k]*.03-L[k]*.08;if(!nr[k])w-=15;DER.wert[k]=Math.max(1,Math.min(100,Math.round(w)));
  const oev=Math.max(cov.bus[k],cov.bahnhof[k]),h=[cov.schule[k],cov.kita[k],cov.laden[k],cov.park[k],oev];let n=0,m=0;h.forEach((v,x)=>{if(v>40)n++;else m|=1<<x});DER.fuss[k]=n;DER.miss[k]=m}}
const mixC=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
const resCell=k=>DER.res[k]===1;
const DV={
 wert:k=>{const t=DER.wert[k]/100;if(!t)return null;return[...(t<.5?mixC([176,74,58],[232,200,92],t*2):mixC([232,200,92],[38,140,86],(t-.5)*2)),150]},
 laerm:k=>{const v=DER.laerm[k];return v>12?[118,52,160,Math.round(30+v*.62)]:null},
 fuss:k=>{const n=DER.fuss[k];return n?[22,104,168,25+n*30]:null},
 luecke:k=>{if(!resCell(k))return null;const m=DER.miss[k];let n=0;for(let x=0;x<5;x++)if(m>>x&1)n++;return n?[196,48,48,40+n*36]:[60,150,90,70]},
 bezirk:k=>{const d=distOf(k);if(!d)return null;const c=parseInt(DCOL[d.col].slice(1),16);return[c>>16&255,c>>8&255,c&255,120]}};
function derLegend(){const ramp=(c,t)=>`<span style="flex-basis:100%"><i style="background:linear-gradient(90deg,${c});width:70px"></i> ${t}</span>`;
 return{wert:ramp('rgb(176,74,58),rgb(232,200,92),rgb(38,140,86)','niedrig bis hoch')+'<span style="flex-basis:100%">Bodenwert als Spielwert: Schulen, Kitas, Läden, Parks, U-Bahn, Bus, Bäume heben ihn; Lärm und fehlende Straße senken ihn. Keine echten Bodenpreise.</span>',
  laerm:ramp('rgba(118,52,160,.25),rgba(118,52,160,.95)','leise bis laut')+'<span style="flex-basis:100%">Hauptstraßen und viel befahrene Straßen; Tempo 30 im Bezirk halbiert. Bäume dämpfen die Wirkung auf die Wohnungen.</span>',
  fuss:ramp('rgba(22,104,168,.2),rgba(22,104,168,.9)','0 bis 5 Ziele')+'<span style="flex-basis:100%">Wie viele von Schule, Kita, Läden, Park und Bus/U-Bahn in Reichweite liegen.</span>',
  luecke:'<span><i style="background:rgb(60,150,90)"></i>Wohnen, gut versorgt</span><span><i style="background:rgb(196,48,48)"></i>es fehlt etwas (kräftiger: mehr)</span><span style="flex-basis:100%">Zeigt auf Wohnflächen, was nicht in Reichweite ist. Maus darüber: was genau.</span>',
  bezirk:S.D.map(d=>`<span><i style="background:${DCOL[d.col]}"></i>${esc(d.n)}${Object.keys(POL).filter(p=>d.p[p]).map(p=>' · '+POL[p].n).join('')}</span>`).join('')||'<span>Noch keine Bezirke.</span>'}}
// ---------- Haushalt je Dienst ----------
const BUDK=[['schule','Schulen'],['kita','Kitas'],['park','Parks'],['feuer','Feuerwachen'],['heiz','Heizwerke'],['bus','Bus und Tram']];
const budDef=()=>({schule:100,kita:100,park:100,feuer:100,heiz:100,bus:100});
const budF=s=>(S.bud&&S.bud[s]||100)/100;
function budUI(){const e=$('bud');if(!e||!S)return;if(!e.dataset.on){e.dataset.on=1;e.oninput=ev=>{const k=ev.target.dataset.bud;if(!k)return;S.bud[k]=+ev.target.value;budUI();dirty.cov=1;requestCov()}}
 const cost=k=>k==='bus'?lineCost()*budF('bus'):S.B.reduce((a,b)=>a+(b.s===k?SERV[k].u*budF(k):0),0),cnt=k=>k==='bus'?(S.lines||[]).length:S.B.filter(b=>b.s===k).length;
 const rows=BUDK.map(([k,n])=>`<label class="budr"><span>${n} <small class="mute">${cnt(k)?cnt(k)+' · −'+dm(cost(k))+'/Mon.':'keine'}</small></span><b>${S.bud[k]} %</b><input type="range" min="50" max="150" step="10" value="${S.bud[k]}" data-bud="${k}" aria-label="Ausstattung ${n}"></label>`).join('');
 if(e.dataset.k!==rows){const a=document.activeElement,ak=a&&a.dataset&&a.dataset.bud;if(ak&&e.contains(a)){for(const[k]of BUDK){const r=e.querySelector(`[data-bud=${k}]`);if(r){r.previousElementSibling.textContent=S.bud[k]+' %';const s=r.parentNode.querySelector('small');if(s)s.textContent=cnt(k)?cnt(k)+' · −'+dm(cost(k))+'/Mon.':'keine'}}return}e.dataset.k=rows;e.innerHTML=rows}}
// ---------- Rückblick (Zeitraffer) ----------
let RP=null;
function replayStart(real){if(RP){replayStop();return}if(S.day<60||!S.B.length&&!S.segs.length){toast('Noch zu wenig gebaut für einen Rückblick.');return}
 RP={t:0,t1:S.day,sp:speed||setSpeed.last||4,real:!!real,key:'',dur:Math.min(45,Math.max(12,S.day/365*2.5)),v0:view};setSpeed(0);select(null);setTool(null);FLY=null;cars.length=0;peds.length=0;drawCars();drawPeds();
 $('rp').hidden=false;$('rpMode').textContent=real?'mit echter Bebauung als Umriss':'';if(real&&view!=='echt')setView('echt');jamUI();rpDraw()}
function replayStop(){if(!RP)return;const r=RP;RP=null;$('rp').hidden=true;if(r.real&&r.v0!=='echt')setView(r.v0);else{echtLayers();cmpUI()}dirty.roads=dirty.blds=dirty.zones=1;drawOld(1);drawTrees();setSpeed(r.sp)}
function replayStep(dt){if(!RP)return;if(!RP.hold){RP.t=Math.min(RP.t1,RP.t+dt*RP.t1/RP.dur);if(RP.t>=RP.t1)RP.hold=2.5}else if((RP.hold-=dt)<=0){replayStop();return}
 const d=dateOf(Math.floor(RP.t)),key=d.y*12+d.m;if(key!==RP.key){RP.key=key;rpDraw()}else{$('rpBar').style.width=(RP.t/RP.t1*100)+'%'}}
function rpDraw(){const d=dateOf(Math.floor(RP.t));$('rpDate').textContent=`${MON[d.m]} ${d.y}`;$('rpBar').style.width=(RP.t/RP.t1*100)+'%';
 const nb=S.B.filter(b=>(b.d0||0)<=RP.t).length;$('rpInfo').textContent=`${fmtN(nb)} Gebäude`;if(RP.real){echtLayers();if(d.m===0)cmpUI()}drawRoads();drawBlds();drawTrees();drawZones();map.triggerRepaint()}
// ---------- Flug und Straßenblick ----------
let FLY=null;
function flyToggle(){if(FLY){flyStop();return}if(RP)return;FLY={a:0,z:Math.max(15.9,Math.min(16.8,map.getZoom())),go:0};setFov(FOV0);camPreset.cur=null;
 map.easeTo({pitch:63,zoom:FLY.z,duration:900});setTimeout(()=>{if(FLY)FLY.go=1},920);document.querySelectorAll('#nav [data-n]').forEach(x=>{if(x.classList.contains('pv'))x.setAttribute('aria-pressed',x.dataset.n==='flug')});toast('Rundflug. Klicken, Mausrad oder Taste beendet ihn.')}
function flyStop(){if(!FLY)return;FLY=null;const b=document.querySelector('#nav [data-n=flug]');if(b)b.setAttribute('aria-pressed','false')}
function flyStep(dt){if(!FLY||!FLY.go)return;FLY.a+=dt*.12;map.jumpTo({bearing:map.getBearing()+dt*4.5,zoom:FLY.z+.35*Math.sin(FLY.a)})}
// ---------- Erfolge ----------
const ACH=[
 {id:'strasse',n:'Erster Spatenstich',d:'Die erste Straße liegt.',t:()=>S.segs.length>0},
 {id:'p1000',n:'1.000 Einwohner',t:()=>(stat.pop||0)>=1000},
 {id:'p10000',n:'10.000 Einwohner',t:()=>(stat.pop||0)>=1e4},
 {id:'p30000',n:'30.000 Einwohner',t:()=>(stat.pop||0)>=3e4},
 {id:'p50000',n:'50.000 Einwohner',t:()=>(stat.pop||0)>=5e4},
 {id:'bus',n:'Linie fährt',d:'Eine Bus- oder Straßenbahnlinie ist in Betrieb.',t:()=>(S.lines||[]).some(L=>L.ok)},
 {id:'ubahn',n:'Anschluss an die U-Bahn',d:'Ein U-Bahnhof ist ans Netz angebunden.',t:()=>S.B.some(b=>b.s==='bahnhof'&&b.bt<=0&&cellsOf(b).some(k=>mconn[k]))},
 {id:'punkt',n:'Hoch hinaus',d:'Das erste Punkthochhaus steht.',t:()=>!!S.flags.punkt},
 {id:'schule',n:'Platz für alle',d:'Jedes Schulkind hat einen Platz (ab 300 Kindern).',t:()=>(stat.kids||0)>=300&&(stat.seats||0)>=stat.kids},
 {id:'froh',n:'Gute Lage',d:'Zufriedenheit im Mittel 70 oder mehr, ab 5.000 Einwohnern.',t:()=>(stat.pop||0)>=5000&&(stat.happy||0)>=70},
 {id:'baum',n:'Gartenstadt',d:'1.000 Bäume gepflanzt.',t:()=>S.trees.length>=1000},
 {id:'ampel',n:'Geregelt',d:'Die erste Ampel steht.',t:()=>S.sig.length>0},
 {id:'bezirk',n:'Eigene Regeln',d:'Ein Bezirk hat eine Regel.',t:()=>S.D.some(d=>Object.values(d.p).some(Boolean))},
 {id:'fluss',n:'Freie Fahrt',d:'Keine Engstelle, ab 10.000 Einwohnern.',t:()=>(stat.pop||0)>=1e4&&!jamSpots().length},
 {id:'kasse',n:'Solide Kasse',d:'Im Monat mindestens 1 Mio. DM Überschuss.',t:()=>(stat.bal||0)>=1e6}];
function achCheck(){for(const a of ACH)if(!S.ach.includes(a.id)&&a.t()){S.ach.push(a.id);note(`Erfolg: ${a.n}${a.d?' – '+a.d:''}`);toast('Erfolg: '+a.n)}}
function mileUI(){const e=$('mile');if(!e||!S)return;let h='';
 if(S.sc==='frei')h='<p class="mute" style="margin:0 0 6px">Freies Bauen: alle Werkzeuge offen.</p>';
 else{const cur=MILE[S.ms],nx=MILE[S.ms+1],pop=stat.pop||0;h=`<div class="mst"><b>Stufe: ${cur.n}</b>${nx?`<span class="mute">nächste: ${nx.n} ab ${fmtN(nx.pop)} Einwohnern</span><div class="mbar"><i style="width:${Math.min(100,pop/nx.pop*100)}%"></i></div><span class="mute">${nx.t.length?'Dann neu: '+nx.t.map(id=>TOOLS.find(t=>t.id===id).n).join(', '):''}${nx.g?' · Zuschuss '+money(nx.g):''}</span>`:'<span class="mute">höchste Stufe erreicht</span>'}</div>`}
 h+=`<div class="ach">${ACH.map(a=>{const ok=S.ach.includes(a.id);return`<span class="${ok?'ok':''}" title="${esc(a.d||a.n)}">${ok?'✓ ':''}${a.n}</span>`}).join('')}</div>`;if(e.dataset.k!==h){e.dataset.k=h;e.innerHTML=h}}
// ---------- Messen ----------
const MSR={pts:[],closed:false};
function messLL(q){const l=G2L(q[0]*CS,q[1]*CS);return toLL(l[0],l[1])}
function messLen(P,closed){let s=0;for(let n=1;n<P.length;n++)s+=Math.hypot(P[n][0]-P[n-1][0],P[n][1]-P[n-1][1]);if(closed&&P.length>2)s+=Math.hypot(P[0][0]-P[P.length-1][0],P[0][1]-P[P.length-1][1]);return s*CS}
function messArea(P){let a=0;for(let n=0;n<P.length;n++){const p=P[n],q=P[(n+1)%P.length];a+=p[0]*q[1]-q[0]*p[1]}return Math.abs(a)/2*CS*CS}
function messDraw(extra){if(!map)return;const P=MSR.pts.concat(extra?[extra]:[]),L=P.map(messLL),F=[];
 if(L.length>1)F.push({type:'Feature',geometry:{type:'LineString',coordinates:MSR.closed?L.concat([L[0]]):L},properties:{}});
 if(MSR.closed&&L.length>2)F.push({type:'Feature',geometry:{type:'Polygon',coordinates:[L.concat([L[0]])]},properties:{}});
 for(const q of MSR.pts.map(messLL))F.push({type:'Feature',geometry:{type:'Point',coordinates:q},properties:{}});
 const g={type:'FeatureCollection',features:F};
 if(!map.getSource('mess')){map.addSource('mess',{type:'geojson',data:g});
  map.addLayer({id:'mess-f',type:'fill',source:'mess',filter:['==',['geometry-type'],'Polygon'],paint:{'fill-color':'#1c5fa8','fill-opacity':.18}});
  map.addLayer({id:'mess-l',type:'line',source:'mess',filter:['==',['geometry-type'],'LineString'],paint:{'line-color':'#ffffff','line-width':4}});
  map.addLayer({id:'mess-l2',type:'line',source:'mess',filter:['==',['geometry-type'],'LineString'],paint:{'line-color':'#1c5fa8','line-width':2,'line-dasharray':[2,1.5]}});
  map.addLayer({id:'mess-p',type:'circle',source:'mess',filter:['==',['geometry-type'],'Point'],paint:{'circle-radius':4.5,'circle-color':'#ffffff','circle-stroke-color':'#1c5fa8','circle-stroke-width':2}})}
 else map.getSource('mess').setData(g)}
const fmtM=m=>m<1000?fmtN(m)+' m':(m/1000).toLocaleString('de-DE',{maximumFractionDigits:2})+' km';
const fmtA=a=>a<1e4?fmtN(a)+' m²':(a/1e4).toLocaleString('de-DE',{maximumFractionDigits:2})+' ha';
const fmtHa=n=>(n*CS*CS/1e4).toLocaleString('de-DE',{maximumFractionDigits:1})+' ha';
function messText(P,closed){return closed?`Fläche <b>${fmtA(messArea(P))}</b> · Umfang ${fmtM(messLen(P,true))}`:`Strecke <b>${fmtM(messLen(P,false))}</b>${P.length>2?` · geschlossen ${fmtA(messArea(P))}`:''}`}
function messMove(p,e){if(MSR.closed){showTip(e,messText(MSR.pts,true)+'<br><span class="mute">Klicken: neu messen</span>');return}if(!MSR.pts.length){showTip(e,'Klicken: Messung beginnen');return}
 messDraw(p);showTip(e,messText(MSR.pts.concat([p]),false)+'<br><span class="mute">Klicken: Punkt · Startpunkt: Fläche schließen · Esc: löschen</span>')}
function messClick(p){if(MSR.closed){MSR.pts=[];MSR.closed=false}const P=MSR.pts;
 if(P.length>=3&&Math.hypot(p[0]-P[0][0],p[1]-P[0][1])<.9){MSR.closed=true;messDraw();const t=messText(P,true).replace(/<[^>]+>/g,'');$('toolInfo').textContent=t;toast(t);return}
 if(P.length&&Math.hypot(p[0]-P[P.length-1][0],p[1]-P[P.length-1][1])<.3)return;P.push([p[0],p[1]]);messDraw()}
function messClear(){MSR.pts=[];MSR.closed=false;if(map&&map.getSource('mess'))messDraw()}
// ---------- Planer ----------
const PL={on:false,ghost:false,gY:1975,v0:'normal',res:null};
const PL_MAPS=[['plan','Bauland'],['wert','Bodenwert'],['laerm','Lärm'],['fuss','Zu Fuß'],['luecke','Versorgungslücken'],['bezirk','Bezirke'],['verkehr','Verkehr'],['schule','Schulen'],['kita','Kitas'],['laden','Läden'],['park','Parks'],['bus','Bus und Tram'],['gelaende','Gelände'],['echt','Echte Bebauung']];
const PL_TOOLS=['pruef','mess','dist','up','sig'];
function planer(on){PL.on=on==null?!PL.on:!!on;document.body.classList.toggle('planer',PL.on);const b=$('planBtn');if(b)b.setAttribute('aria-pressed',PL.on);$('planer').hidden=!PL.on;
 if(PL.on){PL.v0=view;if(view==='normal'||view==='echt'||view==='hh'||view==='glueck'||view==='baum')setView('plan');if(map.getPitch()>8)camPreset('plan')}
 else{if(tool&&PL_TOOLS.includes(tool.id))setTool(null);if(PL_MAPS.some(m=>m[0]===view))setView(PL.v0&&!PL_MAPS.some(m=>m[0]===PL.v0)?PL.v0:'normal');messClear()}
 gridUpd();planerUI()}
function landStats(){let fA=0,fB=0,bA=0,rd=0,bu=0,zo=0;for(let k=0;k<N;k++){if(blocked[k]===2)continue;if(S.road[k]){rd++;continue}if(S.bld[k]){bu++;continue}if(blocked[k]===1){bA++;continue}if(S.zone[k]){zo++;continue}if(conn.length&&roadSideAny(k))fA++;else fB++}return{fA,fB,bA,rd,bu,zo}}
function planerUI(){if(!PL.on||!S)return;const L=landStats();
 $('plLand').innerHTML=`<span><i class="sw" style="background:rgb(70,200,115)"></i>frei, an Straße</span><b>${fmtHa(L.fA)}</b><span><i class="sw" style="background:rgb(226,236,214)"></i>frei, ohne Straße</span><b>${fmtHa(L.fB)}</b><span><i class="sw" style="background:rgb(150,112,84)"></i>Häuser von 1959</span><b>${fmtHa(L.bA)}</b><span>ausgewiesen, noch leer</span><b>${fmtHa(L.zo)}</b><span>bebaut</span><b>${fmtHa(L.bu)}</b><span>Straßen</span><b>${fmtHa(L.rd)}</b>`;
 $('plMaps').innerHTML=PL_MAPS.map(([k,n])=>`<button type="button" data-v="${k}" aria-pressed="${view===k}">${n}</button>`).join('');
 $('plTools').innerHTML=PL_TOOLS.map(id=>{const t=TOOLS.find(x=>x.id===id);return`<button type="button" data-t="${id}" aria-pressed="${!!(tool&&tool.id===id)}" title="${esc(t.hint)}"${unlocked(id)?'':' disabled'}>${t.n}</button>`}).join('');
 $('plGhost').setAttribute('aria-pressed',PL.ghost);document.querySelectorAll('#plGY [data-y]').forEach(x=>x.setAttribute('aria-pressed',+x.dataset.y===PL.gY));
 distUI();advice();if(PL.res)plRes()}
function advice(){const e=$('plTips');if(!e)return;derive();let res=0,gap=[0,0,0,0,0];for(let k=0;k<N;k++){if(!resCell(k))continue;res++;const m=DER.miss[k];for(let x=0;x<5;x++)if(m>>x&1)gap[x]++}
 const T=[];if(!S.segs.length)T.push('Zuerst eine Straße vom Rand ins Feld ziehen: ohne Anschluss wird nichts gebaut.');
 if(res)MISS.forEach(([,n],x)=>{const p=gap[x]/res;if(p>.15)T.push(`${Math.round(p*100)} % der Wohnflächen ohne ${n} in Reichweite.`)});
 const J=jamSpots().length;if(J)T.push(`${J} Engstelle${J>1?'n':''} im Verkehr: aufwerten, Ampel, zweite Zufahrt.`);
 if((stat.shaded||0)>.25)T.push(`${Math.round(stat.shaded*100)} % der Wohnhäuser liegen im Schatten höherer Nachbarn: mehr Abstand nach Süden.`);
 if((stat.pop||0)>8000&&!S.B.some(b=>b.s==='bahnhof'))T.push('Viele Einwohner, aber kein U-Bahnhof: Tunnel vom Nordrand bauen.');
 e.innerHTML=T.length?T.map(t=>`<li>${t}</li>`).join(''):'<li class="mute">Nichts Auffälliges.</li>'}
// Fläche prüfen: was passt hier hin? Bauformen und Personen nach den Spielregeln (FORM, 3,6 Personen je Wohnung höchstens)
function analyse(a,b){const C=rectCells(a,b).filter(([i,j])=>inG(i,j));let n=0,free=0,ready=0,best=0,road=0,ddr=0,bld=0,zoned=0;
 for(const[i,j]of C){const k=idx(i,j);n++;if(blocked[k]===2){ddr++;continue}if(S.road[k])road++;else if(S.bld[k])bld++;else if(blocked[k]===1)best++;else{free++;if(S.zone[k])zoned++;if(conn.length&&roadSideAny(k))ready++}}
 PL.res={a,b,n,free,ready,best,road,ddr,bld,zoned};plRes();if(!PL.on)planer(true)}
function plRes(){const r=PL.res,e=$('plRes');if(!r||!e)return;e.hidden=false;const ha=x=>x*CS*CS/1e4,net=ha(r.free+r.best)*.75;// 25 % für Wege, Höfe, Grün
 const kr=(stat.pop||0)>2000&&stat.K?{s:(stat.K.schule||0)/stat.pop,k:(stat.K.kita||0)/stat.pop}:{s:.13,k:.07};
 const rows=[[1,0],[1,2],[2,0],[2,1],[2,2]].map(([z,l])=>{const f=FORM[z][l],lot=f.lw*f.ld*CS*CS,u=z===1?[1,2,4][l]:Math.round(f.bw*f.bd*f.g*.75/70),W=Math.round(u/lot*1e4*net),E=Math.round(W*3.6),h=f.g*3+1,gap=Math.round(h/Math.tan(22*Math.PI/180));
  return`<tr><td>${f.n}<small>${f.g} Geschoss${f.g>1?'e':''} · Abstand nach Norden ${gap} m</small></td><td class="num">${fmtN(W)}</td><td class="num">${fmtN(E)}</td><td class="num">${Math.ceil(E*kr.s/SERV.schule.cap)||0} / ${Math.ceil(E*kr.k/SERV.kita.cap)||0}</td></tr>`}).join('');
 e.innerHTML=`<h3>Fläche geprüft <button type="button" class="x" data-x aria-label="Schließen">×</button></h3><div class="grid2"><span>Fläche</span><b>${fmtHa(r.n)}</b><span>frei</span><b>${fmtHa(r.free)}${r.ready?` <small class="mute">(${fmtHa(r.ready)} an Straße)</small>`:''}</b>${r.best?`<span>Häuser von 1959</span><b>${fmtHa(r.best)}</b>`:''}${r.bld?`<span>schon bebaut</span><b>${fmtHa(r.bld)}</b>`:''}${r.road?`<span>Straßen</span><b>${fmtHa(r.road)}</b>`:''}${r.ddr?`<span>DDR</span><b>${fmtHa(r.ddr)}</b>`:''}</div>
 <p class="mute" style="margin:8px 0 4px">Wenn die freie Fläche${r.best?' und der Bestand':''} ganz mit einer Bauform bebaut würde (Spielregeln, 25 % für Wege und Grün):</p>
 <table class="pt"><thead><tr><th>Bauform</th><th>Wohnungen</th><th>Menschen bis</th><th>Schulen / Kitas</th></tr></thead><tbody>${rows}</tbody></table>
 <p class="mute" style="font-size:11.5px;margin:6px 0 0">Abstand: damit das Erdgeschoss im Norden noch Licht über 22° bekommt (Spielregel für Verschattung). Schul- und Kita-Bedarf nach ${(stat.pop||0)>2000?'den Kindern in deiner Stadt':'einem Startwert'}.</p>`;
 e.onclick=ev=>{if(ev.target.closest('[data-x]')){PL.res=null;e.hidden=true}}}
function planerBind(){const P=$('planer');if(!P)return;
 P.addEventListener('click',e=>{const v=e.target.closest('[data-v]');if(v){setView(v.dataset.v);planerUI();return}
  const t=e.target.closest('[data-t]');if(t){const T=TOOLS.find(x=>x.id===t.dataset.t);setTool(tool&&tool.id===T.id?null:Object.assign({},T));planerUI();return}
  if(e.target.closest('#plGhost')){PL.ghost=!PL.ghost;echtLayers();planerUI();return}
  const y=e.target.closest('[data-y]');if(y){PL.gY=+y.dataset.y;PL.ghost=true;echtLayers();planerUI();return}
  const r=e.target.closest('[data-rp]');if(r){replayStart(r.dataset.rp==='real');return}
  if(e.target.closest('[data-close]'))planer(false)});
 $('planBtn').onclick=()=>planer();$('undoB').onclick=()=>undoGo(true);$('redoB').onclick=()=>undoGo(false);$('rpStop').onclick=()=>replayStop()}
function setView(v){view=v;jamUI();const vv=VIEWS.find(x=>x[0]===v);$('viewName').textContent=vv?vv[1]:v;$('viewBox').classList.toggle('vnorm',view==='normal');document.querySelectorAll('#views [data-view]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.view===v));
 if(view==='plan'&&map.getPitch()>8&&!PL.on)camPreset('plan');legend();cmpUI();echtLayers();geoView();drawZones();drawRoads();drawBlds();map.triggerRepaint();if(PL.on)planerUI()}
// ---------- Kalender, Tempo, Uhr ----------
const D0=Date.UTC(1960,0,1);
function monKey(d){const x=dateOf(d);return x.y*12+x.m}
const SPN=['Pause','Tagesablauf: 1 Tag in 40 s','Langsam: 1 Tag in 8 s','Gemächlich: 1 Tag in 1,5 s','Normal','Schnell','Sehr schnell'];
function clockTxt(){if(!(speed&&speed<=2))return'';const m=Math.floor(todT*1440),h=Math.floor(m/60);return` · ${String(h).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`}
function dateTxt(){const d=dateOf(S.day);return`${d.day}. ${MON[d.m]} ${d.y}${clockTxt()}`}
// ---------- echte Daten: Frost aus den DWD-Tageswerten ----------
function frostDay(){const w=seasOn&&wxDay();return!!(w&&(w.tx<=-3||w.snow>=15))}
function frostNote(fr){const f=S.flags;if(fr){f.frost=(f.frost||0)+1;if(f.frost===3){const w=wxDay();note(`Frost (echte Werte Tempelhof): höchstens ${w.tx.toLocaleString('de-DE')} °C${w.snow?`, ${w.snow} cm Schnee`:''}. Die Baustellen ruhen, bis es taut.`)}}else{if((f.frost||0)>=3)note('Tauwetter: die Baustellen laufen wieder.');f.frost=0}}

function chron(){const d=dateOf(S.day);
 if(d.y===1962&&d.m===10&&d.day>=7&&!S.flags.grund62){S.flags.grund62=1;note('7. November 1962: Grundsteinlegung der Gropiusstadt mit Walter Gropius und Willy Brandt (historisch). Im Spiel planst du an ihrer Stelle.')}
 if(d.y===1967&&d.m===9&&d.day>=2&&!S.flags.tram67){S.flags.tram67=1;note('2. Oktober 1967: In West-Berlin fährt die letzte Straßenbahn (historisch). Im Spiel darfst du weiter Straßenbahnen bauen.')}
 if(d.y===1961&&d.m===7&&d.day>=13&&!S.flags.mauer){S.flags.mauer=1;note('13. August 1961: Bau der Berliner Mauer. Das Spielfeld endet im Süden an der Grenze zur DDR (historisch).')}}
// ---------- Start ----------
const getJSON=u=>fetch(u).then(r=>{if(!r.ok)throw new Error(u);return r.json()});
const img=src=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src});
Promise.all([getJSON('frame.json'),getJSON('buildings.geojson'),img('lb_2025.jpg'),getJSON('bestand1959.json').catch(()=>null),getJSON('labels.json').catch(()=>null),getJSON('baeume1959.json').catch(()=>null),getJSON('wetter.json').catch(()=>null),getJSON('mauer.json').catch(()=>null)]).then(([F,G,I,J,LB,TB,WJ,MJ])=>{WX=WJ;MAUER=MJ;
 setupFrame(F);masks(G,I);prepBest(G,J);prepT59(TB);prepReal(G);loadRand();const dark=matchMedia('(prefers-color-scheme:dark)').matches;
 map=new maplibregl.Map({container:'map',maxPitch:85,attributionControl:false,antialias:true,dragRotate:true,
  style:{version:8,sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':dark?'#1d1f24':'#c9c5bc'}}]},
  center:[13.4645,52.4280],zoom:15.4,pitch:50,bearing:fieldB(),maxBounds:[[F.corners[0][0]-.015,F.corners[2][1]-.012],[F.corners[1][0]+.015,F.corners[0][1]+.012]]});
 map.on('load',()=>{img('lb_1959_rand.jpg').then(L=>{// Luftbild 1959, wo es fehlt aus 1969 (lb_1959_rand.jpg); übrige leere Ränder durchsichtig
   const c=document.createElement('canvas');c.width=L.width;c.height=L.height;const x=c.getContext('2d');x.drawImage(L,0,0);const d=x.getImageData(0,0,c.width,c.height),a=d.data;
   const W=c.width,H=c.height,isBg=p=>{const v=a[p];return a[p+1]===v&&a[p+2]===v&&(v<32||v>=211&&v<=217)},seen=new Uint8Array(W*H),q=[];
   for(let x=0;x<W;x++)q.push(x,(H-1)*W+x);for(let y=0;y<H;y++)q.push(y*W,y*W+W-1);
   while(q.length){const k=q.pop();if(seen[k])continue;seen[k]=1;if(!isBg(k*4))continue;a[k*4+3]=0;const x=k%W;if(x>0)q.push(k-1);if(x<W-1)q.push(k+1);if(k>=W)q.push(k-W);if(k<W*(H-1))q.push(k+W)}sharpen(d,W,H);x.putImageData(d,0,0);lbCanvas=c;
   const c2=document.createElement('canvas');c2.width=W;c2.height=H;const d2=new ImageData(new Uint8ClampedArray(a),W,H);tintLand(d2,W,H);c2.getContext('2d').putImageData(d2,0,0);lbTint=c2;photoPlane()});
   {const C=F.corners;map.addSource('feldf',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[[...C,C[0]]]}}});map.addSource('feld',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:[...C,C[0]]}}});
    map.addLayer({id:'feld-c',type:'line',source:'feld',paint:{'line-color':'#15171c','line-width':4,'line-opacity':.35}});map.addLayer({id:'feld',type:'line',source:'feld',paint:{'line-color':'#ffffff','line-width':2,'line-opacity':.9}})}
   getJSON('rand1969.geojson').then(g=>{map.addSource('rand',{type:'geojson',data:g});map.addLayer({id:'rand',type:'line',source:'rand',paint:{'line-color':'#ffffff','line-width':1.4,'line-opacity':.75,'line-dasharray':[3,2]}},'spiel')}).catch(()=>{});
  const had=load();if(!had){S=fresh()}refreshBest();
  lastMonth=monKey(S.day);$('tax').value=S.tax;$('taxL').textContent=S.tax+' %';
  initWorker();initScene();echtLayers();buildUI();bind();initLabels(LB);wxUI();wallsUpd();gridUpd();distChanged();planerBind();undoUI();sigDraw(1);setTool(null);setSpeed(4);connectivity();dirty.roads=1;coverage();heights();if(!had||stat.pop==null)month();else ui();$('load').remove();const sh=shareHash();if(sh)openShare(sh,!had);else if(!had)chooser(false);addEventListener('hashchange',()=>{const h=shareHash();if(h)openShare(h,false)});requestAnimationFrame(frame)});
}).catch(e=>{$('load').textContent='Spiel konnte nicht geladen werden.';console.error(e)});
window.GS={panels:v=>{document.body.classList.toggle('pc',v!==false);$('viewBox').open=v!==false},labels:()=>LBL.length,get BEST(){return BEST},blocked,connected:sg=>{const P=sg.p[0];return!!conn[idx(Math.floor(P[0]),Math.floor(P[1]))]},get lines(){return S.lines},cov,factors,line(t,pts){setTool(Object.assign({},TOOLS.find(x=>x.id===t)));for(const c of pts)lineClick(c);const n=S.lines.length;finishLine();const L=S.lines.length>n?S.lines[S.lines.length-1]:null;setTool(null);return L},selectLine,relines,get view(){return view},shareLink,openShare,readShare,shareDialog,get worker(){return{on:!!worker,...wStat}},compare:()=>{const c=compare();delete c.surec;delete c.P;return c},get REAL(){return REAL},setView:v=>{document.querySelector(`[data-view=${v}]`).click()},get slot(){return slot},slots:()=>slots(),save:()=>save(true),useSlot:id=>useSlot(id),saveDialog:()=>saveDialog(),ff:d=>fastForward(d),newGame:id=>startGame(id),get goals(){return goalState()},cellLL:(i,j)=>{const l=G2L((i+.5)*CS,(j+.5)*CS);return toLL(l[0],l[1])},select:b=>select(b),get map(){return map},get grp(){return grp},get S(){return S},get stat(){return stat},apply:(id,a,b,c)=>apply(TOOLS.find(t=>t.id===id),a,b,c),setSpeed,cars,blocked,undo:undoGo,planer,setView,replay:replayStart,fly:flyToggle,useTool:id=>setTool(id?Object.assign({},TOOLS.find(t=>t.id===id)):null),get tool(){return tool},analyse,jamSpots,derive,DER,PL,get RP(){return RP},dateTxt,cam:camPreset};
})();
