// Hàm khsx-erp-plan đăng nhập bằng mật khẩu (giả lập, không gọi mạng): npx --yes deno run --no-check -A tools/check-erp-plan-login.ts
const env: Record<string, string> = {
  SUPABASE_URL: "http://sb.test", SUPABASE_SERVICE_ROLE_KEY: "s", SUPABASE_ANON_KEY: "a", TELEGRAM_BOT_TOKEN: "t",
  TELEGRAM_SESSION_SECRET: "x".repeat(40), KHSX_ALLOWED_ORIGINS: "http://app.test", ERP_USR: "u@test", ERP_PWD: "mat-khau-gia",
};
for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
let handler!: (r: Request) => Promise<Response>;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: typeof handler) => { handler = h; };
const goi: string[] = [];
let dungMatKhau = true, role = "quan_ly";
const tra = (d: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json", ...headers } });
globalThis.fetch = ((input: Request | string | URL, init?: RequestInit) => {
  const u = new URL(input instanceof Request ? input.url : String(input));
  if (u.host === "sb.test") {
    if (u.pathname.endsWith("/user")) return Promise.resolve(tra({ id: "u1" }));
    return Promise.resolve(tra([{ role, active: true }]));
  }
  const ten = u.pathname.split("/").pop()!.replace("lab_minh_kha.api.", "");
  const h = new Headers(init?.headers);
  goi.push(ten + (h.get("cookie") ? " +cookie" : ""));
  if (ten === "login") {
    return Promise.resolve(dungMatKhau
      ? tra({ message: "Logged In" }, 200, { "set-cookie": "sid=abc; Path=/; HttpOnly" })
      : tra({ message: "Incorrect" }, 401));
  }
  if (ten === "ds_ky") return Promise.resolve(tra({ message: [{ name: "K1", den_ngay: "2999-01-01" }] }));
  if (ten === "ke_hoach_xuong") {
    return Promise.resolve(tra({ message: { theo_ngay: [{ ngay: "2999-01-01", dong: [{ ma: "A", so_luong: 2 }] }], lenh_dem: {} } }));
  }
  if (ten === "ds_ban_soan") {
    return Promise.resolve(tra({ message: { dong: [{ to: "Foam", ngay: "2999-01-01", ma: "A", so_luong: 1, ycsx_gc: ["Bo góc"] }] } }));
  }
  return Promise.resolve(tra({ message: "ok" }));
}) as typeof fetch;

await import("../supabase/functions/khsx-erp-plan/index.ts");
const bam = () => handler(new Request("http://fn.test", { method: "POST", headers: { origin: "http://app.test", authorization: "Bearer x" } }));
const dung = (dk: boolean, ten: string) => { if (!dk) throw new Error("SAI: " + ten + " " + goi.join(",")); };

let r = await bam(), d = await r.json();
dung(r.status === 200 && d.rows.length === 1 && d.gc[0].gc === "Bo góc", "đọc được cả ghi chú YCSX");
dung(goi.join() === "login,ds_ky +cookie,ds_ban_soan +cookie,ke_hoach_xuong +cookie,logout +cookie", "thứ tự gọi");
dung(!JSON.stringify(d).includes("mat-khau-gia"), "không lộ mật khẩu");
goi.length = 0; dungMatKhau = false;
r = await bam(); d = await r.json();
dung(r.status === 502 && d.error === "ERP_LOGIN_FAILED" && goi.join() === "login", "sai mật khẩu: một lần, không thử lại");
goi.length = 0; role = "nhan_vien";
r = await bam();
dung(r.status === 403 && goi.length === 0, "không có quyền thì không đụng ERP");
console.log("PASS khsx-erp-plan đăng nhập");
