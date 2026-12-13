// Rauchtest Spielmodus: lädt spiel.html, baut eine kleine Siedlung per Testschnittstelle, lässt die Zeit laufen.
const {chromium}=require('playwright');
const URL=process.env.URL||'http://localhost:8766/spiel.html',OUT=process.argv[2]||'.';
(async()=>{const b=await chromium.launch({args:process.env.SWIFT?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
 const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.goto(URL);await p.evaluate(()=>localStorage.clear());await p.reload();
 await p.waitForFunction(()=>!document.getElementById('load'),{timeout:60000});
 const dlgShown=await p.evaluate(()=>!document.getElementById('dlg').hidden);console.log('Aufgabenwahl sichtbar:',dlgShown);if(!dlgShown)errs.push('Aufgabenwahl fehlt');
 await p.screenshot({path:OUT+'/spiel_0.png'});
 await p.click('[data-sc=frei]');await p.evaluate(()=>GS.panels(true));
 const r=await p.evaluate(()=>{const G=window.GS,B=G.blocked,W=296,H=224;
  // Spalte suchen, die vom Nordrand 120 Felder weit frei ist und deren Baufeld (−40 … +75, 100 Zeilen) am freiesten ist.
  // Seit dem Bestand 1959 (12.12.) sperren einzelne Häuser am Nordrand; die alte Suche (erste freie Spalte ab 100) fand nichts mehr.
  let col=-1,bestF=-1;for(let i=45;i<W-80;i++){let ok=true;for(let j=H-1;j>H-130;j--)if(B[j*W+i]){ok=false;break}if(!ok)continue;
   let f=0;for(let j=H-100;j<H;j++)for(let x=i-40;x<=i+75;x++)if(!B[j*W+x])f++;if(f>bestF){bestF=f;col=i}}
  if(col<0)return{col}
  const j0=H-1,j1=H-120;G.apply('road2',[col,j0],[col,j1]);
  for(let k=0;k<4;k++){const j=H-20-k*20;G.apply('road1',[col-40,j],[col+40,j])}
  G.apply('z2',[col-40,H-17],[col-1,H-100]);G.apply('z1',[col+1,H-17],[col+40,H-60]);G.apply('z3',[col+1,H-61],[col+20,H-100]);G.apply('z4',[col+21,H-61],[col+40,H-100]);
  G.apply('s_heiz',[col-6,H-23],[col-6,H-23]);G.apply('s_schule',[col+6,H-44],[col+6,H-44]);G.apply('s_park',[col-6,H-64],[col-6,H-64]);
  G.apply('metro',[col-2,H-1],[col-2,H-45]);G.apply('s_bahnhof',[col-2,H-42],[col-2,H-42]);
  G.apply('curve1',[col+40,H-20],[col+75,H-80],[col+75,H-20]);G.apply('road1',[col+40,H-40],[col+70,H-60]);
  G.setSpeed(6);return{col,B:G.S.B.map(b=>b.s),money:G.S.money}});
 console.log('gebaut',r);if(r.col<0)errs.push('keine freie Spalte gefunden');if(!r.B||r.B.length<4)errs.push('zu wenig gebaut: '+(r.B||[]).length);
 // Bei Software-Grafik (SWIFT) schafft Tempo 6 nur wenige Spieltage je Sekunde. Deshalb zuerst 18 Monate ohne Zeichnen vorrechnen (GS.ff), dann 20 s echt laufen lassen.
 const t0=Date.now();await p.evaluate(()=>GS.ff(540));console.log('GS.ff(540):',Date.now()-t0,'ms');
 await p.waitForTimeout(20000);
 const s=await p.evaluate(()=>({day:GS.S.day,B:GS.S.B.length,pop:GS.stat.pop,jobs:(GS.stat.jobsShop||0)+(GS.stat.jobsOffice||0),money:Math.round(GS.S.money),cars:GS.cars.length,lv:GS.S.B.map(b=>b.lvl).reduce((a,v)=>a+v,0)}));
 console.log('nach 18 Monaten + 20 s',s);if(s.pop<1000)errs.push('zu wenig Einwohner: '+s.pop);
 await p.screenshot({path:OUT+'/spiel_a.png'});
 await p.evaluate(()=>{const m=GS.map;m.jumpTo({center:m.unproject([560,330]),zoom:17.2,pitch:60,bearing:20})});await p.waitForTimeout(1500);
 await p.mouse.click(700,500);await p.waitForTimeout(500);await p.screenshot({path:OUT+'/spiel_b.png'});
 await p.click('[data-view=glueck]');await p.waitForTimeout(800);await p.screenshot({path:OUT+'/spiel_c.png'});
 if(process.env.DBG){await p.evaluate(()=>{const s=GS.grp.children[0];s.material.opacity=1;s.material.color.set(0xff0000);s.material.needsUpdate=true});await p.waitForTimeout(600);await p.screenshot({path:OUT+'/spiel_d.png'})}
 // Bedienung mit der Maus: Straße ziehen, Gebäude anklicken
 const n0=await p.evaluate(()=>GS.S.road.reduce((a,v)=>a+(v?1:0),0));
 await p.click('[data-cat=Straßen]');await p.click('[data-tool=road1]');
 await p.mouse.move(350,420);await p.mouse.down();await p.mouse.move(500,450,{steps:5});await p.mouse.move(650,500,{steps:5});await p.mouse.up();
 const n1=await p.evaluate(()=>GS.S.road.reduce((a,v)=>a+(v?1:0),0));console.log('Straßenfelder per Maus',n0,'->',n1);if(n1<=n0)errs.push('Straße ziehen ging nicht');
 await p.keyboard.press('Escape');
 await p.evaluate(()=>{const b=GS.S.B.find(b=>!b.s);if(b)GS.map.jumpTo({center:GS.cellLL(b.i+b.w/2-.5,b.j+b.h/2-.5)})});await p.waitForTimeout(500);
 const pt=await p.evaluate(()=>{for(const b of GS.S.B){if(b.s)continue;const q=GS.map.project(GS.cellLL(b.i+b.w/2-.5,b.j+b.h/2-.5));if(q.x>300&&q.x<1000&&q.y>200&&q.y<700)return[q.x,q.y]}return[0,0]});
 await p.mouse.click(pt[0],pt[1]);await p.waitForTimeout(400);
 const shown=await p.evaluate(()=>!document.getElementById('sel').hidden&&document.querySelector('#sel h3').textContent);console.log('Auswahl:',shown,pt);if(!shown)errs.push('Auswahl per Klick ging nicht');
 await p.screenshot({path:OUT+'/spiel_e.png'});
 console.log('Fehler:',errs.length?errs:'keine');await b.close();process.exit(errs.length?1:0)})();
