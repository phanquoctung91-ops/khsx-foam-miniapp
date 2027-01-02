# Phát hiện và đề xuất cải tiến giao diện, vận hành

- **Ngày:** 02/01/2027
- **Nền code:** bản 310, commit `dddcabd`. Số dòng dưới đây theo commit này; nếu code đã đổi thì tìm theo tên hàm hoặc id.
- **Người đọc:** Claude trên máy tính của anh Tùng. Kết quả sẽ được một phiên Claude khác kiểm lại.

> **Đính chính (bản 2, 02/01/2027):** bản đầu nói tab Tiến độ của quản lý trên điện thoại dài 12.344 px. **Phát hiện đó sai và đã rút lại.** App cố ý ẩn tab này trên điện thoại (`index.html:1046`), quản lý nhập số ngay ở KHSX bằng thẻ gọn đã có sẵn. Bài đo đã tự mở tab bị ẩn. V1 và V5 dưới đây viết lại theo màn KHSX đang chạy thật, đối chiếu với ảnh chụp app của anh Tùng.

## 1. Việc Claude trên máy tính cần làm

1. Đọc `CLAUDE.md` và file này. Tự kiểm lại từng phát hiện trong code, **không mặc định file này đúng**. Chỗ nào không đồng ý thì ghi lý do.
2. Lập plan theo thứ tự ưu tiên ở mục 3 và trả lời phần "Cần anh Tùng chốt" (mục 6). **Chưa sửa code khi anh Tùng chưa duyệt plan.**
3. Làm trên nhánh `claude/de-xuat-cai-tien-tien-do`. Mỗi vấn đề một commit, không gộp. Không tự gộp vào `main`, vì `main` là bản đang chạy thật.
4. Xong mỗi vấn đề thì điền ngay bảng mục 7. Chỉ ghi `Xong` khi đã chạy kiểm tra và có bằng chứng. Việc chưa chạy được thì ghi rõ "chưa kiểm".
5. Không thử trên dữ liệu thật. Không chạy `supabase db push` (lý do ở `HANDOFF_2026-09-20.md`, mục 3).
6. Khi anh Tùng cho phát hành: tăng `APP_VERSION` (`index.html:4835`) và `?v=` của `raw-data.js` (`index.html:2655`) cùng một số.

## 2. Cách đo

Mở `index.html` bằng Chromium, chặn mạng, 20 đơn giả chia 4 tổ, vai `quan_ly`. Điện thoại 390×844 xem tab **KHSX**, máy tính 1440×900 xem tab **Tiến độ**. Phụ lục A được áp lên **bản sao tạm**, chưa sửa code dự án.

| Chỉ số | Bản 310 | Áp Phụ lục A |
|---|---|---|
| Điện thoại, KHSX: vị trí thẻ tổ đầu tiên | 902 px | 790 px |
| Máy tính, Tiến độ: vị trí dòng đơn đầu tiên | 879 px | 589 px |

Giới hạn: chưa đo trong Telegram, với dữ liệu thật, với vai `quan_ly_2` hay nền tối.

## 3. Phát hiện và phương án

### V1. Tinh chỉnh KHSX trên điện thoại (ưu tiên 2, đã thử)
Thẻ tổ gọn, dòng đơn D/M/Đ và `⋯` **đã chạy tốt, giữ nguyên**. Chỉ sửa các lỗi nhỏ:

| Lỗi | Nguyên nhân | Cách sửa |
|---|---|---|
| Thanh dưới lệch: 3 mục chữ nằm cạnh biểu tượng, riêng Năng lực nằm dưới | chỉ `capacity` có `display:inline-flex` (`index.html:1057`), các mục khác bỏ qua `flex-direction` | đặt `inline-flex` cho 3 mục còn lại |
| Nút "Thêm đơn" che số D/M/Đ hoặc % của tổ | nút nổi rộng (`index.html:895`) | nút tròn `＋`, chừa chỗ cuối trang. Nút vẫn che một góc nhỏ khi cuộn |
| Ngôi sao đẩy lệch tên hàng, tên dài bị thụt hàng | sao nằm trong dòng chữ (`index.html:1137`) | cho sao một cột riêng |
| KPI chiếm chỗ, thẻ Tốc độ để trống nửa hàng | lưới 2 cột, 5 thẻ | nhãn và số cùng hàng, Tốc độ trải hết hàng |
| Chữ "Phân công:" đứng một mình | CSS ẩn `label[for]` (`index.html:1175`) nhưng nhãn này thiếu `for` | thêm `for="autoPlanAssignFilter"` |

