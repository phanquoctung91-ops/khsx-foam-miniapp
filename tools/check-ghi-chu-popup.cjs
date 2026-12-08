// v293 (08/12/2026): bấm ô ghi chú đỏ trên thẻ đơn (màn công đoạn) thì mở popup cỡ lớn để dễ đọc. Chrome thật, điện thoại 390px và 360px (thẻ đơn công đoạn chỉ hiện ở khổ điện thoại).
// Cần máy chủ cục bộ: python -m http.server 8877 (giống check-guest-live-v116.cjs). Dữ liệu thật của khách; nếu hôm nay không đơn nào có ghi chú thì tự gắn một ghi chú thử lên đơn đầu tiên.
const assert = require('node:assert/strict'), path = require('node:path');
const { chromium } = require('playwright');
const exe = process.env.KHSX_BROWSER_PATH || path.join('C:', 'Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe');
const base = process.argv[2] || 'http://127.0.0.1:8877/index.html';
const GHI_CHU = 'YCSX MAT-MR-2026-00342 · đơn SAL-ORD-2026-01430 · khách lấy sáng mai, kiểm kỹ viền trước khi đóng gói <b>không phải thẻ HTML</b>';

(async () => {
  const br = await chromium.launch({ headless: true, executablePath: exe });
  for (const [ten, vp, mobile] of [['điện thoại 390px', { width: 390, height: 800 }, true], ['điện thoại nhỏ 360px', { width: 360, height: 640 }, true]]) {   // thẻ đơn công đoạn chỉ có ở khổ ≤760px; máy tính dùng bảng
    const ctx = await br.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile });
    const p = await ctx.newPage(); const loi = []; p.on('pageerror', e => loi.push(e.message));
    await p.goto(`${base}?view=guest&source=supabase`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => document.documentElement.dataset.primarySource === 'supabase-public', null, { timeout: 40000 });
    await p.waitForFunction(() => document.documentElement.dataset.primarySource === 'supabase-public', null, { timeout: 40000 });
    await p.waitForFunction(() => getComputedStyle(document.getElementById('mainContent')).display !== 'none', null, { timeout: 40000 });
    await p.waitForTimeout(800);
    await p.evaluate(() => { document.getElementById('localPreviewBanner')?.remove(); });
    // vào màn công đoạn Dán (cùng cách quản lý bấm "Vào công đoạn") rồi gắn một thẻ đơn có ghi chú đúng cấu trúc thật vào danh sách
    // (dữ liệu thật hôm nay có thể không còn đơn nào chờ nên không dựa vào nó; mẫu HTML thật được kiểm riêng ở phần cuối bằng đọc mã nguồn)
    await p.evaluate(g => {
      managerStagePreview = { stage: 'dan', unit: 'Tổ 1' }; applyRoleUI(); renderAutoPlan(); renderProgress(); document.querySelector('.tab-btn[data-tab="progress"]')?.click();
      const ds = document.getElementById('employeeOrderList');
      ds.innerHTML = '<article class="employee-order-card" data-order-id="thu"><div class="employee-order-main"><div><div class="employee-order-title">Sora · 180x15</div><div class="employee-order-note" role="button" tabindex="0" title="Bấm để xem ghi chú cỡ lớn"></div></div></div></article>';
      try { localStorage.removeItem('khsx_ghi_chu_da_xem_v1'); } catch (e) {}
      const nt = ds.querySelector('.employee-order-note'); nt.textContent = g; if (ghiChuChuaXem('thu', g)) nt.classList.add('chua-xem');   // đúng như mẫu thẻ thật
    }, GHI_CHU);
    await p.waitForTimeout(300);
    const nt = p.locator('#employeeOrderList .employee-order-note').first();
    assert.ok(await nt.count(), `${ten}: không có thẻ đơn nào có ô ghi chú để thử`);
    const chuGoc = (await nt.innerText()).replace(/\s+/g, ' ').trim();
    assert.equal(await nt.getAttribute('role'), 'button'); assert.equal(await nt.getAttribute('tabindex'), '0');
    assert.equal(await p.locator('#ghiChuPopup').count(), 0, 'chưa bấm thì chưa có popup');

    // chưa bấm xem: nhấp nháy nền đỏ
    assert.equal(await nt.evaluate(e => e.classList.contains('chua-xem')), true, `${ten}: ghi chú chưa xem phải có class chua-xem`);
    assert.equal(await nt.evaluate(e => getComputedStyle(e).animationName), 'ghiChuNhay', `${ten}: ghi chú chưa xem phải nhấp nháy`);
    const mau = await nt.evaluate(async e => { const a = getComputedStyle(e).backgroundColor; await new Promise(r => setTimeout(r, 600)); return [a, getComputedStyle(e).backgroundColor]; });
    assert.notEqual(mau[0], mau[1], `${ten}: màu nền phải đổi theo thời gian (nhấp nháy)`);

    // bấm vào ô ghi chú -> popup hiện, chữ lớn, đủ nội dung, không chạy HTML trong ghi chú
    await nt.click();
    assert.equal(await nt.evaluate(e => e.classList.contains('chua-xem')), false, `${ten}: bấm xem rồi thì hết nhấp nháy`);
    assert.ok(!(await nt.evaluate(e => getComputedStyle(e).animationName)).includes('ghiChuNhay'), `${ten}: hết nhấp nháy sau khi bấm`);   // hiệu ứng chạm chung của app (fxPop) vẫn có thể chạy
    const pop = p.locator('#ghiChuPopup'); await pop.waitFor({ timeout: 3000 });
    const nd = await p.locator('#ghiChuPopup .gcp-nd').innerText(), dau = await p.locator('#ghiChuPopup .gcp-dau').innerText();
    const co = await p.evaluate(() => { const e = document.querySelector('#ghiChuPopup .gcp-nd'), h = document.querySelector('#ghiChuPopup .gcp-hop'), r = h.getBoundingClientRect(); return { px: parseFloat(getComputedStyle(e).fontSize), trong: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, ma: !!e.querySelector('b') }; });
    assert.ok(nd.length > 0 && chuGoc.includes(nd.replace(/\s+/g, ' ').trim().slice(0, 25)), `${ten}: popup phải hiện đúng nội dung ghi chú`);
    assert.ok(dau.length > 0, `${ten}: popup có tiêu đề đơn`);
    assert.ok(co.px >= 20, `${ten}: chữ trong popup phải lớn (đang ${co.px}px)`);
    assert.ok(co.trong, `${ten}: popup nằm trọn trong màn hình`);
    assert.equal(co.ma, false, `${ten}: ghi chú không được chạy như HTML`);
    assert.equal(await p.evaluate(() => document.activeElement?.closest('#ghiChuPopup') ? true : false), true, 'tiêu điểm chuyển vào popup');

    // đóng bằng 3 cách: nút Đóng, bấm nền, phím Esc; bàn phím Enter mở lại được
    await p.locator('#ghiChuPopup [data-gcp-dong]').click(); assert.equal(await pop.count(), 0, 'nút Đóng');
    await nt.click(); await pop.waitFor(); await p.mouse.click(3, 3); await p.waitForTimeout(200); assert.equal(await pop.count(), 0, 'bấm nền');
    await nt.click(); await pop.waitFor(); await p.keyboard.press('Escape'); await p.waitForTimeout(200); assert.equal(await pop.count(), 0, 'Esc');
    await nt.focus(); await p.keyboard.press('Enter'); await pop.waitFor({ timeout: 3000 }); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    assert.equal(await p.evaluate(() => document.activeElement?.classList.contains('employee-order-note')), true, 'đóng xong trả tiêu điểm về ô ghi chú');
    // nhớ đã xem theo mã đơn + nội dung: vẽ lại thẻ không nháy lại; đổi chữ hoặc đơn khác thì nháy
    const nho = await p.evaluate(g => ({ lai: ghiChuChuaXem('thu', g), doiChu: ghiChuChuaXem('thu', g + ' (đã sửa)'), donKhac: ghiChuChuaXem('khac', g), trong: ghiChuChuaXem('thu', '  '), luu: localStorage.getItem('khsx_ghi_chu_da_xem_v1') }), GHI_CHU);
    assert.deepEqual([nho.lai, nho.doiChu, nho.donKhac, nho.trong], [false, true, true, false], `${ten}: nhớ đã xem theo đơn + nội dung`);
    assert.ok(nho.luu && nho.luu.includes('thu|'), 'sổ đã xem được lưu trên máy');
    assert.equal(loi.length, 0, `${ten}: lỗi trang: ${loi.join(' | ')}`);
    console.log(`PASS ${ten}: bấm ô ghi chú mở popup chữ ${co.px}px, đúng nội dung, đóng được bằng nút / bấm nền / Esc, Enter mở lại, không chạy HTML`);
    await ctx.close();
  }
  // máy đặt "giảm chuyển động": không nhấp nháy, nhưng vẫn nổi bật bằng nền đỏ đặc
  { const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }); const p = await ctx.newPage();
    await p.goto(`${base}?view=guest&source=supabase`, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => document.documentElement.dataset.primarySource === 'supabase-public', null, { timeout: 40000 }); await p.waitForTimeout(800);
    const r = await p.evaluate(() => { const d = document.createElement('div'); d.className = 'employee-order-note chua-xem'; d.textContent = 'x'; document.body.appendChild(d); const c = getComputedStyle(d); return [c.animationName, c.backgroundColor]; });
    assert.equal(r[0], 'none', 'giảm chuyển động: không nhấp nháy'); assert.equal(r[1], 'rgb(217, 45, 32)', 'giảm chuyển động: nền đỏ đặc');
    console.log('PASS giảm chuyển động: không nhấp nháy, nền đỏ đặc'); await ctx.close(); }
  // mẫu thẻ đơn thật trong index.html phải có ô ghi chú bấm được (role=button, tabindex=0) và tạo popup bằng textContent
  const fs = require('node:fs'), html = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8').split('\r\n').join('\n');
  assert.match(html, /<div class="employee-order-note\$\{ghiChuChuaXem\(o\.id,o\.ghi_chu\)\?' chua-xem':''\}" role="button" tabindex="0"[^>]*>\$\{thoatHtml\(String\(o\.ghi_chu\|\|''\)\)\}<\/div>/, 'thẻ đơn thật: ô ghi chú bấm được');
  assert.match(html, /o\.querySelector\('\.gcp-nd'\)\.textContent=noiDung/, 'popup đặt chữ bằng textContent');
  assert.ok(Number(/const APP_VERSION = (\d+);/.exec(html)[1]) >= 294);
  console.log('PASS mã nguồn: thẻ đơn thật có ô ghi chú bấm được, popup dùng textContent');
  await br.close();
  console.log('OK check-ghi-chu-popup');
})().catch(e => { console.error(e.message || e); process.exit(1); });
