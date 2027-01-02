# Đánh giá toàn bộ code và đề xuất cải tiến (bản 3)

- **Ngày:** 02/01/2027
- **Nền code:** bản 310, commit `dddcabd`. Số dòng theo commit này; nếu code đã đổi thì tìm theo tên hàm hoặc id.
- **Người đọc:** Claude trên máy tính của anh Tùng. Kết quả sẽ được một phiên Claude khác kiểm lại.
- **Ưu tiên của anh Tùng:** app nhanh và mượt, số liệu thống nhất một định nghĩa, logic không lệch.

**Phạm vi đã đọc:** `index.html` từ dòng 2640 đến hết (một số dòng rất dài bị cắt khi đọc), `js/`, `supabase/` (trừ 3 file dump tháng 8), `apps-script/`.

**Mức chắc chắn:**
- **[Code]**: đã đối chiếu đường chạy trong code. Chưa có nghĩa là đã xảy ra trên dữ liệu thật.
- **[Đo]**: đã chạy và đo trên bản sao với đơn giả.
- **[Chưa chắc]**: cần kiểm thêm.
- Cơ sở dữ liệu đang chạy có thể khác repo (`HANDOFF_2026-09-20.md`). Mọi phát hiện về máy chủ phải chạy câu kiểm ở mục 7 trước khi sửa.

**Đính chính còn hiệu lực:** bản 1 nói tab Tiến độ của quản lý trên điện thoại quá dài. Sai, app cố ý ẩn tab đó (`index.html:1046`).

## 1. Việc Claude trên máy tính cần làm

1. Đọc `CLAUDE.md` và file này. Tự kiểm lại từng phát hiện, **không mặc định file này đúng**. Không đồng ý thì ghi lý do.
2. Lập plan theo mục 6. **Chưa sửa code khi anh Tùng chưa duyệt plan.** Công thức theo mục 5; điểm nào mục 5 ghi còn phải hỏi thì hỏi trước khi sửa.
3. Làm trên nhánh `claude/de-xuat-cai-tien-tien-do`. Mỗi vấn đề một commit. Không tự gộp vào `main`, vì `main` là bản đang chạy thật.
4. Xong mỗi vấn đề thì điền bảng mục 9. Chỉ ghi `Xong` khi đã chạy kiểm tra và có bằng chứng.
5. Không thử trên dữ liệu thật. Không chạy `supabase db push`.
6. Khi anh Tùng cho phát hành: tăng `APP_VERSION` (`index.html:4835`) và `?v=` của `raw-data.js` (`index.html:2655`) cùng một số.

## 2. Nguy cơ mất hoặc lệch số (làm trước)

### M1. Số bị từ chối mà quản lý trên điện thoại không biết [Code]
- **Chỗ:** gói `failed` (`6232`) bị bỏ qua mãi (`6260`) và không được ghép lại khi tải (`6040`). Ô D/M/Đ ở KHSX (`oCongDoanMini`, `8466`) không có dấu báo; `#syncStatus` (`2091`) nằm trong tab bị ẩn. `markSyncedOrPending` (`11012`) không xét hai hàng đợi Supabase nên vẫn báo xanh.
- **Hậu quả:** số hiện như đã lưu rồi quay về số cũ.
- **Sửa:** khung cảnh báo chung (Phụ lục A, `capNhatBaoLuuLoi`), dấu ⚠ trên ô D/M/Đ, và `markSyncedOrPending` xét cả hai hàng đợi. Gọi thêm một lần sau khi đơn tải xong lúc mở app; cần cách đóng cảnh báo cũ.
- **Đạt khi:** giả lập gói `failed`, tải lại, đổi ngày, cảnh báo vẫn còn; nhập lại thành công thì mất.

### M2. Rớt mạng bị hiểu là "từ chối hẳn" [Code, đã chạy hàm]
- **Chỗ:** `js/khsx-data-core.js:10` nhận lỗi mạng bằng chữ. `Failed to fetch` được gửi lại; `Load failed`, `502 Bad Gateway`, `PGRST301` (hết phiên) thì không. `Load failed` là câu Safari thường dùng, **chưa thử trên iPhone thật**.
- **Sửa:** phân loại theo mã HTTP mà supabase-js trả về, không theo chữ:

