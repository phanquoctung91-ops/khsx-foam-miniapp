/**
 * Điểm danh -> Trang tính theo dõi (anh Tùng yêu cầu 11/11/2026, bản gọn 12/11/2026, thêm xuất tay từ app 12/11/2026).
 * Mỗi Google Sheet là MỘT tổ: Script Property TO = mut (Tổ Mút gồm Kho, Quản lý) hoặc may (11 người Tổ May). Chưa đặt thì coi là mut.
 * Cài vào Sheet: Tiện ích mở rộng > Apps Script, dán file này, menu "Điểm danh" > "Chọn tổ của Sheet này" (nếu là May), "Nhập khóa", "Cài đặt lần đầu".
 * Dữ liệu đọc từ Supabase bằng hàm khsx_diem_danh_sheet_v1, khóa bí mật nằm trong Script Properties (KHOA), không nằm trong mã.
 * Lịch 18:00 mỗi ngày ghi lại 2 tab của tháng (anh Tùng chốt gộp tab 16/11/2026): "Chấm công Tmm-yyyy" và "Tổng hợp Tmm-yyyy" (Tổng hợp theo tổ + GIỜ CÔNG THEO NGÀY + Hỗ trợ ra ngoài + Số người mỗi ngày + Ghi chú).
 * Nút "Xuất lên Sheet" trong app gọi doPost (triển khai Ứng dụng web) -> ghi lại CHÍNH 2 tab của tháng này ngay, không chờ 18:00 (12/11/2026, bỏ chọn khoảng ngày).
 * Script đẩy giờ công lên ERP (gio_cong_len_erp.gs) đọc khối "GIỜ CÔNG THEO NGÀY" của tab Tổng hợp: giữ đúng tên tab, chữ ở ô A1, chữ GIỜ CÔNG THEO NGÀY, dòng tiêu đề "Tổ" + số ngày 1..31, và hai dòng TỔNG GIỜ DÁN / TỔNG GIỜ TỔ MAY.
 * Hỗ trợ: giờ của buổi đi hỗ trợ tính cho NƠI NHẬN (ho_tro_*_den); chưa chọn nơi thì chưa tính cho tổ nào (dòng "Hỗ trợ chưa chọn nơi"). Nơi ngoài Sheet này vào dòng "Hỗ trợ ra ngoài".
 * Tab Chấm công: mỗi người HAI dòng liền nhau. Dòng trên = điểm danh (X, S, C, HT, off...). Dòng dưới (chữ nhỏ, nền xám) = số giờ tăng ca của đúng ngày đó.
 */
var SB_URL = 'https://tydevlvcyvqwghinboif.supabase.co';
var SB_KEY = 'sb_publishable_Vy74jABl_0L-VGIKWAP1zw_YN1OZ4C2'; // khóa công khai của mini-app (không phải bí mật)
var TZ = 'Asia/Ho_Chi_Minh';
var GIO_SANG = 4.25, GIO_CHIEU = 3.75;
var DS_MUT = ['Tổ dán 1', 'Tổ dán 2', 'Tổ dán 3', 'Tổ dán 4', 'Tổ dán 5', 'Tổ may (Mút)', 'Tổ đóng gói', 'Kho', 'Quản lý'];   // dải của bảng tổng hợp Mút
var DS_TO = ['Tổ dán 1', 'Tổ dán 2', 'Tổ dán 3', 'Tổ dán 4', 'Tổ dán 5', 'Tổ may (Mút)', 'Tổ đóng gói', 'Kho', 'Quản lý', 'Hỗ trợ', 'Tổ May'];   // thứ tự dải ở tab Chấm công
var VIEC_MAY = ['May mẫu & cắt hàng', 'May áo niệm', 'May áo gối'];
var NGOAI = 'Khác';
var MAU = { to: '#d9ead3', ho_tro: '#fff2cc', chu_nhat: '#eeeeee', cn_lam: '#ffd966', dau: '#1f3864', dai_to: '#d9e2f3', tc: '#f3f3f3' };
var THU = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
// Nơi đi hỗ trợ: tên lưu trong khsx_diem_danh.ho_tro_*_den -> nhãn ngắn hiện trong ô điểm danh
var DICH_NHAN = { 'Tổ dán 1': 'Dán 1', 'Tổ dán 2': 'Dán 2', 'Tổ dán 3': 'Dán 3', 'Tổ dán 4': 'Dán 4', 'Tổ dán 5': 'Dán 5', 'Tổ may': 'May (Mút)', 'Tổ đóng gói': 'Đóng gói',
  'May mẫu & cắt hàng': 'May mẫu', 'May áo niệm': 'May niệm', 'May áo gối': 'May gối', 'Tổ SX Cao su': 'Cao su', 'Đóng gói Cao su': 'ĐG Cao su', 'Tổ Gối': 'Tổ Gối', 'Kho bán hàng': 'Kho BH' };
