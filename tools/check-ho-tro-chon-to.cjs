// x: don ron LAEZ20-2020 dan ngay 11/9, may+dong goi ngay 12/9 (tron dung
// du lieu that tren production). Sau khi hoan thanh, tai lai toan bo (login/poll
// 120s) lam mat ngay_hoan_thanh vi loadSupabaseOperationalData khong goi lai
// dongBoSoHoanThanhCu -> don chi con hien o ngay goc (11/9), mat het so may/dong
// goi da nhap ngay 12/9. Test nay dung dung loadSupabaseOperationalData that.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');const root=path.resolve(__dirname,'..');let browser,server;
const sdk=`window.supabase={createClient:(url,key,options)=>({
 auth:{getSession:async()=>({data:{session:{user:{id:'owner-test'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),startAutoRefresh(){},stopAutoRefresh(){}},
 from(table){const q={_table:table};for(const m of ['select','range','eq','is','not','order','limit','in','gte','lte','update'])q[m]=()=>q;
  q.then=(resolve,reject)=>(options.global?.fetch||fetch)(url+'/rest/v1/'+table).then(async r=>{const data=await r.json();return r.ok?{data,error:null}:{data:null,error:data,status:r.status}}).then(resolve,reject);return q;},
 rpc:async()=>({data:[],error:null}),
 channel(){const c={on:(t,f,cb)=>c,subscribe:cb=>{c.cb=cb;cb('SUBSCRIBED');return c}};return c},removeChannel(c){c.cb?.('CLOSED')}
})};`;

(async()=>{
 const assert=require('node:assert/strict');
 server=http.createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200);fs.createReadStream(file).pipe(res);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
 browser=await chromium.launch({headless:true,executablePath:process.env.KHSX_BROWSER_PATH||path.join('C:','Program Files','Google','Chrome','Application','chrome.exe')});
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
   const u=new URL(route.request().url());if(u.origin===base)return route.continue();
   if(u.pathname.includes('supabase-js'))return route.fulfill({contentType:'application/javascript',body:sdk});
   if(u.pathname.includes('xlsx'))return route.continue();
   return route.fulfill({contentType:'application/json',body:'[]'});
 });
 await page.addInitScript(()=>{class Chart{constructor(el,c={}){this.data=c.data||{datasets:[]};this.options=c.options||{}}destroy(){}resize(){}update(){}}Chart.register=()=>{};window.Chart=Chart;});
 await page.goto(base+'/index.html');
 await page.waitForFunction(()=>window.__khsxBootstrapDone,{timeout:15000}).catch(()=>{});
 const r=await page.evaluate(async()=>{
   const out={};
   let hom_nay=null; const goi=[];
   supabaseDb.rpc=async(ten,arg)=>{goi.push([ten,arg]);return ten==='khsx_ho_tro_hom_nay_v1'?{data:hom_nay,error:null}:{data:null,error:null};};
   // 1. chưa chọn
   currentUser={role:'nhan_vien',name:'T',hoTro:true,unit:'Hỗ trợ',auth_user_id:'u1'};
   out.canChon=await dongBoToHoTro(); out.unitChuaChon=currentUser.unit; out.nhapChuaChon=congDoanNhanVienDuocNhap();
   hienHopChonToHoTro(); out.hop=getComputedStyle(document.getElementById('hoTroOverlay')).display;
   // 2. đã chọn Tổ may
   hom_nay='To may'; out.canChon2=await dongBoToHoTro(); out.unitMay=currentUser.unit; out.nhapMay=congDoanNhanVienDuocNhap();
   applyRoleUI(); out.thanhVai=document.getElementById('userBarRole').textContent; out.nutDoi=getComputedStyle(document.getElementById('hoTroDoiTo')).display;
   // 3. Tổ 3 → dán
   hom_nay='To 3'; await dongBoToHoTro(); out.unitDan=currentUser.unit; out.nhapDan=congDoanNhanVienDuocNhap();
   // 4. đóng gói
   hom_nay='To dong goi'; await dongBoToHoTro(); out.nhapDG=congDoanNhanVienDuocNhap();
   // 5. không phải Hỗ trợ
   currentUser={role:'nhan_vien',name:'N',hoTro:false,unit:'Tổ 2',auth_user_id:'u2'}; goi.length=0;
   out.canChonNV=await dongBoToHoTro(); out.goiNV=goi.length; applyRoleUI();
   out.nutDoiNV=getComputedStyle(document.getElementById('hoTroDoiTo')).display;
   out.mapDb=[uiUnitToSupabase('Hỗ trợ'),supabaseUnitToUi('Ho tro')];
   return out;
 });
 console.log(JSON.stringify(r));
 assert.equal(r.canChon,true,'chua chon -> phai hien hop chon');
 assert.equal(r.unitChuaChon,'Hỗ trợ'); assert.equal(r.nhapChuaChon,null,'chua chon to thi khong co cong doan nhap');
 assert.equal(r.hop,'flex');
 assert.equal(r.canChon2,false); assert.equal(r.unitMay,'Tổ may'); assert.equal(r.nhapMay,'may');
 assert.ok(/Hỗ trợ → Tổ may/.test(r.thanhVai),'thanh vai phai ghi Ho tro -> To may: '+r.thanhVai); assert.notEqual(r.nutDoi,'none');
 assert.equal(r.unitDan,'Tổ 3'); assert.equal(r.nhapDan,'dan'); assert.equal(r.nhapDG,'dong_goi');
 assert.equal(r.canChonNV,false); assert.equal(r.goiNV,0,'nhan vien thuong khong goi RPC'); assert.equal(r.nutDoiNV,'none');
 assert.deepEqual(r.mapDb,['Ho tro','Hỗ trợ']);
 // 6. bấm "Tổ may" trên hộp chọn gọi đúng RPC
 const goiRpc=[];
 await page.exposeFunction('ghiGoi',(t,a)=>goiRpc.push([t,a]));
 await page.evaluate(()=>{
   supabaseDb.rpc=async(t,a)=>{await window.ghiGoi(t,a);return {data:null,error:{message:'thu'}};};
   currentUser={role:'nhan_vien',name:'T',hoTro:true,unit:'Hỗ trợ',auth_user_id:'u1'}; applyRoleUI(); hienHopChonToHoTro();
 });
 await page.click('#hoTroOverlay [data-ho-tro-to="Tổ may"]');
 await page.waitForFunction(()=>document.getElementById('hoTroLoi').style.display==='block',{timeout:5000});
 assert.deepEqual(goiRpc[0],['khsx_ho_tro_chon_to_v1',{p_to:'To may'}]);
 await page.click('#hoTroDanBtn');
 assert.equal(await page.evaluate(()=>getComputedStyle(document.getElementById('hoTroDanTo')).display),'flex');
 assert.deepEqual(errors,[],'khong duoc co loi trang: '+errors.join('|'));
 console.log('PASS check-ho-tro-chon-to');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server)server.close();});