```js
// sendSupabaseStageItem: const {data,error,status}=await supabaseDb.rpc(...)
// classifyWriteError(error,status)
const tamThoi = status===0 || status===401 || status===408 || status===429 || status>=500;
return {retryable: tamThoi || network || RETRYABLE.has(code), ...};
```

- **Lưu ý:** 401 cần làm mới phiên trước khi gửi lại. Gói gửi lại quá nhiều lần phải hiện cảnh báo của M1, vì hàng đợi còn gói là app ngừng tải dữ liệu mới.

### M3. Dán lỗi tạm thời làm mất May và Đóng gói [Code]
- **Chỗ:** `flushSupabaseStageOutbox` (`6270`) gặp lỗi tạm thời thì gửi tiếp gói sau, kể cả **cùng đơn**. May tới trước Dán nên bị `CHAIN_LIMIT_EXCEEDED` và thành `failed`.
- **Sửa:**

```js
const donDangCho=new Set();               // đầu hàm
if(donDangCho.has(item.order_id)) continue;
if(Number(item.next_attempt_at||0)>Date.now()){ donDangCho.add(item.order_id); continue; }
...
if(!ok){ donDangCho.add(item.order_id); continue; }   // đơn khác vẫn gửi bình thường
```

### M4. Một thao tác quản lý lỗi làm cả máy ngừng nhận dữ liệu mới [Code]
- **Chỗ:** lỗi nghiệp vụ `22023` (ví dụ `ORDER_NOT_FOUND`) không nằm trong nhóm dừng hẳn (`6438`), nên thử lại mãi. Trong lúc đó cả hai đường tải lại đều dừng (`6079`, `6112`), nhưng app vẫn báo "Đồng bộ lúc…".
- **Sửa:** coi `22023` là dừng hẳn như `42501` và hiện cảnh báo. Riêng `ORDER_NOT_FOUND` giữ thời gian chờ `conTrongHanChoDonXuatHien`.

### M5. Sửa số sau khi đổi tổ sinh hai dòng trên máy chủ [Code]
- **Chỗ:** máy chủ lưu theo (đơn, ngày, công đoạn, **tổ**). App gửi tổ **hiện tại** (`toKpiKhiNhapCongDoan`, `4194`) và khi đọc chỉ giữ dòng cuối (`5978`, `6185`, `14679`).
- **Ví dụ:** kế hoạch 20. Tổ 1 dán 10, chuyển sang Tổ 2, nhập lại 10: máy chủ giữ 20, app hiện 10. Nhập 20 thì bị từ chối.
- **Sửa:** số đã có thì sửa vào tổ đã ghi (`_<công đoạn>_to`); khi đọc thì cộng theo tổ, không ghi đè. Đã chốt ở mục 5.

### M6. Số vừa lưu có thể biến mất tạm thời [Code]
- **Chỗ:** `queueStagePatchForSupabase` không tăng `supabaseOperationalLoadSeq`, trong khi gán tổ thì có (`9440`, `9479`). Một lượt đọc bắt đầu trước lúc lưu có thể ghi đè số mới.
- **Sửa:** tăng bộ đếm khi máy chủ xác nhận đã lưu, rồi hẹn tải lại.

### M7. Cộng nhiều ngày vượt kế hoạch mà app không chặn [Code]
- **Chỗ:** `10386` chỉ so số của một ngày. Máy chủ so tổng các ngày.
- **Sửa:** chặn ngay ở app: `if(totalDanMoi>planQty)` và báo còn được nhập bao nhiêu.