var CHUA_CHON = 'Hỗ trợ chưa chọn nơi', RA_NGOAI = 'Hỗ trợ ra ngoài', MOC_GIO = 'GIỜ CÔNG THEO NGÀY', TONG_DAN = 'TỔNG GIỜ DÁN', TONG_MAY = 'TỔNG GIỜ TỔ MAY';
var CHU_GIAI = 'X = cả ngày ở tổ · S / C = chỉ sáng / chỉ chiều · HT→nơi = đi hỗ trợ cả ngày, giờ tính cho nơi đó (Dán 2 = Tổ dán 2, May (Mút) = Tổ may của Mút, Đóng gói, May mẫu / May niệm / May gối = Tổ May xưởng, Cao su / ĐG Cao su / Tổ Gối / Kho BH = tổ ngoài Sheet) · S+HT→nơi = sáng ở tổ, chiều hỗ trợ · HT→nơi+C = sáng hỗ trợ, chiều ở tổ · HT không kèm nơi = chưa chọn nơi (giờ chưa tính cho tổ nào) · dòng nhỏ bên dưới = giờ tăng ca · off = nghỉ (ngày thường vắng) · ô xám trống = Chủ nhật · ô vàng đậm = đi làm Chủ nhật';

// ====================== phần tính (thuần, kiểm bằng node) ======================
// Tổ của người: tách khỏi việc làm. Việc May áo niệm / May áo gối / May mẫu & cắt hàng đều thuộc Tổ May.
function toCuaNguoi(p) {
  var cv = p.chuc_vu, t = p.to_lam || '';
  if (cv === 'Trưởng Nhóm' || cv === 'Tổ trưởng sản xuất' || cv === 'Thủ kho') return 'Quản lý';
  if (cv === 'Tổ trưởng may') return 'Tổ May';
  if (cv !== 'Công nhân') return cv || '';
  if (t === 'Phụ kho') return 'Kho';
  if (VIEC_MAY.indexOf(t) >= 0) return 'Tổ May';
  if (t === 'Tổ may') return 'Tổ may (Mút)';
  return t;
}
function viecCuaNguoi(p) { return p.chuc_vu === 'Công nhân' && VIEC_MAY.indexOf(p.to_lam) >= 0 ? p.to_lam : (p.chuc_vu === 'Tổ trưởng may' ? 'Tổ trưởng may' : ''); }
function laToMay(p) { return toCuaNguoi(p) === 'Tổ May'; }
// Mỗi Sheet một tổ: to = 'may' giữ 11 người Tổ May, còn lại (mọi giá trị khác) giữ phần còn lại = Tổ Mút. Bỏ luôn điểm danh / ghi chú / phát sữa của người bị loại.
function locTo(du, to) {
  var may = to === 'may', giu = {};
  var nguoi = (du.nguoi || []).filter(function (p) { var ok = laToMay(p) === may; if (ok) giu[p.id] = true; return ok; });
  function loc(a) { return (a || []).filter(function (r) { return giu[r.nguoi_id]; }); }
  return { nguoi: nguoi, diem_danh: loc(du.diem_danh), ghi_chu: loc(du.ghi_chu), phat_sua: loc(du.phat_sua) };
}
function nhomGio(p, to) {
  if (to === 'may') return viecCuaNguoi(p) || NGOAI;
  var t = toCuaNguoi(p); return DS_MUT.indexOf(t) >= 0 ? t : NGOAI;
}
function dsNhom(to) { return (to === 'may' ? VIEC_MAY.concat(['Tổ trưởng may']) : DS_MUT).concat([NGOAI]); }
function thuTuTo(t) { var i = DS_TO.indexOf(t); return i < 0 ? 99 : i; }

function soNgayThang(y, m) { return new Date(y, m, 0).getDate(); }
function iso(y, m, d) { return y + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d; }
// Khoảng ngày: ngay[] = {iso, d, m, thu}. Cùng một tháng thì nhãn cột là số ngày, khác tháng thì d/m.
function taoKhoang(tuIso, denIso) {
  var a = tuIso.split('-'), b = denIso.split('-'), c = new Date(+a[0], +a[1] - 1, +a[2]), z = new Date(+b[0], +b[1] - 1, +b[2]), ngay = [];
  while (c <= z && ngay.length < 400) { ngay.push({ iso: iso(c.getFullYear(), c.getMonth() + 1, c.getDate()), d: c.getDate(), m: c.getMonth() + 1, thu: c.getDay() }); c.setDate(c.getDate() + 1); }
  return { ngay: ngay, nhieuThang: ngay.length > 0 && ngay[0].iso.slice(0, 7) !== ngay[ngay.length - 1].iso.slice(0, 7) };
}
function khoangThang(y, m) { return taoKhoang(iso(y, m, 1), iso(y, m, soNgayThang(y, m))); }
function nhanNgay(kh, x) { return kh.nhieuThang ? x.d + '/' + x.m : x.d; }

