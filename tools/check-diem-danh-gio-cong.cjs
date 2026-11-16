// Điểm danh đợt 3 (16/11/2026): giờ công tính cho TỔ NHẬN trong Code.gs, và hợp đồng với script đẩy giờ công lên ERP (gio_cong_len_erp.gs).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const dir = path.resolve(__dirname, '..', 'apps-script/diem-danh-trang-tinh');
const gs = fs.readFileSync(path.join(dir, 'Code.gs'), 'utf8'), erpSrc = fs.readFileSync(path.join(dir, 'gio_cong_len_erp.gs'), 'utf8');
const ctx = {}; vm.createContext(ctx);
vm.runInContext(gs + ';this.F={kyHieu,giaiDoan,hangCuaDen,tinhGioHang,xayGioCong,xayTabTongHop,xayTongHopTo,khoangThang,locTo,xayChamCong};', ctx);
const F = ctx.F, J = x => JSON.parse(JSON.stringify(x)), gan = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, (m || '') + ' ' + a + ' != ' + b);
const ec = {}; vm.createContext(ec); vm.runInContext(erpSrc + ';this.E={gioTuBang,soGio,thangCuaTab};', ec);
const E = ec.E;

// 1) Ký hiệu kèm nơi hỗ trợ
const k = x => F.kyHieu(Object.assign({ sang: true, chieu: true, ho_tro_sang: false, ho_tro_chieu: false }, x));
assert.equal(k({ ho_tro_sang: true, ho_tro_chieu: true, ho_tro_sang_den: 'Tổ dán 2', ho_tro_chieu_den: 'Tổ dán 2' }), 'HT→Dán 2');
assert.equal(k({ ho_tro_chieu: true, ho_tro_chieu_den: 'May áo niệm' }), 'S+HT→May niệm');
assert.equal(k({ ho_tro_sang: true, ho_tro_sang_den: 'Tổ may' }), 'HT→May (Mút)+C');
assert.equal(k({ ho_tro_sang: true, ho_tro_chieu: true, ho_tro_sang_den: 'Tổ dán 2', ho_tro_chieu_den: 'Kho bán hàng' }), 'HT→Dán 2/Kho BH');
assert.equal(k({ ho_tro_sang: true, ho_tro_chieu: true, ho_tro_sang_den: 'Tổ dán 2' }), 'HT→Dán 2/?', 'một buổi đã chọn, một buổi chưa');
assert.equal(k({ chieu: false, ho_tro_sang: true, ho_tro_sang_den: 'Tổ SX Cao su' }), 'HT-S→Cao su');
assert.equal(k({ ho_tro_sang: true, ho_tro_chieu: true }), 'HT', 'chưa chọn nơi: như cũ');
assert.equal(k({ ho_tro_chieu: true }), 'S+HT'); assert.equal(k({}), 'X');
console.log('PASS ký hiệu kèm nơi hỗ trợ, chưa chọn nơi thì như cũ');

// 2) Dữ liệu mẫu: 2 Sheet
const ng = (id, ten, to, cv) => ({ id, ten, chuc_vu: cv || 'Công nhân', to_lam: to, con_dung: true });
const tatCa = { nguoi: [ng('a', 'An', 'Tổ dán 1'), ng('b', 'Bình', 'Tổ dán 1'), ng('c', 'Cường', 'Tổ dán 2'), ng('g', 'Giang', 'Tổ đóng gói'), ng('k', 'Kho1', 'Phụ kho'), ng('m1', 'Mây', 'May áo niệm')], diem_danh: [], ghi_chu: [{ nguoi_id: 'c', ngay: '2026-11-10', ghi_chu: 'đi sớm' }] };
const N10 = '2026-11-10';
const dd = (id, x) => tatCa.diem_danh.push(Object.assign({ nguoi_id: id, ngay: N10, sang: true, chieu: true, tang_ca: 0, ho_tro_sang: false, ho_tro_chieu: false, ho_tro_sang_den: null, ho_tro_chieu_den: null }, x));
dd('a', { ho_tro_sang: true, ho_tro_chieu: true, ho_tro_sang_den: 'Tổ dán 2', ho_tro_chieu_den: 'Tổ dán 2', tang_ca: 2 });   // cả ngày sang Dán 2, tăng ca đi theo
dd('b', { ho_tro_chieu: true, ho_tro_chieu_den: 'May áo niệm', tang_ca: 1 });                                                       // chiều sang May xưởng (Sheet kia), tăng ca ở lại Dán 1
dd('c', { ho_tro_sang: true });                                                                                                      // sáng hỗ trợ chưa chọn nơi
dd('g', {});
dd('m1', { ho_tro_sang: true, ho_tro_chieu: true, ho_tro_sang_den: 'Tổ đóng gói', ho_tro_chieu_den: 'Tổ đóng gói' });              // người May xưởng sang Đóng gói (Mút)
const kh = F.khoangThang(2026, 11);