### M8. Báo thành công sai [Code]
- **Nạp lại từ gói sao lưu** (`11997`): dùng `storageSet`, mà hàm này luôn trả `false` ở bản Supabase (`6581`). App vẫn ghi "Đã nạp xong". **Không dùng nút này để khôi phục.** Trước mắt khóa nút và ghi rõ lý do; khôi phục thật là việc riêng.
- **Mục tiêu quý** (`4133`, `12528`): máy chủ lỗi vẫn hiện "Đã lưu". Sửa: trả lỗi về màn hình.

## 3. Tốc độ

Đo trên Chromium điện thoại 390×844, CPU chậm 4 lần, đơn giả 22 đơn/ngày, mở tab KHSX, **một số Đóng gói mới từ máy khác**. Mỗi ô là hai lần đo. Thời gian là tổng lúc app bị đứng (long task).

| Số đơn | Bản 310 | Chỉ vẽ tab đang mở |
|---|---|---|
| 300 | 313 / 367 ms | 78 / 126 ms |
| 1.000 | 456 / 536 ms | 195 / 250 ms |
| 3.000 | 1.038 / 1.046 ms | 465 / 436 ms |

Chưa tính lượt tải lại cả sổ sau đó, chưa đo trên điện thoại thật, chưa biết số đơn thật đang tải.

### T1. Cứ 12 giây tải lại cả `index.html` để đọc số bản [Code]
- **Chỗ:** `11036` gọi `checkAppVersion`, `getRepoAppVersion` (`5148`) tải cả trang với `no-store`: 284 KB đã nén, khoảng **85 MB/giờ mỗi máy đang mở**.
- **Sửa:** đọc file nhỏ `version.json`, tối đa 5 phút một lần; quay lại app cũng theo giới hạn này.

```js
const res=await fetchCoHan(new URL('version.json?t='+Date.now(),getCanonicalDashboardUrl()).href,{cache:'no-store'});
return Number((await res.json()).version)||0;   // version.json: {"version":311}
```

- **Lưu ý:** giữ nguyên `const APP_VERSION = …` trong `index.html` vì máy đang chạy bản cũ vẫn đọc ở đó. Thêm bài kiểm tra hai số phải bằng nhau.

### T2. Vẽ lại cả tab đang ẩn, hai lần mỗi số nhập [Đo]
- **Chỗ:** `applySupabaseProgressEvent` (`6189`) vẽ KHSX, Tiến độ, Thống kê; 350 ms sau `syncOrdersToMonthlyData` (`9903`) vẽ lại. `renderProgress()` còn nằm trong vòng gửi (`6265`).
- **Sửa:** gom vào một hàm, chỉ vẽ tab đang mở, tab khác đánh dấu để vẽ khi mở:

```js
const tabCanVe=new Set(); let henVe=0;
const VE={autoplan:renderAutoPlan,progress:renderProgress,monthly:renderMonthly,capacity:renderCapacityStats};
function veLai(){ Object.keys(VE).forEach(t=>tabCanVe.add(t)); if(!henVe) henVe=requestAnimationFrame(()=>{henVe=0;veTabDangMo();}); }
function veTabDangMo(){ const t=document.querySelector('.panel.active')?.id.replace('panel-',''); if(tabCanVe.delete(t)) VE[t](); }
// gọi veTabDangMo() sau khi đổi tab
```

- **Rủi ro:** tìm phần dùng chung đang được vẽ nhờ các hàm này (nút Đơn rớt, KPI đầu trang, màn nhân viên) và gọi riêng. Cột "Chỉ vẽ tab đang mở" ở trên đo bằng cách bỏ qua tab ẩn, không phải bằng đoạn code này.

### T3. Tính lặp trong mỗi lần vẽ [Code]
- `tongKpiTuRowsTheoKeys` (`2986`) quét toàn bộ ngày mỗi lần gọi, lại bị gọi cho từng ngày (`3172`, `3496`, `3514`, `3523`). `timDonGoc` (`4200`) quét mọi phân công cho từng đơn hỗ trợ.
- **Sửa:** tính một lượt thành bảng tổng theo ngày; lập bảng ngược `spinoff_id → đơn gốc`; nhớ kết quả trong một lần vẽ. Số ra phải bằng trước.

