# Đề xuất nâng cấp app KHSX (bản 4, 02/01/2027)

Nền: bản 310, commit `dddcabd`. Số dòng theo `index.html` của commit này. Người làm: Claude trên máy tính. Người kiểm: phiên Claude khác.

File kèm: `KIEM_K1_K7.sql` (kiểm dữ liệu thật), `PHU_LUC_A.diff` (code giao diện đã thử). Bản đầy đủ trước khi rút gọn: commit `ca20fb1`.

## 1. Quy tắc

1. Tự kiểm lại từng lỗi trong code. Không đồng ý thì ghi lý do.
2. Lập **một plan** cho cả đợt. Anh Tùng duyệt rồi mới sửa.
3. Làm trên nhánh `claude/de-xuat-cai-tien-tien-do`, mỗi mã một commit. Không gộp vào `main`, không đổi máy chủ đang chạy khi chưa được duyệt.
4. Không thử trên dữ liệu thật, không chạy `supabase db push`. Máy chủ thật có thể khác repo, nên lấy hàm đang chạy về so trước.
5. Xong thì điền cột "Kết quả": trạng thái, commit, bằng chứng. Cột "Kiểm lại" để trống.

Lỗi dưới đây đã đối chiếu trong code. Lỗi ghi **(?)** chưa chắc, phải kiểm trước khi sửa.

## 2. Mất số (làm trước)

| Mã | Lỗi và chỗ | Cách sửa | Kết quả | Kiểm lại |
|---|---|---|---|---|
| M1 | Số bị từ chối, KHSX điện thoại không báo (`6232`, `6260`, `8466`); dòng đồng bộ vẫn xanh (`11012`) | Khung cảnh báo chung, ⚠ trên ô D/M/Đ | | |
| M2 | Rớt mạng kiểu `Load failed`, 502, hết phiên bị coi là từ chối hẳn (`js/khsx-data-core.js:10`) | Phân loại theo mã HTTP, xem 2.1 | | |
| M3 | Dán lỗi tạm, May và Đóng gói cùng đơn vẫn gửi nên bị từ chối (`6270`) | Giữ các gói sau của đơn đó, xem 2.1 | | |
| M4 | Lỗi `22023` thử lại mãi, máy ngừng nhận dữ liệu (`6438`, `6079`, `6112`) | Dừng hẳn và cảnh báo; `ORDER_NOT_FOUND` vẫn chờ như cũ | | |
| M5 | Sửa số sau khi đổi tổ tạo hai dòng, app chỉ hiện một (`4194`, `5978`, `6185`, `14679`) | Sửa vào tổ đã ghi; khi đọc thì cộng các tổ | | |
| M6 | Lượt tải cũ ghi đè số vừa lưu (`6201`) | Tăng `supabaseOperationalLoadSeq` khi lưu xong, hẹn tải lại | | |
| M7 | Cộng nhiều ngày vượt kế hoạch, app không chặn (`10386`) | So tổng các ngày, báo còn nhập được bao nhiêu | | |
| M8 | Báo thành công sai: nạp gói sao lưu (`11997`), mục tiêu quý (`4133`) | Khóa nút nạp sao lưu; lỗi quý phải hiện ra | | |

### 2.1. Code gợi ý

```js
// M2: const {data,error,status}=await supabaseDb.rpc(...); rồi truyền status vào classifyWriteError
const tamThoi = status===0 || status===401 || status===408 || status===429 || status>=500;
// 401: làm mới phiên rồi mới gửi lại. Gửi lại nhiều lần vẫn lỗi thì hiện cảnh báo M1.

// M3: trong flushSupabaseStageOutbox
const donCho=new Set();
if(donCho.has(item.order_id)) continue;
if(Number(item.next_attempt_at||0)>Date.now()){ donCho.add(item.order_id); continue; }
if(!ok){ donCho.add(item.order_id); continue; }
```

## 3. Tốc độ

Đo giả lập điện thoại, CPU chậm 4 lần, mỗi số nhập mới:

| Số đơn | App đứng (bản 310) | Chỉ vẽ tab đang mở |
|---|---|---|
| 300 | 313–367 ms | 78–126 ms |
| 1.000 | 456–536 ms | 195–250 ms |
| 3.000 | 1.038–1.046 ms | 436–465 ms |

