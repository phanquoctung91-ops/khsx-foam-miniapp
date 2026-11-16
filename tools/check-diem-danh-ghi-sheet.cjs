// Chạy ghiThang / ghiBoBa của Code.gs với Google Sheet GIẢ: bắt lỗi tham số getRange, kích thước setValues, tab ghi nhầm, và kiểm số ô thật được ghi (đợt 3, 16/11/2026).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const dir = path.resolve(__dirname, '..', 'apps-script/diem-danh-trang-tinh');
const gs = fs.readFileSync(path.join(dir, 'Code.gs'), 'utf8'), erpSrc = fs.readFileSync(path.join(dir, 'gio_cong_len_erp.gs'), 'utf8');

function taoMoiTruong(to, duLieu) {
  const tabs = {}, log = [];
  const ok = (n, ten) => assert.ok(Number.isInteger(n) && n >= 1, `${ten} phải là số nguyên >= 1, nhận ${n}`);
  function Sheet(ten) {
    this.ten = ten; this.o = {}; this.maxR = 1000; this.maxC = 60; this.ghiPhu = [];
    this.getName = () => ten;
    this.getFilter = () => null; this.getMaxRows = () => this.maxR; this.getMaxColumns = () => this.maxC;
    this.clear = () => { this.o = {}; return this; }; this.clearFormats = () => this; this.setFrozenRows = () => this; this.setFrozenColumns = () => this;
    this.setColumnWidth = (c, w) => { ok(c, 'cột'); assert.ok(w > 0, 'độ rộng'); return this; };
    this.setColumnWidths = (c, n, w) => { ok(c, 'cột'); ok(n, 'số cột'); assert.ok(w > 0, 'độ rộng'); return this; };
    this.getRange = (r, c, nr, nc) => {
      ok(r, 'dòng'); ok(c, 'cột'); nr = nr === undefined ? 1 : nr; nc = nc === undefined ? 1 : nc; ok(nr, 'số dòng'); ok(nc, 'số cột');
      const sh = this, rg = new Proxy({}, { get(_, k) {
        if (k === 'setValue') return v => { sh.o[r + ',' + c] = v; return rg; };
        if (k === 'setValues') return m => { assert.equal(m.length, nr, `${ten}: setValues ${m.length} dòng khác vùng ${nr}`); m.forEach((x, i) => { assert.equal(x.length, nc, `${ten}: dòng ${i + 1} có ${x.length} ô khác vùng ${nc}`); x.forEach((v, j) => { sh.o[(r + i) + ',' + (c + j)] = v; }); }); return rg; };
        if (k === 'setBackgrounds') return m => { assert.equal(m.length, nr); m.forEach(x => assert.equal(x.length, nc, `${ten}: màu nền ${x.length} ô khác vùng ${nc}`)); return rg; };
        if (k === 'breakApart') return () => rg;
        if (k === 'createFilter') return () => { sh.coLoc = true; return rg; };
        return () => rg;      // setFontWeight, setBackground, setBorder, setNumberFormat, setWrap, ... đều chuỗi được
      } });
      return rg;
    };
  }
  const ss = { getSheetByName: t => tabs[t] || null, insertSheet: t => (tabs[t] = new Sheet(t)), getSheets: () => Object.values(tabs), deleteSheet: s => { delete tabs[s.ten]; log.push('xoa ' + s.ten); }, getUrl: () => 'https://docs.google.com/spreadsheets/d/x' };
  const props = { KHOA: 'k'.repeat(20), TO: to };
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, BorderStyle: { SOLID: 'SOLID' } },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] }) },
    Utilities: { formatDate: (d, tz, f) => (f === 'yyyy-MM-dd' ? '2026-11-16' : '16/11/2026 18:00') },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify(duLieu) }) },
  };
  vm.createContext(ctx); vm.runInContext(gs + ';this.F={ghiThang,ghiThangNay,nhanCapNhat};', ctx);
  return { ctx, ss, tabs, log };
}

