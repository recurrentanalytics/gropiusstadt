// Handy-Prüfung Spielmodus (13.12.2026): Kopfleiste ohne Überlauf, Ansichtsfeld erreichbar, Kategorien wischbar bis „Abriss“.
// Aufruf: Server in app/ auf 8766, dann  node pipeline/scripts/spiel_handy.js  (Bilder nach ./mob/)
const {chromium,devices}=require('playwright');
require('fs').mkdirSync('mob',{recursive:true});
(async()=>{const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
for(const [nm,dev] of [['iphone',devices['iPhone 13']],['klein',{viewport:{width:360,height:720},deviceScaleFactor:1,isMobile:true,hasTouch:true}]]){
const c=await b.newContext({...dev});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8766/spiel.html');await p.evaluate(()=>localStorage.clear());await p.reload();
await p.waitForFunction(()=>!document.getElementById('load'),{timeout:60000});await p.tap('[data-sc=frei]');await p.waitForTimeout(1200);
const r=await p.evaluate(()=>{const g=id=>{const e=document.getElementById(id)||document.querySelector(id);const q=e.getBoundingClientRect();return[Math.round(q.left),Math.round(q.right),e.scrollWidth,e.clientWidth]};
 const top=document.getElementById('top'),tr=top.getBoundingClientRect();const over=[...top.querySelectorAll('*')].filter(e=>{const q=e.getBoundingClientRect();return q.width&&(q.right>tr.right+1||q.left<tr.left-1)}).map(e=>e.id||e.className).slice(0,5);
 return{wx:document.getElementById('wx').getBoundingClientRect().width|0,wxT:document.getElementById('wx').textContent,cats:g('cats'),nav:g('nav'),ur:g('ur'),topOver:over}});
console.log(nm,JSON.stringify(r));
await p.tap('#viewBox summary');await p.waitForTimeout(500);await p.screenshot({path:`mob/v_${nm}.png`});
const vb=await p.evaluate(()=>{const v=document.getElementById('viewBox'),q=v.getBoundingClientRect();return[v.open,Math.round(q.top),Math.round(q.bottom),v.scrollHeight,v.clientHeight]});console.log(nm,'Ansicht offen',vb);
await p.tap('[data-view=verkehr]');await p.waitForTimeout(400);console.log(nm,'Ansicht gewählt:',await p.evaluate(()=>GS.view));
await p.tap('#viewBox summary');
await p.evaluate(()=>{document.getElementById('cats').scrollLeft=999});await p.waitForTimeout(300);
const ab=await p.evaluate(()=>{const e=document.querySelector('[data-cat=Abriss]');const q=e.getBoundingClientRect();return[Math.round(q.left),Math.round(q.right),innerWidth]});console.log(nm,'Abriss nach Wischen',ab);
await p.tap('[data-cat=Abriss]');await p.waitForTimeout(300);await p.screenshot({path:`mob/a_${nm}.png`});
console.log(nm,'Fehler',errs);await c.close()}
await b.close()})();