### T4. Mở app chậm [Code]
- **Chỗ:** bản lưu trên máy chỉ hiện sau các bước đăng nhập (`14782`); dữ liệu mới phải chờ bảo hành và realtime rồi mới vẽ (`14839`–`14842`); tải dữ liệu lần đầu lỗi thì hiện màn đăng nhập dù phiên còn hạn (`14848`).
- **Sửa:** vẽ ngay khi dữ liệu về; bảo hành chạy nền; lỗi mạng thì giữ bản lưu và tự thử lại. Thư viện `xlsx` (316 KB nén, dòng `12`) chỉ tải khi nhập hoặc xuất Excel.
- **Cẩn thận:** chỉ hiện bản lưu trước khi xác nhận phiên nếu máy còn phiên hợp lệ của đúng người đó.

### T5. Tải lại toàn bộ lịch sử [Code]
- **Chỗ:** 12 bảng, không giới hạn ngày (`5891`), ghi chú trong code nói khoảng 2,5 MB mỗi lượt (`6092`). Phân trang không có thứ tự (`5859`), nên có thể sót hoặc trùng dòng khi dữ liệu đổi giữa hai trang [Chưa chắc].
- **Sửa:** trước hết thêm `.order()` theo khóa. Sau đó mới tính tới chỉ tải phần thay đổi. Việc này lớn, làm cuối.

### T6. Ô tìm trên điện thoại vẽ lại theo từng phím [Code]
- **Chỗ:** `9283` tạo bộ chờ mới mỗi phím. **Sửa:** tạo một lần ngoài hàm, như `9279`.

## 4. Logic lệch

| Mã | Phát hiện | Chỗ | Hướng sửa |
|---|---|---|---|
| L1 | Hai người cùng làm một đơn, cùng ngày và tổ: người ghi sau nhận **hết** công. A may 5, B nâng lên 10 thì B được 10, A mất 5. Code ghi là cố ý ("một dòng = một người") [Code] | `20260925120000:190-201` | Đã chốt: người sau chỉ nhận phần tăng thêm (mục 5) |
| L2 | Khóa tài khoản thì công cũ của người đó biến mất khỏi trang Lương, trong khi Năng lực vẫn tính [Code] | `20260925120000:33`, `index.html:12485` | Lương lấy cả người đã nghỉ nếu có công trong kỳ |
| L3 | Giờ công "Toàn xưởng" lại tính cả xưởng may. Bản 03/11 đã loại, bản 09/11 viết lại và làm mất dòng đó, nên năng suất toàn xưởng bị thấp [Code] | `20261103100000:244`, `20261109100000:72-98` | Khôi phục đúng dòng lọc, sau khi xem hàm đang chạy |
| L4 | Vòng tổ ghi "còn 0 / 100%" khi việc hôm nay chưa xong, vì cộng cả hàng rớt. Kế hoạch 50, xong 20 của hôm nay và 30 cũ thì hiện 50/50 [Code] | `8552-8582` | "Còn" chỉ tính đơn của ngày đang xem; hàng rớt ghi riêng |
| L5 | "Hoàn thành" của ngày cũ tự giảm khi đơn xong ở ngày sau [Code] | `2688`, `8677` | Đơn có số ở ngày nào thì vẫn thuộc ngày đó |
| L6 | Đơn có tổ hỗ trợ không bao giờ thành "Hoàn thành" dù hai phần đã xong [Code] | `4608` | Xét cả đơn gốc và đơn hỗ trợ |
| L7 | Tốc độ theo bộ lọc chia cho cả ngày tương lai và so một phần sản lượng với mục tiêu toàn xưởng [Code] | `8691-8698` | Dừng ở hôm nay; có lọc thì không so mục tiêu |
| L8 | Năng lực mở ra tính đến Chủ nhật, nút "Tuần này" tính đến hôm nay, nên cùng tuần ra hai tỷ lệ [Code] | `9199`, `9242` | Cùng tính đến hôm nay |
| L9 | "Thêm đơn phát sinh" trước 7 giờ sáng lấy ngày hôm qua [Code] | `9361` | Dùng `ngayHienTaiVietNam()` |
| L10 | Gắn lại nhãn nhóm đơn có thể xóa ghi chú sản xuất nối phía sau (ví dụ "Bo 1 đầu") [Code] | `khsx-set-order-group/index.ts:24` | Chỉ thay đúng đoạn nhãn |
| L11 | Nhật ký có thể báo "Lệch" sai khi một đơn có hai tổ [Code] | `20261013100000:37` | So theo cả tổ |
| L12 | Hủy đơn có tiến độ rồi khôi phục có thể nhân đôi số [Chưa chắc: hàm máy chủ không có trong repo] | `6028`, `9656` | Lấy hàm đang chạy về kiểm trước |
| L13 | Tách đơn rồi KHSX đổi số lượng có thể tạo thêm đơn trùng [Chưa chắc] | `7106`, `20261015090000` | Kiểm bằng dữ liệu thử |

