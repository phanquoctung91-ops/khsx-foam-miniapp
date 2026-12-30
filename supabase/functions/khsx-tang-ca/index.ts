// Nút "Lập phiếu tăng ca" (anh Tùng chốt 29-30/12/2026): bấm Gửi trên app thì hàm này gửi phiếu TỔ lên ERP bằng tài khoản của anh.
// Quyền chủ tài khoản + so danh sách với điểm danh do RPC khsx_tc_yeu_cau_gui_v1 kiểm (gọi bằng phiên của người bấm).
// Gửi phiếu là không rút lại được: không bao giờ tự gửi lại.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { adminClient, cors, json, originAllowed, publicClient, runtimeReady } from "../_shared/khsx-telegram-v121.ts";
import { coDangNhap, dangNhap, SITE } from "../_shared/erp-login.ts";

const GIO: Record<number, string> = { 1: "18:00", 2: "19:00", 3: "20:00" }; // tăng ca tính từ 17:00
const CHU = "Phan Quốc Tùng"; // phiếu cá nhân của anh: đợt đầu chưa làm
const TT_DA_CO = ["Chờ duyệt", "Đã duyệt"];
const N = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim().normalize("NFC");

class Dung extends Error {}
type Dong = { emp: string; tu: string; den: string; tt: string };
type Toi = { to: { nv: { ten: string; emp: string }[] }[]; phieu: { ten: string; ngay: string; dong: Dong[] }[] };

// Nhóm người theo giờ; ai đã có phiếu đúng giờ thì bỏ qua, lệch giờ thì dừng cả lượt.
function lapKeHoach(ngay: string, nv: { ten: string; tc: number }[], toi: Toi) {
  const emp = new Map<string, string>();
  for (const x of toi.to.flatMap((t) => t.nv)) {
    if (emp.has(N(x.ten))) throw new Dung(`Tổ trên ERP có hai người trùng tên ${N(x.ten)}`);
    emp.set(N(x.ten), x.emp);
  }
  const daCo = new Map<string, { phieu: string; tu: string; den: string }>();
  for (const p of toi.phieu.filter((p) => p.ngay === ngay)) {
    for (const x of p.dong) {
      if (!TT_DA_CO.includes(x.tt)) throw new Dung(`Phiếu ${p.ten} có trạng thái lạ '${x.tt}'. Kiểm tay.`);
      daCo.set(x.emp, { phieu: p.ten, tu: x.tu.slice(0, 5), den: x.den.slice(0, 5) });
    }
  }
  const nhom = new Map<number, { emp: string; ten: string }[]>(), bo: string[] = [], lech: string[] = [], thay = new Set<string>();
  for (const x of nv) {
    const ten = N(x.ten), ma = emp.get(ten);
    if (ten === CHU) bo.push(`${ten} (phiếu cá nhân, chưa làm)`);
    else if (!ma) bo.push(`${ten} (không có trong tổ ERP)`);
    else if (thay.has(ten)) throw new Dung(`App có hai người trùng tên ${ten}`);
    else if (daCo.has(ma)) {
      const c = daCo.get(ma)!;
      if (c.tu === "17:00" && c.den === GIO[x.tc]) bo.push(`${ten} (đã có ${c.phieu})`);
      else lech.push(`${ten}: ${c.phieu} ghi ${c.tu}-${c.den}, app 17:00-${GIO[x.tc]}`);
    } else nhom.set(x.tc, [...(nhom.get(x.tc) ?? []), { emp: ma, ten }]);
    thay.add(ten);
  }
  if (lech.length) throw new Dung(`Lệch giờ với phiếu đã có, chưa gửi gì: ${lech.join("; ")}`);
  return { nhom: [...nhom].sort((a, b) => a[0] - b[0]), bo };
}

