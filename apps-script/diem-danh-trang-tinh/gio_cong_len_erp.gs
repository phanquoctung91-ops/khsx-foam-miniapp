/**
 * Đẩy giờ công theo ngày từ sheet "Báo cáo điểm danh" lên ERP.   (BẢN 2 — 16/11/2026, đọc khối GIỜ CÔNG THEO NGÀY)
 *
 * Ghi vào MR Query "gio-cong-to" trên https://platform.nguoithuanviet.com,
 * đúng phần JSON nằm giữa hai dòng mốc "# === BANG ===" và "# === HET ===".
 * Hai truy vấn chỉ số kpi-sx-mut và kpi-sx-may đọc bảng đó để tính Năng suất giờ công.
 *
 * Bản 1 đọc tab "Chấm công" và tự quy đổi ký hiệu (HT = 0 giờ). Bản 2 KHÔNG quy đổi nữa: Code.gs của điểm danh đã tính sẵn giờ theo ngày,
 * đã tính hỗ trợ cho TỔ NHẬN (anh Tùng chốt 16/11/2026), nên script chỉ đọc con số có sẵn:
 *   tab  "Tổng hợp Tmm-yyyy"  (tháng mới nhất)
 *   ô A1 bắt đầu bằng "Tổ Mút" (sheet mút) hoặc "Tổ May " (sheet may)  -> chặn chạy nhầm sheet
 *   dòng có chữ "GIỜ CÔNG THEO NGÀY" ở cột A, dòng ngay dưới là tiêu đề: cột A = "Tổ", các cột sau = số ngày 1..31
 *   dòng "TỔNG GIỜ DÁN" (sheet mút, gồm các tổ dán + người tổ khác sang hỗ trợ) hoặc "TỔNG GIỜ TỔ MAY" (sheet may)
 * Đổi bất cứ điểm nào trong số trên ở Code.gs là script này báo lỗi (không ghi gì lên ERP).
 *
 * CÁCH ĐẶT (làm một lần cho mỗi sheet): thay toàn bộ file gio_cong_len_erp.gs cũ bằng file này, giữ nguyên dòng TO của sheet đó
 * ('mut' cho sheet điểm danh mút, 'may' cho sheet điểm danh may), khóa ERP_KEY và trình kích hoạt 18:00–19:00 đã có.
 * Làm SAU khi dán Code.gs mới của điểm danh và chạy "Ghi ngay" (để tab Tổng hợp có khối giờ công). Chạy kiemTra rồi capNhatGioCong một lần.
 *
 * Giờ một buổi: sáng 4,25 · chiều 3,75 · tăng ca đúng số giờ (cùng cách tính với cột "Giờ làm ở tổ" của tab Tổng hợp).
 */

const TO = 'mut';                 // 'mut' cho sheet mút, 'may' cho sheet may
const ERP = 'https://platform.nguoithuanviet.com';
const TRUY_VAN = 'gio-cong-to';
const MOC_DAU = '# === BANG ===';
const MOC_CUOI = '# === HET ===';

const RE_MOC_GIO = /^GIỜ CÔNG THEO NGÀY/;
const HANG_TONG = { mut: 'TỔNG GIỜ DÁN', may: 'TỔNG GIỜ TỔ MAY' };


/** Chạy tay để xem số trước khi đẩy lên ERP. */
function kiemTra() {
  const g = tinhGio();
  const ngay = Object.keys(g).sort();
  let tong = 0;
  ngay.forEach(function (d) { tong += g[d]; });
  Logger.log('Tổ ' + TO + ' · ' + ngay.length + ' ngày · tổng ' + tong + ' giờ');
  ngay.forEach(function (d) { Logger.log('   ' + d + '   ' + g[d]); });
  Logger.log('So con số tổng này với dòng "' + HANG_TONG[TO] + '" (cột Tổng) trong tab Tổng hợp.');
}


/** Hàm cho trình kích hoạt chạy mỗi ngày. */
function capNhatGioCong() {
  const gio = tinhGio();
  if (!Object.keys(gio).length) {
    Logger.log('Không đọc được ngày nào, không ghi lên ERP.');
    return;
  }
  ghiLenErp(gio);
}


/** Đọc tab Tổng hợp của tháng mới nhất, trả về { 'yyyy-MM-dd': số giờ }. */
function tinhGio() {
  const tab = timTabTongHop();
  kiemDungSheet(tab);
  return gioTuBang(tab.getDataRange().getValues(), thangCuaTab(tab.getName()), TO);
}


/**
 * Phần tính thuần (kiểm được bằng node): o = bảng giá trị của tab Tổng hợp, thang = 'yyyy-MM', to = 'mut' | 'may'.
 * Trả { 'yyyy-MM-dd': số giờ } chỉ gồm các ngày có giờ > 0.
 */
