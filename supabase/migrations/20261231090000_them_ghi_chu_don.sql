-- Ghi chú YCSX từ Lab (vd "Bo 1 đầu 2 góc R=6,5cm"), anh Tùng chốt 31/12/2026:
-- chỉ NỐI THÊM vào ghi chú đơn đã có, không ghi đè chữ đang có, không đụng ngày đang chốt.
create or replace function public.khsx_them_ghi_chu_v1(p_ds jsonb)
returns integer language plpgsql security definer set search_path to '' as $function$
declare
  v_actor uuid := (select auth.uid());
  v_dem integer;
begin
  if v_actor is null or not exists (
    select 1 from public.khsx_profiles p
    where p.user_id=v_actor and p.active
      and (p.role='quan_ly' or (p.role='quan_ly_2' and private.khsx_has_permission('khsx_sync_source', v_actor)))
  ) then
    raise exception using errcode='42501',message='FULL_MANAGER_REQUIRED';
  end if;
  if p_ds is null or pg_catalog.jsonb_typeof(p_ds)<>'array' or pg_catalog.jsonb_array_length(p_ds)>2000 then
    raise exception using errcode='22023',message='INVALID_NOTE_LIST';
  end if;
  update public.khsx_orders o
  set note = case when coalesce(o.note,'')='' then x.gc else o.note || ' · ' || x.gc end,
      updated_at = pg_catalog.now()
  from pg_catalog.jsonb_to_recordset(p_ds) as x(id text, gc text)
  where o.id=x.id and o.deleted_at is null
    and coalesce(x.gc,'')<>'' and pg_catalog.length(x.gc)<=500
    and pg_catalog.strpos(coalesce(o.note,''), x.gc)=0
    and not exists(select 1 from public.khsx_day_locks l
      where l.work_date=o.production_date and (l.plan_locked or l.progress_locked));
  get diagnostics v_dem = row_count;
  return v_dem;
end
$function$;
revoke all on function public.khsx_them_ghi_chu_v1(jsonb) from public, anon;
grant execute on function public.khsx_them_ghi_chu_v1(jsonb) to authenticated;
