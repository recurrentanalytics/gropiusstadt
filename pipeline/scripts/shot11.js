const {chromium}=require('playwright');const O='/tmp/claude-0/s/927773031208/scratchpad/';
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const errs=[];const p=await b.newPage({viewport:{width:1400,height:880}});p.on('pageerror',e=>errs.push('PE '+e.message));
await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));await p.goto('http://localhost:8766/index.html');await p.waitForTimeout(25000);
await p.click('#liveGo');await p.waitForTimeout(3000);console.log(await p.evaluate(()=>[...document.querySelectorAll('#live li')].map(l=>l.innerText.slice(-70))));
await p.click('#tourGo');await p.waitForTimeout(14000);await p.screenshot({path:O+'f6.png'});console.log(errs);await b.close()})();
