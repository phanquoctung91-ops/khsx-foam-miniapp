// Hàm khsx-tang-ca (giả lập, không gọi mạng): npx --yes deno run --no-check -A tools/check-tang-ca-fn.ts
const env: Record<string, string> = {
  SUPABASE_URL: "http://sb.test", SUPABASE_SERVICE_ROLE_KEY: "s", SUPABASE_ANON_KEY: "a", TELEGRAM_BOT_TOKEN: "t",
  TELEGRAM_SESSION_SECRET: "x".repeat(40), KHSX_ALLOWED_ORIGINS: "http://app.test", ERP_USR: "u@test", ERP_PWD: "mat-khau-gia",
};
for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
let handler!: (r: Request) => Promise<Response>;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: typeof handler) => { handler = h; };

const NGAY = "2099-01-01";
type P = { ten: string; ngay: string; dong: { emp: string; tu: string; den: string; tt: string }[] };
let chuCu: unknown[] = [], chuGui: Record<string, string>[] = [];
let nv: { ten: string; tc: number }[] = [], phieu: P[] = [], gui: URLSearchParams[] = [], tuChoi = "", hong = false, ghi: Record<string, string> = {};
const tra = (d: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json", ...headers } });
globalThis.fetch = (async (input: Request | string | URL, init?: RequestInit) => {
  const u = new URL(input instanceof Request ? input.url : String(input));
  if (u.host === "sb.test") {
    if (u.pathname.endsWith("khsx_tc_yeu_cau_gui_v1")) return tuChoi ? tra({ message: tuChoi }, 400) : tra("id1");
    if (init?.method === "PATCH") {
      const b = JSON.parse(String(init.body));
      if (u.search.includes("select=")) return tra([{ ngay: NGAY, nv, viec: "Dán hàng" }]);
      if (u.search.includes("id=eq.id1")) ghi = b;
    }
    return tra([]);
  }
  const ten = u.pathname.split("/").pop();
  if (ten === "login") return tra({ message: "Logged In" }, 200, { "set-cookie": "sid=abc; Path=/" });
  if (ten === "logout") return tra({});
  if (ten === "HR_CB_Dang_ky_tang_ca") {
    if (init?.method !== "POST") return tra({ data: chuCu });
    chuGui.push(JSON.parse(String(init.body)));
    return tra({ data: { name: "DKTC-1" } });
  }
  const p = init?.method === "POST" ? new URLSearchParams(init.body as URLSearchParams) : u.searchParams;
  if (p.get("hanh_dong") === "toi") return tra({ message: { to: [{ nv: [{ ten: "An", emp: "E1" }, { ten: "Bình", emp: "E2" }] }], phieu } });
  gui.push(p);
  if (hong) return tra({ exc_type: "TimeoutError" }, 504);
  const [d] = JSON.parse(p.get("dong")!), tenP = `PTC-${gui.length}`;
  phieu.push({ ten: tenP, ngay: NGAY, dong: JSON.parse(p.get("nv")!).map((emp: string) => ({ emp, tu: d.tu, den: d.den, tt: "Chờ duyệt" })) });
  return tra({ message: { phieu: [tenP] } });
}) as typeof fetch;

await import("../supabase/functions/khsx-tang-ca/index.ts");
async function chay(ds: [string, number][], cu: P[] = [], o: { tuChoi?: string; hong?: boolean } = {}) {
  nv = ds.map(([ten, tc]) => ({ ten, tc })); phieu = [...cu]; gui = []; chuGui = []; ghi = {}; tuChoi = o.tuChoi ?? ""; hong = o.hong ?? false;
  const r = await handler(new Request("http://fn.test", { method: "POST", headers: { origin: "http://app.test", authorization: "Bearer x" }, body: JSON.stringify({ ngay: NGAY, nv: [], viec: "Dán hàng" }) }));
  return { status: r.status, ...(await r.json()) };
}
const dung = (dk: boolean, ten: string, x: unknown) => { if (!dk) throw new Error("SAI: " + ten + " " + JSON.stringify(x)); };
const co = (den: string): P[] => [{ ten: "PTC-0", ngay: NGAY, dong: [{ emp: "E1", tu: "17:00", den, tt: "Chờ duyệt" }] }];

let r = await chay([["An", 3], ["Bình", 1], ["Phan Quốc Tùng", 2], ["Triều", 1]]);
dung(r.ok && gui.length === 2 && r.ket_qua.includes("Triều") && r.ket_qua.includes("DKTC-1: phiếu của bạn") && chuGui[0].to_time === "19:00:00" && chuGui[0].employee === "HR-EMP-00373" && ghi.trang_thai === "xong", "gửi 2 khung giờ", r);
dung(gui.map((g) => JSON.parse(g.get("dong")!)[0].den).join() === "18:00,20:00" && gui[0].get("dong_y") === "1", "giờ", r);
r = await chay([["An", 3], ["Bình", 3]], co("20:00"));
dung(r.ok && gui.length === 1 && gui[0].get("nv") === '["E2"]', "bỏ người đã có phiếu", r);
r = await chay([["An", 3]], co("18:00"));
dung(!r.ok && !gui.length && ghi.trang_thai === "loi", "lệch giờ thì không gửi", r);
r = await chay([["An", 3], ["Bình", 1]], [], { hong: true });
dung(!r.ok && gui.length === 1 && r.ket_qua.includes("CHƯA RÕ"), "lỗi khi gửi thì không gửi lại", r);
r = await chay([["An", 3]], [], { tuChoi: "OT_REQUEST_FORBIDDEN" });
dung(r.status === 400 && r.error === "OT_REQUEST_FORBIDDEN" && !gui.length, "không phải chủ thì không đụng ERP", r);
// Phiếu tổ đã gửi, bấm lại: chỉ tạo phiếu của anh.
r = await chay([["An", 3], ["Phan Quốc Tùng", 3]], co("20:00"));
dung(r.ok && !gui.length && chuGui.length === 1, "chỉ còn phiếu của anh", r);
chuCu = [{ name: "DKTC-9", from_time: "17:00:00", to_time: "20:00:00", status: "Chờ duyệt" }];
r = await chay([["Bình", 3], ["Phan Quốc Tùng", 3]]);
dung(r.ok && gui.length === 1 && !chuGui.length && r.ket_qua.includes("DKTC-9"), "anh đã có phiếu", r);
r = await chay([["Bình", 3], ["Phan Quốc Tùng", 2]]);
dung(!r.ok && !gui.length && !chuGui.length, "phiếu anh lệch giờ thì không gửi gì", r);
console.log("PASS khsx-tang-ca");