// Ký hiệu một ngày. sang/chieu = có mặt buổi đó; ho_tro_* = buổi đó đi hỗ trợ (không làm ở tổ gốc).
function nhanDich(d) { return d ? (DICH_NHAN[d] || d) : ''; }
// Phần "→nơi" sau chữ HT. Chưa chọn nơi thì không thêm gì. Cả ngày đi hai nơi khác nhau: →nơi sáng/nơi chiều.
function hauTo(r, hs, hc) {
  var ds = nhanDich(r.ho_tro_sang_den), dc = nhanDich(r.ho_tro_chieu_den);
  if (hs && hc) { if (!ds && !dc) return ''; return '→' + (ds === dc ? ds : (ds || '?') + '/' + (dc || '?')); }
  var d = hs ? ds : dc; return d ? '→' + d : '';
}
function kyHieu(r) {
  if (!r || (!r.sang && !r.chieu)) return '';
  var hs = !!r.ho_tro_sang, hc = !!r.ho_tro_chieu;
  if (r.sang && r.chieu) {
    if (!hs && !hc) return 'X';
    if (hs && hc) return 'HT' + hauTo(r, true, true);
    return hs ? 'HT' + hauTo(r, true, false) + '+C' : 'S+HT' + hauTo(r, false, true);
  }
  if (r.sang) return hs ? 'HT-S' + hauTo(r, true, false) : 'S';
  return hc ? 'HT-C' + hauTo(r, false, true) : 'C';
}
function coHoTro(r) { return !!(r && ((r.sang && r.ho_tro_sang) || (r.chieu && r.ho_tro_chieu))); }
function soBuoiHoTro(r) { return r ? ((r.sang && r.ho_tro_sang ? 1 : 0) + (r.chieu && r.ho_tro_chieu ? 1 : 0)) : 0; }
function hoTroTronNgay(r) { return !!(r && (r.sang || r.chieu) && (!r.sang || r.ho_tro_sang) && (!r.chieu || r.ho_tro_chieu)); }
function gioNguoiNgay(r) {
  // trả {to, hoTro}: giờ làm ở tổ gốc và giờ đi hỗ trợ (tăng ca của người hỗ trợ trọn ngày tính vào hỗ trợ)
  var gTo = 0, gHt = 0, tc = Number(r.tang_ca) || 0;
  if (r.sang) { if (r.ho_tro_sang) gHt += GIO_SANG; else gTo += GIO_SANG; }
  if (r.chieu) { if (r.ho_tro_chieu) gHt += GIO_CHIEU; else gTo += GIO_CHIEU; }
  if (hoTroTronNgay(r)) gHt += tc; else gTo += tc;
  return { to: gTo, hoTro: gHt };
}
function congNguoiNgay(r) { return ((r.sang ? 1 : 0) + (r.chieu ? 1 : 0)) / 2; }

// Tách giờ một người một ngày thành các đoạn {den, gio}: den = '' (làm ở tổ gốc), '?' (đi hỗ trợ chưa chọn nơi) hoặc tên nơi.
// Tăng ca của người hỗ trợ trọn ngày đi theo nơi buổi chiều (không có buổi chiều thì nơi buổi sáng); các trường hợp khác ở lại tổ gốc.
function giaiDoan(r) {
  var kq = [];
  if (!r || !(r.sang || r.chieu)) return kq;
  var ds = r.ho_tro_sang_den || '?', dc = r.ho_tro_chieu_den || '?';
  if (r.sang) kq.push({ den: r.ho_tro_sang ? ds : '', gio: GIO_SANG });
  if (r.chieu) kq.push({ den: r.ho_tro_chieu ? dc : '', gio: GIO_CHIEU });
  var tc = Number(r.tang_ca) || 0;
  if (tc) kq.push({ den: hoTroTronNgay(r) ? ((r.chieu && r.ho_tro_chieu) ? dc : ds) : '', gio: tc });
  return kq;
}
// Nơi nhận -> hàng của bảng giờ công trong Sheet này ('' nếu nơi đó không có hàng ở Sheet này).
function hangCuaDen(den, to) {
  if (to === 'may') return VIEC_MAY.indexOf(den) >= 0 ? den : '';
  if (/^Tổ dán [1-5]$/.test(den) || den === 'Tổ đóng gói') return den;
  return den === 'Tổ may' ? 'Tổ may (Mút)' : '';
}
// Giờ theo hàng (tổ Mút / việc May) từng ngày. tatCa = dữ liệu của CẢ HAI Sheet (người Sheet kia đi hỗ trợ sang đây vẫn được cộng).
//   goc = giờ làm ở tổ gốc · nhan = giờ nhận hỗ trợ (kể cả từ tổ khác cùng Sheet) · di = giờ người của hàng đó đi hỗ trợ nơi khác.
//   Hàng CHUA_CHON và RA_NGOAI chỉ tính người của Sheet này: không cộng cho tổ nào.
function tinhGioHang(tatCa, kh, to) {
  var pIdx = {}, hop = {}, hang = dsNhom(to), theoNgay = {}, tong = {}, ra = {}, may = (to === 'may');
  (tatCa.nguoi || []).forEach(function (p) { pIdx[p.id] = p; });
  kh.ngay.forEach(function (x) { hop[x.iso] = true; theoNgay[x.iso] = {}; });
  hang.concat([CHUA_CHON, RA_NGOAI]).forEach(function (h) { tong[h] = { goc: 0, nhan: 0, di: 0 }; kh.ngay.forEach(function (x) { theoNgay[x.iso][h] = 0; }); });
  (tatCa.diem_danh || []).forEach(function (r) {
    if (!hop[r.ngay]) return;
    var p = pIdx[r.nguoi_id]; if (!p) return;
    var own = laToMay(p) === may, goc = own ? nhomGio(p, to) : '';
    giaiDoan(r).forEach(function (sg) {
      var h, loai;
      if (sg.den === '') { if (!own) return; h = goc; loai = 'goc'; }
      else if (sg.den === '?') { if (!own) return; h = CHUA_CHON; loai = 'chua'; }
      else {
        var hd = hangCuaDen(sg.den, to);
        if (hd) { h = hd; loai = 'nhan'; }
        else if (own) { h = RA_NGOAI; loai = 'ra'; ra[sg.den] = (ra[sg.den] || 0) + sg.gio; }
        else return;
      }
      theoNgay[r.ngay][h] += sg.gio;
      if (loai === 'goc') tong[h].goc += sg.gio; else if (loai === 'nhan') tong[h].nhan += sg.gio;
      if (own && sg.den !== '') tong[goc].di += sg.gio;
    });
  });
  return { hang: hang, theoNgay: theoNgay, tong: tong, ra: ra };
}