| Mã | Lỗi và chỗ | Cách sửa | Kết quả | Kiểm lại |
|---|---|---|---|---|
| T1 | Mỗi 12 giây tải cả `index.html` để xem số bản, khoảng 85 MB/giờ/máy (`5148`, `11036`) | Đọc `version.json`, tối đa 5 phút/lần. Giữ `APP_VERSION` trong `index.html` cho máy bản cũ | | |
| T2 | Mỗi số nhập vẽ 3 tab, mỗi tab 2 lần, kể cả tab ẩn (`6189`, `9903`, `6265`) | Gom một lần, chỉ vẽ tab đang mở; tab khác vẽ khi mở. Giữ phần dùng chung (nút Đơn rớt, KPI đầu trang, màn nhân viên) | | |
| T3 | Quét lại toàn bộ dữ liệu cho từng ngày, từng đơn hỗ trợ (`2986`, `4200`) | Tính một lượt rồi dùng lại; lập bảng đơn hỗ trợ → đơn gốc | | |
| T4 | Mở app chậm; tải lỗi thì bị đẩy về màn đăng nhập (`14782`, `14839`, `14848`) | Vẽ ngay khi có dữ liệu, bảo hành chạy nền, lỗi mạng thì tự thử lại; `xlsx` (dòng `12`) chỉ tải khi cần | | |
| T5 | Phân trang không có thứ tự, có thể sót hoặc trùng dòng (?) (`5859`) | Thêm `.order()`. Chỉ tải phần thay đổi: để đợt sau | | |
| T6 | Ô tìm điện thoại vẽ lại theo từng phím (`9283`) | Tạo `debounce` một lần, như `9279` | | |

## 4. Logic lệch

| Mã | Lỗi và chỗ | Cách sửa | Kết quả | Kiểm lại |
|---|---|---|---|---|
| L1 | Hai người làm một ô, người ghi sau nhận hết công (`20260925120000:190`) | Người sau chỉ nhận phần tăng thêm. **Xem K7 trước** | | |
| L2 | Khóa tài khoản thì mất công cũ trên trang Lương (`20260925120000:33`, `12485`) | Lấy cả người đã nghỉ nếu có công trong kỳ | | |
| L3 | Giờ công toàn xưởng tính cả xưởng may, năng suất bị thấp (`20261109100000:72`) | Khôi phục dòng lọc ở `20261103100000:244`. **Xem K5 trước** | | |
| L4 | Thẻ tổ báo "còn 0, 100%" vì cộng hàng rớt (`8552`) | "Còn" chỉ tính đơn trong ngày, hàng rớt ghi riêng | | |
| L5 | Hoàn thành của ngày cũ tự giảm khi đơn xong ngày sau (`2688`, `8677`) | Số làm ngày nào giữ ở ngày đó | | |
| L6 | Đơn có tổ hỗ trợ không bao giờ "Hoàn thành" (`4608`) | Xét cả đơn gốc và đơn hỗ trợ | | |
| L7 | Tốc độ theo bộ lọc chia cả ngày tương lai (`8691`) | Dừng ở hôm nay; đang lọc thì không so mục tiêu | | |
| L8 | Năng lực: mặc định và nút "Tuần này" ra hai tỷ lệ (`9199`, `9242`) | Cùng tính đến hôm nay | | |
| L9 | Thêm đơn trước 7 giờ sáng lấy ngày hôm qua (`9361`) | Dùng `ngayHienTaiVietNam()` | | |
| L10 | Gắn lại nhãn nhóm làm mất ghi chú phía sau (`khsx-set-order-group/index.ts:24`) | Chỉ thay đúng đoạn nhãn | | |
| L11 | Nhật ký báo "Lệch" sai khi đơn có hai tổ (`20261013100000:37`) | So theo cả tổ | | |
| L12 | Hủy rồi khôi phục đơn có thể nhân đôi số (?) (`6028`, `9656`) | Lấy hàm máy chủ về kiểm trước | | |
| L13 | Tách đơn rồi đổi số lượng có thể sinh đơn trùng (?) (`7106`) | Thử bằng dữ liệu giả trước | | |

## 5. Định nghĩa KPI (mã Đ)

