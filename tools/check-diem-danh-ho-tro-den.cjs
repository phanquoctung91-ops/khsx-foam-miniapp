// Điểm danh: NƠI đi hỗ trợ theo buổi (anh duyệt 16/11/2026). Giờ công của buổi hỗ trợ tính cho tổ nhận ở khối Năng suất theo giờ công.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.resolve(__dirname,'..','index.html'),'utf8').split('\r\n').join('\n');
const sql=fs.readFileSync(path.resolve(__dirname,'..','supabase/migrations/20261116100000_diem_danh_ho_tro_den.sql'),'utf8');
const lay=re=>{ const m=html.match(re); assert.ok(m,'không thấy '+re); return m[0]; };
const code=[/const DD_TO_MAY=[^\n]*\n/,/const DD_DICH=[^\n]*\n/,/const DD_DICH_NHAN=[^\n]*\n/,/function ddDichHtml\([\s\S]*?\n\}\n/,/function ddBatO\([^\n]*\n/,/function ddDoiO\([\s\S]*?\n\}\n/,/function ddNhanBuoi\([\s\S]*?\n\}\n/,
  /const NS_GIO_SANG=[^\n]*\n/,/const NS_TO_DAN=[^\n]*\n/,/const NS_MOI_TO=[^\n]*\n/,/function nsGioCong\([^\n]*\n/,/function nsGom\([\s\S]*?\n\}\n/,/function nsTinhBang\([\s\S]*?\n\}\n/].map(lay).join('\n');
const ctx={thoatHtml:s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;')};
vm.createContext(ctx); vm.runInContext(code+';this.f={ddDichHtml,ddNhanBuoi,nsGom,nsTinhBang,DD_DICH};',ctx);
const F=ctx.f, gần=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,(m||'')+' '+a+' ≠ '+b);

// 1) Ô chọn nơi: chỉ hiện cho buổi đang hỗ trợ, bỏ tổ gốc của chính người đó, nhắc khi chưa chọn
const p={id:'u1',ten:'An',to_lam:'Tổ dán 1'};
assert.equal(F.ddDichHtml(p,{sang:true,chieu:true,hs:false,hc:false},''),'','không hỗ trợ thì không hiện ô');
let h=F.ddDichHtml(p,{sang:true,chieu:true,hs:true,hc:false,hsd:null},'');
assert.ok(h.includes('data-dd-den="s"')&&!h.includes('data-dd-den="c"'),'chỉ hiện ô của buổi sáng đang hỗ trợ');
assert.ok(h.includes('class="thieu"'),'chưa chọn nơi thì viền vàng nhắc');
assert.ok(!h.includes('value="Tổ dán 1"'),'không cho chọn chính tổ gốc');
assert.ok(h.includes('value="Tổ dán 2"')&&h.includes('May mẫu &amp; cắt hàng')&&h.includes('value="Kho bán hàng"')&&h.includes('value="Tổ SX Cao su"'),'đủ nơi: Mút, May, Cao su/Gối/Kho');
assert.ok(h.includes('>May (Mút)<')&&h.includes('value="Tổ may"'),"'Tổ may' của Mút hiện là May (Mút)");
h=F.ddDichHtml(p,{sang:true,chieu:true,hs:true,hc:true,hsd:'Tổ dán 2',hcd:'Tổ may'},' disabled');
assert.ok(h.includes('data-dd-den="s"')&&h.includes('data-dd-den="c"')&&!h.includes('class="thieu"')&&h.includes('<option value="Tổ dán 2" selected>')&&h.includes(' disabled'),'đã chọn thì không còn nhắc, người không có quyền thì khóa');
console.log('PASS ô chọn nơi hỗ trợ: đúng buổi, bỏ tổ gốc, đủ nơi Mút/May/ngoài, nhắc khi chưa chọn, khóa khi không có quyền');

// 2) Nhãn Excel kèm nơi
assert.equal(F.ddNhanBuoi({sang:true,chieu:true,hs:true,hc:true,hsd:'Tổ dán 2',hcd:'Tổ dán 2'},true),'Hỗ trợ cả ngày → Tổ dán 2');
assert.equal(F.ddNhanBuoi({sang:true,chieu:true,hs:true,hc:true,hsd:'Tổ dán 2',hcd:'Tổ may'},true),'Hỗ trợ sáng → Tổ dán 2 + Hỗ trợ chiều → May (Mút)');
assert.equal(F.ddNhanBuoi({sang:true,chieu:true,hs:false,hc:true,hcd:'Kho bán hàng'},true),'Sáng + Hỗ trợ chiều → Kho bán hàng');
assert.equal(F.ddNhanBuoi({sang:true,chieu:true,hs:true,hc:true},true),'Hỗ trợ cả ngày','chưa chọn nơi: nhãn như cũ');
console.log('PASS nhãn Excel kèm nơi hỗ trợ, chưa chọn thì như cũ');

// 3) Năng suất: tổ nhận cộng giờ, tổ gốc đã trừ, Dán gộp và Toàn xưởng không đổi
const rows=[
  {ngay:'2026-11-10',nhom:'Tổ dán 1',nguoi:5,sang:5,chieu:5,tang_ca:0,ht_sang:1,ht_chieu:1,nguoi_ht:1,tang_ca_ht:0},   // 1 người Dán 1 hỗ trợ cả ngày
  {ngay:'2026-11-10',nhom:'Tổ dán 2',nguoi:4,sang:4,chieu:4,tang_ca:0,ht_sang:0,ht_chieu:0,nguoi_ht:0,tang_ca_ht:0},
  {ngay:'2026-11-10',nhom:'Tổ may',nguoi:3,sang:3,chieu:3,tang_ca:0,ht_sang:0,ht_chieu:0,nguoi_ht:0,tang_ca_ht:0},
  {ngay:'2026-11-10',nhom:'Ngoài 6 tổ',nguoi:2,sang:2,chieu:2,tang_ca:0,ht_sang:0,ht_chieu:0,nguoi_ht:0,tang_ca_ht:0}];
const nhan=[{ngay:'2026-11-10',den:'Tổ dán 2',nguoi:1,sang:1,chieu:1,tang_ca:0},
            {ngay:'2026-11-10',den:'Tổ dán 5',nguoi:1,sang:1,chieu:0,tang_ca:0},          // Tổ dán 5 chưa nằm trong bảng
            {ngay:'2026-11-10',den:'Kho bán hàng',nguoi:1,sang:0,chieu:1,tang_ca:0},       // ngoài Mút/May: chỉ ghi nhận
            {ngay:'2026-11-20',den:'Tổ dán 2',nguoi:9,sang:9,chieu:9,tang_ca:0}];          // ngoài khoảng
const sl={'Tổ dán 1':100,'Tổ dán 2':100,'Tổ dán 3':0,'Tổ dán 4':0,'Tổ may':0,'Tổ đóng gói':0};
const b0=Object.fromEntries(F.nsTinhBang(rows,sl,'2026-11-10','2026-11-10').map(x=>[x.ten,x]));
const b1=Object.fromEntries(F.nsTinhBang(rows,sl,'2026-11-10','2026-11-10',nhan).map(x=>[x.ten,x]));
gần(b0['Tổ dán 1'].gio,4*8,'Dán 1 đã trừ người hỗ trợ'); gần(b1['Tổ dán 1'].gio,4*8,'Dán 1 không đổi khi có nhận');
gần(b0['Tổ dán 2'].gio,4*8,'trước khi tính nhận'); gần(b1['Tổ dán 2'].gio,5*8,'Dán 2 cộng 1 người nhận cả ngày (4,25+3,75 = 8 giờ)');
assert.equal(b1['Tổ dán 2'].coDuLieu,true);
gần(b1['Tổ dán 2'].slNguoiGio,100/40,'tấm trên giờ công của tổ nhận');
gần(b0['Dán (4 tổ gộp)'].gio,b1['Dán (4 tổ gộp)'].gio-8,'Dán gộp: người nhận cộng một lần, người đi hỗ trợ đã trừ ở tổ gốc');
gần(b1['Dán (4 tổ gộp)'].gio,(4+4+1)*8,'Dán gộp = Dán 1 (4 người) + Dán 2 (4 + 1 người nhận)');
gần(b0['Toàn xưởng'].gio,b1['Toàn xưởng'].gio,'Toàn xưởng không cộng nhận vì đã tính đủ ở tổ gốc'); gần(b1['Toàn xưởng'].gio,(5+4+3+2)*8);
gần(b1['Tổ may'].gio,3*8,'tổ không nhận thì không đổi');
console.log('PASS năng suất: tổ nhận cộng giờ, tổ gốc đã trừ, Dán gộp không trùng, Toàn xưởng không đổi, nơi ngoài bảng và ngoài khoảng bị bỏ');

// nửa ngày + tăng ca
const r2=[{ngay:'2026-11-10',nhom:'Tổ dán 1',nguoi:2,sang:2,chieu:2,tang_ca:3,ht_sang:0,ht_chieu:1,nguoi_ht:0,tang_ca_ht:0}];
const n2=[{ngay:'2026-11-10',den:'Tổ đóng gói',nguoi:1,sang:0,chieu:1,tang_ca:0},{ngay:'2026-11-10',den:'Tổ dán 3',nguoi:1,sang:1,chieu:1,tang_ca:2}];
const g1=F.nsGom(r2,['Tổ đóng gói'],'2026-11-10','2026-11-10',true,n2), g3=F.nsGom([],['Tổ dán 3'],'2026-11-10','2026-11-10',true,n2);
gần(g1.gio,3.75); assert.equal(g1.nguoiNgay,1); assert.equal(g1.soNgay,1);
gần(g3.gio,8+2,'nhận cả ngày + tăng ca đi theo');
gần(F.nsGom(r2,['Tổ dán 1'],'2026-11-10','2026-11-10',true,n2).gio,2*4.25+(2-1)*3.75+3,'tổ gốc chỉ trừ buổi chiều đã đi hỗ trợ');
gần(F.nsGom(r2,['Tổ dán 1'],'2026-11-10','2026-11-10',true).gio,2*4.25+(2-1)*3.75+3,'không truyền nhận thì như trước');
console.log('PASS nửa ngày hỗ trợ + tăng ca đi theo nơi nhận');

// 4) ghiDiemDanh gửi nơi hỗ trợ, bỏ nơi khi buổi không còn hỗ trợ, hoàn lại khi lỗi
const gcode=lay(/async function ghiDiemDanh\([\s\S]*?\n\}\n/);
const goi=[]; let loi=null;
const c2={document:{getElementById:()=>({value:'2026-11-10'})},ddDong:{},veTickDiemDanh(){},ddBao(){},loiDiemDanh:e=>String(e),
  supabaseDb:{rpc:async(n,a)=>{ goi.push([n,a]); return {error:loi}; }}};
vm.createContext(c2); vm.runInContext(gcode+';this.g=ghiDiemDanh;',c2);
(async()=>{
  await c2.g('u1',true,true,true,true,'Tổ dán 2','Tổ may');
  assert.equal(goi[0][0],'khsx_diem_danh_ghi_v3'); assert.deepEqual(JSON.parse(JSON.stringify(goi[0][1])),{p_nguoi:'u1',p_ngay:'2026-11-10',p_sang:true,p_chieu:true,p_ho_tro_sang:true,p_ho_tro_chieu:true,p_den_sang:'Tổ dán 2',p_den_chieu:'Tổ may'});
  assert.deepEqual(JSON.parse(JSON.stringify(c2.ddDong.u1)),{sang:true,chieu:true,hs:true,hc:true,hsd:'Tổ dán 2',hcd:'Tổ may',tc:0});
  await c2.g('u1',true,true,false,true,'Tổ dán 2','Tổ may');   // sáng không còn hỗ trợ: nơi sáng phải bỏ
  assert.equal(goi[1][1].p_den_sang,null); assert.equal(goi[1][1].p_den_chieu,'Tổ may'); assert.equal(c2.ddDong.u1.hsd,null);
  await c2.g('u1',true,false,true,true,'Tổ dán 2','Tổ may'); // vắng chiều: hỗ trợ chiều và nơi chiều bỏ
  assert.equal(goi[2][1].p_ho_tro_chieu,false); assert.equal(goi[2][1].p_den_chieu,null);
  await c2.g('u1',true,false,true,false,null,null);            // hỗ trợ chưa chọn nơi: lưu được, nơi trống
  assert.equal(goi[3][1].p_ho_tro_sang,true); assert.equal(goi[3][1].p_den_sang,null);
  await c2.g('u1',false,false);                                  // bỏ hết = xóa
  assert.equal(c2.ddDong.u1,undefined);
  c2.ddDong.u2={sang:true,chieu:true,hs:true,hc:false,hsd:'Tổ dán 2',hcd:null,tc:0}; loi='lỗi mạng';
  await c2.g('u2',true,true,true,false,'Tổ dán 3',null);          // lỗi thì hoàn lại bản cũ
  assert.equal(c2.ddDong.u2.hsd,'Tổ dán 2','lỗi thì hoàn lại nơi cũ');
  console.log('PASS ghi điểm danh: gửi v3 kèm nơi, bỏ nơi khi buổi không còn hỗ trợ, lưu được khi chưa chọn nơi, lỗi thì hoàn lại');
  tiep();
})().catch(e=>{ console.error(e); process.exit(1); });

function tiep(){
  // 5) Giao diện, và danh sách nơi trong app khớp danh sách trong máy chủ
  for(const k of ['<th class="c-den"','data-dd-den-cell','select[data-dd-den]','khsx_ho_tro_nhan_v1','nsTaiNhanHoTro','ho_tro_sang_den,ho_tro_chieu_den']) assert.ok(html.includes(k),'thiếu '+k);
  for(const k of ['add column if not exists ho_tro_sang_den','add column if not exists ho_tro_chieu_den','khsx_diem_danh_ghi_v3','ATTENDANCE_SUPPORT_TARGET_INVALID','khsx_ho_tro_nhan_v1','khsx_diem_danh_ho_tro_sang_den_hop_le','khsx_diem_danh_ho_tro_chieu_den_hop_le']) assert.ok(sql.includes(k),'migration thiếu '+k);
  const dsApp=F.DD_DICH.flatMap(x=>x[1]).slice().sort();
  const dsSql=[...sql.matchAll(/v_ds_ok text\[\] := array\[([^\]]*)\]/g)][0][1].split(',').map(s=>s.trim().replace(/^'|'$/g,'')).sort();
  assert.deepEqual(JSON.parse(JSON.stringify(dsApp)),dsSql,'danh sách nơi trong app phải đúng bằng danh sách trong máy chủ');
  for(const m of sql.matchAll(/= any \(array\[([\s\S]*?)\]\)/g)) assert.deepEqual(m[1].split(',').map(s=>s.trim().replace(/^'|'$/g,'')).sort(),dsSql,'ràng buộc cột khớp danh sách');
  assert.equal(dsSql.length,14);
  console.log('PASS giao diện + máy chủ: danh sách 14 nơi trong app, hàm ghi v3 và ràng buộc cột khớp nhau');
}
