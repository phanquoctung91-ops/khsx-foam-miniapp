-- Điểm danh: ghi NƠI đi hỗ trợ theo buổi (anh Tùng duyệt 16/11/2026).
-- ho_tro_sang_den / ho_tro_chieu_den = tổ nhận người đi hỗ trợ buổi đó. Có thể để trống (chưa chọn, và các ngày đã tick trước 16/11).
-- Giờ công của buổi hỗ trợ tính cho nơi nhận; nơi ngoài Mút/May (Cao su, Gối, Kho bán hàng) chỉ ghi nhận, không có bảng giờ công riêng.
-- Không đổi nghĩa sang / chieu / ho_tro_sang / ho_tro_chieu, nên Sheet và luồng ERP đang chạy không bị ảnh hưởng.

alter table public.khsx_diem_danh add column if not exists ho_tro_sang_den text;
alter table public.khsx_diem_danh add column if not exists ho_tro_chieu_den text;

alter table public.khsx_diem_danh drop constraint if exists khsx_diem_danh_ho_tro_sang_den_hop_le;
alter table public.khsx_diem_danh add constraint khsx_diem_danh_ho_tro_sang_den_hop_le check (
  ho_tro_sang_den is null or (ho_tro_sang and ho_tro_sang_den = any (array[
    'Tổ dán 1','Tổ dán 2','Tổ dán 3','Tổ dán 4','Tổ dán 5','Tổ may','Tổ đóng gói',
    'May mẫu & cắt hàng','May áo niệm','May áo gối',
    'Tổ SX Cao su','Đóng gói Cao su','Tổ Gối','Kho bán hàng'])));
alter table public.khsx_diem_danh drop constraint if exists khsx_diem_danh_ho_tro_chieu_den_hop_le;
alter table public.khsx_diem_danh add constraint khsx_diem_danh_ho_tro_chieu_den_hop_le check (
  ho_tro_chieu_den is null or (ho_tro_chieu and ho_tro_chieu_den = any (array[
    'Tổ dán 1','Tổ dán 2','Tổ dán 3','Tổ dán 4','Tổ dán 5','Tổ may','Tổ đóng gói',
    'May mẫu & cắt hàng','May áo niệm','May áo gối',
    'Tổ SX Cao su','Đóng gói Cao su','Tổ Gối','Kho bán hàng'])));

-- Bản v1 (trang chưa tải lại vẫn gọi): bỏ nơi hỗ trợ của buổi không còn hỗ trợ.
create or replace function public.khsx_diem_danh_ghi_v1(p_nguoi uuid, p_ngay date, p_sang boolean, p_chieu boolean) returns void
language plpgsql security definer set search_path = '' as $function$
declare v_actor uuid := (select auth.uid()); v_cv text; v_to text;
begin
  if v_actor is null or not private.khsx_dd_co_quyen_bat_ky(v_actor) then
    raise exception using errcode='42501', message='ATTENDANCE_FORBIDDEN';
  end if;
  if p_ngay is null or p_ngay > private.khsx_hom_nay_vn() then raise exception using errcode='22023', message='ATTENDANCE_DATE_INVALID'; end if;
  select chuc_vu, to_lam into v_cv, v_to from public.khsx_diem_danh_nguoi where id = p_nguoi and con_dung;
  if not found then raise exception using errcode='22023', message='ATTENDEE_NOT_FOUND'; end if;
  if not private.khsx_dd_duoc(private.khsx_dd_nhom(v_cv, v_to), v_actor) then
    raise exception using errcode='42501', message='ATTENDANCE_FORBIDDEN';
  end if;
  if coalesce(p_sang,false) or coalesce(p_chieu,false) then
    insert into public.khsx_diem_danh(nguoi_id,ngay,sang,chieu,sua_boi) values(p_nguoi,p_ngay,coalesce(p_sang,false),coalesce(p_chieu,false),v_actor)
    on conflict (nguoi_id,ngay) do update set sang=excluded.sang, chieu=excluded.chieu,
      ho_tro_sang = public.khsx_diem_danh.ho_tro_sang and excluded.sang,
      ho_tro_chieu = public.khsx_diem_danh.ho_tro_chieu and excluded.chieu,
      ho_tro_sang_den = case when public.khsx_diem_danh.ho_tro_sang and excluded.sang then public.khsx_diem_danh.ho_tro_sang_den end,
      ho_tro_chieu_den = case when public.khsx_diem_danh.ho_tro_chieu and excluded.chieu then public.khsx_diem_danh.ho_tro_chieu_den end,
      sua_luc=pg_catalog.now(), sua_boi=excluded.sua_boi;
  else
    delete from public.khsx_diem_danh where nguoi_id=p_nguoi and ngay=p_ngay;
  end if;
