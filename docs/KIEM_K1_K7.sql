-- K1–K7: chỉ đọc, không sửa dữ liệu. Dán cả file vào Supabase > SQL Editor > Run.
with
td as (
  select p.order_id, p.work_date, p.stage::text as stage, p.kpi_team::text as kpi_team, p.quantity
  from public.khsx_stage_progress p
  join public.khsx_orders o on o.id = p.order_id and o.deleted_at is null
),
k1 as (
  select count(*) as so_o, coalesce(max(work_date)::text,'-') as gan_nhat
  from (select order_id, work_date, stage from td where quantity > 0
        group by 1,2,3 having count(*) > 1) x
),
k3 as (
  select count(distinct c.worker_id) as nguoi, coalesce(sum(c.quantity),0) as tam, coalesce(max(c.work_date)::text,'-') as gan_nhat
  from public.khsx_stage_credits c
  join public.khsx_orders o on o.id = c.order_id and o.deleted_at is null
  left join public.khsx_workers w on w.id = c.worker_id
  where w.active is not true and c.quantity > 0 and c.stage in ('may','dong_goi')
),
cong as (
  select order_id, work_date, stage::text as stage, kpi_team::text as kpi_team, sum(quantity) as q
  from public.khsx_stage_credits group by 1,2,3,4
),
k4 as (
  select count(*) filter (where td.quantity > coalesce(c.q,0)) as o_thieu,
    coalesce(sum(td.quantity - coalesce(c.q,0)) filter (where td.quantity > coalesce(c.q,0)),0) as tam_thieu,
    count(*) filter (where td.quantity < coalesce(c.q,0)) as o_thua,
    coalesce(sum(coalesce(c.q,0) - td.quantity) filter (where td.quantity < coalesce(c.q,0)),0) as tam_thua
  from td left join cong c using (order_id, work_date, stage, kpi_team)
  where td.stage in ('may','dong_goi') and td.work_date >= current_date - 30
),
k5 as (
  select count(*) as co_ham, coalesce(bool_or(p.prosrc like '%khsx_dd_nhom%'),false) as co_loc
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'khsx_gio_cong_theo_to_v1'
),
lan as (
  select stage::text as stage, completed_by_worker_id as nguoi, applied_quantity as sl,
    lag(applied_quantity) over o as sl_truoc, lag(completed_by_worker_id) over o as nguoi_truoc,
    order_id||'|'||work_date||'|'||stage||'|'||kpi_team as o_nhap
  from public.khsx_stage_operations
  where stage in ('may','dong_goi') and work_date >= current_date - 60
  window o as (partition by order_id, work_date, stage, kpi_team order by received_at, operation_id)
),
moi_o as (
  select stage, o_nhap,
    coalesce(bool_or(nguoi <> nguoi_truoc and sl > sl_truoc),false) as lam_chung,
    coalesce(bool_or(nguoi <> nguoi_truoc and sl = sl_truoc),false) as chi_doi_ten,
    coalesce(bool_or(sl < sl_truoc),false) as co_giam,
    coalesce(sum(sl_truoc) filter (where nguoi <> nguoi_truoc and sl > sl_truoc),0) as tam_chuyen
  from lan group by 1,2
),
k7 as (
  select count(*) as tong, count(*) filter (where lam_chung) as chung, count(*) filter (where chi_doi_ten) as doi_ten,
    count(*) filter (where co_giam) as giam, count(*) filter (where lam_chung and co_giam) as chung_giam,
    coalesce(sum(tam_chuyen),0) as tam
  from moi_o
)
select 'K1' as ma, 'Một đơn cùng ngày, cùng công đoạn bị ghi cho nhiều tổ' as kiem_tra,
  so_o||' ô · gần nhất '||gan_nhat as ket_qua from k1
union all select 'K2+K7', 'Hai người làm chung một ô (60 ngày)',
  chung||' / '||tong||' ô · '||tam||' tấm của người trước bị chuyển · '||chung_giam||' ô vừa chung vừa giảm số · '||doi_ten||' ô chỉ đổi tên · '||giam||' ô có giảm số' from k7
union all select 'K3', 'Công của người đã khóa, không hiện ở trang Lương',
  nguoi||' người · '||tam||' tấm · gần nhất '||gan_nhat from k3
union all select 'K4', 'Tiến độ lệch công từng người (30 ngày)',
  o_thieu||' ô thiếu công ('||tam_thieu||' tấm) · '||o_thua||' ô thừa công ('||tam_thua||' tấm)' from k4
union all select 'K5', 'Giờ công toàn xưởng có loại xưởng may',
  case when co_ham = 0 then 'Không thấy hàm' when co_loc then 'CÓ loại: bình thường' else 'KHÔNG loại: năng suất đang bị thấp' end from k5
union all select 'K6', 'Số dòng app đang tải',
  (select count(*) from public.khsx_orders)||' đơn · '||(select count(*) from public.khsx_stage_progress)||' dòng tiến độ · '||(select count(*) from public.khsx_stage_credits)||' dòng công'
order by 1;
