const {chromium}=require('playwright');const O='/tmp/claude-0/s/927773031208/scratchpad/';
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1400,height:880}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
await p.goto('http://localhost:8766/index.html');await p.waitForTimeout(8000);
await p.click('#tourGo');for(let i=0;i<6;i++){await p.click('#tNext');await p.waitForTimeout(500)}await p.waitForTimeout(4500);await p.screenshot({path:O+'m_dsm.png'});
await p.click('#tNext');await p.waitForTimeout(4500);await p.screenshot({path:O+'m_bau.png'});
await p.click('#tNext');await p.click('#tNext');await p.waitForTimeout(4500);await p.screenshot({path:O+'m_ideal.png'});
console.log(errs, await p.textContent('#tN'));await b.close()})();
