// Gropiusstadt 3D: three.js-Ebene in MapLibre. LoD2-Dächer, historische Prismen, Bäume, Sonne und Schatten.
// Lädt stufenweise: erst Blöcke aus den Grundrissen, dann LoD2-Dachformen (addLod2), dann Bäume (addTrees).
window.Twin=(function(){
const EC=40075016.686;
const COL={belegt:'#1d2bd8',rekonstruiert:'#6077ff',abgeleitet:'#c3cbf3',unbekannt:'#9a9ca3',gemessen:'#12a6c8',bau:'#e9cf3a',neutral:'#e4dfd4',neutralAlt:'#cfc9bd'};
function hex(c){const n=parseInt(c.slice(1),16);return[n>>16&255,n>>8&255,n&255]}
function sun(day,hour,lat,lon){ // day: Tag im Jahr, hour: Ortszeit (MEZ/MESZ)
  const r=Math.PI/180,g=2*Math.PI/365*(day-1+(hour-12)/24);
  const eot=229.18*(0.000075+0.001868*Math.cos(g)-0.032077*Math.sin(g)-0.014615*Math.cos(2*g)-0.040849*Math.sin(2*g));
  const dec=0.006918-0.399912*Math.cos(g)+0.070257*Math.sin(g)-0.006758*Math.cos(2*g)+0.000907*Math.sin(2*g)-0.002697*Math.cos(3*g)+0.00148*Math.sin(3*g);
  const tz=(day>=87&&day<=300)?2:1;
  const tst=hour*60+eot+4*lon-60*tz;const ha=(tst/4-180)*r;
  const sinEl=Math.sin(lat*r)*Math.sin(dec)+Math.cos(lat*r)*Math.cos(dec)*Math.cos(ha);const el=Math.asin(sinEl);
  let az=Math.atan2(Math.sin(ha),Math.cos(ha)*Math.sin(lat*r)-Math.tan(dec)*Math.cos(lat*r))+Math.PI;
  return{el:el/r,az:az/r};
}
function create(map,D){
  const T3=window.THREE;
  const [lon0,lat0]=D.origin,S=EC*Math.cos(lat0*Math.PI/180);
  const o=maplibregl.MercatorCoordinate.fromLngLat([lon0,lat0],0);
  const toL=(lon,lat)=>{const m=maplibregl.MercatorCoordinate.fromLngLat([lon,lat]);return[(m.x-o.x)*S,-(m.y-o.y)*S]};
  const MT=new T3.Matrix4().makeTranslation(o.x,o.y,0).scale(new T3.Vector3(1/S,-1/S,1/S));
  const EW=(D.ext&&D.ext[0])||1400,EH=(D.ext&&D.ext[1])||1300;
  const feats=D.B.features;
  const nP=Math.max(...feats.map(f=>f.id))+1;
  let list=[],nL=0,partsOf=new Map();
  // Zustand je Gebäude in Datentexturen; Seite 0 = gewähltes Jahr, Seite 1 = Vergleichsjahr
  const W=64;
  const mkSide=h=>{const a=new Float32Array(W*h*4),c=new Uint8Array(W*h*4);
    const ta=new T3.DataTexture(a,W,h,T3.RGBAFormat,T3.FloatType);ta.needsUpdate=true;
    const tc=new T3.DataTexture(c,W,h,T3.RGBAFormat,T3.UnsignedByteType);tc.needsUpdate=true;return{a,c,ta,tc}};
  const mk=n=>{const h=Math.max(1,Math.ceil(n/W)),s=mkSide(h);return{h,s:[s,null],uA:{value:s.ta},uC:{value:s.tc}}};
  let LL=null;const PP=mk(nP);
  // Prismen aus Grundrissen (Höhe 1, skaliert im Shader)
  const pp=[],pb=[];
  for(const f of feats){const g=f.geometry,polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;
    for(const poly of polys){let ring=poly[0].slice(0,-1).map(c=>new T3.Vector2(...toL(c[0],c[1])));
      if(T3.ShapeUtils.isClockWise(ring))ring=ring.reverse();
      const tris=T3.ShapeUtils.triangulateShape(ring,[]);
      for(const t of tris)for(const k of t){pp.push(ring[k].x,ring[k].y,1);pb.push(f.id)}
      for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];
        pp.push(a.x,a.y,0,b.x,b.y,0,b.x,b.y,1,a.x,a.y,0,b.x,b.y,1,a.x,a.y,1);for(let k=0;k<6;k++)pb.push(f.id)}}}
  const gP=new T3.BufferGeometry();gP.setAttribute('position',new T3.Float32BufferAttribute(pp,3));gP.setAttribute('bid',new T3.Float32BufferAttribute(pb,1));gP.computeVertexNormals();
  const U={storey:{value:1},fogC:{value:new T3.Color('#e8edf2')},fogK:{value:0},camD:{value:1}};
  const FOGU='uniform vec3 fogC;uniform float fogK;uniform float camD;\n';
  // Dunst: nimmt mit der Entfernung zur Kamera zu, bezogen auf den Abstand zur Bildmitte
  const FOGF='{float fw=1./gl_FragCoord.w/camD;gl_FragColor.rgb=mix(gl_FragColor.rgb,fogC,fogK*smoothstep(1.25,4.5,fw));}\n#include <tonemapping_fragment>';
  function fogPatch(mat){mat.onBeforeCompile=sh=>{sh.uniforms.fogC=U.fogC;sh.uniforms.fogK=U.fogK;sh.uniforms.camD=U.camD;
    sh.fragmentShader=FOGU+sh.fragmentShader.replace('#include <tonemapping_fragment>',FOGF)};mat.customProgramCacheKey=()=>'fog';return mat}
  function patch(mat,X,mode){
    const isP=X===PP;
    mat.onBeforeCompile=sh=>{
      sh.uniforms.lut=X.uA;sh.uniforms.lutc=X.uC;sh.uniforms.storeyOn=U.storey;sh.uniforms.idOff={value:isP?32768:0};
      sh.uniforms.fogC=U.fogC;sh.uniforms.fogK=U.fogK;sh.uniforms.camD=U.camD;
      const dec='attribute float bid;uniform sampler2D lut;uniform sampler2D lutc;uniform float idOff;varying vec3 vC;varying float vS;varying float vZ;varying float vSt;varying float vNz;varying float vSel;varying float vId;\n';
      sh.vertexShader=dec+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        vec2 uv0=vec2((mod(bid,${W}.)+.5)/${W}.,(floor(bid/${W}.)+.5)/${X.h}.);vec4 Lk=texture2D(lut,uv0);vC=texture2D(lutc,uv0).rgb;
        vS=Lk.r;vSt=Lk.g;vSel=Lk.b;transformed.z*=Lk.r;vZ=transformed.z;vNz=normal.z;vId=bid+idOff;`);
      const fdec='uniform float storeyOn;varying vec3 vC;varying float vS;varying float vZ;varying float vSt;varying float vNz;varying float vSel;varying float vId;\n';
      if(mode==='color'){
        // Wände werden zum Boden hin leicht dunkler (Kontaktschatten, reine Beleuchtung, keine Fassade)
        sh.fragmentShader=FOGU+fdec+sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',`if(vS<0.001)discard;
          vec3 cc=mix(vC,vec3(1.,.42,.1),vSel);
          if(storeyOn>.5&&vSt>1.&&abs(vNz)<.35){float f=fract((vZ+.05)/vSt);cc*=mix(1.,.8,1.-step(.22/vSt,f));}
          if(abs(vNz)<.35)cc*=mix(.74,1.,smoothstep(0.,9.,vZ));
          if(vNz>.5)cc*=.93;
          vec4 diffuseColor=vec4(cc,opacity);`).replace('#include <tonemapping_fragment>',FOGF);
      }else if(mode==='pick'){
        sh.fragmentShader=fdec+sh.fragmentShader.replace('void main() {','void main() {\nif(vS<0.001)discard;').replace('vec4 diffuseColor = vec4( diffuse, opacity );','float q=vId+1.;vec4 diffuseColor=vec4(mod(q,256.)/255.,floor(q/256.)/255.,0.,1.);');
      }else{
        sh.fragmentShader=fdec+sh.fragmentShader.replace('void main() {','void main() {\nif(vS<0.001)discard;');
      }
    };
    mat.customProgramCacheKey=()=>mode+(isP?'P':'L');
    return mat;
  }
  const scene=new T3.Scene(),cam=new T3.Camera();
  const mats={L:null,P:null},pickM={L:null,P:null};
  let meshL=null;
  const meshP=new T3.Mesh(gP,mats.P=patch(new T3.MeshLambertMaterial({color:0xffffff}),PP,'color'));
  const addB=(m,X)=>{m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;
    m.customDepthMaterial=patch(new T3.MeshDepthMaterial({depthPacking:T3.RGBADepthPacking}),X,'depth');scene.add(m)};
  addB(meshP,PP);pickM.P=patch(new T3.MeshBasicMaterial(),PP,'pick');
  const bMeshes=()=>meshL?[meshL,meshP]:[meshP];
  // Boden für Schatten
  const ground=new T3.Mesh(new T3.PlaneGeometry(EW+1200,EH+1200),new T3.ShadowMaterial({opacity:.5}));ground.position.z=.06;ground.receiveShadow=true;ground.frustumCulled=false;scene.add(ground);
  // Licht
  const amb=new T3.HemisphereLight(0xdfe8ff,0x8a8070,1.3);amb.position.set(0,0,1);scene.add(amb);
  const dl=new T3.DirectionalLight(0xfff1dc,2.6);dl.castShadow=true;
  const mobile=Math.min(screen.width,screen.height)<700;
  const SMS=Math.min(mobile?4096:8192,(()=>{try{const c=document.createElement('canvas').getContext('webgl2');return c?c.getParameter(c.MAX_TEXTURE_SIZE):4096}catch(e){return 4096}})());dl.shadow.mapSize.set(SMS,SMS);
  Object.assign(dl.shadow.camera,{left:-EW/2-250,right:EW/2+250,top:EH/2+250,bottom:-EH/2-250,near:10,far:6000});dl.shadow.bias=-0.0004;dl.shadow.normalBias=.4;
  dl.layers.enable(1);amb.layers.enable(1);scene.add(dl);scene.add(dl.target);
  // Die Schattenkarte hängt nicht von der Kamera ab: nur neu rechnen, wenn sich Sonne oder Szene ändern
  let shDirty=true;const dirty=()=>{shDirty=true;map.triggerRepaint()};
  // Bäume (zwei Sätze: gewähltes Jahr und Vergleichsjahr)
  let TR=[],nT=0,trA=null,trB=null;
  const crownG=new T3.IcosahedronGeometry(1,1),coneG=new T3.ConeGeometry(1,1,7);coneG.rotateX(Math.PI/2);
  const trunkG=new T3.CylinderGeometry(.18,.25,1,5);trunkG.rotateX(Math.PI/2);trunkG.translate(0,0,.5);
  const crownM=fogPatch(new T3.MeshLambertMaterial({color:0xffffff})),trunkM=fogPatch(new T3.MeshLambertMaterial({color:0x6b5a48}));
  const cL=new T3.Color('#5d8a47'),cL2=new T3.Color('#6f9a52'),cN=new T3.Color('#3d6a48');
  const Z=new T3.Matrix4().makeScale(0,0,0),M4=new T3.Matrix4(),q=new T3.Quaternion(),v3=new T3.Vector3(),sc=new T3.Vector3();
  function mkTrees(){
    const iC=new T3.InstancedMesh(crownG,crownM,nT),iN=new T3.InstancedMesh(coneG,crownM,nT),iT=new T3.InstancedMesh(trunkG,trunkM,nT),all=[iC,iN,iT];
    for(const m of all){m.castShadow=true;m.frustumCulled=false;scene.add(m)}
    for(let i=0;i<nT;i++){const t=TR[i];(t[8]?iN:iC).setColorAt(i,t[8]?cN:(i%3?cL:cL2));(t[8]?iC:iN).setColorAt(i,cL)}
    return{all,update(Y,on){
      for(let i=0;i<nT;i++){const t=TR[i];let k=0;
        if(on){if(Y>=9999)k=1;else if(t[4]&&t[4]<=Y){const age=Y-t[4]+3,now=2026-t[4]+3;k=Math.max(.15,Math.min(1,Math.pow(age/now,.6)))}}
        if(!k){iC.setMatrixAt(i,Z);iN.setMatrixAt(i,Z);iT.setMatrixAt(i,Z);continue}
        const h=t[2]*k,cr=t[3]*k/2,ch=Math.max(1.5,h*.62);
        M4.compose(v3.set(t[0],t[1],h-ch/2),q.identity(),sc.set(cr,cr,ch/2));
        if(t[8]){iN.setMatrixAt(i,M4);iC.setMatrixAt(i,Z)}else{iC.setMatrixAt(i,M4);iN.setMatrixAt(i,Z)}
        M4.compose(v3.set(t[0],t[1],0),q,sc.set(k,k,Math.max(.5,h-ch*.8)));iT.setMatrixAt(i,M4)}
      for(const m of all){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}}};
  }
  const treeM=()=>[...(trA?trA.all:[]),...(trB?trB.all:[])];
  function trees(){if(trA)trA.update(year,treesOn);if(trB&&cmp)trB.update(cmp.Y,treesOn);dirty()}
  // Zustand
  let year=1969,mode='sicherheit',sel=-1,treesOn=true,anim=null,cmp=null,split=0;
  const cur={L:new Float32Array(0),P:new Float32Array(nP)};
  function storeyH(p){const H=p.hx||p.h;return p.aog>0?H/Math.max(p.aog,1):0}
  function plan(Y){
    const t={L:new Float32Array(nL),P:new Float32Array(nP),cL:new Array(nL),cP:new Array(nP),stL:new Float32Array(nL),stP:new Float32Array(nP)};
    const cs=(p,meas)=>mode==='neutral'?(meas==='bau'?COL.bau:COL.neutral):(meas?COL[meas]:COL[p.s]||COL.unbekannt);
    for(const f of feats){const p=f.properties,i=f.id,parts=partsOf.get(i)||[];
      if(!(Y>=9999||p.ab<=Y))continue;
      const m=Y<9999&&p.st?p.st[String(Y)]:null,sh=storeyH(p);
      if(m&&m[1]!=='fertig'){t.P[i]=Math.max(m[0],.35);t.cP[i]=cs(p,'bau');t.stP[i]=sh}
      else if(parts.length){for(const k of parts){t.L[k]=1;t.cL[k]=cs(p,m?'gemessen':null);t.stL[k]=sh}}
      else{t.P[i]=p.h;t.cP[i]=cs(p,m?'gemessen':null);t.stP[i]=sh}}
    if(Y>=9999)list.forEach((b,k)=>{if(b.m<0){t.L[k]=1;t.cL[k]=mode==='neutral'?COL.neutralAlt:COL.unbekannt;t.stL[k]=0}});
    return t;
  }
  function write(X,k,vals,cols,st,selIdx){
    if(!X)return;const s=X.s[k]||(X.s[k]=mkSide(X.h));
    for(let i=0;i<vals.length;i++){s.a[i*4]=vals[i];s.a[i*4+1]=st[i];s.a[i*4+2]=selIdx(i)?1:0;if(cols[i]){const c=hex(cols[i]);s.c[i*4]=c[0];s.c[i*4+1]=c[1];s.c[i*4+2]=c[2];s.c[i*4+3]=255}}
    s.ta.needsUpdate=true;s.tc.needsUpdate=true;
  }
  const selL=i=>sel>=0&&list[i].m===sel,selP=i=>i===sel;
  let target=null;
  const writeA=()=>{if(!target)return;write(LL,0,cur.L,target.cL,target.stL,selL);write(PP,0,cur.P,target.cP,target.stP,selP)};
  const writeB=()=>{if(!cmp)return;write(LL,1,cmp.t.L,cmp.t.cL,cmp.t.stL,selL);write(PP,1,cmp.t.P,cmp.t.cP,cmp.t.stP,selP)};
  // Texturiertes Mesh (Berlin 3D-Mesh, optional, nur Bestand heute)
  const fac=new T3.Group();fac.visible=false;scene.add(fac);let facOn=true,facN=0;
  function facVis(){const on=facN>0&&facOn&&year>=2025&&!cmp;fac.visible=on;for(const m of bMeshes())m.visible=!on;dirty()}
  function setFacades(J){const b64=s=>{const t=atob(s),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);return new Float32Array(u.buffer)};
    const ld=new T3.TextureLoader();
    for(const g of J.groups){const geo=new T3.BufferGeometry();geo.setAttribute('position',new T3.BufferAttribute(b64(g.pos),3));geo.setAttribute('uv',new T3.BufferAttribute(b64(g.uv),2));geo.computeVertexNormals();
      const tx=ld.load(g.tex,()=>map.triggerRepaint());tx.colorSpace=T3.SRGBColorSpace;tx.anisotropy=4;
      const m=new T3.Mesh(geo,new T3.MeshLambertMaterial({map:tx,side:T3.DoubleSide}));m.castShadow=m.receiveShadow=true;m.frustumCulled=false;fac.add(m);facN+=g.n}
    facVis();return facN}
  function apply(Y,animate){
    const from={L:cur.L.slice(),P:cur.P.slice()};target=plan(Y);year=Y;facVis();SH.dirty=true;if(SH.on){SH.want=SH.day}
    const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t0=performance.now(),Dur=(animate&&!RM)?1700:0;
    anim={step(now){const t=Dur?Math.max(0,Math.min(1,(now-t0)/Dur)):1;
      for(const [k,n] of[['L',nL],['P',nP]]){const F=from[k],To=target[k],C=cur[k];
        for(let i=0;i<n;i++){if(F[i]===To[i]){C[i]=To[i];continue}const id=k==='L'?Math.max(list[i].m,0):i;const e=Math.max(0,Math.min(1,t*1.5-(id%10)*.05));const ee=e*e*(3-2*e);C[i]=F[i]+(To[i]-F[i])*ee}}
      writeA();
      return t<1}};
    trees();
  }
  // LoD2-Dachformen nachladen: ersetzen die Blöcke, sobald sie da sind
  function addLod2(L){
    list=L.list;nL=list.length;partsOf=new Map();list.forEach((b,i)=>{if(b.m>=0){if(!partsOf.has(b.m))partsOf.set(b.m,[]);partsOf.get(b.m).push(i)}});
    LL=mk(nL);cur.L=new Float32Array(nL);
    const gL=new T3.BufferGeometry();gL.setAttribute('position',new T3.BufferAttribute(L.pos,3));
    const bidL=new Float32Array(L.pos.length/3);list.forEach((b,i)=>bidL.fill(i,b.s*3,(b.s+b.n)*3));
    gL.setAttribute('bid',new T3.BufferAttribute(bidL,1));gL.computeVertexNormals();
    meshL=new T3.Mesh(gL,mats.L=patch(new T3.MeshLambertMaterial({color:0xffffff}),LL,'color'));
    mats.L.transparent=mats.P.transparent;mats.L.opacity=mats.P.opacity;
    addB(meshL,LL);pickM.L=patch(new T3.MeshBasicMaterial(),LL,'pick');
    apply(year,false);if(cmp){cmp.t=plan(cmp.Y);writeB()}
  }
  function addTrees(J){TR=J.t;nT=TR.length;trA=mkTrees();if(cmp){trB=mkTrees();for(const m of trB.all)m.visible=false}trees()}
  function setSel(id){sel=id;writeA();writeB();map.triggerRepaint()}
  // Vergleich: rechts vom Teiler ein zweites Jahr (Gebäude, Bäume, Luftbild)
  let gB=null,gBurl='';
  function setCompare(c){
    if(!c){cmp=null;if(gB)gB.visible=false;if(trB)for(const m of trB.all)m.visible=false;facVis();return}
    if(!gB){const P=c.corners.map(p=>toL(p[0],p[1])),g=new T3.BufferGeometry();
      g.setAttribute('position',new T3.Float32BufferAttribute([P[0][0],P[0][1],.03,P[1][0],P[1][1],.03,P[2][0],P[2][1],.03,P[3][0],P[3][1],.03],3));
      g.setAttribute('uv',new T3.Float32BufferAttribute([0,1,1,1,1,0,0,0],2));g.setIndex([0,3,1,1,3,2]);
      gB=new T3.Mesh(g,new T3.MeshBasicMaterial({color:0xffffff,side:T3.DoubleSide,depthWrite:false,toneMapped:false}));gB.renderOrder=-5;gB.frustumCulled=false;gB.visible=false;scene.add(gB)}
    if(c.url!==gBurl){gBurl=c.url;const old=gB.material.map;
      new T3.TextureLoader().load(c.url,tx=>{if(gBurl!==c.url){tx.dispose();return}tx.colorSpace=T3.SRGBColorSpace;tx.anisotropy=8;gB.material.map=tx;gB.material.needsUpdate=true;if(old)old.dispose();map.triggerRepaint()})}
    cmp={Y:c.year,t:plan(c.year)};writeB();
    if(nT&&!trB){trB=mkTrees();for(const m of trB.all)m.visible=false}
    trees();facVis();
  }
  function useSide(k){
    for(const X of[LL,PP])if(X&&X.s[k]){X.uA.value=X.s[k].ta;X.uC.value=X.s[k].tc}
    if(gB)gB.visible=k===1&&!!gB.material.map;
    if(trA)for(const m of trA.all)m.visible=k===0;
    if(trB)for(const m of trB.all)m.visible=k===1;
  }
  const WX={cloud:0,rain:0,wind:0,windDir:270};let lastSun=[172,15,true];
  let sunInfo={el:40,az:200};
  function setSun(day,hour,shadows){lastSun=[day,hour,shadows];
    const s=sun(day,hour,lat0,lon0);sunInfo=s;const r=Math.PI/180;
    const dir=new T3.Vector3(Math.sin(s.az*r)*Math.cos(s.el*r),Math.cos(s.az*r)*Math.cos(s.el*r),Math.sin(s.el*r));
    dl.position.copy(dir.multiplyScalar(3000));dl.target.position.set(0,0,0);
    const up=Math.max(0,Math.sin(s.el*r));
    const cv=WX.cloud/100,dim=1-.78*cv*cv;
    dl.intensity=s.el>0?2.6*Math.min(1,up*2.2+.15)*dim:0;dl.castShadow=!!shadows&&s.el>1&&cv<.97;
    const warm=Math.max(0,1-up*3);dl.color.setRGB(1,.95-.25*warm,.86-.45*warm);
    amb.intensity=s.el>0?.9+.5*up:.55;amb.color.setRGB(s.el>0?.87:.45,s.el>0?.91:.5,s.el>0?1:.75);
    ground.material.opacity=.5*Math.min(1,up*3)*(1-.85*cv);amb.intensity*=1+.25*cv;
    dirty();return s;
  }
  // Besonnung: Schattenstunden eines Tages auf GPU aufsummieren (15-Minuten-Schritte)
  const SH={W:EW,H:EH,res:2048,rt:null,want:null,day:0,len:0,on:false,cb:null};
  const accM=new T3.ShadowMaterial({color:0xffffff,opacity:.25,transparent:true,blending:T3.CustomBlending,blendSrc:T3.SrcAlphaFactor,blendDst:T3.OneFactor,blendEquation:T3.AddEquation,depthTest:false,depthWrite:false});
  const accP=new T3.Mesh(new T3.PlaneGeometry(SH.W,SH.H),accM);accP.position.z=.3;accP.receiveShadow=true;accP.layers.set(1);accP.frustumCulled=false;scene.add(accP);
  const oc=new T3.OrthographicCamera(-SH.W/2,SH.W/2,SH.H/2,-SH.H/2,1,6000);oc.position.set(0,0,3000);oc.layers.set(1);oc.updateMatrixWorld();
  const shU={tex:{value:null},len:{value:1},op:{value:.82}};
  const shMat=new T3.ShaderMaterial({uniforms:shU,transparent:true,depthWrite:false,
    vertexShader:'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`uniform sampler2D tex;uniform float len;uniform float op;varying vec2 vU;
      vec3 ramp(float t){vec3 a=vec3(.11,.12,.37),b=vec3(.42,.24,.6),c=vec3(.91,.5,.23),d=vec3(1.,.9,.42);
        return t<.33?mix(a,b,t/.33):t<.66?mix(b,c,(t-.33)/.33):mix(c,d,(t-.66)/.34);}
      void main(){float shd=texture2D(tex,vU).r;float h=clamp(len-shd,0.,len);gl_FragColor=vec4(ramp(h/max(len,.01)),op);
        #include <colorspace_fragment>
      }`});
  const shP=new T3.Mesh(new T3.PlaneGeometry(SH.W,SH.H),shMat);shP.position.z=.25;shP.visible=false;shP.frustumCulled=false;shP.renderOrder=-1;scene.add(shP);
  function runSunHours(r){
    const day=SH.want;SH.want=null;
    if(!SH.rt)SH.rt=new T3.WebGLRenderTarget(SH.res,SH.res,{type:T3.HalfFloatType,depthBuffer:false});
    const keep={pos:dl.position.clone(),cs:dl.castShadow,int:dl.intensity},vis=[shP.visible,fac.visible];shP.visible=false;
    // Fassaden-Mesh nicht mitrechnen: Analyse bezieht sich auf das angezeigte Jahr (LoD2/Blöcke)
    const lv=[iV.visible,iU.visible,rain.visible];iV.visible=iU.visible=rain.visible=false;
    const bm=bMeshes(),tm=trA?trA.all:[];fac.visible=false;for(const m of bm)m.visible=true;
    r.setRenderTarget(SH.rt);r.setClearColor(0x000000,0);r.clear();
    const cw=[mats.L,mats.P,crownM,trunkM].filter(Boolean);for(const m of[...bm,...tm])m.layers.enable(1);for(const m of cw){m.colorWrite=false;m.depthWrite=false}
    const se=r.shadowMap.enabled;r.shadowMap.enabled=true;dl.castShadow=true;let n=0;const rd=Math.PI/180;
    for(let hh=0;hh<24;hh+=.25){const s=sun(day,hh+.125,lat0,lon0);if(s.el<=0)continue;n++;
      if(s.el<1.5)continue; // flache Sonne: Schattenkarte unzuverlässig, als verschattet gezählt
      dl.position.set(Math.sin(s.az*rd)*Math.cos(s.el*rd),Math.cos(s.az*rd)*Math.cos(s.el*rd),Math.sin(s.el*rd)).multiplyScalar(3000);
      dl.updateMatrixWorld();r.shadowMap.needsUpdate=true;r.render(scene,oc);}
    // Schritte mit sehr flacher Sonne fehlen in der Summe -> zählen als Schatten
    let low=0;for(let hh=0;hh<24;hh+=.25){const s=sun(day,hh+.125,lat0,lon0);if(s.el>0&&s.el<1.5)low++}
    SH.len=n*.25;SH.low=low*.25;SH.day=day;
    for(const m of[...bm,...tm])m.layers.disable(1);for(const m of cw){m.colorWrite=true;m.depthWrite=true}
    r.setRenderTarget(null);r.shadowMap.enabled=se;dl.position.copy(keep.pos);dl.castShadow=keep.cs;dl.intensity=keep.int;dl.updateMatrixWorld();
    shP.visible=vis[0];facVis();[iV.visible,iU.visible,rain.visible]=lv;
    shU.tex.value=SH.rt.texture;shU.len.value=SH.len-SH.low; // flache Randminuten nicht als Sonnenstunden
    shP.visible=SH.on;shDirty=true;if(SH.cb)SH.cb({len:SH.len-SH.low,day});
  }
  function sunHours(day,on,cb){SH.on=on;SH.cb=cb;if(on){if(SH.day!==day||!SH.rt||SH.dirty){SH.want=day;SH.dirty=false}else shP.visible=true}else shP.visible=false;map.triggerRepaint()}
  // Live: Fahrzeuge (schematische Körper), Regen
  const VG=new T3.BoxGeometry(1,1,1);VG.translate(0,0,.5);
  const vMat=new T3.MeshLambertMaterial({color:0xffffff}),uMat=new T3.MeshLambertMaterial({color:0xffffff,transparent:true,opacity:.6,depthTest:false});
  const MAXV=200,iV=new T3.InstancedMesh(VG,vMat,MAXV),iU=new T3.InstancedMesh(VG,uMat,MAXV);iV.castShadow=true;iU.renderOrder=5;
  for(const m of[iV,iU]){m.frustumCulled=false;m.count=0;scene.add(m)}
  let veh=[],vAnim=null,vSlow=false,vTimer=0;const vq=new T3.Quaternion(),vz=new T3.Vector3(0,0,1),vcol=new T3.Color();
  function drawV(t){let a=0,b=0;
    for(const v of veh){const k=t,x=v.x0+(v.x-v.x0)*k,y=v.y0+(v.y-v.y0)*k,hd=v.h0+(((v.h-v.h0+540)%360)-180)*k;v.cx=x;v.cy=y;v.ch=hd;
      vq.setFromAxisAngle(vz,-hd*Math.PI/180);M4.compose(v3.set(x,y,v.under?-9:0),vq,sc.set(v.w,v.l,v.ht));vcol.set(v.col);
      if(v.under){iU.setMatrixAt(b,M4);iU.setColorAt(b,vcol);b++}else{iV.setMatrixAt(a,M4);iV.setColorAt(a,vcol);a++}}
    iV.count=a;iU.count=b;for(const m of[iV,iU]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
    if(iV.visible)shDirty=true}
  function setVehicles(list,animate,ms){
    const old=new Map(veh.map(v=>[v.id,v]));
    veh=list.slice(0,MAXV).map(v=>{const o=old.get(v.id);return Object.assign({},v,{x0:o?o.cx??o.x:v.x,y0:o?o.cy??o.y:v.y,h0:o?o.ch??o.h:v.h})});
    const D=ms||1800;vSlow=D>5000;
    if(animate){const t0=performance.now();vAnim=now=>{const k=Math.min(1,(now-t0)/D);drawV(D>5000?k:k*k*(3-2*k));return k<1}}else drawV(1);
    map.triggerRepaint()}
  const RN=4000,rg=new T3.BufferGeometry(),rp=new Float32Array(RN*6);
  for(let i=0;i<RN;i++){const x=(Math.random()-.5)*EW,y=(Math.random()-.5)*EH,z=Math.random()*220;rp.set([x,y,z,x,y,z-3.5],i*6)}
  rg.setAttribute('position',new T3.BufferAttribute(rp,3));
  const rain=new T3.LineSegments(rg,new T3.LineBasicMaterial({color:0xb8c6d8,transparent:true,opacity:.55}));rain.visible=false;rain.frustumCulled=false;scene.add(rain);
  function stepRain(){if(!rain.visible)return false;const a=rg.attributes.position.array,sp=3+WX.rain*2,dx=Math.sin(WX.windDir*Math.PI/180)*-WX.wind*.02,dy=Math.cos(WX.windDir*Math.PI/180)*-WX.wind*.02;
    for(let i=0;i<RN;i++){let z=a[i*6+2]-sp;let x=a[i*6]+dx,y=a[i*6+1]+dy;if(z<0){z=200+Math.random()*20;x=(Math.random()-.5)*EW;y=(Math.random()-.5)*EH}
      a.set([x,y,z,x-dx*2,y-dy*2,z-3.5],i*6)}rg.attributes.position.needsUpdate=true;return true}
  function setWeather(w){Object.assign(WX,w||{});rain.visible=WX.rain>.05;rg.setDrawRange(0,Math.round(Math.min(1,.15+WX.rain/4)*RN)*2);setSun(...lastSun);map.triggerRepaint()}
  let proj=null;
  const layer={id:'twin',type:'custom',renderingMode:'3d',
    onAdd(m,gl){
      this.r=new T3.WebGLRenderer({canvas:m.getCanvas(),context:gl,antialias:true});
      this.r.autoClear=false;this.r.shadowMap.enabled=true;this.r.shadowMap.type=T3.PCFSoftShadowMap;this.r.shadowMap.autoUpdate=false;this.r.setPixelRatio(1);
    },
    render(gl,matrix){
      const r=this.r,now=performance.now();if(anim){shDirty=true;if(!anim.step(now))anim=null}if(vAnim&&!vAnim(now))vAnim=null;const rOn=stepRain();
      proj=new T3.Matrix4().fromArray(matrix).multiply(MT);
      cam.projectionMatrix.copy(proj);cam.projectionMatrixInverse.copy(proj).invert();
      const c=map.getCenter(),cl=toL(c.lng,c.lat),e=proj.elements;U.camD.value=Math.max(1e-6,e[3]*cl[0]+e[7]*cl[1]+e[15]);
      r.resetState();
      if(SH.want!==null&&!anim){runSunHours(r);r.resetState()}
      const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;r.setViewport(0,0,w,h);
      if(cmp){
        const sx=Math.max(0,Math.min(w,Math.round(split*w/map.getCanvas().clientWidth)));
        r.setScissorTest(true);
        if(sx>0){useSide(0);r.shadowMap.needsUpdate=true;r.setScissor(0,0,sx,h);r.render(scene,cam)}
        if(sx<w){useSide(1);r.shadowMap.needsUpdate=true;r.setScissor(sx,0,w-sx,h);r.render(scene,cam)}
        useSide(0);r.setScissorTest(false);shDirty=true;
      }else{
        if(shDirty){r.shadowMap.needsUpdate=true;shDirty=false}
        r.render(scene,cam);
      }
      if(anim||rOn||vAnim&&!vSlow)map.triggerRepaint();
      else if(vAnim&&!vTimer)vTimer=setTimeout(()=>{vTimer=0;map.triggerRepaint()},120);
    }};
  map.addLayer(layer,D.before);
  let rt=null;
  function pick(px,py){
    const r=layer.r;if(!r||!proj)return null;
    const gl=r.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    if(!rt||rt.width!==w||rt.height!==h){rt&&rt.dispose();rt=new T3.WebGLRenderTarget(w,h)}
    const side=cmp&&px>=split?1:0;useSide(side);
    const hide=[iV,iU,rain,ground,fac,shP,...treeM()].concat(gB?[gB]:[]),hv=hide.map(m=>m.visible);for(const m of hide)m.visible=false;
    const bm=bMeshes(),keep=bm.map(m=>m.material);for(const m of bm){m.visible=true;m.material=m===meshP?pickM.P:pickM.L}
    const sh=r.shadowMap.enabled;r.shadowMap.enabled=false;
    r.setRenderTarget(rt);r.setClearColor(0x000000,0);r.clear();r.render(scene,cam);
    const ratio=w/map.getCanvas().clientWidth,buf=new Uint8Array(4);
    r.readRenderTargetPixels(rt,Math.round(px*ratio),Math.round(h-py*ratio),1,1,buf);
    r.setRenderTarget(null);r.shadowMap.enabled=sh;
    bm.forEach((m,i)=>m.material=keep[i]);hide.forEach((m,i)=>m.visible=hv[i]);useSide(0);facVis();
    r.resetState();map.triggerRepaint();
    const q=buf[0]+buf[1]*256;if(!q)return null;const id=q-1;
    return id>=32768?{merged:id-32768,side}:{merged:list[id].m,lod2:list[id].g,side};
  }
  return{setYear:(Y,a)=>apply(Y,a),setMode:m=>{mode=m;apply(year,false);if(cmp){cmp.t=plan(cmp.Y);writeB()}},setTrees:on=>{treesOn=on;trees()},
    setStorey:on=>{U.storey.value=on?1:0;map.triggerRepaint()},setVisible:on=>{map.setLayoutProperty('twin','visibility',on?'visible':'none')},
    setSun,select:setSel,pick,setOpacity:(o)=>{for(const m of[mats.L,mats.P].filter(Boolean)){m.transparent=o<1;m.opacity=o;m.needsUpdate=true}map.triggerRepaint()},
    stats:Y=>{const t=plan(Y);let l=0,p=0;t.L.forEach(v=>v&&l++);t.P.forEach(v=>v&&p++);return{l,p}},sunInfo:()=>sunInfo,toL,sunHours,setFacades,setFacadeOn:on=>{facOn=on;facVis()},hasFacades:()=>facN>0,setVehicles,setWeather,setLive:on=>{iV.visible=iU.visible=on;dirty()},
    addLod2,addTrees,hasLod2:()=>nL>0,setCompare,setSplit:x=>{split=x;map.triggerRepaint()},
    setFog:(c,k)=>{U.fogC.value.set(c);U.fogK.value=k;map.triggerRepaint()},
    setGroundBright:b=>{if(gB)gB.material.color.setScalar(b);map.triggerRepaint()}};
}
return{create,sun};
})();
