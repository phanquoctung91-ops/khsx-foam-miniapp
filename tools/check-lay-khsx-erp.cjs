// Lấy KHSX từ ERP: cộng dòng trùng, giữ đơn cũ khi tổng không đổi (v300).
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
   const don=(id,ma,sl,date='29/12/2026')=>({id,date,ma,dong:'Sora',ngang:'160',dai:'200',day:'10',so_luong:sl,ghi_chu:'',nhom_don_hang:''});
   sheetRows=[don('r_cu_1','SORA10-6',5),don('r_cu_2','SORA10-6',10),don('r_cu_3','SORA10-8',4)];
   recomputeAllDayKeys();
   const erp=(ma,sl)=>({date:'29/12/2026',ma,dong:'SORA',ngang:'160',dai:'200',day:'10',so_luong:sl,ghi_chu:''});
   return ghepDongErp([erp('SORA10-6',9),erp('SORA10-6',6),erp('SORA10-8',3),erp('SORA10-8',2)]).map(o=>[String(o.id).replace(/29_12_2026/,'d'),o.ma,o.so_luong,o.dong]);
 });
 const assert=require('node:assert/strict');
 // Tổng SORA10-6 bằng đơn cũ (5+10) -> giữ đơn cũ. SORA10-8 đổi 4 -> 5: cộng dòng trùng, id mới theo kiểu Sheet.
 assert.deepEqual(r,[['r_cu_1','SORA10-6',5,'Sora'],['r_cu_2','SORA10-6',10,'Sora'],['r_d_SORA10_8_160_200_10_5_1','SORA10-8',5,'Sora']]);
 // Ngày còn lệnh Nháp: giữ nguyên mọi đơn cũ (kể cả mã ERP chưa có), chỉ thêm phần dư, id không trùng.
 const n=await page.evaluate(()=>{
   const erp=(ma,sl)=>({date:'29/12/2026',ma,dong:'SORA',ngang:'160',dai:'200',day:'10',so_luong:sl,ghi_chu:''});
   const out=ghepDongErp([erp('SORA10-6',20),erp('SORA10-8',1)],{'29/12/2026':18});
   return {don:out.map(o=>[o.ma,o.so_luong]).sort(),trung:out.length-new Set(out.map(o=>o.id)).size};
 });
 assert.deepEqual(n.don,[['SORA10-6',10],['SORA10-6',5],['SORA10-6',5],['SORA10-8',4]]);
 assert.equal(n.trung,0);
 // Ngày toàn lệnh Nháp vẫn hiện, không có ô tick.
 const h=await page.evaluate(async()=>{
   window.canManage=()=>true;
   window.docKhsxErp=async()=>({rows:[],draft:{'30/12/2099':10}});
   await moLayKhsxSheet('ERP');
   const b=document.getElementById('sheetXemTruocBody');
   return {chu:b.textContent,tick:b.querySelectorAll('[data-sheet-ngay]').length};
 });
 assert.match(h.chu,/30\/12\/2099Còn 10 lệnh Nháp, chưa có lệnh Xác nhận/);
 assert.equal(h.tick,0);
 // Ngày tương lai theo bản Nháp: có ô tick nhưng không tick sẵn, được bỏ đơn thừa; ngày còn Nháp không nằm trong tam chỉ thêm.
 const t=await page.evaluate(async()=>{
   const don=(id,date)=>({id,date,ma:'SORA10-6',dong:'Sora',ngang:'160',dai:'200',day:'10',so_luong:5,ghi_chu:'',nhom_don_hang:''});
   sheetRows=[don('r_a','30/12/2099'),don('r_b','29/12/2099')]; recomputeAllDayKeys();
   const erp=date=>({date,ma:'SORA10-8',dong:'SORA',ngang:'160',dai:'200',day:'10',so_luong:2,ghi_chu:''});
   window.docKhsxErp=async()=>({rows:[erp('30/12/2099'),erp('29/12/2099')],draft:{'30/12/2099':3,'29/12/2099':3},tam:['30/12/2099']});
   await moLayKhsxSheet('ERP');
   return ['30/12/2099','29/12/2099'].map(n=>{const i=document.querySelector(`[data-sheet-ngay="${n}"]`);return {tick:i.checked,bo:i.parentElement.textContent.includes('Bỏ 1 đơn')};});
 });
 assert.deepEqual(t,[{tick:false,bo:true},{tick:true,bo:false}]);
 // Ghi chú YCSX: đơn đã có nhận gc_them, đơn mới nối vào ghi_chu; một phần số tấm thì ghi "1/2 tấm".
 const g=await page.evaluate(()=>{
   const don=(id,ma,sl,gc)=>({id,date:'30/12/2099',ma,dong:'KH',ngang:'180',dai:'200',day:'22',so_luong:sl,ghi_chu:gc,nhom_don_hang:''});
   sheetRows=[don('r_co','KH22-8',2,'YCSX 861'),don('r_du','KH22-6',1,'Bo góc')]; recomputeAllDayKeys();
   const y=(ma,sl)=>({date:'30/12/2099',ma,ngang:'180',dai:'200',day:'22',so_luong:sl,gc:'Bo góc'});
   return ganGhiChuYcsx([don('r_co','KH22-8',2,'YCSX 861'),don('r_du','KH22-6',1,'Bo góc'),don('r_moi','KH22-4',1,'')],[y('KH22-8',1),y('KH22-6',1),y('KH22-4',1)])
     .map(r=>[r.id,r.ghi_chu,r.gc_them||'']);
 });
 assert.deepEqual(g,[['r_co','YCSX 861','1/2 tấm: Bo góc'],['r_du','Bo góc',''],['r_moi','Bo góc','']]);
 // Ngày chỉ đổi ghi chú vẫn tick được và hiện dòng ghi chú.
 const v=await page.evaluate(async()=>{
   window.docKhsxErp=async()=>({rows:[{date:'30/12/2099',ma:'KH22-8',dong:'KH',ngang:'180',dai:'200',day:'22',so_luong:2,ghi_chu:'YCSX 861'},{date:'30/12/2099',ma:'KH22-6',dong:'KH',ngang:'180',dai:'200',day:'22',so_luong:1,ghi_chu:''}],gc:[{date:'30/12/2099',ma:'KH22-8',ngang:'180',dai:'200',day:'22',so_luong:1,gc:'Bo góc'}]});
   await moLayKhsxSheet('ERP');
   const i=document.querySelector('[data-sheet-ngay="30/12/2099"]');
   return {tick:!i.disabled&&i.checked,chu:i.parentElement.textContent};
 });
 assert.equal(v.tick,true); assert.match(v.chu,/Ghi chú KH22-8 .*1\/2 tấm: Bo góc/);
 assert.deepEqual(errors,[]);

 console.log('PASS lấy KHSX từ ERP');
})().catch(e=>{console.error('FATAL',e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r))});
