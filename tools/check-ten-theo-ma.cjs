// Đổi tên hiển thị theo mã hàng (v302).
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');let browser,server;
(async()=>{
 server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep))return res.end();try{res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':'application/javascript; charset=utf-8');res.end(fs.readFileSync(file))}catch{res.statusCode=404;res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
 browser=await chromium.launch({headless:true,executablePath:process.env.KHSX_BROWSER_PATH||require('node:path').join('C:','Program Files','Google','Chrome','Application','chrome.exe')});
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.origin===base)return route.continue();
   if(u.pathname.includes('xlsx'))return route.continue();
   return route.fulfill({contentType:'application/json',body:'[]'});
 });
 await page.addInitScript(()=>{class Chart{constructor(el,c={}){this.data=c.data||{datasets:[]};this.options=c.options||{}}destroy(){}resize(){}update(){}}Chart.register=()=>{};window.Chart=Chart;});
 await page.goto(base+'/index.html');
 await page.waitForFunction(()=>window.__khsxBootstrapDone,{timeout:15000}).catch(()=>{});

 const r=await page.evaluate(()=>{
   const don=(ma,dong)=>({id:ma,date:'29/12/2026',ma,dong,ngang:'160',dai:'200',day:'15',so_luong:1,ghi_chu:''});
   sheetRows=[don('HYBN15-6','Hybrid'),don('LAEZN15-6','Enzo'),don('CAST15-6','Standard'),don('CAHB15-6','Trà Xanh'),
     don('CAP15-6','Châu Âu'),don('CAG15-6','Châu Âu'),don('CAZ17-6',''),don('LAEZ15-6','Latex Enzo'),don('HYB20-6','Hybrid')];
   recomputeAllDayKeys();
   const ten=()=>getOrders().map(o=>o.dong);
   const lan1=ten(),lan2=ten(),cahb=getOrders().find(o=>o.ma==='CAHB15-6');
   return {lan1,lan2,goc:cahb.dong_goc};
 });
 const assert=require('node:assert/strict');
 assert.deepEqual(r.lan1,['Hybrid 2.0','Enzo 2.0','Standard Châu Âu','Hybrid Châu Âu','Premium Châu Âu','Latex Gold Châu Âu','3-Zone Châu Âu','Latex Enzo','Hybrid']);
 assert.deepEqual(r.lan2,r.lan1); assert.equal(r.goc,'Trà Xanh');
 assert.deepEqual(errors,[]);

 console.log('PASS đổi tên theo mã hàng');
})().catch(e=>{console.error('FATAL',e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r))});