## 5. Một định nghĩa cho mỗi số (anh Tùng đã chốt 02/01/2027)

**Hiện trạng:**

| Chữ trên màn | Đang có nghĩa là |
|---|---|
| Hoàn thành / Tổng hoàn thành | KHSX: Đóng gói, không vượt kế hoạch từng đơn. Thống kê: Đóng gói, **không** giới hạn, nhưng ghi "không vượt quá KH" (`3194`). Năng lực: Dán. |
| Kế hoạch tháng | Thống kê: đơn của tháng đến hôm nay. KHSX "Tất cả ngày": cộng cả đơn tháng trước và ngày tương lai. |
| Kế hoạch theo tổ | KHSX, Năng lực: tổ hiện tại. Thống kê: tổ ban đầu. |
| Đơn rớt | 4 cách đếm: thẻ KHSX (`8689`), nút (`2713`), Tiến độ (`10645`), Năng lực (tính tấm Dán). |
| Đang sản xuất | 3 cách đếm: thẻ KHSX gồm cả đơn chưa bắt đầu (`8690`), bộ lọc (`8683`), Tiến độ gồm cả đơn rớt (`10633`). |
| Màu tỷ lệ | Đầu trang 95/85/60. Thống kê và Tiến độ 95/80. |

**Đề xuất:**

| Tên | Định nghĩa |
|---|---|
| Sản lượng đóng gói | Mọi tấm đóng gói trong kỳ, tính theo ngày làm thật, gồm hàng rớt và phát sinh. Không gồm bảo hành và đơn đã bỏ khỏi KHSX. |
| Hoàn thành kế hoạch | Phần đã đóng gói của đơn **có kế hoạch trong kỳ**, mỗi đơn không vượt kế hoạch. Tỷ lệ luôn ≤ 100%. |
| Xong Dán / Xong May | Số của từng công đoạn, luôn ghi rõ tên công đoạn. |
| Đơn rớt | Quá ngày kế hoạch mà chưa đóng gói đủ. Nút hành động đổi tên thành "Rớt chờ giao tổ". |
| Chưa bắt đầu / Đang sản xuất | Chưa có số nào / đã có số, chưa đủ, chưa quá ngày. |
| Màu | 95 / 85 / 60 cho mọi màn. |

**Anh Tùng đã chốt ngày 02/01/2027:**
1. Tách hai số: "Sản lượng đóng gói" và "Hoàn thành kế hoạch".
2. Đơn đổi tổ: kế hoạch tính cho **tổ hiện tại**. Phần tổ cũ đã làm vẫn ghi cho tổ cũ.
3. Hai người làm chung một ô: người sau **chỉ nhận phần tăng thêm** (L1). Áp dụng từ đầu một kỳ lương, không tính lại kỳ cũ.
4. Sửa số sau khi đổi tổ: **giữ cho tổ đã làm** (M5).
5. Đơn tháng trước **không cộng** vào kế hoạch tháng này, hiện riêng dòng "Chuyển kỳ".

