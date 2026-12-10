// Rauchtest für die Oberfläche ab Dezember 2026 (Zeitleiste, Suche, Steckbrief, Vergleich, Zeitreise, Live, Handy).
// Aufruf: cd app && python3 -m http.server 8766   (in einem zweiten Fenster)
//         node pipeline/scripts/shot12.js [Ausgabeordner]
// Braucht Playwright (npm i playwright). Auf Rechnern ohne Grafikkarte SWIFT=1 setzen (lädt dann deutlich langsamer).
const {chromium}=require('playwright');const path=require('path');
const O=path.resolve(process.argv[2]||'.')+path.sep,URL=process.env.URL||'http://localhost:8766/';
const ARGS=process.env.SWIFT?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']:['--enable-gpu','--ignore-gpu-blocklist'];
const fails=[];const ok=(name,cond,info)=>{console.log((cond?'ok   ':'FEHLT ')+name+(info!==undefined?'  '+JSON.stringify(info):''));if(!cond)fails.push(name)};
async function open(b,opts,hash){
  const ctx=await b.newContext(Object.assign({colorScheme:'dark'},opts));const p=await ctx.newPage();const errs=[];
  p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/fassaden|404/.test(m.text()+m.location().url))errs.push(m.text())});
  await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
  await p.goto(URL+(hash||''));await p.waitForFunction(()=>!document.getElementById('intro'),null,{timeout:120000});
  await p.waitForSelector('#liveGo:not([disabled])',{timeout:120000});await p.waitForFunction(()=>performance.getEntriesByName('gs-lod2').length>0,null,{timeout:120000});
  return{p,errs,ctx}}
(async()=>{
  const b=await chromium.launch(process.env.SWIFT?{args:ARGS}:{channel:'chromium',args:ARGS});
  // Laptop
  let {p,errs}=await open(b,{viewport:{width:1440,height:900}});
  const marks=await p.evaluate(()=>Object.fromEntries(performance.getEntriesByType('mark').map(e=>[e.name,Math.round(e.startTime)])));
  ok('Start: Karte bereit, Dachformen nachgeladen',marks['gs-bereit']>0&&marks['gs-lod2']>=marks['gs-bereit'],marks);
  await p.waitForTimeout(5000);await p.screenshot({path:O+'s1-start.png'});
  ok('Zeitleiste zählt Gebäude',(await p.textContent('#yr2025 small')).includes('4.786'));
  await p.click('#yr1974');await p.waitForTimeout(2500);ok('Jahr 1974 gewählt',await p.textContent('#bigY')==='1974');
  await p.fill('#q','lipschitzallee 5');await p.waitForTimeout(300);ok('Suche findet Adressen',(await p.$$('#qr li[data-i]')).length>0);
  await p.keyboard.press('Enter');await p.waitForTimeout(3000);
  ok('Steckbrief mit fünf Luftbild-Ausschnitten',(await p.$$('#strip canvas')).length===5&&!!(await p.textContent('#detail h3')));
  ok('Link enthält Gebäude',/[#&]g=\d+/.test(await p.evaluate(()=>location.hash)));await p.screenshot({path:O+'s2-steckbrief.png'});
  await p.click('#cmpGo');await p.waitForTimeout(2500);ok('Vergleich an',!(await p.evaluate(()=>document.getElementById('cmp').hidden)));
  await p.selectOption('#cmpSel','1959');await p.waitForTimeout(2000);await p.screenshot({path:O+'s3-vergleich.png'});
  await p.click('#cmpGo');
  await p.click('#tourGo');await p.waitForTimeout(4500);ok('Zeitreise läuft',/1 \/ \d+/.test(await p.textContent('#tN')));await p.screenshot({path:O+'s4-zeitreise.png'});
  await p.click('#tNext');await p.waitForTimeout(500);await p.click('#tEnd');
  await p.click('#liveGo');await p.waitForTimeout(5000);ok('Live-Lage an',await p.evaluate(()=>!document.getElementById('live').hidden&&document.querySelectorAll('.vm').length>0));await p.screenshot({path:O+'s5-live.png'});
  await p.click('#liveGo');
  await p.click('#tab-sonne');await p.check('#shSum');await p.waitForTimeout(3000);ok('Sonnenstunden gerechnet',/h$/.test(await p.textContent('#shMax')));
  ok('Laptop ohne Fehler',errs.length===0,errs.slice(0,5));
  // Link mit Zustand
  ({p,errs}=await open(b,{viewport:{width:1440,height:900}},'#j=1974&k=13.46540,52.42817,15.4,58,-28&g=1636&v=1959'));
  await p.waitForTimeout(3000);ok('Link stellt Jahr, Gebäude und Vergleich wieder her',await p.evaluate(()=>document.getElementById('bigY').textContent==='1974'&&!!document.querySelector('#detail h3')&&!document.getElementById('cmp').hidden));
  // Handy
  ({p,errs}=await open(b,{viewport:{width:390,height:780},isMobile:true,hasTouch:true,deviceScaleFactor:2}));
  await p.waitForTimeout(4000);await p.screenshot({path:O+'s6-handy.png'});
  await p.tap('#tab-karte');await p.waitForTimeout(600);ok('Handy: Blatt öffnet',await p.evaluate(()=>!document.body.classList.contains('pc')));await p.screenshot({path:O+'s7-handy-blatt.png'});
  await p.tap('#tab-karte');await p.tap('#tourGo');await p.waitForTimeout(4000);ok('Handy: Zeitreise läuft',await p.evaluate(()=>!document.getElementById('tour').hidden));
  ok('Handy ohne Fehler',errs.length===0,errs.slice(0,5));
  await b.close();
  console.log(fails.length?fails.length+' Prüfungen fehlgeschlagen':'Alle Prüfungen bestanden');process.exit(fails.length?1:0);
})();