end;
$function$;

-- Bản v2 (không có nơi hỗ trợ): giữ nơi cũ nếu buổi đó vẫn hỗ trợ, bỏ nếu không còn.
create or replace function public.khsx_diem_danh_ghi_v2(p_nguoi uuid, p_ngay date, p_sang boolean, p_chieu boolean, p_ho_tro_sang boolean, p_ho_tro_chieu boolean) returns void
language plpgsql security definer set search_path = '' as $function$
declare v_actor uuid := (select auth.uid()); v_cv text; v_to text;
  v_s boolean := coalesce(p_sang,false); v_c boolean := coalesce(p_chieu,false);
  v_hs boolean := coalesce(p_ho_tro_sang,false); v_hc boolean := coalesce(p_ho_tro_chieu,false);
begin
  if v_actor is null or not private.khsx_dd_co_quyen_bat_ky(v_actor) then
    raise exception using errcode='42501', message='ATTENDANCE_FORBIDDEN';
  end if;
  if p_ngay is null or p_ngay > private.khsx_hom_nay_vn() then raise exception using errcode='22023', message='ATTENDANCE_DATE_INVALID'; end if;
  if (v_hs and not v_s) or (v_hc and not v_c) then raise exception using errcode='22023', message='ATTENDANCE_SUPPORT_NEEDS_PRESENT'; end if;
  select chuc_vu, to_lam into v_cv, v_to from public.khsx_diem_danh_nguoi where id = p_nguoi and con_dung;
  if not found then raise exception using errcode='22023', message='ATTENDEE_NOT_FOUND'; end if;
  if not private.khsx_dd_duoc(private.khsx_dd_nhom(v_cv, v_to), v_actor) then
    raise exception using errcode='42501', message='ATTENDANCE_FORBIDDEN';
  end if;
  if v_s or v_c then
    insert into public.khsx_diem_danh(nguoi_id,ngay,sang,chieu,ho_tro_sang,ho_tro_chieu,sua_boi) values(p_nguoi,p_ngay,v_s,v_c,v_hs,v_hc,v_actor)
    on conflict (nguoi_id,ngay) do update set sang=excluded.sang, chieu=excluded.chieu, ho_tro_sang=excluded.ho_tro_sang, ho_tro_chieu=excluded.ho_tro_chieu,
      ho_tro_sang_den = case when excluded.ho_tro_sang then public.khsx_diem_danh.ho_tro_sang_den end,
      ho_tro_chieu_den = case when excluded.ho_tro_chieu then public.khsx_diem_danh.ho_tro_chieu_den end,
      sua_luc=pg_catalog.now(), sua_boi=excluded.sua_boi;
  else
    delete from public.khsx_diem_danh where nguoi_id=p_nguoi and ngay=p_ngay;
  end if;
end;
$function$;

-- Bản v3: ghi cả nơi đi hỗ trợ. Nơi chỉ hợp lệ khi buổi đó đang hỗ trợ; để trống = chưa chọn.
create or replace function public.khsx_diem_danh_ghi_v3(p_nguoi uuid, p_ngay date, p_sang boolean, p_chieu boolean, p_ho_tro_sang boolean, p_ho_tro_chieu boolean, p_den_sang text, p_den_chieu text) returns void
language plpgsql security definer set search_path = '' as $function$
declare v_actor uuid := (select auth.uid()); v_cv text; v_to text;
  v_s boolean := coalesce(p_sang,false); v_c boolean := coalesce(p_chieu,false);
  v_hs boolean := coalesce(p_ho_tro_sang,false); v_hc boolean := coalesce(p_ho_tro_chieu,false);
  v_ds text := nullif(pg_catalog.btrim(coalesce(p_den_sang,'')),''); v_dc text := nullif(pg_catalog.btrim(coalesce(p_den_chieu,'')),'');
  v_ds_ok text[] := array['Tổ dán 1','Tổ dán 2','Tổ dán 3','Tổ dán 4','Tổ dán 5','Tổ may','Tổ đóng gói','May mẫu & cắt hàng','May áo niệm','May áo gối','Tổ SX Cao su','Đóng gói Cao su','Tổ Gối','Kho bán hàng'];
