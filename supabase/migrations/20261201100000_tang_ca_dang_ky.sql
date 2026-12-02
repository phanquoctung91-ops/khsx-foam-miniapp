-- Đăng ký giờ tăng ca theo tháng (anh Tùng duyệt 01/12/2026).
-- Mỗi tháng anh đăng ký 2 hạn mức: giờ Sản xuất mút và giờ Kho. Giờ đã dùng = tổng cột tang_ca đã tick trong tháng, cộng theo nhóm của người được tick:
--   mut : Trưởng Nhóm, Tổ trưởng sản xuất (Phước, Tùng) + Công nhân Tổ dán 1-5, Tổ may (mút), Tổ đóng gói, Hỗ trợ
--   kho : Thủ kho (Triều) + Công nhân Phụ kho
--   (Tổ May xưởng không nằm trong hạn mức này)
-- Người đi hỗ trợ cả ngày vẫn tính theo nhóm gốc của mình. Chỉ CẢNH BÁO vượt, không chặn lưu (anh chốt).
-- Chỉ chủ tài khoản (private.khsx_is_permission_owner) đăng ký / sửa; ai có quyền điểm danh thì xem được.

create table if not exists public.khsx_tang_ca_dang_ky(
  thang date primary key check (thang = pg_catalog.date_trunc('month', thang)::date),
  gio_mut integer not null check (gio_mut between 0 and 9999),
  gio_kho integer not null check (gio_kho between 0 and 9999),
  sua_luc timestamptz not null default pg_catalog.now(),
  sua_boi uuid
);
alter table public.khsx_tang_ca_dang_ky enable row level security;
revoke all on public.khsx_tang_ca_dang_ky from anon, authenticated;

create or replace function private.khsx_tc_nhom(p_chuc_vu text, p_to text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_chuc_vu in ('Trưởng Nhóm','Tổ trưởng sản xuất') then 'mut'
    when p_chuc_vu = 'Thủ kho' then 'kho'
    when p_chuc_vu = 'Công nhân' and p_to in ('Tổ dán 1','Tổ dán 2','Tổ dán 3','Tổ dán 4','Tổ dán 5','Tổ may','Tổ đóng gói','Hỗ trợ') then 'mut'
    when p_chuc_vu = 'Công nhân' and p_to = 'Phụ kho' then 'kho'
    else null end
$$;
revoke all on function private.khsx_tc_nhom(text,text) from public, anon;
grant execute on function private.khsx_tc_nhom(text,text) to authenticated;

-- Đọc: hạn mức đã đăng ký và giờ đã dùng của tháng chứa p_thang
create or replace function public.khsx_tang_ca_dang_ky_doc_v1(p_thang date) returns jsonb
language plpgsql stable security definer set search_path = '' as $function$
declare v_actor uuid := (select auth.uid()); v_t date; v_dk public.khsx_tang_ca_dang_ky%rowtype; v_mut integer; v_kho integer;
begin
  if v_actor is null or not private.khsx_dd_co_quyen_bat_ky(v_actor) then
    raise exception using errcode='42501', message='ATTENDANCE_FORBIDDEN';
  end if;
  if p_thang is null then raise exception using errcode='22023', message='OT_MONTH_INVALID'; end if;
  v_t := pg_catalog.date_trunc('month', p_thang)::date;
  select * into v_dk from public.khsx_tang_ca_dang_ky where thang = v_t;
  select coalesce(sum(d.tang_ca) filter (where private.khsx_tc_nhom(n.chuc_vu, n.to_lam) = 'mut'), 0)::int,
         coalesce(sum(d.tang_ca) filter (where private.khsx_tc_nhom(n.chuc_vu, n.to_lam) = 'kho'), 0)::int
    into v_mut, v_kho
    from public.khsx_diem_danh d join public.khsx_diem_danh_nguoi n on n.id = d.nguoi_id
   where d.ngay >= v_t and d.ngay < (v_t + interval '1 month')::date and d.tang_ca is not null;
  return pg_catalog.jsonb_build_object('thang', v_t, 'dang_ky', v_dk.thang is not null,
    'gio_mut', v_dk.gio_mut, 'gio_kho', v_dk.gio_kho, 'dung_mut', v_mut, 'dung_kho', v_kho);
end;
$function$;

-- Ghi: chỉ chủ tài khoản
create or replace function public.khsx_tang_ca_dang_ky_ghi_v1(p_thang date, p_gio_mut integer, p_gio_kho integer) returns void
language plpgsql security definer set search_path = '' as $function$
declare v_actor uuid := (select auth.uid()); v_t date;
begin
  if v_actor is null or not private.khsx_is_permission_owner(v_actor) then
    raise exception using errcode='42501', message='OT_REGISTER_FORBIDDEN';
  end if;
  if p_thang is null then raise exception using errcode='22023', message='OT_MONTH_INVALID'; end if;
  if p_gio_mut is null or p_gio_kho is null or p_gio_mut not between 0 and 9999 or p_gio_kho not between 0 and 9999 then
    raise exception using errcode='22023', message='OT_HOURS_INVALID';
  end if;
  v_t := pg_catalog.date_trunc('month', p_thang)::date;
  insert into public.khsx_tang_ca_dang_ky(thang, gio_mut, gio_kho, sua_boi) values (v_t, p_gio_mut, p_gio_kho, v_actor)
  on conflict (thang) do update set gio_mut = excluded.gio_mut, gio_kho = excluded.gio_kho, sua_luc = pg_catalog.now(), sua_boi = excluded.sua_boi;
end;
$function$;

revoke all on function public.khsx_tang_ca_dang_ky_doc_v1(date), public.khsx_tang_ca_dang_ky_ghi_v1(date,integer,integer) from public, anon;
grant execute on function public.khsx_tang_ca_dang_ky_doc_v1(date), public.khsx_tang_ca_dang_ky_ghi_v1(date,integer,integer) to authenticated;
