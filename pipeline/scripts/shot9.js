const {chromium}=require('playwright');const O='/tmp/claude-0/s/927773031208/scratchpad/';
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const errs=[];const p=await b.newPage({viewport:{width:1400,height:880}});p.on('pageerror',e=>errs.push('PE '+e.message));
await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));await p.goto('http://localhost:8766/index.html');await p.waitForTimeout(12000);
await p.click('#yr2025');await p.waitForTimeout(3000);await p.click('#shSum');await p.waitForTimeout(9000);await p.screenshot({path:O+'s1.png'});
await p.click('#days [data-d="355"]');await p.waitForTimeout(8000);await p.screenshot({path:O+'s4.png'});console.log('max',await p.textContent('#shMax'));
await p.click('#yr1969');await p.waitForTimeout(12000);await p.screenshot({path:O+'s5.png'});
console.log(errs);await b.close()})();