- **Đạt khi:** 5 lỗi trên hết; gập tổ, nhập D/M/Đ, `⋯`, Thêm đơn vẫn chạy; màn nhân viên và khách không đổi.

### V2. Số bị máy chủ từ chối có thể không ai biết (ưu tiên 1, đã thử)
- **Nguyên nhân:** lỗi không thử lại được thì gói chuyển `failed` (`index.html:6232`) và `flushSupabaseStageOutbox` bỏ qua nó mãi (`index.html:6260`). Dấu hiệu chỉ là ⚠ nhỏ cạnh ô nhập (`index.html:10291`) và dòng trạng thái có thể bị thông báo sau ghi đè. Đổi sang ngày khác là không còn thấy.
- **Nặng hơn trên điện thoại:** quản lý nhập ở KHSX, nhưng ô D/M/Đ (`oCongDoanMini`, `index.html:8466`) không có dấu ⚠, còn dòng trạng thái `#syncStatus` nằm trong tab Tiến độ đang bị ẩn (`index.html:2091`). Theo code, số bị từ chối sẽ không có báo hiệu nào trên màn này.
- **Hậu quả:** người nhập tưởng đã lưu, KPI thiếu số.
- **Phương án:** thanh cảnh báo chung, liệt kê ngày, mã, công đoạn, số chưa lưu. Chỉ hiển thị, không tự gửi lại.
- **Cần làm thêm:** gọi `capNhatBaoLuuLoi()` một lần sau khi dữ liệu đơn đã tải lúc mở app; Phụ lục A mới chỉ gọi khi hàng đợi thay đổi. Cũng cần cách đóng cảnh báo khi số cũ không còn cần; nhập lại cùng ô và cùng tổ thì gói cũ được thay.
- **Đạt khi:** giả lập một gói `failed`, tải lại app, đổi ngày, cảnh báo vẫn còn; nhập lại thành công thì mất.

### V3. Chữ "Hoàn thành" mang nhiều nghĩa (ưu tiên 1, đã thử một phần)
- **Bằng chứng:** cùng Tổ 1, cùng ngày, KHSX báo 0% vì tính Đóng gói (`index.html:8688`), Năng lực báo 81% vì tính Dán. Cả hai công thức đều chạy đúng, chỉ nhãn gây hiểu sai.
- **Phương án:** ghi rõ công đoạn: "Xong Dán", "Xong May", "Xong Đóng gói". **Không đổi công thức.**
- **Phụ lục A đã đổi:** `index.html:8702`, `10660` và % trên thẻ tổ KHSX điện thoại ("Đóng gói 36%"). **Cần rà tiếp:** `3215`, `3534`, `3539`, `10663`, bảng Năng lực, file Excel.
- **Đạt khi:** mọi số hoàn thành đều nói rõ công đoạn; số liệu trước và sau bằng nhau.

### V4. Máy tính: bảng đơn nằm quá thấp (ưu tiên 2, đã thử)
- **Nguyên nhân:** tiêu đề, nút, 7 thẻ KPI và 5 thẻ tổ đều nằm trên bảng.
- **Phương án:** KPI thành dải mỏng, bảng lên trước thẻ tổ, chỉ dùng CSS từ 1024 px.
- **Còn tồn tại:** bảng rộng tối thiểu 1.270 px (`index.html:291`) nên ở màn 1440 px cột Trạng thái vẫn bị khuất bên phải. Nên xét gộp Mã + Dòng + Kích thước thành một cột. Chưa thử.
- **Đạt khi:** ở 1440×900 thấy ít nhất 4 dòng đơn mà không cần cuộn.