function chiMuc(du) {
  var diem = {};
  (du.diem_danh || []).forEach(function (r) { (diem[r.nguoi_id] = diem[r.nguoi_id] || {})[r.ngay] = r; });
  return { diem: diem };
}
function sapNguoi(a, b) {
  var x = toCuaNguoi(a), y = toCuaNguoi(b), d = thuTuTo(x) - thuTuTo(y);
  if (d) return d;
  if (x !== y) return String(x).localeCompare(String(y), 'vi');
  return String(a.ten).localeCompare(String(b.ten), 'vi');
}
function lamTron(x) { return Math.round(x * 100) / 100; }

// Tab 1: mỗi người hai dòng (điểm danh + tăng ca), nhóm theo tổ, mỗi ngày một cột. hetIso = ngày cuối được ghi "off" (không ghi off ngày chưa tới).
// Trả về lưới giá trị và các thông tin để tô màu: loai[i] = 'dau' | 'dai' | 'diem' | 'tc'; nen[i] = mảng màu theo cột.
function xayChamCong(du, kh, hetIso) {
  var ix = chiMuc(du), ngay = kh.ngay, n = ngay.length, cotNgay0 = 2, tongCot = cotNgay0 + n + 3;
  if (hetIso == null) hetIso = n ? ngay[n - 1].iso : '';
  var nguoi = (du.nguoi || []).filter(function (p) {
    var co = false; for (var d = 0; d < n; d++) if ((ix.diem[p.id] || {})[ngay[d].iso]) { co = true; break; }
    return p.con_dung || co;
  }).sort(sapNguoi);
  var dau1 = ['Tên', 'Việc làm'], dau2 = ['', ''];
  ngay.forEach(function (x) { dau1.push(nhanNgay(kh, x)); dau2.push(THU[x.thu]); });
  ['Ngày công', 'Buổi hỗ trợ', 'Giờ tăng ca'].forEach(function (t) { dau1.push(t); dau2.push(''); });
  var giaTri = [dau1, dau2], loai = ['dau', 'dau'], nen = [[], []];
  for (var i = 0; i < tongCot; i++) { nen[0].push(''); nen[1].push(''); }
  var theoTo = {}, thuTu = [];
  nguoi.forEach(function (p) { var t = toCuaNguoi(p) || '(chưa có tổ)'; if (!theoTo[t]) { theoTo[t] = []; thuTu.push(t); } theoTo[t].push(p); });
  thuTu.forEach(function (to) {
    var dsT = theoTo[to], band = [to.toUpperCase() + ' · ' + dsT.length + ' người'], bn = [MAU.dai_to];
    for (var i = 1; i < tongCot; i++) { band.push(''); bn.push(MAU.dai_to); }
    giaTri.push(band); loai.push('dai'); nen.push(bn);
    dsT.forEach(function (p) {
      var dA = [p.ten, viecCuaNguoi(p)], dB = ['   tăng ca', ''], nA = ['', ''], nB = [MAU.tc, MAU.tc], cong = 0, ht = 0, tc = 0;
      var anTu = p.an_tu_ngay ? String(p.an_tu_ngay).slice(0, 10) : '';
      ngay.forEach(function (x) {
        var r = (ix.diem[p.id] || {})[x.iso], cn = x.thu === 0, co = r && (r.sang || r.chieu);
        var off = !co && !cn && x.iso <= hetIso && !(anTu && x.iso >= anTu);
        dA.push(co ? kyHieu(r) : (off ? 'off' : ''));
        dB.push(co && r.tang_ca ? Number(r.tang_ca) : '');
        nA.push(co ? (cn ? MAU.cn_lam : (coHoTro(r) ? MAU.ho_tro : MAU.to)) : (cn ? MAU.chu_nhat : ''));
        nB.push(cn && !co ? MAU.chu_nhat : MAU.tc);
        if (co) { cong += congNguoiNgay(r); ht += soBuoiHoTro(r); tc += Number(r.tang_ca) || 0; }
      });
      dA.push(cong, ht, tc); dB.push('', '', '');
      for (var k = 0; k < 3; k++) { nA.push(MAU.dai_to); nB.push(MAU.tc); }
      giaTri.push(dA, dB); loai.push('diem', 'tc'); nen.push(nA, nB);
    });
  });
  return { giaTri: giaTri, loai: loai, nen: nen, soNguoi: nguoi.length, cotNgay0: cotNgay0, soNgay: n };
}

