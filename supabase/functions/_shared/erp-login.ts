// Đăng nhập ERP cho các hàm KHSX. Secret: ERP_USR + ERP_PWD (anh tự nhập), chưa có thì ERP_AUTH = "token key:secret".
export const coDangNhap = () => Boolean(Deno.env.get("ERP_AUTH") || (Deno.env.get("ERP_USR") && Deno.env.get("ERP_PWD")));

export const SITE = "https://platform.nguoithuanviet.com/api/method/";

// Trả header đăng nhập + hàm đăng xuất. Đăng nhập đúng MỘT lần, sai thì không thử lại (tránh ERP khóa tài khoản).
export async function dangNhap(): Promise<{ headers: Record<string, string>; thoat: () => Promise<void> }> {
  const usr = Deno.env.get("ERP_USR"), pwd = Deno.env.get("ERP_PWD");
  if (!usr || !pwd) return { headers: { Authorization: Deno.env.get("ERP_AUTH") ?? "" }, thoat: async () => {} };
  const res = await fetch(`${SITE}login`, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams({ usr, pwd }),
    signal: AbortSignal.timeout(45000),
  });
  const sid = res.headers.getSetCookie().find((c) => c.startsWith("sid="))?.split(";")[0];
  const message = (await res.json().catch(() => null))?.message;
  // Xác thực 2 lớp hoặc sai mật khẩu: không có "Logged In".
  if (!res.ok || message !== "Logged In" || !sid) throw new Error(`ERP_LOGIN_FAILED HTTP ${res.status}`);
  const headers = { Cookie: sid };
  return {
    headers,
    thoat: async () => {
      await fetch(`${SITE}logout`, { headers, signal: AbortSignal.timeout(15000) }).catch(() => {});
    },
  };
}
