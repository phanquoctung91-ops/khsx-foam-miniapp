-- Tổ "Hỗ trợ" (anh Tùng duyệt 19/12/2026): nhân viên gắn Hỗ trợ tự chọn tổ làm việc mỗi ngày.
-- Giá trị enum mới phải commit trước khi dùng, nên tách riêng file này.
alter type public.khsx_unit add value if not exists 'Ho tro';