// 3) giaiDoan + hangCuaDen
const gd = J(F.giaiDoan({ sang: true, chieu: true, ho_tro_sang: true, ho_tro_chieu: true, ho_tro_sang_den: 'Tổ dán 2', ho_tro_chieu_den: 'Tổ may', tang_ca: 2 }));
assert.deepEqual(gd, [{ den: 'Tổ dán 2', gio: 4.25 }, { den: 'Tổ may', gio: 3.75 }, { den: 'Tổ may', gio: 2 }], 'tăng ca trọn ngày hỗ trợ đi theo nơi buổi chiều');
assert.deepEqual(J(F.giaiDoan({ sang: true, chieu: false, ho_tro_sang: true, ho_tro_sang_den: 'Tổ dán 3', tang_ca: 1 })), [{ den: 'Tổ dán 3', gio: 4.25 }, { den: 'Tổ dán 3', gio: 1 }], 'chỉ có sáng và hỗ trợ: tăng ca theo nơi sáng');
assert.deepEqual(J(F.giaiDoan({ sang: true, chieu: true, ho_tro_chieu: true, ho_tro_chieu_den: 'Tổ dán 3', tang_ca: 1 })), [{ den: '', gio: 4.25 }, { den: 'Tổ dán 3', gio: 3.75 }, { den: '', gio: 1 }], 'nửa ngày hỗ trợ: tăng ca ở tổ gốc');
assert.deepEqual(J(F.giaiDoan({ sang: true, chieu: true, ho_tro_sang: true, ho_tro_chieu: true })), [{ den: '?', gio: 4.25 }, { den: '?', gio: 3.75 }], 'chưa chọn nơi');
assert.deepEqual(J(F.giaiDoan({ sang: false, chieu: false })), []); assert.deepEqual(J(F.giaiDoan(null)), []);
assert.equal(F.hangCuaDen('Tổ dán 5', 'mut'), 'Tổ dán 5'); assert.equal(F.hangCuaDen('Tổ may', 'mut'), 'Tổ may (Mút)'); assert.equal(F.hangCuaDen('Tổ đóng gói', 'mut'), 'Tổ đóng gói');
assert.equal(F.hangCuaDen('May áo niệm', 'mut'), ''); assert.equal(F.hangCuaDen('Kho bán hàng', 'mut'), ''); assert.equal(F.hangCuaDen('Tổ dán 1', 'may'), ''); assert.equal(F.hangCuaDen('May mẫu & cắt hàng', 'may'), 'May mẫu & cắt hàng');
console.log('PASS tách giờ thành đoạn (ở tổ / nơi nhận / chưa chọn) và quy nơi nhận ra hàng của từng Sheet');

// 4) Sheet Mút: giờ nhận hỗ trợ tính cho tổ nhận, kể cả người Sheet May sang
const mut = F.locTo(J(tatCa), 'mut'), tm = J(F.tinhGioHang(J(tatCa), kh, 'mut')), t = tm.tong, ng10 = tm.theoNgay[N10];
gan(t['Tổ dán 1'].goc, 4.25 + 1, 'Dán 1 ở tổ: Bình sáng + tăng ca; An đi cả ngày'); gan(t['Tổ dán 1'].di, 10 + 3.75, 'Dán 1 đi hỗ trợ: An 8 + tăng ca 2, Bình chiều');
gan(t['Tổ dán 2'].nhan, 10, 'Dán 2 nhận An cả ngày + tăng ca'); gan(t['Tổ dán 2'].goc, 3.75, 'Cường chiều ở tổ'); gan(t['Tổ dán 2'].di, 4.25, 'Cường đi sáng (chưa chọn nơi)');
gan(t['Tổ đóng gói'].goc, 8); gan(t['Tổ đóng gói'].nhan, 8, 'Mây (May xưởng) sang Đóng gói');
gan(ng10['Tổ dán 1'], 5.25); gan(ng10['Tổ dán 2'], 13.75); gan(ng10['Tổ đóng gói'], 16);
gan(ng10['Hỗ trợ chưa chọn nơi'], 4.25, 'chỉ người của Sheet này'); gan(ng10['Hỗ trợ ra ngoài'], 3.75, 'Bình chiều sang May xưởng');
gan(tm.ra['May áo niệm'], 3.75); assert.deepEqual(Object.keys(tm.ra), ['May áo niệm']);
const gc = J(F.xayGioCong(J(tatCa), kh, 'mut')), dong = Object.fromEntries(gc.bang.slice(1).map(r => [r[0], r]));
assert.equal(gc.bang[0][0], 'Tổ'); assert.equal(gc.bang[0][1], 1); assert.equal(gc.bang[0][30], 30); assert.equal(gc.bang[0][31], 'Tổng'); assert.equal(gc.tongTen, 'TỔNG GIỜ DÁN');
gan(dong['TỔNG GIỜ DÁN'][10], 5.25 + 13.75, 'tổng Dán = các tổ dán, không gồm Đóng gói'); gan(dong['TỔNG GIỜ DÁN'][31], 19);
assert.equal(dong['Tổ dán 1'][9], '', 'ngày không có giờ để trống');
assert.ok(!('TỔNG GIỜ TỔ MAY' in dong));
console.log('PASS Sheet Mút: tổ nhận được cộng giờ (kể cả người May xưởng), tổ gốc đã trừ, chưa chọn nơi và ra ngoài tách riêng');

