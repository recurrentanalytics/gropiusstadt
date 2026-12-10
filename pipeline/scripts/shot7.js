const {chromium}=require('playwright');const O='/tmp/claude-0/s/927773031208/scratchpad/';
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1400,height:880}});const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errs.push(m.type()+' '+m.text().slice(0,300))});
await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
await p.goto('http://localhost:8766/index.html');await p.waitForTimeout(12000);
await p.screenshot({path:O+'m1.png'});
await p.click('#yr2025');await p.waitForTimeout(4000);await p.screenshot({path:O+'m2.png'});
await p.mouse.click(495,370);await p.waitForTimeout(1500);console.log('detail:',(await p.textContent('#detail')).slice(0,200));
console.log(errs.slice(0,12));await b.close()})();