### V5. Cỡ chữ và vùng bấm (ưu tiên 3, đã thử một phần)
- **Bằng chứng:** ô D/M/Đ và nút `⋯` cao 38 px (`index.html:875`, `879`). Toàn file có 31 cỡ chữ.
- **Phương án:** nâng vùng bấm lên 44 px (có trong Phụ lục A). Về sau gom còn khoảng 6 cỡ chữ: 12, 13, 14, 16, 20, 24 px, đặt thành biến trong `:root` (`index.html:25`); phần này chưa thử.

### V6. Màu đỏ dùng cho cả thao tác thường và cảnh báo (ưu tiên 3, CHƯA thử)
- **Bằng chứng:** `moDonRotBtn`, `xoaCaNgayBtn`, `unlockEditBtn` cùng nền đỏ (`index.html:2010-2030`); màu đặt rải rác bằng `style="background:..."`.
- **Phương án:** đỏ đặc chỉ cho xóa và ghi đè. Ba loại nút dùng class, bỏ dần màu viết trực tiếp:

```css
.nut-phu{background:var(--card)!important;color:var(--text)!important;border:1px solid var(--border)!important;}
.nut-canh-bao{background:var(--warning-l)!important;color:var(--warning)!important;border:1px solid var(--warning)!important;}
.nut-nguy-hiem{background:var(--danger)!important;color:#fff!important;}
```

  Gợi ý: Làm mới, Chốt → `nut-phu`; Đơn rớt, Sửa đổi số liệu → `nut-canh-bao`; Xóa, Nạp lại dữ liệu → `nut-nguy-hiem`. Cần kiểm cả nền tối.

### V7. Vẽ lại cả tab sau mỗi gói gửi (ưu tiên 3, CHƯA thử, chưa đo độ chậm)
- **Vị trí:** `renderProgress()` nằm trong vòng lặp `flushSupabaseStageOutbox` (`index.html:6265`). Sau khi mất mạng, 30 gói chờ sẽ gây 30 lần vẽ lại.
- **Phương án:** đo trước; nếu chậm thật thì gom lại. `debounce` đã có trong `KhsxDataCore`:

```js
const veLaiTienDoGon = window.KhsxDataCore.debounce(()=>renderProgress(),150);
// trong vòng lặp: thay renderProgress() bằng veLaiTienDoGon()
```

- **Rủi ro:** dấu ⏳/⚠ cạnh ô cập nhật trễ 150 ms. Phải chạy lại `tools/check-stage-sync-feedback.cjs`.

### V8. Chưa xác nhận tổng hoàn thành khớp tổng công từng người (ưu tiên 1, chỉ đọc)
- **Bối cảnh:** lỗi mất tên người làm đã có chốt chặn ở `20260920100000` và `20260925120000`. File này chưa kiểm trên dữ liệu thật.
- **Phương án:** chạy câu chỉ đọc dưới đây cho 7 ngày gần nhất, sau khi anh Tùng đồng ý:

```sql
with td as (
  select work_date, stage, sum(quantity) sl from public.khsx_stage_progress
  where stage in ('may','dong_goi') and work_date between current_date-7 and current_date group by 1,2
), cong as (
  select work_date, stage, sum(quantity) sl from public.khsx_stage_credits
  where stage in ('may','dong_goi') and work_date between current_date-7 and current_date group by 1,2
)
select work_date, stage, coalesce(td.sl,0) tien_do, coalesce(cong.sl,0) cong_nguoi,
       coalesce(td.sl,0)-coalesce(cong.sl,0) lech
from td full join cong using (work_date, stage) order by 1,2;
```

- Câu này chưa chạy thử. Cần đối chiếu schema thật và cách xử lý đơn đã hủy, bảo hành trước khi kết luận.
- **Đạt khi:** lệch bằng 0, hoặc giải thích được từng dòng lệch. Nếu lệch thì báo anh Tùng, **không tự sửa dữ liệu**.