Các định nghĩa còn lại trong bảng trên (Đơn rớt, Đang sản xuất, màu) là đề xuất, cần anh Tùng duyệt trong plan. **Chạy K7 trước khi làm L1.** Chỉ khi K7 cho thấy trường hợp này xảy ra nhiều mới hỏi anh Tùng: giảm số ở ô có hai người làm thì trừ công của ai, và áp dụng từ kỳ lương nào.

Viết **một bộ hàm tính chung** và cho mọi màn gọi vào, có bài kiểm tra cùng một bộ đơn cho ra cùng một số. Không sửa lẻ từng màn.

## 6. Kế hoạch: một lần phát hành

Anh Tùng muốn làm một lần (02/01/2027). Nghĩa là **một plan, một lần phát hành**, nhưng vẫn mỗi vấn đề một commit để gỡ riêng được khi có lỗi.

**Trong phạm vi:** M1–M8, T1–T4, T6, L1–L11, mục 5, V1, V4, V5, V6.
**Ngoài phạm vi:** T5 (chỉ tải phần thay đổi), trừ việc thêm `.order()`; khôi phục thật từ gói sao lưu. L12, L13 chỉ kiểm, có bằng chứng lỗi mới sửa.

**Thứ tự trong nhánh:**
1. Chạy K1–K7 khi anh Tùng đồng ý. Lưu lại số KPI hiện tại của một tháng đã xong để so sánh.
2. M1–M8, T1, T2, T6. Số KPI phải **không đổi**, trừ chỗ sửa lỗi có giải thích.
3. T3, T4 và `.order()`. Số KPI không đổi.
4. L2, L3, L9, L10, L11.
5. Bộ hàm tính chung theo mục 5, rồi L1, L4–L8.
6. V1, V4, V5, V6.

**Phần máy chủ (L1, L2, L3, L11; L10 là edge function):** lấy định nghĩa hàm đang chạy về so với repo trước, vì hai bên có thể lệch. Viết từng migration riêng, kèm câu lệnh quay lại bản cũ. Chỉ áp lên bản đang chạy khi anh Tùng duyệt từng cái. Bản app cũ vẫn phải chạy được với máy chủ mới, vì có máy chưa tải lại trang.

**Điều kiện để phát hành:**
- [ ] Bảng so sánh số cũ và số mới của cùng một tháng; mọi chỗ khác nhau đều nói rõ do mã nào.
- [ ] Thử mất mạng giữa chừng, trên một iPhone và một Android thật.
- [ ] Các bài trong `tools/` không hỏng thêm so với bản 310.
- [ ] Phiên kiểm tra đã điền cột "Kiểm lại".
- [ ] L1 áp dụng từ đầu một kỳ lương, không tính lại kỳ cũ; tổ trưởng đã được báo.
- [ ] Phát hành ngoài giờ nhập liệu và có sẵn cách quay lại bản 310 (vẫn phải tăng `APP_VERSION` để máy đã cập nhật tải lại).

## 7. Câu kiểm trên dữ liệu thật (chỉ đọc)

K1–K6 chưa chạy, K7 mới chạy trên dữ liệu giả. Cần đối chiếu schema thật. Chỉ chạy `select`; nếu thấy lệch thì báo anh Tùng, **không tự sửa dữ liệu**.

