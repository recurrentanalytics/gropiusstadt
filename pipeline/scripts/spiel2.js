// Test Spielmodus, Neuerungen vom 13.12.2026: Rückgängig, Aufwerten, Ampel, Bezirke, Planer, Fläche prüfen, Kalender, Wetter,
// alle Ansichten, Link teilen, Spielstände, Rückblick, Rundflug, Kamera-Blickwinkel, Tempostufen.
// Aufruf: Server in app/ auf 8766, dann  SWIFT=1 node pipeline/scripts/spiel2.js [Ausgabeordner]
const {chromium}=require('playwright');
const URL=process.env.URL||'http://localhost:8766/spiel.html',OUT=process.argv[2]||'.';
(async()=>{const b=await chromium.launch({args:process.env.SWIFT?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
 const p=await b.newPage({viewport:{width:1440,height:900}});const errs=[];
 p.on('pageerror',e=>errs.push('Seitenfehler: '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push('Konsole: '+m.text())});
 const ok=(c,msg)=>{console.log((c?'ok   ':'FEHL ')+msg);if(!c)errs.push(msg)};
 await p.goto(URL);await p.evaluate(()=>localStorage.clear());await p.reload();
 await p.waitForFunction(()=>!document.getElementById('load'),{timeout:60000});
 await p.click('[data-sc=frei]');await p.evaluate(()=>GS.panels(true));

 // Grundsiedlung wie in spiel1.js
 const r=await p.evaluate(()=>{const G=window.GS,B=G.blocked,W=296,H=224;let col=-1,bestF=-1;
  for(let i=45;i<W-80;i++){let ok=true;for(let j=H-1;j>H-130;j--)if(B[j*W+i]){ok=false;break}if(!ok)continue;
   let f=0;for(let j=H-100;j<H;j++)for(let x=i-40;x<=i+75;x++)if(!B[j*W+x])f++;if(f>bestF){bestF=f;col=i}}
  if(col<0)return{col};
  G.apply('road2',[col,H-1],[col,H-120]);for(let k=0;k<4;k++){const j=H-20-k*20;G.apply('road1',[col-40,j],[col+40,j])}
  G.apply('z2',[col-40,H-17],[col-1,H-100]);G.apply('z1',[col+1,H-17],[col+40,H-60]);G.apply('z3',[col+1,H-61],[col+20,H-100]);G.apply('z4',[col+21,H-61],[col+40,H-100]);
  G.apply('s_heiz',[col-6,H-23],[col-6,H-23]);G.apply('s_schule',[col+6,H-44],[col+6,H-44]);G.apply('s_park',[col-6,H-64],[col-6,H-64]);
  G.apply('metro',[col-2,H-1],[col-2,H-45]);G.apply('s_bahnhof',[col-2,H-42],[col-2,H-42]);return{col,n:G.S.B.length}});
 ok(r.col>=0&&r.n>=4,`Grundsiedlung (Spalte ${r.col}, ${r.n} Dienste)`);const col=r.col,H=224;

 // Rückgängig / Wiederholen
 const u=await p.evaluate(c=>{const H=224,G=GS,n0=G.S.segs.length;G.apply('road1',[c+50,H-30],[c+70,H-30]);const n1=G.S.segs.length;
  G.undo(true);const n2=G.S.segs.length;G.undo(false);const n3=G.S.segs.length;return[n0,n1,n2,n3]},col);
 ok(u[1]>u[0]&&u[2]===u[0]&&u[3]===u[1],'Rückgängig/Wiederholen Straße '+u.join(' → '));

 // Aufwerten, Ampel, Bezirk, Fläche prüfen
 const v=await p.evaluate(c=>{const H=224,G=GS,S=G.S,j=H-40;const before=S.segs.filter(s=>s.v===2).length;G.apply('up',[c-30,j],[c-30,j]);const up=S.segs.filter(s=>s.v===2).length-before;
  let jc=null;for(let k=0;k<S.road.length&&!jc;k++){if(!S.road[k])continue;const i=k%296,jj=(k/296)|0;let n=0;for(const[a,d]of[[1,0],[-1,0],[0,1],[0,-1]]){const x=i+a,y=jj+d;if(x>=0&&x<296&&y>=0&&y<224&&S.road[y*296+x])n++}if(n>=3)jc=[i,jj]}
  const m0=S.money;if(jc)G.apply('sig',jc,jc);const sig=S.sig.length,sigK=m0-S.money;
  G.apply('dist',[c+1,H-61],[c+20,H-100]);let dist=0;for(const x of S.dist)if(x)dist++;
  let pr='';try{G.apply('pruef',[c-40,H-17],[c-1,H-60]);pr='ok'}catch(e){pr=e.message}
  return{up,sig,sigK,dist,pr,D:JSON.stringify(S.D||null).slice(0,120)}},col);
 ok(v.up>=1,'Aufwerten zur Hauptstraße ('+v.up+' Abschnitt)');ok(v.sig>=1,'Ampel gesetzt ('+v.sig+', '+v.sigK+' DM)');
 ok(v.dist>0,'Bezirk gemalt ('+v.dist+' Felder, S.D '+v.D+')');ok(v.pr==='ok','Fläche prüfen');

 // Planer
 await p.evaluate(()=>GS.planer(true));await p.waitForTimeout(800);
 ok(await p.evaluate(()=>!document.getElementById('planer').hidden),'Planer öffnet');
 await p.screenshot({path:OUT+'/s2_planer.png'});await p.evaluate(()=>GS.planer(false));

 // Vorrechnen, Kalender, Wetter, Frost
 const t0=Date.now();await p.evaluate(()=>GS.ff(700));const ffms=Date.now()-t0;await p.waitForTimeout(1500);
 const st=await p.evaluate(()=>({day:GS.S.day,date:GS.dateTxt(),pop:GS.stat.pop,B:GS.S.B.length,wx:document.getElementById('wx').textContent.trim(),money:Math.round(GS.S.money)}));
 console.log('nach GS.ff(700) in',ffms,'ms:',st);
 ok(/^\d{1,2}\. \S+ 1961/.test(st.date),'Kalenderdatum '+st.date);ok(st.pop>1000,'Einwohner '+st.pop);ok(st.wx.length>0,'Tageswetter in der Kopfleiste: '+st.wx);

 // Tempostufen
 for(const s of[1,2,3,4,5,6,0])await p.evaluate(s=>GS.setSpeed(s),s);
 // Bei Tempo 1 und 2 läuft die Uhr in der Kopfleiste; der Spieltag springt erst nach 40 s.
 await p.evaluate(()=>GS.setSpeed(1));const c1=await p.evaluate(()=>GS.dateTxt());await p.waitForTimeout(4000);const c2=await p.evaluate(()=>GS.dateTxt());
 ok(/\d\d:\d\d$/.test(c1)&&c1!==c2,`Tempo 1 mit Uhrzeit: ${c1} → ${c2}`);await p.evaluate(()=>GS.setSpeed(0));

 // Alle Ansichten
 const views=await p.evaluate(()=>[...document.querySelectorAll('[data-view]')].map(e=>e.dataset.view));
 for(const vw of views){await p.evaluate(x=>GS.setView(x),vw);await p.waitForTimeout(250);if(['wert','laerm','luecke','bezirk','verkehr'].includes(vw))await p.screenshot({path:OUT+'/s2_view_'+vw+'.png'})}
 ok(views.length>=20,'Ansichten durchgeschaltet: '+views.length);await p.evaluate(()=>GS.setView('normal'));

 // Link teilen und wieder lesen
 const sh=await p.evaluate(async()=>{const L=await GS.shareLink('Test');const h=L.split('#s=')[1];const q=await GS.readShare(h);return{len:h.length,B:(q.B||[]).length,segs:(q.segs||[]).length,sig:!!q}});
 ok(sh.sig&&sh.B>0&&sh.segs>0,`Link teilen: ${sh.len} Zeichen, ${sh.B} Gebäude, ${sh.segs} Straßen`);
 const bad=await p.evaluate(async()=>{try{await GS.readShare('zAAAAAAAAAAAA');return'angenommen'}catch(e){return'abgewiesen'}});ok(bad==='abgewiesen','kaputter Link wird abgewiesen');

 // Spielstände
 const sl=await p.evaluate(()=>{GS.save();return GS.slots().length});ok(sl>=1,'Spielstand gespeichert ('+sl+')');

 // Rückblick
 await p.evaluate(()=>GS.replay(true));await p.waitForTimeout(2500);ok(await p.evaluate(()=>!!GS.RP),'Rückblick läuft');
 await p.screenshot({path:OUT+'/s2_rueckblick.png'});await p.evaluate(()=>{if(GS.RP)GS.replay()});ok(await p.evaluate(()=>!GS.RP),'Rückblick beendet');

 // Rundflug und Blickwinkel
 const b0=await p.evaluate(()=>GS.map.getBearing());await p.evaluate(()=>GS.fly());await p.waitForTimeout(8000);// Software-Grafik: wenige Bilder je Sekunde, dt je Bild höchstens 0,1 s
 const b1=await p.evaluate(()=>GS.map.getBearing());await p.evaluate(()=>GS.fly());ok(Math.abs(b1-b0)>1,`Rundflug dreht (${b0.toFixed(1)} → ${b1.toFixed(1)})`);
 await p.evaluate(c=>{const H=224;GS.map.jumpTo({center:GS.cellLL(c+10,H-50)});GS.cam('strasse')},col);await p.waitForTimeout(2500);
 ok(await p.evaluate(()=>GS.map.getPitch()>75),'Straßenblick (Neigung '+(await p.evaluate(()=>GS.map.getPitch().toFixed(0)))+'°)');
 await p.screenshot({path:OUT+'/s2_strasse.png'});
 for(const n of['plan','vogel','iso','nah'])await p.evaluate(n=>GS.cam(n),n);await p.waitForTimeout(1500);await p.screenshot({path:OUT+'/s2_nah.png'});

 console.log('Fehler:',errs.length?errs:'keine');await b.close();process.exit(errs.length?1:0)})();
