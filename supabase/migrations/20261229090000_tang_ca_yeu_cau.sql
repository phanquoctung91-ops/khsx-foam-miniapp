-- Nút "Lập phiếu tăng ca" ở Điểm danh (anh Tùng chốt 29/12/2026). App chỉ ghi yêu cầu vào hàng đợi; máy của anh lấy ra và gửi phiếu tổ lên ERP.
-- Token ERP không nằm trong app hay Supabase. Yêu cầu hết hạn cuối ngày bấm (giờ VN).
-- Máy đọc hàng đợi bằng khóa riêng: chỉ lưu mã băm ở private.khsx_sheet_khoa, ten='tang_ca' (đặt lúc cài, KHÔNG nằm trong migration).
create table if not exists public.khsx_tc_yeu_cau(
  id uuid primary key default gen_random_uuid(),
  ngay date not null,
  nv jsonb not null,          -- [{id, ten, tc}] chụp lúc bấm
  viec text not null,
  trang_thai text not null default 'cho' check (trang_thai in ('cho','dang_chay','xong','loi','het_han')),
  ket_qua text,
  tao_boi uuid not null,
  tao_luc timestamptz not null default pg_catalog.now(),
  sua_luc timestamptz not null default pg_catalog.now()
);
create unique index if not exists khsx_tc_yeu_cau_dang_cho on public.khsx_tc_yeu_cau(ngay) where trang_thai in ('cho','dang_chay');
alter table public.khsx_tc_yeu_cau enable row level security;
revoke all on public.khsx_tc_yeu_cau from anon, authenticated;

create or replace function private.khsx_tc_het_han() returns void
language sql security definer set search_path = '' as $$
  update public.khsx_tc_yeu_cau set trang_thai='het_han', ket_qua='Máy không chạy trước khi hết ngày, chưa gửi phiếu.', sua_luc=pg_catalog.now()
   where trang_thai='cho' and (tao_luc at time zone 'Asia/Ho_Chi_Minh')::date < private.khsx_hom_nay_vn()
$$;

create or replace function private.khsx_tc_kiem_khoa(p_khoa text) returns void
language plpgsql stable security definer set search_path = '' as $$
declare v_hash text;
begin
  select hash into v_hash from private.khsx_sheet_khoa where ten='tang_ca';
  if v_hash is null or p_khoa is null or pg_catalog.length(p_khoa) < 16
     or pg_catalog.encode(extensions.digest(p_khoa,'sha256'),'hex') <> v_hash then
    raise exception using errcode='42501', message='OT_QUEUE_KEY_INVALID';
  end if;
end;
$$;
revoke all on function private.khsx_tc_het_han(), private.khsx_tc_kiem_khoa(text) from public, anon, authenticated;

-- App: chỉ chủ tài khoản. p_nv = [{id, tc}] đúng như hộp xác nhận đang hiện; lệch với điểm danh hiện tại thì từ chối.
create or replace function public.khsx_tc_yeu_cau_gui_v1(p_ngay date, p_nv jsonb, p_viec text) returns uuid
language plpgsql security definer set search_path = '' as $function$
declare v_actor uuid := (select auth.uid()); v_viec text := pg_catalog.btrim(coalesce(p_viec,'')); v_nv jsonb; v_id uuid;
begin
  if v_actor is null or not private.khsx_is_permission_owner(v_actor) then
    raise exception using errcode='42501', message='OT_REQUEST_FORBIDDEN';
  end if;
  if p_ngay is null or p_ngay > private.khsx_hom_nay_vn() then raise exception using errcode='22023', message='ATTENDANCE_DATE_INVALID'; end if;
  if pg_catalog.length(v_viec) not between 1 and 200 then raise exception using errcode='22023', message='OT_REQUEST_JOB_REQUIRED'; end if;
  select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',n.id,'ten',n.ten,'tc',d.tang_ca) order by n.ten, n.id) into v_nv
    from public.khsx_diem_danh d join public.khsx_diem_danh_nguoi n on n.id=d.nguoi_id
   where d.ngay=p_ngay and d.tang_ca is not null and private.khsx_dd_nhom(n.chuc_vu,n.to_lam) in ('mut','kho','quan_ly');
  if v_nv is null then raise exception using errcode='22023', message='OT_REQUEST_EMPTY'; end if;
  if (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(x->>'id',(x->>'tc')::int) order by x->>'id') from pg_catalog.jsonb_array_elements(v_nv) x)
     is distinct from
     (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(x->>'id',(x->>'tc')::int) order by x->>'id') from pg_catalog.jsonb_array_elements(p_nv) x) then
    raise exception using errcode='22023', message='OT_REQUEST_CHANGED';
  end if;
  perform private.khsx_tc_het_han();
  begin
    insert into public.khsx_tc_yeu_cau(ngay,nv,viec,tao_boi) values(p_ngay,v_nv,v_viec,v_actor) returning id into v_id;
  exception when unique_violation then
    raise exception using errcode='22023', message='OT_REQUEST_PENDING';
  end;
  return v_id;