```sql
-- K1 (M5): cùng đơn, ngày, công đoạn nhưng nhiều tổ
select order_id, work_date, stage, sum(quantity), array_agg(kpi_team||':'||quantity)
from khsx_stage_progress where quantity>0 group by 1,2,3 having count(*)>1 order by 2 desc;

-- K2 (L1): ô từng có hơn một người nhận công
select order_id, work_date, stage, kpi_team, array_agg(completed_by_worker_id||':'||applied_quantity order by received_at)
from khsx_stage_operations where stage in ('may','dong_goi') and completed_by_worker_id is not null
group by 1,2,3,4 having count(distinct completed_by_worker_id)>1 order by 2 desc;

-- K3 (L2): công của người đã khóa
select c.worker_id, sum(c.quantity), max(c.work_date)
from khsx_stage_credits c left join khsx_workers w on w.id=c.worker_id
where w.active is not true group by 1;

-- K4 (V8): tiến độ lệch công từng người
with c as (select order_id, work_date, stage, kpi_team, sum(quantity) q from khsx_stage_credits group by 1,2,3,4)
select p.work_date, p.stage, p.order_id, p.kpi_team, p.quantity, coalesce(c.q,0) cong
from khsx_stage_progress p join khsx_orders o on o.id=p.order_id and o.deleted_at is null
left join c using (order_id, work_date, stage, kpi_team)
where p.stage in ('may','dong_goi') and p.work_date>=current_date-30 and p.quantity<>coalesce(c.q,0) order by 1 desc;

-- K5 (L3): hàm đang chạy có dòng khsx_dd_nhom ... <> 'may' không
select pg_get_functiondef('public.khsx_gio_cong_theo_to_v1(date,date)'::regprocedure);

-- K6 (T2, T3, T5): số dòng thật
select relname, n_live_tup from pg_stat_user_tables where relname like 'khsx_%' order by 2 desc;
```

### K7 (L1): hai người làm chung một ô có thường xảy ra không

Đếm 60 ngày gần nhất. Mỗi "ô" là một đơn, một ngày, một công đoạn, một tổ. Đã chạy thử đúng trên Postgres 16 với dữ liệu giả, chưa chạy trên dữ liệu thật.

```sql
with lan as (
  select stage::text as stage, completed_by_worker_id as nguoi, applied_quantity as sl,
    lag(applied_quantity) over o as sl_truoc,
    lag(completed_by_worker_id) over o as nguoi_truoc,
    order_id||'|'||work_date||'|'||stage||'|'||kpi_team as o_nhap
  from public.khsx_stage_operations
  where stage in ('may','dong_goi') and work_date >= current_date - 60
  window o as (partition by order_id, work_date, stage, kpi_team order by received_at, operation_id)
), moi_o as (
  select stage, o_nhap,
    bool_or(nguoi <> nguoi_truoc and sl > sl_truoc) as lam_chung,
    bool_or(nguoi <> nguoi_truoc and sl = sl_truoc) as chi_doi_ten,
    bool_or(sl < sl_truoc) as co_giam,
    coalesce(sum(sl_truoc) filter (where nguoi <> nguoi_truoc and sl > sl_truoc),0) as tam_bi_chuyen
  from lan group by 1,2
)
select stage as cong_doan, count(*) as tong_o,
  count(*) filter (where lam_chung) as o_hai_nguoi_lam_chung,
  count(*) filter (where chi_doi_ten) as o_chi_doi_ten,
  count(*) filter (where co_giam) as o_co_giam_so,
  count(*) filter (where lam_chung and co_giam) as o_lam_chung_va_giam,
  sum(tam_bi_chuyen) as tam_nguoi_truoc_bi_mat
from moi_o group by 1 order by 1;
```

| Cột | Gần bằng 0 | Nhiều |
|---|---|---|
| `o_hai_nguoi_lam_chung` | Xem lại với anh Tùng: có thể chỉ cần cảnh báo khi đổi người | Đổi cách chia công như mục 5 |
| `o_lam_chung_va_giam` | Không cần luật riêng, quản lý chọn lại người | Hỏi anh Tùng trừ công của ai |
| `tam_nguoi_truoc_bi_mat` | Gần như không ảnh hưởng lương | Ước lượng số tấm đã ghi sang người khác |

"Làm chung" được suy ra từ việc đổi tên kèm tăng số, nên có thể gồm cả ô chọn nhầm người rồi sửa. Nếu nhiều thì xem vài đơn cụ thể trước khi kết luận.

## 8. Giao diện (giữ từ bản 2, làm sau cùng)

