// v289 (25/11/2026): Bảng đặt áo / Bảng đặt phôi trên điện thoại phải thấy đủ cột Số lượng, hoặc cuộn ngang được. Chạy Chrome thật, khung 390px, dùng đúng CSS của index.html.
// Chạy với bản cũ để kiểm bài test bắt được lỗi: KHSX_CSS_FROM=HEAD node tools/check-bang-dat-ao-dien-thoai.cjs  (phải FAIL trên bản chưa sửa).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const { chromium } = require('playwright');
const exe = process.env.KHSX_BROWSER_PATH || path.join('C:', 'Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe');
const goc = process.env.KHSX_CSS_FROM === 'HEAD' ? cp.execSync('git show HEAD~0:index.html', { cwd: path.resolve(__dirname, '..'), maxBuffer: 1 << 28 }).toString('utf8') : fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8');
const css = [...goc.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
assert.ok(css.length > 10000, 'không lấy được CSS');

// Cùng cấu trúc với veBangDatAo / veBangDatPhoi: hộp cố định, thẻ trắng lề 22/24, .table-scroll, bảng min-width:0, ô nowrap theo CSS chung
const o = (v, i, th) => `<${th ? 'th' : 'td'} style="${i >= 2 ? 'text-align:right;' : ''}${i === 0 ? 'white-space:nowrap;font-weight:600;' : ''}">${v}</${th ? 'th' : 'td'}>`;
function bangAo(cot, dong) {
  const soCot = cot.length;
  return `<div id="aoModal" style="display:block;position:fixed;inset:0;z-index:9300;background:rgba(16,11,13,.45);padding:20px;overflow:auto;">
  <div style="background:var(--card);border-radius:14px;max-width:820px;margin:40px auto;padding:22px 24px;"><div id="aoBang"><div class="table-scroll" style="max-height:none;"><table style="min-width:0;">
  <thead><tr>${cot.map((v, i) => o(v, i, true)).join('')}</tr></thead><tbody>
  <tr><td colspan="${soCot}" style="font-weight:800;font-size:14px;color:#fff;background:var(--primary);">Tổ 1</td></tr>
  ${dong.map(d => `<tr>${d.map((v, i) => o(v, i, false)).join('')}</tr>`).join('')}</tbody></table></div></div></div></div>`;
}
const MOT_NGAY = bangAo(['Mã áo', 'Áo', 'Số lượng'], [['ANGMAX10-6', 'Áo Gold Max 160x10', '15 cái'], ['ANLAGO15-2022', 'Áo Latex Gold Premium 200x220x15', '3 cái'], ['ANSORA10-6', 'Áo Sora 160x10', '15 cái'], ['ANKH17-8', 'Áo King Home 180x17', '2 cái']]);   // tên dài như trên máy điện thoại (font rộng hơn Chrome máy tính)
const NHIEU_NGAY = bangAo(['Mã áo', 'Áo', '24/11', '25/11', '26/11', '27/11', '28/11', '29/11', 'Tổng'], [['ANLAGO15-2022', 'Áo Latex Gold 200x220x15', '5', '3', '', '9', '', '2', '19'], ['ANSORA10-6', 'Áo Sora 160x10', '15', '', '4', '', '8', '', '27']]);
const PHOI = `<div id="phoiModal" style="display:block;position:fixed;inset:0;z-index:9300;background:rgba(16,11,13,.45);padding:20px;overflow:auto;"><div style="background:var(--card);max-width:820px;margin:40px auto;padding:22px 24px;">
  <div id="phoiBang"><div class="table-scroll" style="max-height:none;"><table style="min-width:0;"><thead><tr><th>Tên hàng</th><th style="text-align:right;">25/11</th><th style="text-align:right;">26/11</th><th style="text-align:right;">Tổng</th></tr></thead>
  <tbody><tr><td style="font-weight:600;">Phôi nệm Latex Gold 200x220x15 loại dày</td><td style="text-align:right;">12</td><td style="text-align:right;">8</td><td style="text-align:right;font-weight:600;">20</td></tr></tbody></table></div></div></div></div>`;

(async () => {
  const br = await chromium.launch({ headless: true, executablePath: exe });
  const trang = async (noiDung, rong = 390) => {
    const p = await br.newPage({ viewport: { width: rong, height: 800 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1', hasTouch: true, isMobile: true });
    await p.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body class="mobile-view">${noiDung}</body></html>`);
    return p;
  };
  // đo: ô cuối của mỗi dòng có nằm trọn trong khung nhìn của .table-scroll không (sau khi cuộn hết cỡ sang phải)
  const doBang = p => p.evaluate(() => {
    const kh = document.querySelector('.table-scroll'), cs = getComputedStyle(kh), r0 = kh.getBoundingClientRect();
    const hang = n => [...document.querySelectorAll('tbody tr')].filter(tr => tr.children.length === n).map(tr => tr.lastElementChild);
    const thCuoi = document.querySelector('thead tr').lastElementChild;
    const truocCuon = [thCuoi, ...hang(document.querySelector('thead tr').children.length)].map(e => Math.round(e.getBoundingClientRect().right - r0.right));
    kh.scrollLeft = kh.scrollWidth;
    const r1 = kh.getBoundingClientRect(), sauCuon = [thCuoi, ...hang(document.querySelector('thead tr').children.length)].map(e => Math.round(e.getBoundingClientRect().right - r1.right));
    return { overflowX: cs.overflowX, tran: kh.scrollWidth > kh.clientWidth + 1, truocCuon, sauCuon, rongKhung: Math.round(r0.width), trang: document.documentElement.scrollWidth, cuaSo: innerWidth };
  });

  // 1) một ngày, 3 cột: thấy đủ cột Số lượng ngay, không cần cuộn
  let p = await trang(MOT_NGAY); let d = await doBang(p);
  assert.ok(d.truocCuon.every(x => x <= 1), `Số lượng bị cắt ở mép phải: ${JSON.stringify(d)}`);
  assert.ok(d.trang <= d.cuaSo + 1, 'cả trang không bị tràn ngang');
  console.log(`PASS Bảng đặt áo một ngày: cột Số lượng thấy đủ trong khung ${d.rongKhung}px, overflow-x=${d.overflowX}`);
  // 2) nhiều ngày: tràn thì phải cuộn ngang được và cuộn hết thì thấy cột Tổng
  p = await trang(NHIEU_NGAY); d = await doBang(p);
  assert.equal(d.overflowX, 'auto', `phải cuộn ngang được, hiện overflow-x=${d.overflowX}`);
  assert.ok(d.tran, 'bảng nhiều ngày rộng hơn khung'); assert.ok(d.sauCuon.every(x => x <= 1), `cuộn hết cỡ vẫn không thấy cột Tổng: ${JSON.stringify(d)}`);
  console.log('PASS Bảng đặt áo nhiều ngày: cuộn ngang được, cuộn hết thấy cột Tổng');
  // 3) bảng đặt phôi
  p = await trang(PHOI); d = await doBang(p);
  assert.ok(d.sauCuon.every(x => x <= 1), `Bảng đặt phôi bị cắt cột Tổng: ${JSON.stringify(d)}`); assert.notEqual(d.overflowX, 'hidden');
  console.log('PASS Bảng đặt phôi: thấy cột Tổng');
  // 4) máy tính (1280px) không đổi: hộp vẫn lề rộng
  p = await trang(MOT_NGAY, 1280); const lề = await p.evaluate(() => getComputedStyle(document.querySelector('#aoModal>div')).paddingLeft);
  assert.equal(lề, '24px', 'máy tính giữ lề cũ'); console.log('PASS máy tính: lề hộp giữ nguyên 24px');
  await br.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
