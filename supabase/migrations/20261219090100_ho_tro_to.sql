-- Tổ "Hỗ trợ": mỗi ngày người gắn Hỗ trợ chọn tổ làm việc (Tổ dán 1–5 / Tổ may / Tổ đóng gói).
-- Tổ chọn cuối cùng trong ngày (giờ Việt Nam, reset 0h) quyết định chức năng nhập, công điểm danh.
-- Chạy sau 20261219090000_ho_tro_to_enum.sql.

create table if not exists public.khsx_ho_tro_to (
  user_id uuid not null references public.khsx_profiles(user_id) on delete cascade,
  ngay date not null,
  unit_name public.khsx_unit not null,
  chon_luc timestamptz not null default now(),
  primary key (user_id, ngay),
  constraint khsx_ho_tro_to_hop_le check (unit_name in ('To 1','To 2','To 3','To 4','To 5','To may','To dong goi'))
);
alter table public.khsx_ho_tro_to enable row level security;
drop policy if exists khsx_ho_tro_to_doc on public.khsx_ho_tro_to;
create policy khsx_ho_tro_to_doc on public.khsx_ho_tro_to for select to authenticated
  using (user_id = (select auth.uid()) or (select private.khsx_is_manager()));
revoke all on public.khsx_ho_tro_to from anon, authenticated;
grant select on public.khsx_ho_tro_to to authenticated;

-- Nhãn nơi hỗ trợ của điểm danh theo tổ đã chọn.
create or replace function private.khsx_ho_tro_nhan(p_unit public.khsx_unit) returns text
language sql immutable set search_path = '' as $$
  select case p_unit
    when 'To 1' then 'Tổ dán 1' when 'To 2' then 'Tổ dán 2' when 'To 3' then 'Tổ dán 3'
    when 'To 4' then 'Tổ dán 4' when 'To 5' then 'Tổ dán 5'
    when 'To may' then 'Tổ may' when 'To dong goi' then 'Tổ đóng gói' end
$$;

-- Đơn vị hiệu lực của người đăng nhập: Hỗ trợ → tổ đã chọn hôm nay (chưa chọn thì vẫn 'Ho tro', không có quyền nhập).
create or replace function private.khsx_unit() returns public.khsx_unit
language sql stable security definer set search_path = '' as $$
  select case when p.unit_name = 'Ho tro'::public.khsx_unit then
    coalesce((select c.unit_name from public.khsx_ho_tro_to c
              where c.user_id = p.user_id and c.ngay = private.khsx_hom_nay_vn()), p.unit_name)
    else p.unit_name end
  from public.khsx_profiles p
  where p.user_id = (select auth.uid()) and p.active
  limit 1
$$;

-- Chọn tổ hôm nay (đổi được trong ngày, tổ cuối cùng tính cả ngày).
create or replace function public.khsx_ho_tro_chon_to_v1(p_to public.khsx_unit) returns void
language plpgsql security definer set search_path = '' as $function$
declare
  v_uid uuid := (select auth.uid());
  v_ngay date := private.khsx_hom_nay_vn();
  v_ten text; v_stage text; v_worker text;
begin
  if v_uid is null then raise exception using errcode='42501', message='AUTH_REQUIRED'; end if;
  select p.display_name into v_ten from public.khsx_profiles p
  where p.user_id = v_uid and p.active and p.role = 'nhan_vien'::public.khsx_role and p.unit_name = 'Ho tro'::public.khsx_unit;
  if not found then raise exception using errcode='42501', message='HO_TRO_ONLY'; end if;
  if p_to is null or p_to not in ('To 1','To 2','To 3','To 4','To 5','To may','To dong goi') then
    raise exception using errcode='22023', message='HO_TRO_TO_INVALID';
  end if;

  insert into public.khsx_ho_tro_to(user_id, ngay, unit_name) values (v_uid, v_ngay, p_to)
  on conflict (user_id, ngay) do update set unit_name = excluded.unit_name, chon_luc = now();

  v_stage := case when p_to in ('To 1','To 2','To 3','To 4','To 5') then 'dan' when p_to = 'To may' then 'may' else 'dong_goi' end;

  -- Quyền nhập chỉ đúng công đoạn của tổ đã chọn.
  delete from public.khsx_account_permissions
  where user_id = v_uid and permission_key in ('progress_enter_dan','progress_enter_may','progress_enter_dong_goi');
  insert into public.khsx_account_permissions(user_id, permission_key, granted_by)
  values (v_uid, 'progress_enter_' || v_stage, v_uid);

  -- May / Đóng gói: ghi công cá nhân dưới một mã người riêng cho từng công đoạn.
  if v_stage in ('may','dong_goi') then
    v_worker := v_uid::text || ':' || v_stage;
    insert into public.khsx_workers(id, display_name, stage, active)
    values (v_worker, v_ten, v_stage::public.khsx_stage, true)
    on conflict (id) do update set display_name = excluded.display_name, active = true, updated_at = now();
    update public.khsx_profiles set worker_id = v_worker where user_id = v_uid;
  end if;

  -- Chạm vào dòng điểm danh hôm nay để trigger gán nơi hỗ trợ.
  update public.khsx_diem_danh d set sang = d.sang
  from public.khsx_diem_danh_nguoi n
  where n.tai_khoan_id = v_uid and d.nguoi_id = n.id and d.ngay = v_ngay;
end;
$function$;

create or replace function public.khsx_ho_tro_hom_nay_v1() returns public.khsx_unit
language sql stable security definer set search_path = '' as $$
  select c.unit_name from public.khsx_ho_tro_to c
  where c.user_id = (select auth.uid()) and c.ngay = private.khsx_hom_nay_vn()
$$;