| Mã | Việc | Tình trạng |
|---|---|---|
| V1 | KHSX điện thoại: thanh dưới lệch (`1057`), nút Thêm đơn che số (`895`), sao đẩy lệch tên (`1137`), KPI chiếm chỗ, chữ "Phân công:" đứng một mình (`1175`) | Đã thử, Phụ lục A |
| V4 | Máy tính: bảng đơn lên trước thẻ tổ. Dòng đơn đầu từ 879 px lên 589 px ở màn 1440×900 | Đã thử, Phụ lục A |
| V5 | Vùng bấm 38 px lên 44 px; gom 31 cỡ chữ còn khoảng 6 | Vùng bấm đã thử |
| V6 | Màu đỏ chỉ dành cho xóa và ghi đè (`2010-2030`) | Chưa thử |

V2 của bản 2 nay là M1, V3 là mục 5, V7 là T2, V8 là câu K4. Đổi chữ "Hoàn thành" trong Phụ lục A phải theo kết quả chốt ở mục 5.

## 9. Bảng theo dõi

Claude trên máy tính điền các cột đến "Bằng chứng". **Cột "Kiểm lại" để trống**, dành cho phiên kiểm tra. Trạng thái: `Chưa làm`, `Đang làm`, `Xong`, `Không làm`.

| Mã | Anh Tùng duyệt (ngày) | Trạng thái | Commit | Bằng chứng (lệnh, kết quả, ảnh) | Khác với đề xuất, lý do | Kiểm lại |
|---|---|---|---|---|---|---|
| K1–K7 | | Chưa làm | | | | |
| M1 | | Chưa làm | | | | |
| M2 | | Chưa làm | | | | |
| M3 | | Chưa làm | | | | |
| M4 | | Chưa làm | | | | |
| M5 | | Chưa làm | | | | |
| M6 | | Chưa làm | | | | |
| M7 | | Chưa làm | | | | |
| M8 | | Chưa làm | | | | |
| T1 | | Chưa làm | | | | |
| T2 | | Chưa làm | | | | |
| T3 | | Chưa làm | | | | |
| T4 | | Chưa làm | | | | |
| T5 | | Chưa làm | | | | |
| T6 | | Chưa làm | | | | |
| L1 | | Chưa làm | | | | |
| L2 | | Chưa làm | | | | |
| L3 | | Chưa làm | | | | |
| L4 | | Chưa làm | | | | |
| L5 | | Chưa làm | | | | |
| L6 | | Chưa làm | | | | |
| L7 | | Chưa làm | | | | |
| L8 | | Chưa làm | | | | |
| L9 | | Chưa làm | | | | |
| L10 | | Chưa làm | | | | |
| L11 | | Chưa làm | | | | |
| L12 | | Chưa làm | | | | |
| L13 | | Chưa làm | | | | |
| Mục 5 | | Chưa làm | | | | |
| V1 | | Chưa làm | | | | |
| V4 | | Chưa làm | | | | |
| V5 | | Chưa làm | | | | |
| V6 | | Chưa làm | | | | |

Trước khi ghi `Xong`:
- [ ] Đã chạy bài kiểm tra liên quan trong `tools/`, ghi lệnh và kết quả.
- [ ] Lỗi logic: có bài kiểm tra hỏng trước khi sửa và đạt sau khi sửa.
- [ ] Việc tốc độ: có số đo trước và sau, và mọi KPI trước và sau bằng nhau.
- [ ] Đã xem điện thoại và máy tính, vai quản lý, quản lý 2, nhân viên; nền sáng và tối.
- [ ] Commit chỉ chứa đúng một vấn đề.

**KPI đo trước và sau:** số gói `failed` mỗi tuần; lệch tiến độ và công (K4); thời gian app đứng sau mỗi số nhập; dữ liệu tải mỗi giờ mỗi máy; thời gian nhập một đơn (đo 10 đơn). Hiện mới có số đo giả lập của hai mục về tốc độ.

**Ghi chú, vấn đề phát sinh:**

- (điền tại đây)

## Phụ lục A. Code đã thử cho V1, V4, V5 và M1 (trong code ghi là V2)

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
