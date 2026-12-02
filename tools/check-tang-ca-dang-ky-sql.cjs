// Đăng ký giờ tăng ca theo tháng (migration 20261201100000) chạy thật trên PGlite, kèm các migration điểm danh trước đó.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const mig=f=>fs.readFileSync(path.resolve(__dirname,'..','supabase','migrations',f),'utf8');
const A='00000000-0000-0000-0000-00000000000a', P='00000000-0000-0000-0000-00000000000b', N='00000000-0000-0000-0000-00000000000e';
(async()=>{
  const db=await PGlite.create();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema private;
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
    create table public.khsx_permissions(permission_key text primary key, display_name text, group_name text, description text, sort_order int);
    create table public.khsx_profiles(user_id uuid, telegram_user_id bigint, display_name text, active boolean);
    create table public.khsx_account_permissions(user_id uuid, permission_key text, granted_by uuid, granted_at timestamptz default now());
    create function private.khsx_is_permission_owner(p_user uuid default auth.uid()) returns boolean language sql security definer as $$ select p_user='${A}'::uuid $$;
    create function private.khsx_has_permission(p_key text, p_user uuid default auth.uid()) returns boolean language sql security definer as
      $$ select p_user='${A}'::uuid or exists(select 1 from public.khsx_account_permissions where user_id=p_user and permission_key=p_key) $$;
    grant usage on schema private, auth to authenticated; grant execute on function auth.uid() to authenticated;
    create table public.khsx_quarter_targets(year int, quarter int, target_qty int, work_dates date[]);
    create table public.khsx_orders(id text primary key, production_date date, deleted_at timestamptz, is_warranty boolean default false, is_drop boolean default false, is_ghost boolean default false);
    insert into public.khsx_profiles values('${A}',1,'Tùng',true),('${P}',2,'Phước',true),('${N}',5,'Không quyền',true);`);
  for(const f of ['20260928090000_giao_viec.sql','20260929090000_giao_viec_quyen_bot.sql','20260930090000_giao_viec_doc_so_viec.sql',
                  '20261002090000_giao_viec_tieu_de_sua_viec.sql','20261002120000_sua_viec_dang_lam.sql',
                  '20261005090000_diem_danh_phat_sua.sql','20261005120000_diem_danh_chuc_vu.sql','20261005140000_diem_danh_sua_quyen_doc.sql',
                  '20261005160000_diem_danh_to_phu_kho_ho_tro.sql','20261007090000_diem_danh_ghi_chu.sql','20261008090000_phat_sua_hoan_tac.sql',
                  '20261009090000_phat_sua_khoang_chua.sql','20261009120000_diem_danh_tang_ca.sql','20261012180000_diem_danh_bo_khoa_phat_sua.sql',
                  '20261028090000_lich_quy_khoang_tuy_chinh.sql','20261030100000_gio_cong_theo_to.sql','20261103100000_diem_danh_nhom_quyen.sql',
                  '20261109100000_diem_danh_ho_tro.sql','20261116100000_diem_danh_ho_tro_den.sql']) await db.exec(mig(f));
  await db.exec(`create or replace function private.khsx_hom_nay_vn() returns date language sql stable as $$ select current_setting('test.hn')::date $$;`);
  await db.exec(mig('20261201100000_tang_ca_dang_ky.sql'));
  await db.exec(mig('20261201100000_tang_ca_dang_ky.sql'));   // chạy lại không lỗi
  const q=(s,p)=>db.query(s,p), la=u=>db.exec(`set test.uid='${u}'`);
  const loi=async f=>{ try{ await f(); return ''; }catch(e){ return e.message; } };
  await db.exec(`set test.hn='2026-12-10'`);
  await db.exec(`insert into public.khsx_account_permissions(user_id,permission_key) values('${P}','diem_danh_mut')`);

  await la(A);
  const them=async(ten,cv,to)=>{ const id=(await q(`select public.khsx_diem_danh_them_nguoi_v1($1) id`,[ten])).rows[0].id; await q(`select public.khsx_diem_danh_dat_chuc_vu_v1($1,$2,$3)`,[id,cv,to]); return id; };
  const an=await them('An','Công nhân','Tổ dán 1'), phuoc=await them('Phước','Tổ trưởng sản xuất',null), tung=await them('Tùng','Trưởng Nhóm',null),
        trieu=await them('Triều','Thủ kho',null), pk=await them('Phụ kho 1','Công nhân','Phụ kho'), may=await them('May 1','Công nhân','May áo niệm');
  const tick=async(id,ngay,gio)=>{ await q(`select public.khsx_diem_danh_ghi_v3($1,$2,true,true,false,false,null,null)`,[id,ngay]); if(gio) await q(`select public.khsx_diem_danh_tang_ca_v1($1,$2,$3)`,[id,ngay,gio]); };

  // 1) Phân nhóm: mút gồm công nhân tổ mút + Phước + Tùng; kho gồm phụ kho + Triều; May xưởng không tính
  for(const [cv,to,nh] of [['Công nhân','Tổ dán 3','mut'],['Công nhân','Tổ may','mut'],['Công nhân','Hỗ trợ','mut'],['Trưởng Nhóm',null,'mut'],['Tổ trưởng sản xuất',null,'mut'],
                           ['Thủ kho',null,'kho'],['Công nhân','Phụ kho','kho'],['Công nhân','May áo niệm',null],['Tổ trưởng may',null,null]]){
    const r=(await q(`select private.khsx_tc_nhom($1,$2) n`,[cv,to])).rows[0].n; assert.equal(r,nh,`${cv}/${to}`); }
  console.log('PASS phân nhóm: mút = tổ mút + Phước + Tùng, kho = phụ kho + Triều, May xưởng ngoài hạn mức');

  // 2) Tháng chưa đăng ký: trả dang_ky=false, giờ đã dùng vẫn tính
  await tick(an,'2026-12-02',3); await tick(phuoc,'2026-12-02',2); await tick(tung,'2026-12-03',1);
  await tick(trieu,'2026-12-02',3); await tick(pk,'2026-12-03',2); await tick(may,'2026-12-02',3);   // May xưởng: không tính
  await tick(an,'2026-11-30',3);                                                                    // tháng khác: không tính
  let r=(await q(`select public.khsx_tang_ca_dang_ky_doc_v1('2026-12-15') j`)).rows[0].j;
  assert.deepEqual({dk:r.dang_ky,m:r.gio_mut,k:r.gio_kho,dm:r.dung_mut,dk2:r.dung_kho,t:r.thang},{dk:false,m:null,k:null,dm:6,dk2:5,t:'2026-12-01'});
  console.log('PASS đọc tháng chưa đăng ký: đã dùng mút 6, kho 5; May xưởng và tháng khác không tính');

  // 3) Chỉ chủ tài khoản đăng ký; người khác (kể cả có quyền điểm danh) bị từ chối
  await la(P); assert.match(await loi(()=>q(`select public.khsx_tang_ca_dang_ky_ghi_v1('2026-12-01',100,30)`)),/OT_REGISTER_FORBIDDEN/);
  await la(N); assert.match(await loi(()=>q(`select public.khsx_tang_ca_dang_ky_ghi_v1('2026-12-01',100,30)`)),/OT_REGISTER_FORBIDDEN/);
  await la(A);
  assert.match(await loi(()=>q(`select public.khsx_tang_ca_dang_ky_ghi_v1('2026-12-01',-1,30)`)),/violates check|OT_HOURS_INVALID/);
  assert.match(await loi(()=>q(`select public.khsx_tang_ca_dang_ky_ghi_v1('2026-12-01',null,30)`)),/OT_HOURS_INVALID/);
  assert.match(await loi(()=>q(`select public.khsx_tang_ca_dang_ky_ghi_v1(null,10,30)`)),/OT_MONTH_INVALID/);
  console.log('PASS đăng ký: chỉ chủ tài khoản; số âm / rỗng / tháng rỗng bị từ chối');

  // 4) Ghi, đọc lại, sửa đè; ngày bất kỳ trong tháng quy về ngày 1
  await q(`select public.khsx_tang_ca_dang_ky_ghi_v1('2026-12-17',5,4)`);
  r=(await q(`select public.khsx_tang_ca_dang_ky_doc_v1('2026-12-01') j`)).rows[0].j;
  assert.deepEqual({dk:r.dang_ky,m:r.gio_mut,k:r.gio_kho,dm:r.dung_mut,dk2:r.dung_kho},{dk:true,m:5,k:4,dm:6,dk2:5});   // đã dùng 6 > 5 và 5 > 4: app sẽ cảnh báo
  await q(`select public.khsx_tang_ca_dang_ky_ghi_v1('2026-12-01',200,40)`);
  r=(await q(`select public.khsx_tang_ca_dang_ky_doc_v1('2026-12-31') j`)).rows[0].j; assert.equal(r.gio_mut,200); assert.equal(r.gio_kho,40);
  assert.equal(+(await q(`select count(*) c from public.khsx_tang_ca_dang_ky`)).rows[0].c,1,'ngày nào trong tháng cũng chung một dòng');
  console.log('PASS ghi / đọc lại / sửa đè: một dòng mỗi tháng');

  // 5) Đọc: người có quyền điểm danh đọc được, không quyền thì không; bảng không đọc trực tiếp
  await la(P); r=(await q(`select public.khsx_tang_ca_dang_ky_doc_v1('2026-12-01') j`)).rows[0].j; assert.equal(r.gio_mut,200);
  await la(N); assert.match(await loi(()=>q(`select public.khsx_tang_ca_dang_ky_doc_v1('2026-12-01')`)),/ATTENDANCE_FORBIDDEN/);
  await db.exec(`set role authenticated`);
  assert.match(await loi(()=>q(`select * from public.khsx_tang_ca_dang_ky`)),/permission denied/);
  await db.exec(`reset role`);
  console.log('PASS đọc: có quyền điểm danh mới đọc; bảng không đọc trực tiếp');
  console.log('OK check-tang-ca-dang-ky-sql');
})().catch(e=>{ console.error(e); process.exit(1); });