// Tab 2: bảng tổng theo nhóm (Mút: theo tổ; May: theo việc làm) + bảng số người đi làm mỗi ngày.
function xayTongHopTo(du, kh, to, tatCa) {
  var ngay = kh.ngay, nhom = dsNhom(to), pIdx = {}, trongKhoang = {};
  (du.nguoi || []).forEach(function (p) { pIdx[p.id] = p; });
  var tong = {}, coMat = {}, theoNgay = {};   // coMat[nhom][nguoi_id]; theoNgay[iso][nhom] = số người có mặt
  nhom.forEach(function (g) { tong[g] = { cong: 0, gTo: 0, gHt: 0, tc: 0 }; coMat[g] = {}; });
  ngay.forEach(function (x) { trongKhoang[x.iso] = true; theoNgay[x.iso] = {}; nhom.forEach(function (g) { theoNgay[x.iso][g] = 0; }); });
  (du.diem_danh || []).forEach(function (r) {
    if (!(r.sang || r.chieu) || !trongKhoang[r.ngay]) return;
    var p = pIdx[r.nguoi_id]; if (!p) return;
    var g = nhomGio(p, to), gi = gioNguoiNgay(r);
    tong[g].cong += congNguoiNgay(r); tong[g].gTo += gi.to; tong[g].gHt += gi.hoTro; tong[g].tc += Number(r.tang_ca) || 0;
    coMat[g][r.nguoi_id] = true; theoNgay[r.ngay][g] += 1;
  });
  var gh = tinhGioHang(tatCa || du, kh, to);   // giờ nhận hỗ trợ theo hàng (đã gồm người của Sheet kia nếu có tatCa)
  var bang1 = [[to === 'may' ? 'Việc làm' : 'Tổ', 'Số người', 'Ngày công', 'Giờ làm ở tổ', 'Giờ đi hỗ trợ', 'Giờ tăng ca', 'Giờ nhận hỗ trợ', 'Tổng giờ tính cho tổ']], x = { ng: 0, c: 0, a: 0, b: 0, t: 0, n: 0 };
  nhom.forEach(function (g) {
    var t = tong[g], ng = Object.keys(coMat[g]).length, nh = gh.tong[g] ? gh.tong[g].nhan : 0;
    bang1.push([g, ng, lamTron(t.cong), lamTron(t.gTo), lamTron(t.gHt), lamTron(t.tc), lamTron(nh), lamTron(t.gTo + nh)]);
    x.ng += ng; x.c += t.cong; x.a += t.gTo; x.b += t.gHt; x.t += t.tc; x.n += nh;
  });
  bang1.push(['Cả xưởng', x.ng, lamTron(x.c), lamTron(x.a), lamTron(x.b), lamTron(x.t), lamTron(x.n), lamTron(x.a + x.n)]);
  var dau = ['Ngày', 'Thứ'].concat(nhom).concat(['Tổng']), bang2 = [dau], chuNhat = [];
  ngay.forEach(function (d) {
    var tg = 0, dong = [nhanNgay(kh, d), THU[d.thu]];
    nhom.forEach(function (g) { tg += theoNgay[d.iso][g]; });
    nhom.forEach(function (g) { dong.push(tg ? theoNgay[d.iso][g] : ''); });
    dong.push(tg ? tg : ''); bang2.push(dong); chuNhat.push(d.thu === 0);
  });
  return { bang1: bang1, bang2: bang2, chuNhat: chuNhat, soNhom: nhom.length, soNgay: ngay.length };
}

// Tab 3: ghi chú điểm danh
function xayGhiChu(du) {
  var pIdx = {}; (du.nguoi || []).forEach(function (p) { pIdx[p.id] = p; });
  var kq = [['Ngày', 'Tên', 'Tổ', 'Ghi chú']];
  (du.ghi_chu || []).slice().sort(function (a, b) { return a.ngay === b.ngay ? 0 : (a.ngay < b.ngay ? -1 : 1); }).forEach(function (g) {
    var p = pIdx[g.nguoi_id] || { ten: '?' }, a = g.ngay.split('-');
    kq.push([a[2] + '/' + a[1] + '/' + a[0], p.ten, p.ten === '?' ? '' : toCuaNguoi(p), g.ghi_chu]);
  });
  return { giaTri: kq };
}