## 4. Thứ tự đề xuất

1. V8 và đo số liệu hiện tại (mục 5).
2. V2, rồi V3.
3. V1 kèm vùng bấm của V5.
4. V4, sau đó V6 và V7.

Mỗi bản chỉ thay đổi một màn.

## 5. KPI cần đo trước và sau

| KPI | Trước | Sau |
|---|---|---|
| Thời gian nhập một đơn (giây, đo 10 đơn) | chưa đo | |
| Tỷ lệ đơn nhập trong ca | chưa đo | |
| Số đơn sai chuỗi Dán → May → Đóng gói mỗi ngày | chưa đo | |
| Số gói `failed` mỗi tuần | chưa đo | |
| Lệch giữa tổng hoàn thành và tổng công từng người | chưa đo | |

## 6. Cần anh Tùng chốt

1. Thêm khung đỏ báo số chưa lưu được (V2)?
2. Đổi nhãn "Hoàn thành" thành "Xong Đóng gói", và ghi "Đóng gói 36%" trên thẻ tổ (V3)?
3. Nút "＋ Thêm đơn" thu thành nút tròn `＋` (V1)?
4. Trên máy tính, đưa bảng đơn lên trước thẻ tổ (V4)?

## 7. Bảng theo dõi

Claude trên máy tính điền các cột đến "Bằng chứng". **Cột "Kiểm lại" để trống**, dành cho phiên kiểm tra. Trạng thái dùng một trong: `Chưa làm`, `Đang làm`, `Xong`, `Không làm`.

| Mã | Anh Tùng duyệt (ngày) | Trạng thái | Commit | Bằng chứng (lệnh, kết quả, ảnh) | Khác với đề xuất, lý do | Kiểm lại |
|---|---|---|---|---|---|---|
| V1 | | Chưa làm | | | | |
| V2 | | Chưa làm | | | | |
| V3 | | Chưa làm | | | | |
| V4 | | Chưa làm | | | | |
| V5 | | Chưa làm | | | | |
| V6 | | Chưa làm | | | | |
| V7 | | Chưa làm | | | | |
| V8 | | Chưa làm | | | | |

Trước khi ghi `Xong`:
- [ ] Đã chạy bài kiểm tra liên quan trong `tools/`, ghi lệnh và kết quả.
- [ ] Đã xem điện thoại và máy tính, vai quản lý, quản lý 2 và nhân viên.
- [ ] Đã xem nền sáng và nền tối.
- [ ] Số liệu KPI trước và sau bằng nhau.
- [ ] Commit chỉ chứa đúng một vấn đề.

**Ghi chú, vấn đề phát sinh:**

- (điền tại đây)

## Phụ lục A. Code đã thử cho V1 đến V5

Gộp chung để dễ đọc; khi làm thì tách theo từng vấn đề.

**Kết quả thử:** trên KHSX điện thoại, ô D/M/Đ vẫn nhận nhập và tổ vẫn gập/mở được. Chạy 86 bài kiểm tra không cần `@electric-sql/pglite` và không có chữ `live` trong tên: bản gốc và bản thử cùng đạt 85, cùng hỏng `check-ghi-chu-popup.cjs`. Các bài còn lại chưa chạy.

