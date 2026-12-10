const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
for(const [w,h,n] of [[1400,880,'desk'],[400,860,'phone']]){
const p=await b.newPage({viewport:{width:w,height:h}});const errs=[];const D='/tmp/claude-0/s/927773031208/scratchpad/npm/node_modules/maplibre-gl/dist/';await p.route('https://unpkg.com/**',r=>{const u=r.request().url();r.fulfill({path:D+(u.endsWith('.css')?'maplibre-gl.css':'maplibre-gl.js')})});await p.route('https://fonts.googleapis.com/**',r=>r.fulfill({body:'',contentType:'text/css'}));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8765/index.html');await p.waitForTimeout(9000);
await p.screenshot({path:`proto_${n}.png`,fullPage:n==='phone'});
if(n==='desk'){await p.click('#yr1974');await p.click('#v-auge');await p.waitForTimeout(5000);await p.screenshot({path:'proto_auge.png'});
await p.click('#yr1959');await p.click('#v-plan');await p.waitForTimeout(4000);await p.screenshot({path:'proto_plan59.png'});}
console.log(n,errs.slice(0,5));}
await b.close()})();
