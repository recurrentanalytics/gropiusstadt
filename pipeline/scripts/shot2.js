const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:400,height:860},colorScheme:'dark'});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));
await p.goto('http://localhost:8766/index.html');await p.waitForTimeout(9000);
await p.screenshot({path:'/tmp/claude-0/s/927773031208/scratchpad/dark.png'});console.log(errs);await b.close()})();