// Khối GIỜ CÔNG THEO NGÀY: dòng đầu = tiêu đề ('Tổ', 1..N, 'Tổng'); mỗi hàng một tổ/việc; cuối là dòng TỔNG GIỜ DÁN (Mút) hoặc TỔNG GIỜ TỔ MAY (May).
// Script đẩy giờ công lên ERP đọc đúng dòng tổng này, nên tên dòng và vị trí ngay dưới dòng chữ MOC_GIO là hợp đồng với bên ERP.
function xayGioCong(tatCa, kh, to) {
  var g = tinhGioHang(tatCa, kh, to), ngay = kh.ngay, dau = ['Tổ'];
  ngay.forEach(function (x) { dau.push(nhanNgay(kh, x)); }); dau.push('Tổng');
  var bang = [dau], cong = {};
  function dong(ten, f) { var r = [ten], t = 0; ngay.forEach(function (x) { var v = lamTron(f(x.iso)); r.push(v || ''); t += v; }); r.push(lamTron(t)); return r; }
  g.hang.concat([CHUA_CHON, RA_NGOAI]).forEach(function (h) { bang.push(dong(h, function (i) { return g.theoNgay[i][h]; })); });
  var tongTen = to === 'may' ? TONG_MAY : TONG_DAN;
  bang.push(dong(tongTen, function (i) {
    var t = 0; g.hang.forEach(function (h) { if (to === 'may' || /^Tổ dán/.test(h)) t += g.theoNgay[i][h]; }); return t;
  }));
  return { bang: bang, ra: g.ra, tongTen: tongTen };
}
// Dựng cả tab "Tổng hợp": các khối nối nhau theo chiều dọc, dòng nào cũng có thể ngắn hơn khối rộng nhất (khi ghi thì độn ô trống).
// vt = chỉ số dòng (từ 0) của từng khối để tô màu.
function xayTabTongHop(du, tatCa, kh, to, moTa, nhan) {
  var th = xayTongHopTo(du, kh, to, tatCa), gio = xayGioCong(tatCa, kh, to), gc = xayGhiChu(du), rows = [], vt = {}, raKeys = Object.keys(gio.ra).sort();
  rows.push([tenTo(to) + ' · ' + moTa + '  |  ' + nhan]);
  vt.bang1 = rows.length; th.bang1.forEach(function (r) { rows.push(r); });
  rows.push([]);
  vt.gioMoc = rows.length; rows.push([MOC_GIO + ' — đã tính hỗ trợ: giờ của buổi đi hỗ trợ tính cho nơi nhận (chưa chọn nơi thì chưa tính cho tổ nào)']);
  vt.gio = rows.length; gio.bang.forEach(function (r) { rows.push(r); });
  rows.push([]);
  vt.raMoc = rows.length; rows.push(['HỖ TRỢ RA NGOÀI — giờ người của Sheet này đi hỗ trợ nơi không có hàng giờ công ở đây (tổ ngoài Sheet, Sheet kia)']);
  vt.ra = rows.length; rows.push(['Nơi nhận', 'Giờ']);
  if (raKeys.length) raKeys.forEach(function (k) { rows.push([nhanDich(k), lamTron(gio.ra[k])]); }); else rows.push(['(chưa có)', '']);
  rows.push([]);
  vt.bang2Moc = rows.length; rows.push(['Số người đi làm mỗi ngày (kể cả người đi hỗ trợ)']);
  vt.bang2 = rows.length; th.bang2.forEach(function (r) { rows.push(r); });
  rows.push([]);
  vt.gcMoc = rows.length; rows.push(['GHI CHÚ ĐIỂM DANH']);
  vt.gc = rows.length; gc.giaTri.forEach(function (r) { rows.push(r); });
  return { rows: rows, vt: vt, th: th, gio: gio, gc: gc };
}

// ====================== phần Apps Script ======================
function homNay() { var s = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd').split('-'); return { y: +s[0], m: +s[1], d: +s[2], iso: s.join('-') }; }
function layKhoa() {
  var k = PropertiesService.getScriptProperties().getProperty('KHOA');
  if (!k) throw new Error('Chưa có khóa. Chạy menu Điểm danh > Nhập khóa.');
  return k;
}
function layTo() { return PropertiesService.getScriptProperties().getProperty('TO') === 'may' ? 'may' : 'mut'; }
function tenTo(to) { return to === 'may' ? 'Tổ May' : 'Tổ Mút'; }
function dmy(i) { var a = i.split('-'); return a[2] + '/' + a[1] + '/' + a[0]; }
function docDuLieu(tuIso, denIso, to) {
  var res = UrlFetchApp.fetch(SB_URL + '/rest/v1/rpc/khsx_diem_danh_sheet_v1', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY },
    payload: JSON.stringify({ p_khoa: layKhoa(), p_tu: tuIso, p_den: denIso })
  });
  var ma = res.getResponseCode(), tx = res.getContentText();
  if (ma !== 200) throw new Error(ma === 400 || ma === 403 || /SHEET_KEY_INVALID/.test(tx) ? 'Khóa không đúng hoặc chưa được bật trên máy chủ.' : 'Máy chủ trả lỗi ' + ma + ': ' + tx.slice(0, 200));
  var raw = JSON.parse(tx);
  return { loc: locTo(raw, to), tatCa: raw };   // loc: người của Sheet này; tatCa: cả hai Sheet (để cộng giờ nhận hỗ trợ từ Sheet kia)
}
function tenTab(loai, y, m) { return loai + ' T' + (m < 10 ? '0' : '') + m + '-' + y; }
function trangMoi(ss, ten) {
  var sh = ss.getSheetByName(ten);
  if (sh) {
    var f = sh.getFilter(); if (f) f.remove();
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).breakApart();
    sh.clear(); sh.clearFormats(); sh.setFrozenRows(0); sh.setFrozenColumns(0);
  } else sh = ss.insertSheet(ten);
  return sh;
}
function veTieuDe(rg) { rg.setBackground(MAU.dau).setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('middle'); }