revoke all on function public.khsx_ho_tro_chon_to_v1(public.khsx_unit) from public, anon;
revoke all on function public.khsx_ho_tro_hom_nay_v1() from public, anon;
grant execute on function public.khsx_ho_tro_chon_to_v1(public.khsx_unit) to authenticated;
grant execute on function public.khsx_ho_tro_hom_nay_v1() to authenticated;

-- Điểm danh: buổi có mặt của người đã chọn tổ trong ngày tự ghi "Hỗ trợ → tổ đã chọn" (ghi đè nhập tay).
create or replace function private.khsx_dd_ap_ho_tro_to() returns trigger
language plpgsql security definer set search_path = '' as $function$
declare v_unit public.khsx_unit; v_nhan text;
begin
  select c.unit_name into v_unit
  from public.khsx_ho_tro_to c
  join public.khsx_diem_danh_nguoi n on n.tai_khoan_id = c.user_id
  where n.id = new.nguoi_id and c.ngay = new.ngay;
  if v_unit is null then return new; end if;
  v_nhan := private.khsx_ho_tro_nhan(v_unit);
  new.ho_tro_sang := coalesce(new.sang, false);
  new.ho_tro_sang_den := case when coalesce(new.sang, false) then v_nhan end;
  new.ho_tro_chieu := coalesce(new.chieu, false);
  new.ho_tro_chieu_den := case when coalesce(new.chieu, false) then v_nhan end;
  return new;
end;
$function$;
drop trigger if exists khsx_dd_ap_ho_tro_to on public.khsx_diem_danh;
create trigger khsx_dd_ap_ho_tro_to before insert or update on public.khsx_diem_danh
  for each row execute function private.khsx_dd_ap_ho_tro_to();

-- Đồng bộ danh mục người: gắn Hỗ trợ không phải công đoạn cố định, giữ nguyên người May/Đóng gói do lựa chọn hằng ngày tạo.
create or replace function public.khsx_sync_worker_catalog() returns trigger
language plpgsql security definer set search_path to 'public', 'pg_catalog' as $function$
declare
  v_stage public.khsx_stage;
  v_matched_id text;
begin
  if new.unit_name = 'Ho tro'::public.khsx_unit then
    return new;
  end if;
  if new.role = 'nhan_vien' and new.active and new.unit_name in ('To may','To dong goi') then
    v_stage := case new.unit_name when 'To may' then 'may' else 'dong_goi' end;
    if new.worker_id is not null and not exists(select 1 from public.khsx_workers w where w.id = new.worker_id) then
      new.worker_id := null;
    end if;
    if new.worker_id is null then
      select w.id into v_matched_id
      from public.khsx_workers w
      where pg_catalog.btrim(pg_catalog.lower(w.display_name)) = pg_catalog.btrim(pg_catalog.lower(new.display_name))
        and not exists(
          select 1 from public.khsx_profiles p
          where p.worker_id = w.id and p.user_id <> new.user_id and p.active
        )
      order by w.id limit 1;
      new.worker_id := coalesce(v_matched_id, new.user_id::text);
    end if;
    insert into public.khsx_workers(id, display_name, stage, active)
    values (new.worker_id, new.display_name, v_stage, true)
    on conflict (id) do update set display_name = excluded.display_name, stage = excluded.stage, active = true, updated_at = now();
  elsif new.worker_id is not null then
    update public.khsx_workers set active = false, updated_at = now() where id = new.worker_id;
  end if;
  return new;
end;
$function$;

-- Hai hàm ghi sản lượng đọc đơn vị hiệu lực thay vì cột unit_name; Hỗ trợ chưa chọn tổ thì không được nhập.
do $patch$
declare
  v_def text; v_n int;
begin
  v_def := pg_get_functiondef('private.khsx_apply_stage_progress_impl(uuid,text,date,public.khsx_stage,integer,public.khsx_unit,text)'::regprocedure);
  v_n := (length(v_def) - length(replace(v_def, 'select p.unit_name, p.role in', ''))) / length('select p.unit_name, p.role in');
  if v_n <> 1 then raise exception 'patch impl: tìm thấy % chỗ', v_n; end if;
  execute replace(v_def, 'select p.unit_name, p.role in', 'select (select private.khsx_unit()), p.role in');

  v_def := pg_get_functiondef('public.khsx_apply_stage_progress_v2(uuid,text,date,public.khsx_stage,integer,public.khsx_unit,text,text)'::regprocedure);
  v_n := (length(v_def) - length(replace(v_def, 'select p.unit_name,p.role in', ''))) / length('select p.unit_name,p.role in');
  if v_n <> 1 then raise exception 'patch v2 (select): tìm thấy % chỗ', v_n; end if;
  v_def := replace(v_def, 'select p.unit_name,p.role in', 'select (select private.khsx_unit()),p.role in');
  v_n := (length(v_def) - length(replace(v_def, 'if not found then raise exception using errcode=''42501'',message=''PROFILE_INACTIVE''; end if;', ''))) / length('if not found then raise exception using errcode=''42501'',message=''PROFILE_INACTIVE''; end if;');
  if v_n <> 1 then raise exception 'patch v2 (inactive): tìm thấy % chỗ', v_n; end if;
  v_def := replace(v_def, 'if not found then raise exception using errcode=''42501'',message=''PROFILE_INACTIVE''; end if;',
    'if not found then raise exception using errcode=''42501'',message=''PROFILE_INACTIVE''; end if;' || E'\n  ' ||
    'if v_actor_unit = ''Ho tro''::public.khsx_unit then raise exception using errcode=''42501'',message=''HO_TRO_CHUA_CHON_TO''; end if;');
  execute v_def;
end
$patch$;