Hiện "Đơn rớt" có 4 cách đếm (`8689`, `2713`, `10645`, Năng lực), "Đang sản xuất" có 3 (`8690`, `8683`, `10633`), "Hoàn thành" là Đóng gói ở KHSX nhưng là Dán ở Năng lực.

**Anh Tùng đã chốt 02/01/2027:**
1. Tách hai số: **Sản lượng đóng gói** và **Hoàn thành kế hoạch**.
2. Kế hoạch tính cho tổ hiện tại. Phần tổ cũ đã làm ghi cho tổ cũ.
3. Hai người một ô: người sau chỉ nhận phần tăng thêm, từ đầu một kỳ lương, không tính lại kỳ cũ.
4. Sửa số sau khi đổi tổ: giữ cho tổ đã làm.
5. Đơn tháng trước không cộng vào kế hoạch tháng này, hiện riêng "Chuyển kỳ".

| Tên | Định nghĩa |
|---|---|
| Sản lượng đóng gói | Mọi tấm đóng gói theo ngày làm thật, gồm hàng rớt và phát sinh. Trừ bảo hành và đơn đã bỏ |
| Hoàn thành kế hoạch | Phần đã đóng gói của đơn có kế hoạch trong kỳ, không vượt kế hoạch từng đơn |
| Xong Dán, Xong May | Luôn ghi rõ công đoạn |

**Đề xuất, duyệt trong plan:**

| Tên | Định nghĩa |
|---|---|
| Đơn rớt | Quá ngày mà chưa đóng gói đủ. Nút hành động đổi tên "Rớt chờ giao tổ" |
| Đang sản xuất | Đã có số, chưa đủ, chưa quá ngày. Chưa có số thì là "Chưa bắt đầu" |
| Màu tỷ lệ | 95 / 85 / 60 cho mọi màn |

Mỗi KPI chỉ một hàm tính, mọi màn cùng gọi. Chỉ hỏi anh Tùng cách trừ công khi giảm số và kỳ lương áp dụng nếu K7 cho thấy trường hợp này xảy ra nhiều.

| Mã | Việc | Kết quả | Kiểm lại |
|---|---|---|---|
| K | Chạy `KIEM_K1_K7.sql`. Không đưa kết quả lên GitHub (repo công khai) | | |
| Đ | Bộ hàm KPI chung và bài kiểm tra: cùng bộ đơn, mọi màn ra cùng số | | |

## 6. Giao diện (làm sau cùng)

| Mã | Việc | Kết quả | Kiểm lại |
|---|---|---|---|
| V1 | KHSX điện thoại: thanh dưới, nút Thêm đơn, ngôi sao, KPI, chữ "Phân công:" (Phụ lục A) | | |
| V4 | Máy tính: bảng đơn lên trước thẻ tổ (Phụ lục A) | | |
| V5 | Vùng bấm 44 px (Phụ lục A); gom 31 cỡ chữ còn khoảng 6 | | |
| V6 | Màu đỏ chỉ dùng cho xóa và ghi đè (`2010-2030`) | | |

Trong Phụ lục A, chú thích "V2" là M1. Chữ "Hoàn thành" phải theo mục 5.

## 7. Thứ tự và điều kiện phát hành

Thứ tự: K → M1–M8, T1, T2, T6 → T3, T4, T5 → L2, L3, L9–L11 → Đ, L1, L4–L8 → V. L12, L13 chỉ sửa khi có bằng chứng.

- [ ] So số cũ và mới của cùng một tháng, mọi chênh lệch ghi rõ do mã nào.
- [ ] Mỗi lỗi logic có bài kiểm tra hỏng trước, đạt sau khi sửa.
- [ ] Có số đo tốc độ trước và sau.
- [ ] Các bài trong `tools/` không hỏng thêm so với bản 310.
- [ ] Thử mất mạng trên một iPhone và một Android thật.
- [ ] Xem đủ vai quản lý, quản lý 2, nhân viên; nền sáng và tối.
- [ ] Migration có câu quay lại; máy còn bản cũ vẫn chạy được.
- [ ] Cột "Kiểm lại" đã điền đủ; tổ trưởng đã được báo về L1.
- [ ] Phát hành ngoài giờ nhập, tăng `APP_VERSION`, có cách quay lại bản 310.

## 8. Ghi chú phát sinh

- (điền tại đây)