function gioTuBang(o, thang, to) {
  let hm = -1;
  for (let i = 0; i < o.length && hm < 0; i++) {
    if (RE_MOC_GIO.test(String(o[i][0] || '').trim())) hm = i;
  }
  if (hm < 0) throw new Error('Không thấy dòng "GIỜ CÔNG THEO NGÀY" ở cột A của tab Tổng hợp. Dán Code.gs mới của điểm danh vào sheet và chạy "Ghi ngay" trước.');
  const hd = hm + 1;
  if (hd >= o.length || String(o[hd][0] || '').trim() !== 'Tổ') {
    throw new Error('Dòng ngay dưới "GIỜ CÔNG THEO NGÀY" phải là dòng tiêu đề có chữ "Tổ" ở cột A.');
  }
  const cot = [];                                   // [{ c: chỉ số cột, ngay: 'yyyy-MM-dd' }]
  for (let c = 1; c < o[hd].length; c++) {
    const v = Number(o[hd][c]);
    if (v >= 1 && v <= 31 && String(o[hd][c]).trim() !== '') cot.push({ c: c, ngay: thang + '-' + ('0' + v).slice(-2) });
  }
  if (!cot.length) throw new Error('Không tìm được cột ngày (số 1..31) trên dòng tiêu đề của khối giờ công.');

  const ten = HANG_TONG[to];
  if (!ten) throw new Error('Giá trị TO không hợp lệ: "' + to + '" (chỉ nhận mut hoặc may).');
  let dong = -1;
  for (let i = hd + 1; i < o.length; i++) {
    const a = String(o[i][0] || '').trim();
    if (!a) break;                                  // hết khối giờ công
    if (a === ten) { dong = i; break; }
  }
  if (dong < 0) throw new Error('Không thấy dòng "' + ten + '" trong khối giờ công.');

  const gio = {};
  cot.forEach(function (k) {
    const v = soGio(o[dong][k.c]);
    if (v > 0) gio[k.ngay] = Math.round(v * 100) / 100;
  });
  return gio;
}


/**
 * Dừng ngay nếu dòng TO không đúng sheet đang mở.
 * Để TO = 'may' trên sheet mút sẽ ghi đè ô của Tổ May bằng số của xưởng mút.
 * Ô A1 của tab Tổng hợp ghi "Tổ Mút · tháng …" hoặc "Tổ May · tháng …".
 */
function kiemDungSheet(tab) {
  const a1 = String(tab.getRange(1, 1).getValue() || '');
  const laMut = /^Tổ Mút/i.test(a1);
  const laMay = /^Tổ May\s/i.test(a1);
  if (!laMut && !laMay) throw new Error('Ô A1 của tab "' + tab.getName() + '" không ghi rõ Tổ Mút hay Tổ May');
  const dung = (TO === 'mut' && laMut) || (TO === 'may' && laMay);
  if (!dung) {
    throw new Error('Sai sheet: file này đang để TO = "' + TO + '" nhưng sheet là "'
      + a1.split('·')[0].trim() + '". Sửa dòng TO ở đầu tệp rồi chạy lại.');
  }
}


function soGio(v) {
  const n = Number(String(v === undefined || v === null ? '' : v).trim().replace(',', '.'));
  return isNaN(n) ? 0 : n;
}


/** Tab Tổng hợp của tháng lớn nhất, vd "Tổng hợp T11-2026" (không lấy "Tổng hợp tổ …" của bản cũ). */
function timTabTongHop() {
  const ds = SpreadsheetApp.getActiveSpreadsheet().getSheets()
    .filter(function (s) { return /^Tổng hợp T\d{1,2}\s*-\s*\d{4}$/i.test(s.getName()); });
  if (!ds.length) throw new Error('Sheet này chưa có tab "Tổng hợp Tmm-yyyy". Dán Code.gs mới của điểm danh và chạy "Ghi ngay" trước.');
  ds.sort(function (x, y) { return thangCuaTab(x.getName()) < thangCuaTab(y.getName()) ? 1 : -1; });
  return ds[0];
}


/** "Tổng hợp T11-2026" → "2026-11" */
function thangCuaTab(ten) {
  const m = /T(\d{1,2})\s*-\s*(\d{4})/.exec(ten);
  if (!m) throw new Error('Tên tab "' + ten + '" không có dạng "Tổng hợp T<tháng>-<năm>"');
  return m[2] + '-' + ('0' + m[1]).slice(-2);
}


/** Đọc MR Query gio-cong-to, thay phần của tổ mình, ghi lại. Ngày của các tháng trước đã có trên ERP được giữ lại. */
function ghiLenErp(gio) {
  const key = PropertiesService.getScriptProperties().getProperty('ERP_KEY');
  if (!key) throw new Error('Chưa đặt Thuộc tính tập lệnh ERP_KEY (dạng api_key:api_secret)');
  const h = { Authorization: 'token ' + key };
  const url = ERP + '/api/resource/MR%20Query/' + TRUY_VAN;

  const r = UrlFetchApp.fetch(url, { headers: h, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) {
    throw new Error('Đọc ' + TRUY_VAN + ' lỗi ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
  }
  const code = JSON.parse(r.getContentText()).data.code;
  const i = code.indexOf(MOC_DAU), j = code.indexOf(MOC_CUOI);
  if (i < 0 || j < 0 || j < i) throw new Error('Không thấy hai dòng mốc trong code của ' + TRUY_VAN);

  const bang = JSON.parse(code.substring(i + MOC_DAU.length, j));
  const cu = (bang.gio && bang.gio[TO]) || {};
  bang.gio = bang.gio || {};
  bang.gio[TO] = Object.assign({}, cu, gio);        // ngày cũ giữ, ngày vừa tính ghi đè
  bang.cap_nhat = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm');

  const moi = code.substring(0, i + MOC_DAU.length) + '\n'
            + JSON.stringify(bang, null, 4) + '\n'
            + code.substring(j);

  const w = UrlFetchApp.fetch(url, {
    method: 'put', contentType: 'application/json', headers: h,
    payload: JSON.stringify({ code: moi }), muteHttpExceptions: true
  });
  if (w.getResponseCode() !== 200) {
    throw new Error('Ghi ' + TRUY_VAN + ' lỗi ' + w.getResponseCode() + ': ' + w.getContentText().slice(0, 300));
  }
  let tong = 0;
  Object.keys(gio).forEach(function (d) { tong += gio[d]; });
  Logger.log('Đã ghi tổ ' + TO + ': ' + Object.keys(gio).length + ' ngày, tổng ' + tong + ' giờ.');
}