```diff
diff --git a/index.html b/index.html
index 4c0d704..556d02e 100644
--- a/index.html
+++ b/index.html
@@ -1178,6 +1178,32 @@
   /* Bảng KHSX dạng thẻ dọc lặp lại đúng nội dung thẻ tổ — trên điện thoại ẩn hẳn cho đỡ cuộn */
   body.mobile-view #autoPlanTable,
   body.mobile-view #autoPlanTableWrap{display:none;}
+  /* V2: báo số chưa lưu được */
+  #baoLuuLoi{margin-bottom:12px;padding:10px 14px;border:1px solid var(--danger);border-radius:10px;background:var(--danger-l);color:var(--danger);font-size:13px;line-height:1.5;}
+  #baoLuuLoi[hidden]{display:none;}
+  /* V1: tinh chỉnh KHSX trên điện thoại */
+  body.mobile-view #mainTabs .tab-btn:is([data-tab="monthly"],[data-tab="autoplan"],[data-tab="nhatky"]){display:inline-flex;}
+  body.mobile-view #autoPlanKpis .kpi{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;min-width:0;}
+  body.mobile-view #autoPlanKpis .kpi .label{margin:0;min-width:0;}
+  body.mobile-view #autoPlanKpis .speed-kpi-card{grid-column:1/-1;flex-wrap:wrap;}
+  body.mobile-view #autoPlanKpis .speed-kpi-card .kpi-chi-tiet{margin-top:0;}
+  body.mobile-view .dong-moi .dd-m{position:relative;padding-left:26px;}
+  body.mobile-view .dong-moi .sao-uu-tien{position:absolute;left:-8px;top:0;width:32px;margin:0;padding:0;}
+  body.mobile-view .dong-moi .ct-o{min-height:44px;}
+  body.mobile-view .dot-don{width:40px;height:44px;}
+  body.mobile-view .fab-chu{display:none;}
+  body.mobile-view[data-tab-hien="autoplan"] .fab-them-don{width:54px;height:54px;padding:0;justify-content:center;font-size:24px;}
+  body.mobile-view[data-tab-hien="autoplan"]{padding-bottom:calc(150px + max(env(safe-area-inset-bottom, 0px), var(--tg-safe-area-inset-bottom, 0px)));}
+  /* V4: máy tính, bảng đơn lên trước thẻ tổ */
+  @media(min-width:1024px){
+    body:is(.role-quan-ly,.role-quan-ly-2) #panel-progress > .card{display:flex;flex-direction:column;}
+    body:is(.role-quan-ly,.role-quan-ly-2) #panel-progress > .card > .wf-link{align-self:flex-start;}
+    body:is(.role-quan-ly,.role-quan-ly-2) #progressTeamRings{order:2;margin:16px 0 0!important;}
+    body:is(.role-quan-ly,.role-quan-ly-2) #progressTableWrap{order:1;}
+    body:is(.role-quan-ly,.role-quan-ly-2) #progressKpis{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px!important;}
+    body:is(.role-quan-ly,.role-quan-ly-2) #progressKpis .kpi{display:flex;align-items:baseline;gap:8px;padding:6px 12px;}
+    body:is(.role-quan-ly,.role-quan-ly-2) #progressKpis .kpi .label{margin:0;}
+  }
 
   /* ---- Header: logo + tên công ty bên trái, tiêu đề + người dùng bên phải ---- */
   .brand{display:flex;align-items:center;gap:16px;}
@@ -1930,6 +1956,7 @@ body.mobile-view .nkx-tim{width:100%;}
 
 <div id="emptyState" style="display:none;background:var(--card);border:1px solid var(--border);border-radius:14px;padding:32px;text-align:center;color:var(--text2);font-size:14px;box-shadow:var(--shadow);"></div>
 
+<div id="baoLuuLoi" role="alert" hidden></div>
 <div id="mainContent">
 <div id="thanhTienDoQuy" class="tdq" style="display:none;"></div>
 <div id="neoKpiChung"></div>
@@ -1953,7 +1980,7 @@ body.mobile-view .nkx-tim{width:100%;}
 <button id="tabsMoreToggle" type="button" class="tabs-more-toggle only-manager2" aria-label="Thêm mục" aria-expanded="false">☰ Thêm</button>
 <div id="moreSheetBg" class="more-sheet-bg"><div id="moreSheet" class="more-sheet" role="menu"></div></div>
 <div id="donSheetBg" class="don-sheet-bg"><div id="donSheet" class="don-sheet"></div></div>
-<button id="fabThemDon" type="button" class="fab-them-don only-manager2">＋ Thêm đơn</button>
+<button id="fabThemDon" type="button" class="fab-them-don only-manager2" aria-label="Thêm đơn">＋<span class="fab-chu">&nbsp;Thêm đơn</span></button>
 <div id="viecCuaToi" class="card viec-cua-toi" style="display:none;margin-bottom:14px;border-left:4px solid var(--accent);"></div>
 
 <div class="panel active" id="panel-monthly">
@@ -2029,7 +2056,7 @@ body.mobile-view .nkx-tim{width:100%;}
       <label>Ngày:</label>
       <select id="autoPlanDaySelect" class="date-select-limited"></select>
       <span class="search-with-clear"><input type="text" id="autoPlanSearchBox" placeholder="Tìm theo dòng, mã, kích thước, ghi chú..."><button type="button" class="search-clear-btn" data-clear-search="autoPlanSearchBox" aria-label="Xóa nội dung tìm kiếm" title="Xóa tìm kiếm">×</button></span>
-      <label>Phân công:</label>
+      <label for="autoPlanAssignFilter">Phân công:</label>
       <select id="autoPlanAssignFilter">
         <option value="all">Tất cả</option>
         <option value="unassigned">Chưa có tổ phụ trách</option>
@@ -2106,7 +2133,7 @@ body.mobile-view .nkx-tim{width:100%;}
       <div id="employeeCapacityAlert" class="employee-capacity-alert"></div>
       <div id="employeeOrderList" class="employee-order-list"></div>
     </section>
-    <div class="table-scroll">
+    <div class="table-scroll" id="progressTableWrap">
       <table id="progressTable">
         <thead>
           <tr><th class="col-date">Ngày</th><th class="col-code">Mã</th><th class="col-product">Dòng</th><th class="col-size">Kích thước</th><th class="col-number">Kế hoạch</th><th class="col-team">Tổ phụ trách</th><th class="col-support">Tổ hỗ trợ</th><th class="col-number" data-stage-col="dan">Đã dán</th><th class="col-number" data-stage-col="may">Đã may</th><th class="col-number" data-stage-col="dong_goi">Đã đóng gói</th><th class="col-action only-editor">Sửa</th><th class="col-status">Trạng thái / ghi chú</th></tr>
@@ -6197,6 +6224,18 @@ function applySupabaseProgressEvent(payload){
 }
 function persistSupabaseStageOutbox(){
   try{ localStorage.setItem(SUPABASE_STAGE_OUTBOX_KEY,JSON.stringify(supabaseStageOutbox)); }catch(e){}
+  capNhatBaoLuuLoi();
+}
+function capNhatBaoLuuLoi(){
+  const el=document.getElementById('baoLuuLoi'); if(!el) return;
+  const loi=Object.values(supabaseStageOutbox).filter(x=>x?.status==='failed');
+  el.hidden=!loi.length;
+  if(!loi.length){ el.textContent=''; return; }
+  const ten={dan:'Dán',may:'May',dong_goi:'Đóng gói'};
+  el.innerHTML=`<b>⚠ ${loi.length} số chưa lưu được lên máy chủ</b>`+loi.slice(0,5).map(x=>{
+    const o=getOrderById(x.order_id);
+    return `<div>${thoatHtml(x.work_date)} · ${thoatHtml(o?(o.ma||o.dong||''):x.order_id)} · ${ten[x.stage]||''}: ${Number(x.value)||0} (${thoatHtml(x.error_code||'')})</div>`;
+  }).join('')+(loi.length>5?`<div>… và ${loi.length-5} số khác</div>`:'');
 }
 function queueStagePatchForSupabase(o,ngay,congDoan,value,team,workerId=null,sendNow=true){
   if(!o || !CONG_DOAN.includes(congDoan)) return;
@@ -8588,7 +8627,7 @@ function renderTeamRings(containerId, orders, hienDanhSach, anDongDaXong, ngayDa
       return `
     <div class="team-ring-card to-moi${gapSan?' to-gap':''}" data-to="${team}">
       <button type="button" class="to-tom-tat">
