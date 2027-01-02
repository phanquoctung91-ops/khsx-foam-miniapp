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

 const assert=require('node:assert/strict');
 const kq=await page.evaluate(()=>{
   const N=new Date(), ngay=k=>formatDMY(new Date(N.getFullYear(),N.getMonth(),N.getDate()-k)), hom=ngay(0), qua=ngay(1);
   window.canManage=window.canManage2=()=>true; window.queueSupabaseManagementPatch=()=>{}; window.rememberSupabaseOrderTeam=()=>{};
   window.queueSave=()=>{}; window.scheduleMonthlySync=()=>{};
   const don=(id,sl)=>({id,date:qua,ma:id.toUpperCase(),dong:'Sora',ngang:'160',dai:'200',day:'10',so_luong:sl,ghi_chu:'',nhom_don_hang:''});
   sheetRows=[don('r_a',5),don('r_b',5),don('r_c',5)]; supabaseOrdersLoaded=false; recomputeAllDayKeys?.();
   assignments.r_a={to:'Tổ 1',to_goc:'Tổ 1',stage_by_date:{},support_by_date:{}};                       // chưa có số
   assignments.r_b={to:'Tổ 1',to_goc:'Tổ 1',stage_by_date:{[qua]:{dan:3}},support_by_date:{}};          // dán 3/5
   assignments.r_c={to:'Tổ 1',to_goc:'Tổ 1',stage_by_date:{[qua]:{dan:5,may:2}},support_by_date:{}};    // may 2/5
   const o=id=>getOrderById(id), troi=id=>getCarryForwardDates(o(id)).includes(hom), nut=()=>donRotChoGan().map(x=>x.id).sort();
   const thay=(id,cd)=>troi(id)&&hienCongDoanNgay(o(id),cd,hom)&&soLuongConChoCongDoan(o(id),cd)>0;
   const truoc={nut:nut(),a:[troi('r_a')],b:[thay('r_b','dan'),thay('r_b','may'),thay('r_b','dong_goi')],c:[thay('r_c','may'),thay('r_c','dong_goi')]};
   veDonRot(); const chu=document.getElementById('donRotBody').textContent, so=document.querySelectorAll('[data-rot-gan]').length;
   ganLaiDonRot('r_a','Tổ 3'); ganLaiDonRot('r_b','Tổ 1');
   return {truoc,chu,so,sau:{nut:nut(),troi:[troi('r_a'),troi('r_b')],to:toPhuTrachTheoNgay(o('r_a'),hom),dg:toPhuTrachCongDoanTheoNgay(o('r_a'),hom,'dong_goi'),goc:toKeHoachCuaDon(o('r_a')),dan:thay('r_b','dan'),cu:toPhuTrachTheoNgay(o('r_a'),qua)}};
 });
 assert.deepEqual(kq.truoc,{nut:['r_a','r_b','r_c'],a:[false],b:[false,true,false],c:[false,true]});
 assert.equal(kq.so,3); assert.match(kq.chu,/còn thiếu 5.*tổ cũ: Tổ 1/);
 assert.deepEqual(kq.sau,{nut:['r_c'],troi:[true,true],to:'Tổ 3',dg:'Tổ 3',goc:'Tổ 1',dan:true,cu:'Tổ 1'});
 const nut=await page.evaluate(()=>{renderAutoPlan(); const b=document.getElementById('moDonRotBtn'); return [b.textContent, b.parentElement===document.getElementById('addManualOrderBtn').parentElement, document.querySelectorAll('#moDonRotBtn').length];});
 assert.deepEqual(nut,['⚠ Đơn rớt (1)',true,1]);
 // Bấm ở tab KHSX thì hộp phải hiện thật (không nằm trong tab khác đang ẩn).
 const hien=await page.evaluate(()=>{document.getElementById('loginOverlay').style.display='none'; document.getElementById('mainContent').style.setProperty('display','block','important'); document.querySelector('[data-tab="autoplan"]').click(); document.getElementById('moDonRotBtn').click(); const h=document.getElementById('donRotBody').getBoundingClientRect(); return h.width>0;});
 assert.equal(hien,true);
 assert.deepEqual(errors,[]);
 console.log('PASS đơn rớt: công đoạn đã ghi số không trôi, vào nút; gán lại thì chỉ tổ mới thấy, tổ cũ giữ kế hoạch');
})().catch(e=>{console.error('FATAL',e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r))});
