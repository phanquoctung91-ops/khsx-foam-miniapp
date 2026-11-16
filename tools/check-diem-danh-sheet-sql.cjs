// Hàm đọc điểm danh cho trang tính (khsx_diem_danh_sheet_v1) trả thêm NƠI đi hỗ trợ (migration 20261116110000), chạy trên PGlite.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const mig=f=>fs.readFileSync(path.resolve(__dirname,'..','supabase','migrations',f),'utf8');
const A='00000000-0000-0000-0000-00000000000a';
(async()=>{
  const db=await PGlite.create();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema private; create schema extensions;
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
    create function extensions.digest(t text, a text) returns bytea language sql immutable as $$ select sha256(convert_to(t,'UTF8')) $$;
    create table public.khsx_permissions(permission_key text primary key, display_name text, group_name text, description text, sort_order int);
    create table public.khsx_profiles(user_id uuid, telegram_user_id bigint, display_name text, active boolean);
    create table public.khsx_account_permissions(user_id uuid, permission_key text, granted_by uuid, granted_at timestamptz default now());
    create function private.khsx_is_permission_owner(p_user uuid default auth.uid()) returns boolean language sql security definer as $$ select p_user='${A}'::uuid $$;
    create function private.khsx_has_permission(p_key text, p_user uuid default auth.uid()) returns boolean language sql security definer as
      $$ select p_user='${A}'::uuid or exists(select 1 from public.khsx_account_permissions where user_id=p_user and permission_key=p_key) $$;
    grant usage on schema private, auth to authenticated; grant execute on function auth.uid() to authenticated;
    create table public.khsx_quarter_targets(year int, quarter int, target_qty int, work_dates date[]);
    create table public.khsx_orders(id text primary key, production_date date, deleted_at timestamptz, is_warranty boolean default false, is_drop boolean default false, is_ghost boolean default false);
    insert into public.khsx_profiles values('${A}',1,'Tùng',true);`);
  for(const f of ['20260928090000_giao_viec.sql','20260929090000_giao_viec_quyen_bot.sql','20260930090000_giao_viec_doc_so_viec.sql',
                  '20261002090000_giao_viec_tieu_de_sua_viec.sql','20261002120000_sua_viec_dang_lam.sql',
                  '20261005090000_diem_danh_phat_sua.sql','20261005120000_diem_danh_chuc_vu.sql','20261005140000_diem_danh_sua_quyen_doc.sql',
                  '20261005160000_diem_danh_to_phu_kho_ho_tro.sql','20261007090000_diem_danh_ghi_chu.sql','20261008090000_phat_sua_hoan_tac.sql',
                  '20261009090000_phat_sua_khoang_chua.sql','20261009120000_diem_danh_tang_ca.sql','20261012180000_diem_danh_bo_khoa_phat_sua.sql',
                  '20261028090000_lich_quy_khoang_tuy_chinh.sql','20261030100000_gio_cong_theo_to.sql','20261103100000_diem_danh_nhom_quyen.sql']) await db.exec(mig(f));
  await db.exec(`create or replace function private.khsx_hom_nay_vn() returns date language sql stable as $$ select current_setting('test.hn')::date $$;`);
  await db.exec(`alter table public.khsx_diem_danh_nguoi add column if not exists an_tu_ngay date;`);   // do migration 20261104 thêm ở production
  await db.exec(mig('20261109100000_diem_danh_ho_tro.sql'));
  await db.exec(mig('20261111100000_diem_danh_trang_tinh.sql'));
  await db.exec(mig('20261116100000_diem_danh_ho_tro_den.sql'));
  await db.exec(mig('20261116110000_diem_danh_sheet_noi_ho_tro.sql'));
  const q=(s,p)=>db.query(s,p), la=u=>db.exec(`set test.uid='${u}'`);
  const KHOA='khoa-thu-nghiem-0123456789';
  await db.exec(`insert into private.khsx_sheet_khoa(ten,hash) values('diem_danh', encode(sha256(convert_to('${KHOA}','UTF8')),'hex'))`);
  await db.exec(`set test.hn='2026-11-16'`); await la(A);
  const them=async(ten,to)=>{ const id=(await q(`select public.khsx_diem_danh_them_nguoi_v1($1) id`,[ten])).rows[0].id; await q(`select public.khsx_diem_danh_dat_chuc_vu_v1($1,'Công nhân',$2)`,[id,to]); return id; };
  const an=await them('An','Tổ dán 1');
  await q(`select public.khsx_diem_danh_ghi_v3($1,'2026-11-10',true,true,true,false,'Tổ dán 2',null)`,[an]);

  const goi=async khoa=>(await q(`select public.khsx_diem_danh_sheet_v1($1,'2026-11-01','2026-11-30') j`,[khoa])).rows[0].j;
  const j=await goi(KHOA), d=j.diem_danh.find(x=>x.nguoi_id===an);
  assert.deepEqual(Object.keys(j).sort(),['diem_danh','ghi_chu','nguoi','phat_sua']);
  assert.equal(d.ho_tro_sang,true); assert.equal(d.ho_tro_sang_den,'Tổ dán 2'); assert.equal(d.ho_tro_chieu_den,null,'buổi chiều ở tổ thì không có nơi');
  for(const k of ['nguoi_id','ngay','sang','chieu','tang_ca','ho_tro_sang','ho_tro_chieu','ho_tro_sang_den','ho_tro_chieu_den']) assert.ok(k in d,'thiếu trường '+k);
  assert.equal(j.nguoi.find(x=>x.id===an).to_lam,'Tổ dán 1');
  console.log('PASS khsx_diem_danh_sheet_v1: trả thêm ho_tro_sang_den / ho_tro_chieu_den, các trường cũ giữ nguyên');
  const loi=async f=>{ try{ await f(); return ''; }catch(e){ return e.message; } };
  assert.match(await loi(()=>goi('sai-khoa-sai-khoa-sai')),/SHEET_KEY_INVALID/);
  assert.match(await loi(()=>q(`select public.khsx_diem_danh_sheet_v1($1,'2026-12-01','2026-11-01')`,[KHOA])),/SHEET_RANGE_INVALID/);
  console.log('PASS vẫn chặn khóa sai và khoảng ngày sai');
})().catch(e=>{ console.error('FAIL',e); process.exit(1); });
