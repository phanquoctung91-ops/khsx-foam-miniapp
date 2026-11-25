// v289 (25/11/2026): người hoàn thành mặc định theo tài khoản + chia sẻ / hiện để lưu thay cho link tải ẩn. Chạy phần tính thuần của index.html bằng node:vm.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const html = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8').split('\r\n').join('\n');
// lấy nguyên một khai báo hàm (cân ngoặc nhọn) hoặc một dòng const
function ham(ten) {
  const m = new RegExp('(async )?function ' + ten + '\\(').exec(html); assert.ok(m, 'không thấy hàm ' + ten);
  let i = html.indexOf('{', m.index), d = 0, j = i;
  for (; j < html.length; j++) { const c = html[j]; if (c === '{') d++; else if (c === '}') { d--; if (!d) break; } }
  return html.slice(m.index, j + 1);
}
const dong = ten => { const m = new RegExp('^const ' + ten + '=[^\\n]*$', 'm').exec(html); assert.ok(m, 'không thấy ' + ten); return m[0]; };
const J = x => JSON.parse(JSON.stringify(x));

// ===== B. người mặc định =====
const code = ['timNguoiMacDinhTrongDs', 'layNguoiMacDinh', 'luuNguoiMacDinh', 'nguoiMacDinhCongDoan', 'chonNguoiHoanThanhCongDoan'].map(ham).join('\n') + '\nlet macDinhNguoiCache=null, macDinhNguoiUid="";';
function moiTruong(opt = {}) {
  const goi = { select: 0, rpc: [], hop: [] }, kho = opt.kho || [];
  const ds = opt.ds || [{ code: 'W-TL', name: 'Tấn Lộc' }, { code: 'W-MT', name: 'Minh Thuận' }, { code: 'W-TT', name: 'Thanh Tường' }];
  const ctx = {
    CONG_DOAN_TINH_KPI_CA_NHAN: ['may', 'dong_goi'], PUBLIC_VIEW_MODE: !!opt.khach, SUPABASE_VARIANT: true, console,
    currentUser: opt.user || { role: 'quan_ly', auth_user_id: 'U1', code: 'q', name: 'Anh Tùng' }, staffUsersLoaded: true, loadStaffUsers: async () => {},
    canManage2: () => true, alert: () => {}, actorTuNhanSu: u => (u ? { code: u.code, name: u.name } : null),
    dsNhanSuCongDoan: () => ds, tenNguoiMacDinhCongDoan: (cd) => (cd === 'dong_goi' ? 'Minh Thuận' : null),
    chonNhanSuBangDanhSach: async (d, nhan, index, luu) => { goi.hop.push({ nhan, index, coNutMacDinh: typeof luu === 'function', luu }); return index != null ? d[index] : null; },
    supabaseDb: opt.khongDb ? null : {
      from: () => ({ select: async () => { goi.select++; if (opt.loiDoc) return { data: null, error: { message: 'x' } }; return { data: kho, error: null }; } }),
      rpc: async (n, a) => { goi.rpc.push([n, a]); return { error: opt.loiGhi ? { message: 'x' } : null }; },
    },
  };
  vm.createContext(ctx); vm.runInContext(code + ';this.F={layNguoiMacDinh,luuNguoiMacDinh,timNguoiMacDinhTrongDs,nguoiMacDinhCongDoan,chonNguoiHoanThanhCongDoan,get cache(){return macDinhNguoiCache}};', ctx);
  return { F: ctx.F, goi, ds };
}
(async () => {
  // 1) tìm người trong danh sách: theo mã, rồi theo tên; đã nghỉ thì -1
  { const { F, ds } = moiTruong();
    assert.equal(F.timNguoiMacDinhTrongDs(ds, { code: 'W-TT', name: 'x' }), 2); assert.equal(F.timNguoiMacDinhTrongDs(ds, { code: 'doi-ma', name: ' Tấn Lộc ' }), 0, 'đổi mã vẫn nhận theo tên');
    assert.equal(F.timNguoiMacDinhTrongDs(ds, { code: 'W-NGHI', name: 'Người Nghỉ' }), -1); assert.equal(F.timNguoiMacDinhTrongDs(ds, null), -1); }
  console.log('PASS tìm người mặc định trong danh sách: theo mã, theo tên, đã nghỉ thì bỏ qua');

  // 2) hộp chọn người: mặc định đã đặt thắng gợi ý cũ; không có / đã nghỉ thì dùng gợi ý cũ; có nút Đặt mặc định
  { const { F, goi } = moiTruong({ kho: [{ cong_doan: 'dong_goi', worker_code: 'W-TL', ten: 'Tấn Lộc' }] });
    const u = await F.chonNguoiHoanThanhCongDoan('dong_goi', {}, '2026-11-25');
    assert.equal(u.name, 'Tấn Lộc', 'mặc định anh đặt thắng gợi ý Minh Thuận'); assert.equal(goi.hop[0].index, 0); assert.equal(goi.hop[0].coNutMacDinh, true); assert.equal(goi.hop[0].nhan, 'Đóng gói');
    await F.chonNguoiHoanThanhCongDoan('dong_goi', {}, '2026-11-25'); assert.equal(goi.select, 1, 'đọc Supabase một lần, các lần sau dùng bộ nhớ'); }
  { const { F, goi } = moiTruong({ kho: [] });
    const u = await F.chonNguoiHoanThanhCongDoan('dong_goi', {}, '2026-11-25'); assert.equal(u.name, 'Minh Thuận', 'chưa đặt thì gợi ý cũ'); }
  { const { F } = moiTruong({ kho: [{ cong_doan: 'dong_goi', worker_code: 'W-NGHI', ten: 'Người Nghỉ' }] });
    assert.equal((await F.chonNguoiHoanThanhCongDoan('dong_goi', {}, 'x')).name, 'Minh Thuận', 'mặc định đã nghỉ thì quay về gợi ý cũ'); }
  { const { F, goi } = moiTruong({ kho: [{ cong_doan: 'dong_goi', worker_code: 'W-TT', ten: 'Thanh Tường' }] });
    const u = await F.chonNguoiHoanThanhCongDoan('may', {}, 'x'); assert.equal(goi.hop[0].index, null, 'mặc định của Đóng gói không tick sẵn cho May'); assert.equal(u, null); }
  { const { F, goi } = moiTruong({ loiDoc: true });
    const u = await F.chonNguoiHoanThanhCongDoan('dong_goi', {}, 'x'); assert.equal(u.name, 'Minh Thuận', 'không đọc được Supabase thì vẫn chạy như cũ'); }
  { const { F, goi } = moiTruong({ khach: true });
    await F.chonNguoiHoanThanhCongDoan('dong_goi', {}, 'x'); assert.equal(goi.select, 0); assert.equal(goi.hop[0].coNutMacDinh, false, 'khách xem: không có nút'); }
  console.log('PASS hộp chọn người: mặc định đã đặt > gợi ý cũ; đã nghỉ / chưa đặt / lỗi đọc thì gợi ý cũ; đọc một lần; khách không có nút');

  // 3) lưu mặc định: gọi đúng hàm, cập nhật bộ nhớ ngay, lỗi thì ném và không đổi
  { const { F, goi } = moiTruong({ kho: [], ds: [{ code: 'W-NH', name: 'Nhật Huy' }, { code: 'W-X', name: 'Khác' }] });
    await F.luuNguoiMacDinh('may', { code: 'W-NH', name: 'Nhật Huy' });
    assert.deepEqual(J(goi.rpc[0]), ['khsx_dat_nguoi_mac_dinh_v1', { p_cong_doan: 'may', p_ma: 'W-NH', p_ten: 'Nhật Huy' }]);
    assert.deepEqual(J(F.cache.may), { code: 'W-NH', name: 'Nhật Huy' }, 'bộ nhớ cập nhật ngay, lần mở hộp sau tick sẵn');
    const u = await F.chonNguoiHoanThanhCongDoan('may', {}, 'x'); assert.equal(u.name, 'Nhật Huy'); }
  { const { F } = moiTruong({ loiGhi: true });
    await assert.rejects(() => F.luuNguoiMacDinh('may', { code: 'a', name: 'b' })); assert.ok(!F.cache || !F.cache.may, 'lỗi thì không lưu vào bộ nhớ'); }
  console.log('PASS lưu mặc định: gọi đúng hàm Supabase, bộ nhớ cập nhật ngay, lỗi thì không đổi');

  // 4) nút "Hoàn thành" hàng loạt dùng mặc định; nhân viên tự gán cho mình
  { const { F } = moiTruong({ kho: [{ cong_doan: 'dong_goi', worker_code: 'W-TT', ten: 'Thanh Tường' }] });
    assert.equal((await F.nguoiMacDinhCongDoan('dong_goi', {}, 'x')).name, 'Thanh Tường'); }
  { const { F } = moiTruong({ kho: [] }); assert.equal((await F.nguoiMacDinhCongDoan('dong_goi', {}, 'x')).name, 'Minh Thuận'); }
  { const { F } = moiTruong({ user: { role: 'nhan_vien', code: 'nv1', name: 'Nhân viên', auth_user_id: 'U2' }, kho: [{ cong_doan: 'dong_goi', worker_code: 'W-TL', ten: 'Tấn Lộc' }] });
    assert.equal((await F.nguoiMacDinhCongDoan('dong_goi', {}, 'x')).name, 'Nhân viên', 'nhân viên báo số công đoạn mình vẫn tự gán cho mình'); }
  console.log('PASS Hoàn thành hàng loạt: mặc định > gợi ý cũ; nhân viên tự gán cho mình');

  // 5) giao diện hộp chọn người có nút, và chỉ hiện khi có hàm lưu
  assert.match(html, /\$\{luuMacDinh\?'<button type="button" data-action="default"[^']*★ Đặt mặc định<\/button>':''\}/);
  assert.match(html, /function chonNhanSuBangDanhSach\(ds,nhanCongDoan,indexMacDinh,luuMacDinh\)/);
  assert.ok(!/bỏ mặc định|Bỏ mặc định/.test(html), 'anh chốt: không có nút bỏ mặc định');

  // ===== A. chia sẻ / tải =====
  const tai = ['laDienThoaiTai', 'cachTaiTep', 'chuSauTai'].map(n => (n === 'chuSauTai' || n === 'cachTaiTep' || n === 'laDienThoaiTai') ? dong(n) : ham(n)).join('\n') + '\n' + ham('chiaSeHoacTai');
  function maySim({ ua, rong, chiaSe, huy, loiChiaSe }) {
    const log = [];
    const ctx = { Blob, File, navigator: { userAgent: ua, share: chiaSe ? async (d) => { if (huy) { const e = new Error('x'); e.name = 'AbortError'; throw e; } if (loiChiaSe) throw new Error('NotAllowed'); log.push(['share', d.files[0].name]); } : undefined,
      canShare: chiaSe ? () => true : undefined }, matchMedia: () => ({ matches: rong <= 700 }), taiTepVe: (t) => log.push(['tai', t]), hienTepDeLuu: (t) => log.push(['xem', t]) };
    if (!chiaSe) ctx.navigator.canShare = undefined;
    vm.createContext(ctx); vm.runInContext(tai + ';this.F={chiaSeHoacTai,cachTaiTep,chuSauTai,laDienThoaiTai};', ctx); return { F: ctx.F, log };
  }
  const MAY = 'Mozilla/5.0 (Windows NT 10.0) Chrome', DT = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17) Safari';
  assert.equal(maySim({ ua: MAY, rong: 1400 }).F.cachTaiTep(false, true), 'tai'); assert.equal(maySim({ ua: DT, rong: 390 }).F.cachTaiTep(true, true), 'chia-se'); assert.equal(maySim({ ua: DT, rong: 390 }).F.cachTaiTep(true, false), 'xem');
  let m = maySim({ ua: MAY, rong: 1400, chiaSe: true }); assert.equal(await m.F.chiaSeHoacTai('a.png', new Blob(['x'], { type: 'image/png' }), 'image/png'), 'tai'); assert.deepEqual(J(m.log), [['tai', 'a.png']], 'máy tính: tải file như cũ');
  m = maySim({ ua: DT, rong: 390, chiaSe: true }); assert.equal(await m.F.chiaSeHoacTai('a.png', new Blob(['x'], { type: 'image/png' }), 'image/png'), 'chia-se'); assert.deepEqual(J(m.log), [['share', 'a.png']], 'điện thoại có Chia sẻ');
  m = maySim({ ua: DT, rong: 390, chiaSe: true, huy: true }); assert.equal(await m.F.chiaSeHoacTai('a.csv', 'x,y', 'text/csv'), 'huy'); assert.deepEqual(J(m.log), [], 'bấm hủy Chia sẻ thì không hiện gì thêm');
  m = maySim({ ua: DT, rong: 390, chiaSe: true, loiChiaSe: true }); assert.equal(await m.F.chiaSeHoacTai('a.csv', 'x,y', 'text/csv'), 'xem'); assert.deepEqual(J(m.log), [['xem', 'a.csv']], 'Chia sẻ lỗi thì hiện để lưu');
  m = maySim({ ua: DT, rong: 390 }); assert.equal(await m.F.chiaSeHoacTai('a.png', new Blob(['x'], { type: 'image/png' }), 'image/png'), 'xem'); assert.deepEqual(J(m.log), [['xem', 'a.png']], 'điện thoại không có Chia sẻ: hiện để nhấn giữ lưu');
  m = maySim({ ua: MAY, rong: 390 }); assert.equal(m.F.laDienThoaiTai(), true, 'cửa sổ hẹp tính là điện thoại');
  const f = m.F.chuSauTai; assert.equal(f('huy', 'a', 'T'), ''); assert.equal(f('tai', 'a', 'T'), 'T'); assert.match(f('chia-se', 'a', 'T'), /Chia sẻ/); assert.match(f('xem', 'a', 'T'), /hiện/);
  // ba nơi gọi tải đã đổi sang hàm mới, nơi sao lưu giữ nguyên
  assert.equal((html.match(/chiaSeHoacTai\(/g) || []).length, 4, '3 nơi gọi + khai báo'); assert.ok(/taiTepVe\(`khsx-saoluu-/.test(html), 'sao lưu quản trị vẫn dùng tải file');
  assert.ok(!/taiTepVe\(ten,b,'image\/png'\)|taiTepVe\(ten,csv|taiTepVe\(ten, csv/.test(html), 'Bảng đặt áo / phôi không còn dùng link tải ẩn');
  console.log('PASS chia sẻ / tải: máy tính tải như cũ, điện thoại ưu tiên Chia sẻ, hủy thì im, lỗi hoặc không hỗ trợ thì hiện để lưu');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
