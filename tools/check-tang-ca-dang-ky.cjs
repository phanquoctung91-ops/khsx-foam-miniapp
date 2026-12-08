// v291 (01/12/2026): đăng ký giờ tăng ca theo tháng, cảnh báo vượt hạn mức. Chạy phần tính thuần của index.html bằng node:vm.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const html = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8').split('\r\n').join('\n');
const sql = fs.readFileSync(path.resolve(__dirname, '..', 'supabase', 'migrations', '20261201100000_tang_ca_dang_ky.sql'), 'utf8');
function ham(ten) {
  const m = new RegExp('(async )?function ' + ten + '\\(').exec(html); assert.ok(m, 'không thấy hàm ' + ten);
  let i = html.indexOf('{', m.index), d = 0, j = i;
  for (; j < html.length; j++) { const c = html[j]; if (c === '{') d++; else if (c === '}') { d--; if (!d) break; } }
  return html.slice(m.index, j + 1);
}
const dong = ten => { const m = new RegExp('^const ' + ten + '=[^\\n]*$', 'm').exec(html); assert.ok(m, 'không thấy ' + ten); return m[0]; };
const J = x => JSON.parse(JSON.stringify(x));

function moiTruong(opt = {}) {
  const goi = { rpc: [], status: [] };
  const bar = { innerHTML: '', style: {} };
  const el = { ddTcBar: bar, ddNgay: { value: opt.ngay || '2026-12-10' }, ddTcMut: { value: opt.mut ?? '' }, ddTcKho: { value: opt.kho ?? '' } };
  const ctx = {
    console, document: { getElementById: id => el[id] || null },
    supabaseDb: { rpc: async (n, a) => { goi.rpc.push([n, a]); if (n === 'khsx_tang_ca_dang_ky_doc_v1') return opt.loiDoc ? { data: null, error: { message: 'x' } } : { data: opt.du, error: null }; return { error: opt.loiGhi ? { message: 'bi tu choi' } : null }; } },
    duocDiemDanh: () => opt.duoc !== false, laChuTaiKhoan: () => !!opt.chu,
    thoatHtml: v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
    ddBao: (id, t, m) => goi.status.push([t, m]),
  };
  vm.createContext(ctx);
  vm.runInContext([dong('DD_TC_TO_MUT').replace(/^const /, 'var '), 'ddTcNhom', 'ddTcCanhBao', 'ddTcVe', 'ddTcTai', 'ddTcLuu'].map(x => x.startsWith('var ') ? x : ham(x)).join('\n') +
    ';var ddTcDuLieu=null, ddTcFormMo=false, ddTcLan=0;this.F={ddTcNhom,ddTcCanhBao,ddTcVe,ddTcTai,ddTcLuu,get du(){return ddTcDuLieu},set mo(v){ddTcFormMo=v}};', ctx);
  return { F: ctx.F, goi, bar };
}
const DU = (o = {}) => Object.assign({ thang: '2026-12-01', dang_ky: true, gio_mut: 200, gio_kho: 40, dung_mut: 120, dung_kho: 30 }, o);
(async () => {
  // 1) phân nhóm trong app khớp hàm SQL
  { const { F } = moiTruong();
    const ca = [['Công nhân', 'Tổ dán 3', 'mut'], ['Công nhân', 'Tổ may', 'mut'], ['Công nhân', 'Tổ đóng gói', 'mut'], ['Công nhân', 'Hỗ trợ', 'mut'], ['Trưởng Nhóm', null, 'mut'], ['Tổ trưởng sản xuất', null, 'mut'],
      ['Thủ kho', null, 'kho'], ['Công nhân', 'Phụ kho', 'kho'], ['Công nhân', 'May áo niệm', null], ['Tổ trưởng may', null, null], [null, null, null]];
    for (const [cv, to, n] of ca) assert.equal(F.ddTcNhom({ chuc_vu: cv, to_lam: to }) ?? null, n, `${cv}/${to}`);
    assert.equal(F.ddTcNhom(null), null);
    for (const to of ['Tổ dán 1', 'Tổ dán 5', 'Tổ may', 'Tổ đóng gói', 'Hỗ trợ', 'Phụ kho']) assert.ok(sql.includes(`'${to}'`), 'SQL cũng có ' + to);
    for (const cv of ['Trưởng Nhóm', 'Tổ trưởng sản xuất', 'Thủ kho']) assert.ok(sql.includes(`'${cv}'`)); }
  console.log('PASS phân nhóm trong app: mút = tổ mút + Phước + Tùng, kho = phụ kho + Triều, May xưởng ngoài; khớp SQL');

  // 2) cảnh báo
  { const { F } = moiTruong();
    assert.deepEqual(J(F.ddTcCanhBao(DU())), [], 'trong hạn mức thì không cảnh báo');
    assert.deepEqual(J(F.ddTcCanhBao(DU({ dang_ky: false, dung_mut: 999 }))), [], 'tháng chưa đăng ký thì không cảnh báo');
    assert.equal(F.ddTcCanhBao(null).length, 0);
    let c = F.ddTcCanhBao(DU({ dung_mut: 205 })); assert.equal(c.length, 1); assert.match(c[0], /Sản xuất mút vượt 5 giờ \(205\/200\)/);
    c = F.ddTcCanhBao(DU({ dung_kho: 45 })); assert.equal(c.length, 1); assert.match(c[0], /Kho vượt 5 giờ \(45\/40\)/);
    c = F.ddTcCanhBao(DU({ dung_mut: 210, dung_kho: 45 })); assert.equal(c.length, 3); assert.match(c[2], /Tổng 2 nhóm vượt 15 giờ.*255\/240/);
    assert.equal(F.ddTcCanhBao(DU({ dung_mut: 200, dung_kho: 40 })).length, 0, 'đúng bằng hạn mức thì chưa vượt');
    c = F.ddTcCanhBao(DU({ gio_mut: 200, gio_kho: 40, dung_mut: 201, dung_kho: 0 })); assert.equal(c.length, 1, 'mút vượt nhưng kho còn dư: tổng chưa vượt nên chỉ cảnh báo nhóm mút'); }
  console.log('PASS cảnh báo: từng nhóm vượt, tổng vượt, đúng bằng thì chưa, tháng chưa đăng ký / không có dữ liệu thì không');

  // 3) vẽ thanh: có số, màu vượt, nút chỉ chủ tài khoản thấy
  { const { F, bar } = moiTruong({ du: DU({ dung_mut: 205 }), chu: false });
    await F.ddTcTai();
    assert.match(bar.innerHTML, /Tăng ca tháng 12\/2026/); assert.match(bar.innerHTML, /Sản xuất mút 205\/200 giờ · vượt/); assert.match(bar.innerHTML, /dd-tc-vuot/); assert.match(bar.innerHTML, /Kho 30\/40 giờ/);
    assert.ok(!bar.innerHTML.includes('data-dd-tc-dk'), 'người không phải chủ tài khoản không thấy nút đăng ký'); assert.equal(bar.style.display, 'flex'); }
  { const { F, bar } = moiTruong({ du: DU({ dang_ky: false, gio_mut: null, gio_kho: null, dung_mut: 12, dung_kho: 3 }), chu: true });
    await F.ddTcTai();
    assert.match(bar.innerHTML, /Chưa đăng ký giờ/); assert.match(bar.innerHTML, /Sản xuất mút 12 giờ/); assert.ok(!bar.innerHTML.includes('vượt')); assert.match(bar.innerHTML, /Đăng ký giờ tháng/); }
  { const { F, bar } = moiTruong({ du: DU(), chu: true }); await F.ddTcTai(); F.mo = true; F.ddTcVe();
    assert.match(bar.innerHTML, /id="ddTcMut"[^>]*value="200"/); assert.match(bar.innerHTML, /id="ddTcKho"[^>]*value="40"/); assert.match(bar.innerHTML, /Sửa giờ tháng/); }
  console.log('PASS thanh hiển thị: số đã dùng/đăng ký, đỏ khi vượt, chưa đăng ký ghi rõ, nút + ô nhập chỉ chủ tài khoản');

  // 4) tải: đúng tháng, lỗi / không quyền thì ẩn thanh
  { const { F, goi, bar } = moiTruong({ du: DU(), ngay: '2026-12-31' }); await F.ddTcTai();
    assert.deepEqual(J(goi.rpc[0]), ['khsx_tang_ca_dang_ky_doc_v1', { p_thang: '2026-12-01' }]); }
  { const { F, bar } = moiTruong({ loiDoc: true }); await F.ddTcTai(); assert.equal(bar.style.display, 'none'); assert.equal(F.du, null); }
  { const { F, goi } = moiTruong({ du: DU(), duoc: false }); assert.equal(await F.ddTcTai(), null); assert.equal(goi.rpc.length, 0, 'không có quyền điểm danh thì không gọi'); }
  console.log('PASS tải: gọi đúng tháng, lỗi đọc thì ẩn thanh, không quyền thì không gọi');

  // 5) lưu hạn mức: kiểm số, gọi đúng hàm, tải lại
  { const { F, goi } = moiTruong({ du: DU(), chu: true, mut: '150', kho: '30' }); await F.ddTcLuu();
    assert.deepEqual(J(goi.rpc[0]), ['khsx_tang_ca_dang_ky_ghi_v1', { p_thang: '2026-12-01', p_gio_mut: 150, p_gio_kho: 30 }]); assert.equal(goi.rpc[1][0], 'khsx_tang_ca_dang_ky_doc_v1', 'lưu xong tải lại số mới');
    assert.match(goi.status.at(-1)[0], /Đã đăng ký tăng ca tháng: mút 150 giờ, kho 30 giờ/); }
  for (const [m, k] of [['', '30'], ['-1', '30'], ['1.5', '30'], ['abc', '30'], ['10000', '30']]) {
    const { F, goi } = moiTruong({ du: DU(), chu: true, mut: m, kho: k }); await F.ddTcLuu();
    assert.equal(goi.rpc.length, 0, `số không hợp lệ (${m}) thì không gọi Supabase`); assert.match(goi.status.at(-1)[0], /Nhập số giờ nguyên/); }
  { const { F, goi } = moiTruong({ du: DU(), chu: false, mut: '1', kho: '1' }); await F.ddTcLuu(); assert.equal(goi.rpc.length, 0, 'không phải chủ tài khoản thì không lưu'); }
  { const { F, goi } = moiTruong({ du: DU(), chu: true, mut: '5', kho: '5', loiGhi: true }); await F.ddTcLuu(); assert.match(goi.status.at(-1)[0], /Chưa lưu được hạn mức: bi tu choi/); }
  console.log('PASS lưu hạn mức: kiểm số nguyên 0-9999, gọi đúng hàm, tải lại, lỗi báo rõ, người khác không lưu');

  // 6) nối dây: có khung, tải mỗi lần tải điểm danh, cảnh báo sau khi lưu tăng ca
  assert.ok(html.includes('id="ddTcBar"'));
  assert.match(ham('taiDiemDanh'), /veDiemDanh\(\); ddTcTai\(\);/);
  assert.match(ham('ghiTangCa'), /ddTcTai\(\)[\s\S]*ddTcCanhBao\(d\)[\s\S]*⚠/);
  assert.ok(Number(/const APP_VERSION = (\d+);/.exec(html)[1]) >= 291, 'phiên bản từ v291 trở lên');
  console.log('PASS nối dây: khung hiển thị, tải cùng điểm danh, cảnh báo ngay khi tick tăng ca làm vượt');
  console.log('OK check-tang-ca-dang-ky');
})().catch(e => { console.error(e); process.exit(1); });