// 5) Sheet May: người Mút sang May nhận, người May đi ra ngoài
const tmay = J(F.tinhGioHang(J(tatCa), kh, 'may')), tg = tmay.tong, n10m = tmay.theoNgay[N10];
gan(tg['May áo niệm'].nhan, 3.75, 'Bình (Mút) chiều sang May áo niệm'); gan(tg['May áo niệm'].goc, 0, 'Mây cả ngày đi hỗ trợ'); gan(tg['May áo niệm'].di, 8);
gan(n10m['Hỗ trợ ra ngoài'], 8, 'Mây sang Đóng gói (Sheet Mút)'); gan(n10m['Hỗ trợ chưa chọn nơi'], 0, 'người Mút chưa chọn nơi không thuộc Sheet May');
const gm = J(F.xayGioCong(J(tatCa), kh, 'may')), dm = Object.fromEntries(gm.bang.slice(1).map(r => [r[0], r]));
assert.equal(gm.tongTen, 'TỔNG GIỜ TỔ MAY'); gan(dm['TỔNG GIỜ TỔ MAY'][10], 3.75); assert.ok(!('TỔNG GIỜ DÁN' in dm));
console.log('PASS Sheet May: nhận người Mút sang, đi ra ngoài tách riêng');

// 6) Bảng tổng theo tổ có cột nhận hỗ trợ và tổng giờ tính cho tổ
const th = J(F.xayTongHopTo(mut, kh, 'mut', J(tatCa))), tx = Object.fromEntries(th.bang1.map(r => [r[0], r]));
assert.deepEqual(th.bang1[0].slice(6), ['Giờ nhận hỗ trợ', 'Tổng giờ tính cho tổ']);
gan(tx['Tổ dán 2'][6], 10); gan(tx['Tổ dán 2'][7], 3.75 + 10); gan(tx['Tổ dán 1'][7], 5.25); gan(tx['Tổ đóng gói'][6], 8); gan(tx['Tổ đóng gói'][7], 16);
assert.ok('Tổ dán 5' in tx, 'có hàng Tổ dán 5 vì là nơi nhận hợp lệ');
const cx = tx['Cả xưởng']; gan(cx[7], cx[3] + cx[6], 'tổng giờ tính = giờ làm ở tổ + giờ nhận');
console.log('PASS bảng tổng theo tổ: thêm cột Giờ nhận hỗ trợ và Tổng giờ tính cho tổ');

