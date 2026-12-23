// Bảng đặt phôi: HYBN đặt mút ép TS theo BOM (v299).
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
   const don=(id,ma,dong,ngang,day,sl)=>({id,date:'24/12/2026',ma,dong,ngang,dai:'200',day,so_luong:sl,ghi_chu:'',nhom_don_hang:''});
   sheetRows=[don('A','HYBN15-6','Hybrid','160','15',3),don('B','HYBN20-4','Hybrid','140','20',2),
     don('C','HYBN15-2022','Hybrid','200','15',1),don('D','HYB20-6','Hybrid','160','20',4),don('E','LAGO15-6','Latex Gold','160','15',5)];
   recomputeAllDayKeys();
   const k=tinhDonDatPhoi('24/12/2026','24/12/2026');
   return {hang:Object.fromEntries(k.dongHang.map(x=>[x.ten,x.tong])),tong:k.tongChung,boQua:Object.values(k.boQua)};
 });
 const assert=require('node:assert/strict');
 // HYBN15-6 x3 + HYBN20-4 x2 + HYBN15-2022 x1; HYB cu van bo qua; LAGO giu cong thuc cu
 assert.deepEqual(r.hang,{'160-3':3,'160-5':2,'140-5':1,'160-8':2,'220-5':1,'220-3':1,'160-12.5':5});
 assert.equal(r.tong,15);assert.deepEqual(r.boQua,[4]);assert.deepEqual(errors,[]);
 console.log('PASS bảng đặt phôi tính mút ép HYBN');
})().catch(e=>{console.error('FATAL',e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r))});