// Ghi 2 tab cho một khoảng ngày: "Chấm công" và "Tổng hợp". ten = {cc, th}; moTa = chữ khoảng ngày; nhan = "Cập nhật ..."
function ghiBoBa(ss, tuIso, denIso, ten, moTa, nhan) {
  var to = layTo(), kh = taoKhoang(tuIso, denIso), rd = docDuLieu(tuIso, denIso, to), du = rd.loc, hetIso = homNay().iso;

  // ---- Tab 1: Chấm công
  var cc = xayChamCong(du, kh, hetIso), sh1 = trangMoi(ss, ten.cc), soCot = cc.giaTri[0].length, soDong = cc.giaTri.length, c0 = cc.cotNgay0 + 1;
  sh1.getRange(1, 1).setValue(tenTo(to) + ' · ' + moTa + '  |  ' + CHU_GIAI + '  |  ' + nhan).setFontStyle('italic').setFontColor('#555555').setFontSize(9);
  sh1.getRange(2, 1, soDong, soCot).setValues(cc.giaTri);
  veTieuDe(sh1.getRange(2, 1, 2, soCot));
  for (var i = 2; i < soDong; i++) {
    var dong = 2 + i, rg = sh1.getRange(dong, 1, 1, soCot);
    rg.setBackgrounds([cc.nen[i]]);
    if (cc.loai[i] === 'dai') rg.setFontWeight('bold').setHorizontalAlignment('left');
    else if (cc.loai[i] === 'diem') {
      sh1.getRange(dong, c0, 1, cc.soNgay + 3).setHorizontalAlignment('center');
      sh1.getRange(dong, c0, 1, cc.soNgay).setWrap(true).setVerticalAlignment('middle').setFontSize(9);   // ô có "HT→nơi" xuống dòng cho đủ chữ
      sh1.getRange(dong, 1, 1, 2).setFontWeight('bold');
      sh1.getRange(dong, c0 + cc.soNgay, 1, 3).setFontWeight('bold');
    } else sh1.getRange(dong, 1, 1, soCot).setFontSize(8).setFontColor('#555555').setHorizontalAlignment('center');
  }
  sh1.getRange(2, 1, soDong, soCot).setBorder(null, null, null, null, true, true, '#cccccc', SpreadsheetApp.BorderStyle.SOLID);
  sh1.setColumnWidth(1, 190); sh1.setColumnWidth(2, 150);
  sh1.setColumnWidths(c0, cc.soNgay, kh.nhieuThang ? 68 : 58); sh1.setColumnWidths(c0 + cc.soNgay, 3, 78);
  sh1.setFrozenRows(3); sh1.setFrozenColumns(2);

  // ---- Tab 2: Tổng hợp (tổng theo tổ, giờ công theo ngày, hỗ trợ ra ngoài, số người mỗi ngày, ghi chú)
  var tb = xayTabTongHop(du, rd.tatCa, kh, to, moTa, nhan), sh2 = trangMoi(ss, ten.th), rows = tb.rows, vt = tb.vt, rong = 1;
  rows.forEach(function (r) { if (r.length > rong) rong = r.length; });
  sh2.getRange(1, 1, rows.length, rong).setValues(rows.map(function (r) { var x = r.slice(); while (x.length < rong) x.push(''); return x; }));
  sh2.getRange(1, 1).setFontWeight('bold').setFontSize(11);
  var nc1 = tb.th.bang1[0].length, nb = tb.gio.bang[0].length, nd = tb.th.bang2[0].length;
  veTieuDe(sh2.getRange(vt.bang1 + 1, 1, 1, nc1));
  sh2.getRange(vt.bang1 + 2, 2, tb.th.bang1.length - 1, nc1 - 1).setHorizontalAlignment('center').setNumberFormat('0.##');
  sh2.getRange(vt.bang1 + tb.th.bang1.length, 1, 1, nc1).setFontWeight('bold').setBackground(MAU.dai_to);
  sh2.getRange(vt.gioMoc + 1, 1).setFontWeight('bold').setFontSize(11);
  veTieuDe(sh2.getRange(vt.gio + 1, 1, 1, nb));
  sh2.getRange(vt.gio + 2, 2, tb.gio.bang.length - 1, nb - 1).setHorizontalAlignment('center').setNumberFormat('0.##');
  sh2.getRange(vt.gio + tb.gio.bang.length, 1, 1, nb).setFontWeight('bold').setBackground(MAU.dai_to);
  sh2.getRange(vt.raMoc + 1, 1).setFontWeight('bold').setFontSize(11);
  veTieuDe(sh2.getRange(vt.ra + 1, 1, 1, 2)); sh2.getRange(vt.ra + 2, 2, vt.bang2Moc - vt.ra - 2, 1).setHorizontalAlignment('center').setNumberFormat('0.##');
  sh2.getRange(vt.bang2Moc + 1, 1).setFontWeight('bold').setFontSize(11);
  veTieuDe(sh2.getRange(vt.bang2 + 1, 1, 1, nd));
  sh2.getRange(vt.bang2 + 2, 3, tb.th.bang2.length - 1, nd - 2).setHorizontalAlignment('center');
  tb.th.chuNhat.forEach(function (cn, k) { if (cn) sh2.getRange(vt.bang2 + 2 + k, 1, 1, nd).setBackground(MAU.chu_nhat); });
  sh2.getRange(vt.gcMoc + 1, 1).setFontWeight('bold').setFontSize(11);
  veTieuDe(sh2.getRange(vt.gc + 1, 1, 1, 4));
  sh2.setColumnWidth(1, 190); sh2.setColumnWidths(2, Math.max(1, rong - 1), 74);
  return { nguoi: cc.soNguoi, ghiChu: tb.gc.giaTri.length - 1 };
}
function nhanCapNhat() { return 'Cập nhật ' + Utilities.formatDate(new Date(), TZ, 'dd/MM/yyyy HH:mm'); }
function ghiThang(y, m) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var r = ghiBoBa(ss, iso(y, m, 1), iso(y, m, soNgayThang(y, m)), { cc: tenTab('Chấm công', y, m), th: tenTab('Tổng hợp', y, m) }, 'tháng ' + m + '/' + y, nhanCapNhat());
  // Bản cũ có 3 tab; gộp còn 2 nên xóa hai tab cũ của ĐÚNG tháng vừa ghi (các tháng trước giữ nguyên)
  ['Tổng hợp tổ', 'Ghi chú'].forEach(function (l) { var s = ss.getSheetByName(tenTab(l, y, m)); if (s && ss.getSheets().length > 2) ss.deleteSheet(s); });
  return r;
}
function ghiThangNay() {
  var t = homNay(), r = ghiThang(t.y, t.m);
  if (t.d <= 2) { var m = t.m - 1, y = t.y; if (m < 1) { m = 12; y--; } ghiThang(y, m); } // đầu tháng: chốt lại tháng trước
  r.thang = t.m + '/' + t.y; return r;
}

