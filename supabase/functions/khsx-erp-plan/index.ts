// Đọc KHSX tổ Foam từ Lab trên ERP. Chỉ đọc, không ghi ERP.
// Hôm nay (và đã qua): chỉ lệnh đã Xác nhận. Ngày tương lai còn lệnh Nháp: lấy cả bản soạn (anh chốt 29/12/2026).
// Secret: ERP_USR + ERP_PWD (anh tự nhập trên Supabase, chốt 30/12/2026): hàm đăng nhập, đọc Lab, đăng xuất. Không lưu phiên, không in ra.
// Chưa đặt hai mục đó thì dùng ERP_AUTH = "token <api_key>:<api_secret>".
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { adminClient, cors, json, originAllowed, publicClient, runtimeReady } from "../_shared/khsx-telegram-v121.ts";
import { coDangNhap, dangNhap } from "../_shared/erp-login.ts";

const SITE = "https://platform.nguoithuanviet.com/api/method/";

async function erp(headers: Record<string, string>, method: string, params: Record<string, string> = {}) {
  const res = await fetch(`${SITE}lab_minh_kha.api.${method}?${new URLSearchParams(params)}`, {
    headers: { ...headers, Accept: "application/json" },
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error(`${method} HTTP ${res.status}`);
  return (await res.json()).message;
}

// Cùng luật với khsx_reconcile_sheet_plan: Quản lý, hoặc Quản lý 2 được cấp khsx_sync_source.
async function allowed(authorization: string) {
  const user = (await publicClient(authorization).auth.getUser(authorization.slice(7))).data.user;
  if (!user) return false;
  const admin = adminClient();
  const p = (await admin.from("khsx_profiles").select("role,active").eq("user_id", user.id).maybeSingle()).data;
  if (!p?.active) return false;
  if (p.role === "quan_ly") return true;
  if (p.role !== "quan_ly_2") return false;
  const q = await admin.from("khsx_account_permissions").select("permission_key")
    .eq("user_id", user.id).eq("permission_key", "khsx_sync_source");
  return !!q.data?.length;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req, true) });
  if (req.method !== "POST") return json(req, { error: "METHOD_NOT_ALLOWED" }, 405, true);
  if (!originAllowed(req)) return json(req, { error: "ORIGIN_NOT_ALLOWED" }, 403, true);
  if (!runtimeReady() || !coDangNhap()) return json(req, { error: "SERVER_NOT_CONFIGURED" }, 503, true);
  const authorization = req.headers.get("authorization") ?? "";
  if (!authorization.toLowerCase().startsWith("bearer ") || !await allowed(authorization)) {
    return json(req, { error: "FORBIDDEN" }, 403, true);
  }
  let thoat = async () => {};
  try {
    const phien = await dangNhap();
    thoat = phien.thoat;
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // giờ Việt Nam
    const weeks = ((await erp(phien.headers, "ds_ky")) as { name: string; den_ngay: string }[]).filter((k) => k.den_ngay >= today);
    const rows: Record<string, unknown>[] = [];
    const draft: Record<string, number> = {}; // ngày -> số lệnh còn Nháp
    const tam = new Set<string>(); // ngày lấy theo bản soạn, còn có thể đổi
    const dmy = (iso: string) => iso.split("-").reverse().join("/");
    const push = (iso: string, r: Record<string, unknown>) => rows.push({
      date: dmy(iso), ma: r.ma, dong: r.dong_ngan ?? "", ngang: String(r.ngang ?? ""),
      dai: String(r.dai ?? ""), day: String(r.day ?? ""), so_luong: Number(r.so_luong) || 0,
      ghi_chu: String(r.ghi_chu ?? ""),
    });
    // Ghi chú YCSX (ycsx_gc) nằm ở bản soạn, tách khỏi ghi_chu của dòng (anh chốt 31/12/2026).
    const gc: Record<string, unknown>[] = [];
    for (const week of weeks) {
      const soan = ((await erp(phien.headers, "ds_ban_soan", { ky: week.name })).dong ?? []) as Record<string, unknown>[];
      for (const r of soan) {
        const chu = ([] as unknown[]).concat(r.ycsx_gc ?? []).filter(Boolean).join(" · ");
        if (r.to !== "Foam" || String(r.ngay) < today || !chu) continue;
        gc.push({
          date: dmy(String(r.ngay)), ma: r.ma, ngang: String(r.ngang ?? ""), dai: String(r.dai ?? ""),
          day: String(r.day ?? ""), so_luong: Number(r.so_luong) || 0, gc: chu,
        });
      }
      const plan = await erp(phien.headers, "ke_hoach_xuong", { ky: week.name, to: "Foam" });
      const future = new Set<string>();
      for (const [key, v] of Object.entries((plan.lenh_dem ?? {}) as Record<string, { nhap: number }>)) {
        const [ngay] = key.split("|");
        if (ngay < today || !v.nhap) continue;
        draft[dmy(ngay)] = v.nhap;
        if (ngay > today) future.add(ngay);
      }
      for (const day of plan.theo_ngay ?? []) {
        if (day.ngay < today || future.has(day.ngay)) continue;
        for (const r of day.dong) push(day.ngay, r);
      }
      if (!future.size) continue;
      // Bản soạn là danh sách đủ (gồm cả dòng đã Xác nhận), đã đối chiếu khớp 28-29/12.
      for (const r of soan) {
        if (r.to !== "Foam" || !future.has(String(r.ngay))) continue;
        push(String(r.ngay), r);
        tam.add(dmy(String(r.ngay)));
      }
    }
    return json(req, { ok: true, rows, draft, tam: [...tam], gc }, 200, true);
  } catch (error) {
    console.error("ERP_PLAN_FAILED", String(error));
    const dn = String(error).includes("ERP_LOGIN_FAILED");
    return json(req, { error: dn ? "ERP_LOGIN_FAILED" : "ERP_READ_FAILED" }, 502, true);
  } finally {
    await thoat();
  }
});
