// Nút Lập phiếu tăng ca: chỉ chủ tài khoản; bắt buộc việc + đồng ý; gửi đúng danh sách đang hiện (v305).
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');let browser,server;
(async()=>{
 server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep))return res.end();try{res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':'application/javascript; charset=utf-8');res.end(fs.readFileSync(file))}catch{res.statusCode=404;res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
 browser=await chromium.launch({headless:true,executablePath:process.env.KHSX_BROWSER_PATH||path.join('C:','Program Files','Google','Chrome','Application','chrome.exe')});
 const page=await browser.newPage(),errors=[],gui=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.pathname.endsWith('/khsx-tang-ca')){gui.push(route.request().postDataJSON());return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify({ok:true,ket_qua:'Đã lập PTC-2'})});}if(u.origin===base||u.pathname.includes('xlsx'))return route.continue();return route.fulfill({contentType:'application/json',body:'[]'});});
 await page.addInitScript(()=>{class Chart{constructor(el,c={}){this.data=c.data||{datasets:[]};this.options=c.options||{}}destroy(){}resize(){}update(){}}Chart.register=()=>{};window.Chart=Chart;const q=new Proxy(function(){},{get:(t,k)=>k==='then'?r=>r({data:[],error:null}):q,apply:()=>q});window.__client={rpc:(t,a)=>window.__rpc?window.__rpc(t,a):q,from:()=>q,channel:()=>q,removeChannel:()=>q,functions:q,auth:{getSession:async()=>({data:{session:window.__rpc?{access_token:'x'}:null}}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({})}};Object.defineProperty(window,'supabase',{get:()=>({createClient:()=>window.__client}),set(){}});});
 await page.goto(base+'/index.html');
 await page.waitForFunction(()=>window.__khsxBootstrapDone,{timeout:15000}).catch(()=>{});
 const r=await page.evaluate(async()=>{
   const goi=[];
   currentUser={auth_user_id:KHSX_PERMISSION_OWNER_ID};
   window.taiDiemDanh=async()=>{
     document.getElementById('ddNgay').value='2026-12-29';
     ddNguoi=[{id:'a',ten:'An',chuc_vu:'Công nhân',to_lam:'Tổ dán 1'},{id:'m',ten:'May',chuc_vu:'Công nhân',to_lam:'May áo gối'},{id:'b',ten:'Bình',chuc_vu:'Công nhân',to_lam:'Phụ kho'}];
     ddDong={a:{tc:3},m:{tc:2},b:{tc:0}};
   };
   window.__rpc=async(ten,a)=>{ goi.push([ten,a]); return {data:ten.endsWith('doc_v1')?[{trang_thai:'xong',ket_qua:'<b>PTC-1</b>',tao_luc:'2026-12-29T16:00:00+07:00',so_nguoi:1}]:'id',error:null}; };
   await moLapTc();
   const gui=document.getElementById('lapTcGui'), tt=()=>document.getElementById('lapTcStatus').textContent, cho=()=>new Promise(r=>setTimeout(r,50));
   gui.click(); await cho(); const thieuViec=tt();
   document.getElementById('lapTcViec').value='Dán hàng'; gui.click(); await cho(); const thieuDongY=tt();
   document.getElementById('lapTcDongY').checked=true; gui.click(); await new Promise(r=>setTimeout(r,500));
   return {tt:tt(),thieuViec,thieuDongY,ds:document.getElementById('lapTcDs').textContent,lichSu:document.getElementById('lapTcLichSu').textContent};
 });
 assert.match(r.thieuViec,/việc cần làm/);
 assert.match(r.thieuDongY,/đồng ý/);
 assert.match(r.ds,/1\. An · 17:00–20:00/);
 assert.doesNotMatch(r.ds,/May|Bình/);
 assert.match(r.lichSu,/<b>PTC-1<\/b>/);   // kết quả hiện nguyên chữ, không thành HTML
 assert.deepEqual(gui,[{ngay:'2026-12-29',nv:[{id:'a',tc:3}],viec:'Dán hàng'}]);
 assert.equal(r.tt,'Đã gửi. Kết quả bên dưới.');
 assert.deepEqual(errors,[]);
 console.log('PASS nút lập phiếu tăng ca');
})().catch(e=>{console.error('FATAL',e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r))});
