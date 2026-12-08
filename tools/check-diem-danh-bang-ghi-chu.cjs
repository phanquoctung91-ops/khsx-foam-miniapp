// v292 (03/12/2026): bảng điểm danh trên máy tính phải luôn có cột Ghi chú nhìn thấy được (≥170px), kể cả laptop / cửa sổ hẹp.
// Lỗi cũ: Tên 19% + Chức vụ 22% + các cột cố định ~716px => cột Ghi chú bị bóp về 0px khi chỗ chứa bảng dưới ~1400px (tài khoản Triều trên laptop không thấy Ghi chú).
// Chạy với bản cũ để kiểm bài test bắt được lỗi: KHSX_CSS_FROM=HEAD node tools/check-diem-danh-bang-ghi-chu.cjs  (phải FAIL trên bản chưa sửa; chỉ đúng khi file đã sửa chưa commit).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const { chromium } = require('playwright');
const exe = process.env.KHSX_BROWSER_PATH || path.join('C:', 'Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe');
const goc = process.env.KHSX_CSS_FROM === 'HEAD' ? cp.execSync('git show HEAD:index.html', { cwd: path.resolve(__dirname, '..'), maxBuffer: 1 << 28 }).toString('utf8')
  : fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8');
const html = goc.split('\r\n').join('\n');
const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
assert.ok(css.length > 10000, 'không lấy được CSS');
const kh = /<div class="table-scroll dd-bang-ngang"[^>]*><table class="dd-tab"[^>]*>[\s\S]*?<\/thead>/.exec(html);
assert.ok(kh, 'không thấy bảng điểm danh trong index.html');
const dau = kh[0];   // khung cuộn + <table> + <thead> lấy nguyên từ index.html
const hang = '<tr><td class="c-ten">Nguyễn Thanh Tường</td><td class="c-cv">Công nhân · Phụ kho</td><td class="c-viec"><select><option>Việc làm</option></select></td>' +
  ['ca', 'sang', 'chieu', 'hs', 'hc'].map(k => `<td class="c-cb${k === 'hs' || k === 'hc' ? ' c-ht' : ''}"><input type="checkbox" style="width:20px;height:20px"></td>`).join('') +
  '<td class="c-den"><select><option>Chọn nơi hỗ trợ</option></select></td><td class="c-tc"><div class="dd-tc-gio"><label><input type="checkbox">1h</label><label><input type="checkbox">2h</label><label><input type="checkbox">3h</label></div></td>' +
  '<td class="c-gc"><input type="text" placeholder="Ghi chú" style="min-width:0;width:100%"></td><td class="c-xoa"></td></tr>';
(async () => {
  const br = await chromium.launch({ headless: true, executablePath: exe });
  const ket = [];
  // chỗ chứa bảng thực tế ≈ độ rộng màn hình trừ ~340px lề (đo trên trang thật: 1536→1196, 1440→1100, 1366→1026, 1280→940, 1920→1580)
  for (const [man, cho] of [[1280, 940], [1366, 1026], [1440, 1100], [1536, 1196], [1920, 1580]]) {
    for (const coViec of [false, true]) {
      const p = await br.newPage({ viewport: { width: man, height: 800 } });
      await p.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div style="width:${cho}px">${dau}<tbody>${hang}</tbody></table></div></div></body></html>`);
      const r = await p.evaluate(coViec => {
        const t = document.querySelector('table.dd-tab'); if (coViec) t.classList.add('dd-co-viec');
        const th = t.querySelector('th.c-gc'), kh = t.closest('.table-scroll'), inp = t.querySelector('td.c-gc input');
        const w = e => Math.round(e.getBoundingClientRect().width);
        kh.scrollLeft = kh.scrollWidth;
        const rk = kh.getBoundingClientRect(), ri = inp.getBoundingClientRect();
        const cot = [...t.querySelectorAll('thead th')].filter(x => getComputedStyle(x).display !== 'none').map(x => w(x));
        return { gc: w(th), o: w(inp), thayDuocSauCuon: ri.right <= rk.right + 1 && ri.left >= rk.left - 1, coCuon: kh.scrollWidth > kh.clientWidth + 1, cot };
      }, coViec);
      ket.push({ man, coViec, ...r });
      await p.close();
    }
  }
  await br.close();
  let loi = [];
  for (const r of ket) {
    const nhan = `màn ${r.man}${r.coViec ? ' (nhóm Tổ may có Việc làm)' : ''}`;
    if (r.gc < 170) loi.push(`${nhan}: cột Ghi chú chỉ ${r.gc}px (cần ≥170)`);
    if (r.o < 120) loi.push(`${nhan}: ô nhập Ghi chú chỉ ${r.o}px`);
    if (!r.thayDuocSauCuon) loi.push(`${nhan}: ô Ghi chú không nằm trong khung nhìn kể cả khi cuộn hết sang phải`);
  }
  for (const r of ket.filter(x => !x.coViec)) console.log(`man ${r.man}: Ghi chú ${r.gc}px, ô nhập ${r.o}px, ${r.coCuon ? 'có cuộn ngang' : 'vừa khung'}`);
  assert.equal(loi.length, 0, '\n' + loi.join('\n'));
  console.log('PASS bảng điểm danh: cột Ghi chú luôn ≥170px ở 1280/1366/1440/1536/1920, kể cả nhóm Tổ may có cột Việc làm');
})().catch(e => { console.error(e.message || e); process.exit(1); });