-        <span class="tt-h"><b>${team}</b><em>${soDon} đơn · ${hoanThanh.toLocaleString()}/${keHoach.toLocaleString()}</em><span class="tt-pill ${lop}">${pct}%</span><span class="tt-chev"></span></span>
+        <span class="tt-h"><b>${team}</b><em>${soDon} đơn · ${hoanThanh.toLocaleString()}/${keHoach.toLocaleString()}</em><span class="tt-pill ${lop}">${({dan:'Dán',may:'May',dong_goi:'Đóng gói'})[congDoan]||''} ${pct}%</span><span class="tt-chev"></span></span>
         <span class="tt-bar"><i style="width:${pct}%;background:${color};"></i></span>
       </button>
       <div class="to-than">
@@ -8699,7 +8738,7 @@ function renderAutoPlanThat(){
   speedDetailStore.autoPlan = tocDoLoc;
   document.getElementById('autoPlanKpis').innerHTML = `
     <div class="kpi k-accent"><div class="label">Kế hoạch sản xuất</div><div class="value">${kesHoachSanXuat.toLocaleString()}</div></div>
-    <div class="kpi k-success"><div class="label">Hoàn thành</div><div class="value">${hoanThanh.toLocaleString()}</div></div>
+    <div class="kpi k-success"><div class="label">Xong Đóng gói</div><div class="value">${hoanThanh.toLocaleString()}</div></div>
     <div class="kpi k-warning"><div class="label">Đang sản xuất</div><div class="value">${dangSXCount}</div></div>
     <div class="kpi" style="border-top-color:var(--danger);"><div class="label">Đơn rớt chưa sản xuất</div><div class="value" style="color:var(--danger);">${rotCount}</div></div>
     <div class="kpi speed-kpi-card" role="button" tabindex="0" data-speed-kind="autoPlan" aria-label="Xem cách tính Tốc độ theo bộ lọc" style="border-top-color:${mauTocDo(tocDoLoc.trangThai)};"><div class="label">Tốc độ theo bộ lọc</div><div class="value" style="color:${mauTocDo(tocDoLoc.trangThai)};">${tocDoLoc.thucTe.toLocaleString('vi-VN',{maximumFractionDigits:1})}<span style="font-size:12px;color:var(--text2);"> tấm/ngày</span></div><div class="kpi-phu">${tocDoLoc.totalWorkdays} ngày làm việc trong khoảng đã chọn · không dự báo quý</div><div class="kpi-phu" style="color:${mauTocDo(tocDoLoc.trangThai)};font-weight:700;line-height:1.35;">${tocDoLoc.danhGia}</div><button type="button" class="kpi-chi-tiet">Chi tiết</button><span class="speed-kpi-hint">Bấm để xem cách tính</span></div>
@@ -10657,7 +10696,7 @@ function renderProgressThat(){
   }else{
     document.getElementById('progressKpis').innerHTML = `
       <div class="kpi k-accent"><div class="label">Kế hoạch</div><div class="value">${totalPlan.toLocaleString()}</div></div>
-      <div class="kpi k-success"><div class="label">Hoàn thành</div><div class="value">${totalDone.toLocaleString()}</div></div>
+      <div class="kpi k-success"><div class="label">Xong Đóng gói</div><div class="value">${totalDone.toLocaleString()}</div></div>
       <div class="kpi k-warning"><div class="label">Đang sản xuất</div><div class="value">${inProgressCount}</div></div>
       <div class="kpi" style="border-top-color:var(--accent);"><div class="label">Đã chia tổ (dở dang)</div><div class="value" style="color:var(--accent);">${partialCount}</div></div>
        <div class="kpi ${rate==null?'':rate>=95?'k-success':'k-warning'}"><div class="label">Tỷ lệ hoàn thành</div><div class="value" style="color:${rate==null?'var(--text2)':rate>=95?'var(--success)':rate>=80?'var(--warning)':'var(--danger)'}">${rate==null?'—':rate+'%'}</div></div>
```
