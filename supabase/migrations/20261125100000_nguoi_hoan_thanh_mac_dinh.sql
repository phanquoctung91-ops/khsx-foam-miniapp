-- Người hoàn thành mặc định theo TÀI KHOẢN (anh Tùng chốt 25/11/2026): mỗi tài khoản đặt một người cho công đoạn May và một người cho Đóng gói,
-- hộp "Chọn người hoàn thành" lần sau tick sẵn người đó. Chỉ chủ tài khoản đọc và ghi dòng của mình; không có thao tác xóa (muốn đổi thì đặt người khác).
create table if not exists public.khsx_nguoi_mac_dinh (
  user_id uuid not null,
  cong_doan text not null check (cong_doan in ('may', 'dong_goi')),
  worker_code text not null check (pg_catalog.length(worker_code) between 1 and 100),
  ten text not null check (pg_catalog.length(ten) between 1 and 100),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (user_id, cong_doan)
);
alter table public.khsx_nguoi_mac_dinh enable row level security;
drop policy if exists khsx_nguoi_mac_dinh_doc_cua_minh on public.khsx_nguoi_mac_dinh;
create policy khsx_nguoi_mac_dinh_doc_cua_minh on public.khsx_nguoi_mac_dinh for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.khsx_nguoi_mac_dinh from public, anon, authenticated;
grant select on public.khsx_nguoi_mac_dinh to authenticated;

create or replace function public.khsx_dat_nguoi_mac_dinh_v1(p_cong_doan text, p_ma text, p_ten text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception using errcode = '42501', message = 'DEFAULT_PERSON_FORBIDDEN'; end if;
  if p_cong_doan is null or p_cong_doan not in ('may', 'dong_goi') then raise exception using errcode = '22023', message = 'DEFAULT_PERSON_STAGE_INVALID'; end if;
  if coalesce(pg_catalog.btrim(p_ma), '') = '' or coalesce(pg_catalog.btrim(p_ten), '') = ''
     or pg_catalog.length(p_ma) > 100 or pg_catalog.length(p_ten) > 100 then
    raise exception using errcode = '22023', message = 'DEFAULT_PERSON_INVALID';
  end if;
  insert into public.khsx_nguoi_mac_dinh(user_id, cong_doan, worker_code, ten)
  values (v_uid, p_cong_doan, pg_catalog.btrim(p_ma), pg_catalog.btrim(p_ten))
  on conflict (user_id, cong_doan) do update set worker_code = excluded.worker_code, ten = excluded.ten, updated_at = pg_catalog.now();
end;
$$;
revoke all on function public.khsx_dat_nguoi_mac_dinh_v1(text, text, text) from public, anon;
grant execute on function public.khsx_dat_nguoi_mac_dinh_v1(text, text, text) to authenticated;