end;
$function$;

create or replace function public.khsx_tc_yeu_cau_doc_v1(p_ngay date) returns jsonb
language plpgsql security definer set search_path = '' as $function$
declare v_actor uuid := (select auth.uid());
begin
  if v_actor is null or not private.khsx_is_permission_owner(v_actor) then
    raise exception using errcode='42501', message='OT_REQUEST_FORBIDDEN';
  end if;
  perform private.khsx_tc_het_han();
  return coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('trang_thai',y.trang_thai,'ket_qua',y.ket_qua,'tao_luc',y.tao_luc,'so_nguoi',pg_catalog.jsonb_array_length(y.nv)) order by y.tao_luc desc)
    from public.khsx_tc_yeu_cau y where y.ngay=p_ngay), '[]'::jsonb);
end;
$function$;

-- Máy: lấy đúng một yêu cầu đang chờ và đánh dấu đã nhận (không ai lấy trùng được).
create or replace function public.khsx_tc_yeu_cau_nhan_v1(p_khoa text) returns jsonb
language plpgsql security definer set search_path = '' as $function$
declare v_kq jsonb;
begin
  perform private.khsx_tc_kiem_khoa(p_khoa);
  perform private.khsx_tc_het_han();
  update public.khsx_tc_yeu_cau set trang_thai='dang_chay', sua_luc=pg_catalog.now()
   where id = (select id from public.khsx_tc_yeu_cau where trang_thai='cho' order by tao_luc limit 1 for update skip locked)
  returning pg_catalog.jsonb_build_object('id',id,'ngay',ngay,'nv',nv,'viec',viec,'tao_luc',tao_luc) into v_kq;
  return v_kq;
end;
$function$;

create or replace function public.khsx_tc_yeu_cau_bao_v1(p_khoa text, p_id uuid, p_trang_thai text, p_ket_qua text) returns void
language plpgsql security definer set search_path = '' as $function$
begin
  perform private.khsx_tc_kiem_khoa(p_khoa);
  if p_trang_thai not in ('xong','loi','het_han') then raise exception using errcode='22023', message='OT_REQUEST_STATE_INVALID'; end if;
  update public.khsx_tc_yeu_cau set trang_thai=p_trang_thai, ket_qua=pg_catalog.left(p_ket_qua,1000), sua_luc=pg_catalog.now()
   where id=p_id and trang_thai='dang_chay';
end;
$function$;

revoke all on function public.khsx_tc_yeu_cau_gui_v1(date,jsonb,text), public.khsx_tc_yeu_cau_doc_v1(date) from public, anon;
grant execute on function public.khsx_tc_yeu_cau_gui_v1(date,jsonb,text), public.khsx_tc_yeu_cau_doc_v1(date) to authenticated;
revoke all on function public.khsx_tc_yeu_cau_nhan_v1(text), public.khsx_tc_yeu_cau_bao_v1(text,uuid,text,text) from public;
grant execute on function public.khsx_tc_yeu_cau_nhan_v1(text), public.khsx_tc_yeu_cau_bao_v1(text,uuid,text,text) to anon, authenticated;
