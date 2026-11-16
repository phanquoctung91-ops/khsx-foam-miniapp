// Điểm danh: NƠI đi hỗ trợ theo buổi (migration 20261116100000) chạy thật trên PGlite, kèm các migration trước đó.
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
                  '20261028090000_lich_quy_khoang_tuy_chinh.sql','20261030100000_gio_cong_theo_to.sql']) await db.exec(mig(f));
  await db.exec(`create or replace function private.khsx_hom_nay_vn() returns date language sql stable as $$ select current_setting('test.hn')::date $$;`);
  const q=(s,p)=>db.query(s,p), la=u=>db.exec(`set test.uid='${u}'`);
  const loi=async f=>{ try{ await f(); return ''; }catch(e){ return e.message; } };
  await db.exec(`set test.hn='2026-11-16'`);
  await db.exec(`insert into public.khsx_account_permissions(user_id,permission_key) values('${P}','diem_danh')`);
  await db.exec(mig('20261103100000_diem_danh_nhom_quyen.sql'));
  await db.exec(mig('20261109100000_diem_danh_ho_tro.sql'));
  await db.exec(mig('20261116100000_diem_danh_ho_tro_den.sql'));
  await db.exec(mig('20261116100000_diem_danh_ho_tro_den.sql'));   // chạy lại không lỗi
  await db.exec(`insert into public.khsx_account_permissions(user_id,permission_key) values('${P}','diem_danh_mut')`);

  await la(A);
  const them=async(ten,cv,to)=>{ const id=(await q(`select public.khsx_diem_danh_them_nguoi_v1($1) id`,[ten])).rows[0].id; await q(`select public.khsx_diem_danh_dat_chuc_vu_v1($1,$2,$3)`,[id,cv,to]); return id; };
  const an=await them('An','Công nhân','Tổ dán 1'), binh=await them('Bình','Công nhân','Tổ dán 1'), may=await them('May 1','Công nhân','May áo niệm');
  const dong=async(id,d)=>(await q(`select sang,chieu,ho_tro_sang hs,ho_tro_chieu hc,ho_tro_sang_den ds,ho_tro_chieu_den dc,tang_ca from public.khsx_diem_danh where nguoi_id=$1 and ngay=$2`,[id,d])).rows[0];
  const v3=(id,d,s,c,hs,hc,ds,dc)=>q(`select public.khsx_diem_danh_ghi_v3($1,$2,$3,$4,$5,$6,$7,$8)`,[id,d,s,c,hs,hc,ds,dc]);

  // 1) Ghi nơi hỗ trợ
  await la(P);
  await v3(an,'2026-11-10',true,true,true,true,'Tổ dán 2','Tổ may');
  let r=await dong(an,'2026-11-10'); assert.deepEqual({...r},{sang:true,chieu:true,hs:true,hc:true,ds:'Tổ dán 2',dc:'Tổ may',tang_ca:null});
  await v3(an,'2026-11-11',true,true,true,false,null,null);                      // hỗ trợ chưa chọn nơi: vẫn lưu được
  r=await dong(an,'2026-11-11'); assert.equal(r.hs,true); assert.equal(r.ds,null);
  await v3(an,'2026-11-12',true,true,false,true,null,'Kho bán hàng');            // nơi ngoài Mút/May
  assert.equal((await dong(an,'2026-11-12')).dc,'Kho bán hàng');
  console.log('PASS ghi v3: nơi theo từng buổi, để trống được, nơi ngoài Mút/May được');

  // 2) Từ chối: nơi lạ, nơi khi buổi không hỗ trợ, hỗ trợ khi vắng buổi, ngày tương lai, không quyền, ngoài nhóm
  assert.match(await loi(()=>v3(an,'2026-11-10',true,true,true,false,'Tổ lạ',null)),/ATTENDANCE_SUPPORT_TARGET_INVALID/);
  assert.match(await loi(()=>v3(an,'2026-11-10',true,true,false,false,'Tổ dán 2',null)),/ATTENDANCE_SUPPORT_TARGET_INVALID/,'nơi mà buổi không hỗ trợ');
  assert.match(await loi(()=>v3(an,'2026-11-10',true,false,false,true,null,'Tổ dán 2')),/ATTENDANCE_SUPPORT_NEEDS_PRESENT/);
  assert.match(await loi(()=>v3(an,'2026-11-17',true,true,true,false,'Tổ dán 2',null)),/ATTENDANCE_DATE_INVALID/);
  assert.match(await loi(()=>v3(may,'2026-11-10',true,true,true,false,'Tổ dán 2',null)),/ATTENDANCE_FORBIDDEN/,'Phước chỉ có quyền nhóm Mút, người May xưởng thì không');
  await la(N); assert.match(await loi(()=>v3(an,'2026-11-10',true,true,true,false,'Tổ dán 2',null)),/ATTENDANCE_FORBIDDEN/);
  console.log('PASS v3 từ chối: nơi lạ, nơi khi buổi không hỗ trợ, hỗ trợ khi vắng buổi, ngày tương lai, ngoài nhóm, không quyền');

  // 3) Bản cũ v1/v2 không làm hỏng ràng buộc: bỏ hỗ trợ thì nơi mất theo, còn hỗ trợ thì nơi giữ
  await la(P);
  await v3(binh,'2026-11-10',true,true,true,true,'Tổ dán 2','Tổ may');
  await q(`select public.khsx_diem_danh_ghi_v2($1,'2026-11-10',true,true,true,false)`,[binh]);          // v2: bỏ hỗ trợ chiều
  r=await dong(binh,'2026-11-10'); assert.deepEqual({ds:r.ds,dc:r.dc,hs:r.hs,hc:r.hc},{ds:'Tổ dán 2',dc:null,hs:true,hc:false},'v2: nơi sáng giữ, nơi chiều mất');
  await q(`select public.khsx_diem_danh_ghi_v1($1,'2026-11-10',false,true)`,[binh]);                    // v1: vắng sáng
  r=await dong(binh,'2026-11-10'); assert.deepEqual({ds:r.ds,hs:r.hs,sang:r.sang},{ds:null,hs:false,sang:false},'v1: vắng buổi thì cờ và nơi hỗ trợ buổi đó mất');
  await q(`select public.khsx_diem_danh_ghi_v1($1,'2026-11-10',false,false)`,[binh]);
  assert.equal((await q(`select count(*)::int n from public.khsx_diem_danh where nguoi_id=$1`,[binh])).rows[0].n,0);
  // ràng buộc cột tự chặn dữ liệu sai nếu ai ghi thẳng
  assert.match(await loi(()=>db.exec(`insert into public.khsx_diem_danh(nguoi_id,ngay,sang,chieu,ho_tro_sang_den) values('${binh}','2026-11-09',true,true,'Tổ dán 2')`)),/hop_le|check/i);
  assert.match(await loi(()=>db.exec(`insert into public.khsx_diem_danh(nguoi_id,ngay,sang,chieu,ho_tro_sang,ho_tro_sang_den) values('${binh}','2026-11-09',true,true,true,'Nơi lạ')`)),/hop_le|check/i);
  console.log('PASS v1/v2 vẫn dùng được (nơi bỏ theo cờ hỗ trợ); ràng buộc cột chặn nơi lạ và nơi khi không hỗ trợ');

  // 4) Giờ nhận hỗ trợ theo ngày và nơi
  await la(P);
  await v3(binh,'2026-11-10',true,true,true,true,'Tổ dán 2','Tổ dán 2');           // cả ngày đến Dán 2
  await v3(an,'2026-11-10',true,true,true,true,'Tổ dán 2','Tổ may');               // sáng Dán 2, chiều May (Mút)
  await q(`select public.khsx_diem_danh_tang_ca_v1($1,'2026-11-10',2::smallint)`,[binh]);   // tăng ca của người hỗ trợ trọn ngày
  const cong=await la(A);
  const nhan=(await q(`select public.khsx_ho_tro_nhan_v1('2026-11-01','2026-11-30') j`)).rows[0].j;
  const dong1=Object.fromEntries(nhan.filter(x=>x.ngay==='2026-11-10').map(x=>[x.den,x]));
  assert.deepEqual({...dong1['Tổ dán 2']},{ngay:'2026-11-10',den:'Tổ dán 2',nguoi:2,sang:2,chieu:1,tang_ca:2},'Dán 2: An sáng, Bình cả ngày, tăng ca của Bình');
  assert.deepEqual({...dong1['Tổ may']},{ngay:'2026-11-10',den:'Tổ may',nguoi:1,sang:0,chieu:1,tang_ca:0},'Tổ may: An buổi chiều');
  assert.ok(!nhan.some(x=>x.ngay==='2026-11-11'),'buổi chưa chọn nơi không cộng cho ai');
  assert.ok(nhan.some(x=>x.ngay==='2026-11-12'&&x.den==='Kho bán hàng'&&x.chieu===1),'nơi ngoài Mút/May vẫn có dòng để ghi nhận');
  assert.equal((await q(`select public.khsx_ho_tro_nhan_v1('2026-11-11','2026-11-11') j`)).rows[0].j.length,0,'ngày khác không có');
  assert.equal(nhan.length,3,'3 dòng: Dán 2 và Tổ may ngày 10, Kho bán hàng ngày 12');
  console.log('PASS khsx_ho_tro_nhan_v1: gom theo ngày và nơi, tăng ca người hỗ trợ trọn ngày đi theo nơi buổi chiều, chưa chọn nơi thì bỏ');

  // 5) Hàm giờ công tổ gốc cũ vẫn chạy như trước
  await db.exec(`set test.hn='2026-11-16'`);
  const gc=(await q(`select public.khsx_gio_cong_theo_to_v1('2026-11-10','2026-11-10') j`)).rows[0].j;
  const d1=gc.find(x=>x.nhom==='Tổ dán 1'); assert.ok(d1&&d1.ht_sang>=2&&d1.nguoi_ht>=1,'tổ gốc vẫn tách buổi hỗ trợ như cũ');
  console.log('PASS giờ công tổ gốc (khsx_gio_cong_theo_to_v1) không đổi');
})().catch(e=>{ console.error('FAIL',e); process.exit(1); });