// 7) Tab Tổng hợp: bố cục + hợp đồng với script ERP
const tb = J(F.xayTabTongHop(mut, J(tatCa), kh, 'mut', 'tháng 11/2026', 'Cập nhật 16/11/2026 18:00')), rows = tb.rows, vt = tb.vt;
assert.match(rows[0][0], /^Tổ Mút · tháng 11\/2026/);
assert.match(rows[vt.gioMoc][0], /^GIỜ CÔNG THEO NGÀY/); assert.equal(vt.gio, vt.gioMoc + 1); assert.equal(rows[vt.gio][0], 'Tổ'); assert.equal(rows[vt.gio][1], 1);
assert.equal(rows[vt.bang2][0], 'Ngày'); assert.equal(rows[vt.gc][0], 'Ngày'); assert.equal(rows[vt.gc][3], 'Ghi chú'); assert.equal(rows[vt.gc + 1][3], 'đi sớm');
assert.equal(rows[vt.ra][0], 'Nơi nhận'); assert.deepEqual(rows[vt.ra + 1], ['May niệm', 3.75]);
const tbMay = J(F.xayTabTongHop(F.locTo(J(tatCa), 'may'), J(tatCa), kh, 'may', 'tháng 11/2026', 'Cập nhật')); assert.match(tbMay.rows[0][0], /^Tổ May · /, 'A1 sheet may bắt đầu bằng "Tổ May " để script ERP nhận ra');
assert.deepEqual(J(F.xayTabTongHop(mut, J(tatCa), kh, 'mut', 'x', 'y').vt) && Object.keys(tb.vt).sort(), ['bang1', 'bang2', 'bang2Moc', 'gc', 'gcMoc', 'gio', 'gioMoc', 'ra', 'raMoc']);
const gMut = E.gioTuBang(rows, '2026-11', 'mut'), gMay = E.gioTuBang(tbMay.rows, '2026-11', 'may');
assert.deepEqual(J(gMut), { '2026-11-10': 19 }); assert.deepEqual(J(gMay), { '2026-11-10': 3.75 });
console.log('PASS tab Tổng hợp: A1, dòng GIỜ CÔNG THEO NGÀY, tiêu đề Tổ + số ngày, dòng tổng; script ERP đọc ra đúng số');

// 8) Script ERP phải báo lỗi rõ (không ghi gì) khi bố cục đổi
const bo = (f) => { const r = J(rows).map(x => x.slice()); f(r); return r; };
assert.throws(() => E.gioTuBang(bo(r => { r[vt.gioMoc][0] = 'Giờ công'; }), '2026-11', 'mut'), /GIỜ CÔNG THEO NGÀY/);
assert.throws(() => E.gioTuBang(bo(r => { r[vt.gio][0] = 'Nhóm'; }), '2026-11', 'mut'), /"Tổ"/);
assert.throws(() => E.gioTuBang(bo(r => { r[vt.gio] = r[vt.gio].map((x, i) => i && i < 32 ? '01/11' : x); }), '2026-11', 'mut'), /cột ngày/);
assert.throws(() => E.gioTuBang(bo(r => { r.forEach(x => { if (x[0] === 'TỔNG GIỜ DÁN') x[0] = 'Tổng'; }); }), '2026-11', 'mut'), /TỔNG GIỜ DÁN/);
assert.throws(() => E.gioTuBang(rows, '2026-11', 'abc'), /TO không hợp lệ/);
assert.throws(() => E.gioTuBang(tbMay.rows, '2026-11', 'mut'), /TỔNG GIỜ DÁN/, 'TO sai so với sheet vẫn không ra số');
// dòng trống chặn đọc tràn sang khối khác
const cat = bo(r => { const i = r.findIndex(x => x[0] === 'TỔNG GIỜ DÁN'); r.splice(i, 0, []); });
assert.throws(() => E.gioTuBang(cat, '2026-11', 'mut'), /TỔNG GIỜ DÁN/, 'dòng tổng nằm sau dòng trống thì không còn thuộc khối');
assert.equal(E.thangCuaTab('Tổng hợp T11-2026'), '2026-11'); assert.equal(E.thangCuaTab('Tổng hợp T1-2027'), '2027-01'); assert.throws(() => E.thangCuaTab('Tổng hợp tổ'), /không có dạng/);
assert.equal(E.soGio('7,5'), 7.5); assert.equal(E.soGio(''), 0); assert.equal(E.soGio(undefined), 0); assert.equal(E.soGio('x'), 0);
console.log('PASS script ERP báo lỗi rõ khi đổi tên khối / dòng tiêu đề / cột ngày / dòng tổng / TO');

// 9) Không trùng tên toàn cục giữa Code.gs và script ERP (cùng một dự án Apps Script), tab cũ không bị đọc nhầm
const ten = t => new Set([...t.matchAll(/^(?:var|const|let|function)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]));
const a = ten(gs), b = ten(erpSrc); assert.deepEqual([...a].filter(x => b.has(x)), [], 'trùng tên khai báo giữa hai file');
assert.ok(/\^Tổng hợp T\\d\{1,2\}/.test(erpSrc), 'chỉ nhận tab "Tổng hợp Tmm-yyyy"');
assert.ok(!/Chấm công/.test(erpSrc.replace(/\/\*[\s\S]*?\*\//g, '')), 'script ERP không còn đọc tab Chấm công');
assert.ok(/ghiThang\(y, m\)[\s\S]*Tổng hợp tổ[\s\S]*deleteSheet/.test(gs), 'dọn hai tab cũ của đúng tháng');
console.log('PASS hai file cùng dự án không trùng tên; ERP chỉ đọc tab Tổng hợp mới');