begin
  if v_actor is null or not private.khsx_dd_co_quyen_bat_ky(v_actor) then
    raise exception using errcode='42501', message='ATTENDANCE_FORBIDDEN';
  end if;
  if p_ngay is null or p_ngay > private.khsx_hom_nay_vn() then raise exception using errcode='22023', message='ATTENDANCE_DATE_INVALID'; end if;
  if (v_hs and not v_s) or (v_hc and not v_c) then raise exception using errcode='22023', message='ATTENDANCE_SUPPORT_NEEDS_PRESENT'; end if;
  if (v_ds is not null and (not v_hs or not (v_ds = any (v_ds_ok)))) or (v_dc is not null and (not v_hc or not (v_dc = any (v_ds_ok)))) then
    raise exception using errcode='22023', message='ATTENDANCE_SUPPORT_TARGET_INVALID';
  end if;
  select chuc_vu, to_lam into v_cv, v_to from public.khsx_diem_danh_nguoi where id = p_nguoi and con_dung;
  if not found then raise exception using errcode='22023', message='ATTENDEE_NOT_FOUND'; end if;
  if not private.khsx_dd_duoc(private.khsx_dd_nhom(v_cv, v_to), v_actor) then
    raise exception using errcode='42501', message='ATTENDANCE_FORBIDDEN';
  end if;
  if v_s or v_c then
    insert into public.khsx_diem_danh(nguoi_id,ngay,sang,chieu,ho_tro_sang,ho_tro_chieu,ho_tro_sang_den,ho_tro_chieu_den,sua_boi)
      values(p_nguoi,p_ngay,v_s,v_c,v_hs,v_hc,v_ds,v_dc,v_actor)
    on conflict (nguoi_id,ngay) do update set sang=excluded.sang, chieu=excluded.chieu, ho_tro_sang=excluded.ho_tro_sang, ho_tro_chieu=excluded.ho_tro_chieu,
      ho_tro_sang_den=excluded.ho_tro_sang_den, ho_tro_chieu_den=excluded.ho_tro_chieu_den,
      sua_luc=pg_catalog.now(), sua_boi=excluded.sua_boi;
  else
    delete from public.khsx_diem_danh where nguoi_id=p_nguoi and ngay=p_ngay;
  end if;
end;
$function$;
revoke all on function public.khsx_diem_danh_ghi_v3(uuid, date, boolean, boolean, boolean, boolean, text, text) from public, anon;
grant execute on function public.khsx_diem_danh_ghi_v3(uuid, date, boolean, boolean, boolean, boolean, text, text) to authenticated;

-- Giờ công NHẬN hỗ trợ theo ngày và nơi nhận, để khối Năng suất theo giờ công cộng vào tổ nhận.
--   nguoi   : số người đi hỗ trợ đến nơi đó trong ngày
--   sang / chieu : số người hỗ trợ buổi sáng / chiều đến nơi đó
--   tang_ca : giờ tăng ca của người hỗ trợ trọn ngày (mọi buổi có mặt đều đi hỗ trợ), tính cho nơi buổi chiều (không có buổi chiều thì nơi buổi sáng)
create or replace function public.khsx_ho_tro_nhan_v1(p_tu date, p_den date)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'ngay', t.ngay, 'den', t.den, 'nguoi', t.nguoi, 'sang', t.sang, 'chieu', t.chieu, 'tang_ca', t.tang_ca
    ) order by t.ngay, t.den), '[]'::jsonb)
  from (
    select x.ngay, x.den,
      count(distinct x.nguoi_id)::int as nguoi,
      coalesce(sum(x.sang), 0)::int as sang,
      coalesce(sum(x.chieu), 0)::int as chieu,
      coalesce(sum(x.tang_ca), 0)::int as tang_ca
    from (
      select d.ngay, d.ho_tro_sang_den as den, d.nguoi_id, 1 as sang, 0 as chieu,
        case when (d.sang or d.chieu) and (not d.sang or d.ho_tro_sang) and (not d.chieu or d.ho_tro_chieu) and not d.chieu then d.tang_ca else 0 end as tang_ca
      from public.khsx_diem_danh d
      where d.ho_tro_sang and d.ho_tro_sang_den is not null
        and p_tu is not null and p_den is not null
        and d.ngay between greatest(p_tu, p_den - 400) and least(p_den, (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date)
      union all
      select d.ngay, d.ho_tro_chieu_den, d.nguoi_id, 0, 1,
        case when (d.sang or d.chieu) and (not d.sang or d.ho_tro_sang) and (not d.chieu or d.ho_tro_chieu) then d.tang_ca else 0 end
      from public.khsx_diem_danh d
      where d.ho_tro_chieu and d.ho_tro_chieu_den is not null
        and p_tu is not null and p_den is not null
        and d.ngay between greatest(p_tu, p_den - 400) and least(p_den, (pg_catalog.now() at time zone 'Asia/Ho_Chi_Minh')::date)
    ) x
    group by x.ngay, x.den
  ) t;
$$;
revoke all on function public.khsx_ho_tro_nhan_v1(date, date) from public;
grant execute on function public.khsx_ho_tro_nhan_v1(date, date) to anon, authenticated;