const ng = (id, ten, to) => ({ id, ten, chuc_vu: 'Công nhân', to_lam: to, con_dung: true, an_tu_ngay: null });
const duLieu = { nguoi: [ng('a', 'An', 'Tổ dán 1'), ng('b', 'Bình', 'Tổ dán 1'), ng('c', 'Cường', 'Tổ dán 2'), ng('m1', 'Mây', 'May áo niệm')],
  diem_danh: [], ghi_chu: [{ nguoi_id: 'c', ngay: '2026-11-10', ghi_chu: 'đi sớm' }], phat_sua: [] };
const dd = (id, x) => duLieu.diem_danh.push(Object.assign({ nguoi_id: id, ngay: '2026-11-10', sang: true, chieu: true, tang_ca: 0, ho_tro_sang: false, ho_tro_chieu: false, ho_tro_sang_den: null, ho_tro_chieu_den: null }, x));
dd('a', { ho_tro_sang: true, ho_tro_chieu: true, ho_tro_sang_den: 'Tổ dán 2', ho_tro_chieu_den: 'Tổ dán 2', tang_ca: 2 }); dd('b', {}); dd('c', {}); dd('m1', { ho_tro_sang: true, ho_tro_chieu: true, ho_tro_sang_den: 'Tổ dán 1', ho_tro_chieu_den: 'Tổ dán 1' });

for (const to of ['mut', 'may']) {
  const { ctx, ss, tabs, log } = taoMoiTruong(to, duLieu);
  // tháng này đã có 3 tab bản cũ + một tháng trước phải giữ
  ['Chấm công T11-2026', 'Tổng hợp tổ T11-2026', 'Ghi chú T11-2026', 'Tổng hợp tổ T10-2026', 'Ghi chú T10-2026'].forEach(t => ss.insertSheet(t));
  const r = ctx.F.ghiThang(2026, 11);
  assert.deepEqual(Object.keys(tabs).sort(), ['Chấm công T11-2026', 'Ghi chú T10-2026', 'Tổng hợp T11-2026', 'Tổng hợp tổ T10-2026'], 'chỉ xóa hai tab cũ của tháng 11, tháng 10 giữ nguyên');
  assert.deepEqual(log.sort(), ['xoa Ghi chú T11-2026', 'xoa Tổng hợp tổ T11-2026']);
  const th = tabs['Tổng hợp T11-2026'], cc = tabs['Chấm công T11-2026'];
  assert.match(String(th.o['1,1']), to === 'may' ? /^Tổ May · tháng 11\/2026/ : /^Tổ Mút · tháng 11\/2026/);
  assert.match(String(cc.o['1,1']), to === 'may' ? /^Tổ May · / : /^Tổ Mút · /);
  // đọc lại tab Tổng hợp từ ô đã ghi, đưa cho script ERP
  let maxR = 0, maxC = 0; Object.keys(th.o).forEach(k => { const [a, b] = k.split(',').map(Number); maxR = Math.max(maxR, a); maxC = Math.max(maxC, b); });
  const grid = []; for (let i = 1; i <= maxR; i++) { const row = []; for (let j = 1; j <= maxC; j++) row.push(th.o[i + ',' + j] === undefined ? '' : th.o[i + ',' + j]); grid.push(row); }
  const ec = {}; vm.createContext(ec); vm.runInContext(erpSrc + ';this.E={gioTuBang};', ec);
  const gio = JSON.parse(JSON.stringify(ec.E.gioTuBang(grid, '2026-11', to)));
  // Mút: An cả ngày sang Dán 2 (8 + 2), Bình 8, Cường 8, Mây sang Dán 1 (8) => Dán = 10 + 8 + 8 + 8 = 34. May: Mây cả ngày đi nơi khác => 0 giờ ở tổ, không còn ngày nào có giờ
  assert.deepEqual(gio, to === 'mut' ? { '2026-11-10': 34 } : {}, 'script ERP đọc ra số từ chính các ô đã ghi (' + to + ')');
  assert.ok(r.nguoi > 0); assert.ok(r.ghiChu >= 0);
  const ngay = cc.o['2,1']; assert.equal(ngay, 'Tên');
  console.log(`PASS ghi Sheet giả (${to}): tham số getRange/setValues hợp lệ, tab Tổng hợp gộp, hai tab cũ của tháng được dọn, script ERP đọc đúng từ các ô đã ghi`);
}