// ---- Nút "Xuất lên Sheet" trong app: triển khai Ứng dụng web (Chạy với quyền: Tôi · Ai có quyền truy cập: Bất kỳ ai).
// App POST {token} -> ghi lại 3 tab tháng này ngay (cùng việc với lịch 18:00), rồi hỏi kết quả bằng GET ?action=result&token=...&callback=... (giống xuất báo cáo đóng gói).
function doPost(e) {
  var tok = '', kq;
  try {
    var b = JSON.parse(e.postData.contents);
    tok = String(b.token || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
    var khoa = LockService.getScriptLock(); khoa.waitLock(30000);
    var r; try { r = ghiThangNay(); } finally { khoa.releaseLock(); }
    kq = { done: true, success: true, message: tenTo(layTo()) + ': đã cập nhật tháng ' + r.thang + ' (' + r.nguoi + ' người, ' + r.ghiChu + ' ghi chú).', url: SpreadsheetApp.getActiveSpreadsheet().getUrl() };
  } catch (err) { kq = { done: true, success: false, message: err.message }; }
  if (tok) CacheService.getScriptCache().put('kq_' + tok, JSON.stringify(kq), 600);
  return ContentService.createTextOutput('ok');
}
function doGet(e) {
  var cb = String((e && e.parameter && e.parameter.callback) || '').replace(/[^A-Za-z0-9_]/g, '');
  var tok = String((e && e.parameter && e.parameter.token) || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  var v = (tok && CacheService.getScriptCache().get('kq_' + tok)) || JSON.stringify({ done: false });
  return ContentService.createTextOutput(cb ? cb + '(' + v + ')' : v).setMimeType(cb ? ContentService.MimeType.JAVASCRIPT : ContentService.MimeType.JSON);
}

function ghiNgay() {
  try { var t = homNay(), r = ghiThang(t.y, t.m); SpreadsheetApp.getActive().toast('Đã ghi ' + r.nguoi + ' người, ' + r.ghiChu + ' ghi chú.', 'Điểm danh', 6); }
  catch (e) { SpreadsheetApp.getUi().alert('Chưa ghi được: ' + e.message); }
}
function ghiThangTruoc() {
  try { var t = homNay(), m = t.m - 1, y = t.y; if (m < 1) { m = 12; y--; } var r = ghiThang(y, m); SpreadsheetApp.getActive().toast('Đã ghi tháng ' + m + '/' + y + ': ' + r.nguoi + ' người.', 'Điểm danh', 6); }
  catch (e) { SpreadsheetApp.getUi().alert('Chưa ghi được: ' + e.message); }
}
function nhapKhoa() {
  var ui = SpreadsheetApp.getUi(), r = ui.prompt('Nhập khóa trang tính (do anh Tùng cấp)', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK || !r.getResponseText().trim()) return;
  PropertiesService.getScriptProperties().setProperty('KHOA', r.getResponseText().trim());
  ui.alert('Đã lưu khóa.');
}
function chonTo() {
  var ui = SpreadsheetApp.getUi(), r = ui.prompt('Sheet này là tổ nào? Gõ: mut hoặc may (hiện tại: ' + layTo() + ')', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var v = r.getResponseText().trim().toLowerCase();
  if (v !== 'mut' && v !== 'may') { ui.alert('Chỉ nhận "mut" hoặc "may".'); return; }
  PropertiesService.getScriptProperties().setProperty('TO', v);
  ui.alert('Đã đặt: ' + tenTo(v) + '. Chạy "Ghi ngay" để vẽ lại.');
}
function caiLich() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'ghiThangNay') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('ghiThangNay').timeBased().everyDays(1).atHour(18).inTimezone(TZ).create();
}
function caiDatLanDau() {
  caiLich(); ghiNgay();
}
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Điểm danh')
    .addItem('Ghi ngay (tháng này)', 'ghiNgay').addItem('Ghi tháng trước', 'ghiThangTruoc')
    .addSeparator().addItem('Cài đặt lần đầu (lịch 18:00)', 'caiDatLanDau').addItem('Nhập khóa', 'nhapKhoa').addItem('Chọn tổ của Sheet này', 'chonTo').addToUi();
}