async function ntc(headers: Record<string, string>, params: Record<string, string>, gui = false) {
  const q = new URLSearchParams(params);
  const res = await fetch(`${SITE}ntc_tc${gui ? "" : `?${q}`}`, {
    method: gui ? "POST" : "GET",
    headers: { ...headers, Accept: "application/json" },
    body: gui ? q : undefined,
    signal: AbortSignal.timeout(45000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${String(body?.exception ?? body?.exc_type ?? "").slice(0, 200)}`);
  return body.message;
}

async function guiPhieu(yc: { ngay: string; viec: string; nv: { ten: string; tc: number }[] }) {
  const phien = await dangNhap();
  const xong: string[] = [];
  try {
    const doc = () => ntc(phien.headers, { hanh_dong: "toi", lap: "", thang: yc.ngay.slice(0, 7) }) as Promise<Toi>;
    const { nhom, bo } = lapKeHoach(yc.ngay, yc.nv, await doc());
    const boChu = bo.length ? ` · Bỏ qua: ${bo.join("; ")}` : "";
    if (!nhom.length) throw new Dung(`Không còn ai để lập phiếu tổ.${boChu}`);
    for (const [tc, ds] of nhom) {
      const daGui = () => `Đã gửi trước đó: ${xong.join("; ") || "chưa có"}`;
      let kq: { phieu?: (string | { ten: string })[]; canh_bao?: unknown[] };
      try {
        kq = await ntc(phien.headers, {
          hanh_dong: "gui", sua: "", lap: "", viec: yc.viec, dong_y: "1",
          dong: JSON.stringify([{ ngay: yc.ngay, tu: "17:00", den: GIO[tc] }]),
          nv: JSON.stringify(ds.map((x) => x.emp)),
        }, true);
      } catch (e) {
        throw new Dung(`Lỗi khi gửi (${String(e)}). CHƯA RÕ ERP nhận chưa, tra ERP trước khi bấm lại. ${daGui()}`);
      }
      const phieu = (kq.phieu ?? []).map((p) => typeof p === "string" ? p : p.ten);
      const co = new Set((await doc()).phieu.filter((p) => p.ngay === yc.ngay).flatMap((p) => p.dong)
        .filter((x) => x.den.slice(0, 5) === GIO[tc]).map((x) => x.emp));
      const thieu = ds.filter((x) => !co.has(x.emp)).map((x) => x.ten);
      if (!phieu.length || thieu.length) {
        throw new Dung(`Đã gửi nhưng mở lại không khớp (phiếu ${phieu.join(", ")}, thiếu ${thieu.join(", ")}). Kiểm ERP trước khi bấm lại. ${daGui()}`);
      }
      const cb = kq.canh_bao?.length ? ` · ERP cảnh báo: ${JSON.stringify(kq.canh_bao)}` : "";
      xong.push(`${phieu.join(", ")} (${ds.length} người, 17:00-${GIO[tc]})${cb}`);
    }
    return `Đã lập ${xong.join("; ")}${boChu}`;
  } finally {
    await phien.thoat();
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req, true) });
  if (req.method !== "POST") return json(req, { error: "METHOD_NOT_ALLOWED" }, 405, true);
  if (!originAllowed(req)) return json(req, { error: "ORIGIN_NOT_ALLOWED" }, 403, true);
  if (!runtimeReady() || !coDangNhap()) return json(req, { error: "SERVER_NOT_CONFIGURED" }, 503, true);
  const authorization = req.headers.get("authorization") ?? "";
  if (!authorization.toLowerCase().startsWith("bearer ")) return json(req, { error: "FORBIDDEN" }, 403, true);
  const body = await req.json().catch(() => null);
  const admin = adminClient();
  // Lượt cũ treo quá 5 phút (hàm bị ngắt) không được chặn ngày đó mãi.
  await admin.from("khsx_tc_yeu_cau")
    .update({ trang_thai: "loi", ket_qua: "Dừng giữa chừng. Kiểm ERP trước khi bấm lại.", sua_luc: new Date().toISOString() })
    .in("trang_thai", ["cho", "dang_chay"]).lt("tao_luc", new Date(Date.now() - 5 * 60_000).toISOString());
  // Kiểm chủ tài khoản, việc, danh sách khớp điểm danh, không có lượt đang chạy.
  const tao = await publicClient(authorization).rpc("khsx_tc_yeu_cau_gui_v1", { p_ngay: body?.ngay, p_nv: body?.nv, p_viec: body?.viec });
  if (tao.error) return json(req, { error: tao.error.message }, 400, true);
  const id = tao.data as string;
  const nhan = await admin.from("khsx_tc_yeu_cau").update({ trang_thai: "dang_chay" })
    .eq("id", id).eq("trang_thai", "cho").select("ngay,nv,viec").maybeSingle();
  if (!nhan.data) return json(req, { error: "OT_REQUEST_PENDING" }, 409, true);
  let trang_thai = "xong", ket_qua: string;
  try {
    ket_qua = await guiPhieu(nhan.data);
  } catch (e) {
    trang_thai = "loi";
    ket_qua = e instanceof Dung ? e.message : `Chưa gửi được: ${String(e)}`;
    console.error("TANG_CA_FAILED", ket_qua.slice(0, 300));
  }
  await admin.from("khsx_tc_yeu_cau")
    .update({ trang_thai, ket_qua: ket_qua.slice(0, 1000), sua_luc: new Date().toISOString() }).eq("id", id);
  return json(req, { ok: trang_thai === "xong", ket_qua }, 200, true);
});
