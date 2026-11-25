// Người hoàn thành mặc định theo tài khoản (migration 20261125100000) trên PGlite: mỗi tài khoản chỉ đọc / ghi dòng của mình.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const mig = f => fs.readFileSync(path.resolve(__dirname, '..', 'supabase', 'migrations', f), 'utf8');
const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b';
(async () => {
  const db = await PGlite.create();
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`);
  await db.exec(mig('20261125100000_nguoi_hoan_thanh_mac_dinh.sql'));
  await db.exec(mig('20261125100000_nguoi_hoan_thanh_mac_dinh.sql'));   // chạy lại không lỗi
  const q = (s, p) => db.query(s, p);
  const la = async (u, role = 'authenticated') => { await db.exec('reset role'); await db.exec(`set test.uid='${u || ''}'`); await db.exec(`set role ${role}`); };
  const loi = async f => { try { await f(); return ''; } catch (e) { return e.message; } };
  const doc = async () => (await q(`select cong_doan, worker_code, ten from public.khsx_nguoi_mac_dinh order by cong_doan`)).rows;
  const dat = (cd, ma, ten) => q(`select public.khsx_dat_nguoi_mac_dinh_v1($1,$2,$3)`, [cd, ma, ten]);

  // 1) đặt, đọc lại, đổi người
  await la(A);
  await dat('dong_goi', 'W-MT', 'Minh Thuận'); await dat('may', 'W-NH', 'Nhật Huy');
  assert.deepEqual(JSON.parse(JSON.stringify(await doc())), [{ cong_doan: 'dong_goi', worker_code: 'W-MT', ten: 'Minh Thuận' }, { cong_doan: 'may', worker_code: 'W-NH', ten: 'Nhật Huy' }]);
  await dat('dong_goi', 'W-TL', '  Tấn Lộc ');
  const dg = (await doc()).find(r => r.cong_doan === 'dong_goi'); assert.equal(dg.worker_code, 'W-TL'); assert.equal(dg.ten, 'Tấn Lộc', 'đổi người thì ghi đè một dòng, cắt khoảng trắng');
  assert.equal((await doc()).length, 2, 'mỗi công đoạn đúng một dòng');
  console.log('PASS đặt / đổi người mặc định, mỗi tài khoản một dòng cho mỗi công đoạn');

  // 2) tài khoản khác không thấy, không ghi đè được của người khác; ghi của mình không đụng dòng của A
  await la(B);
  assert.equal((await doc()).length, 0, 'B không đọc được dòng của A');
  await dat('dong_goi', 'W-VT', 'Văn Thái');
  assert.equal((await doc()).length, 1); assert.equal((await doc())[0].worker_code, 'W-VT');
  await la(A); assert.equal((await doc()).find(r => r.cong_doan === 'dong_goi').worker_code, 'W-TL', 'dòng của A không đổi khi B đặt');
  console.log('PASS mỗi tài khoản chỉ đọc và ghi dòng của mình');

  // 3) không ghi thẳng bảng, không xóa, khách và chưa đăng nhập bị chặn, dữ liệu sai bị chặn
  assert.match(await loi(() => q(`insert into public.khsx_nguoi_mac_dinh(user_id,cong_doan,worker_code,ten) values('${A}','may','x','y')`)), /permission denied/i, 'ghi thẳng bảng bị chặn');
  assert.match(await loi(() => q(`delete from public.khsx_nguoi_mac_dinh`)), /permission denied/i, 'không có thao tác xóa');
  assert.match(await loi(() => q(`update public.khsx_nguoi_mac_dinh set ten='z'`)), /permission denied/i);
  await la(null); assert.match(await loi(() => dat('may', 'a', 'b')), /DEFAULT_PERSON_FORBIDDEN/, 'chưa đăng nhập');
  await la(A, 'anon'); assert.match(await loi(() => dat('may', 'a', 'b')), /permission denied/i, 'khách (anon) không gọi được');
  assert.match(await loi(() => q(`select * from public.khsx_nguoi_mac_dinh`)), /permission denied/i, 'khách không đọc được');
  await la(A);
  assert.match(await loi(() => dat('dan', 'a', 'b')), /DEFAULT_PERSON_STAGE_INVALID/, 'chỉ May và Đóng gói');
  assert.match(await loi(() => dat(null, 'a', 'b')), /DEFAULT_PERSON_STAGE_INVALID/);
  assert.match(await loi(() => dat('may', '  ', 'b')), /DEFAULT_PERSON_INVALID/);
  assert.match(await loi(() => dat('may', 'a', '')), /DEFAULT_PERSON_INVALID/);
  assert.match(await loi(() => dat('may', 'x'.repeat(101), 'b')), /DEFAULT_PERSON_INVALID/);
  console.log('PASS chặn ghi thẳng bảng, xóa, khách / chưa đăng nhập, công đoạn lạ, tên trống hoặc quá dài');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
