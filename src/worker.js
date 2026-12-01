import { Ledger } from "./ledger.mjs";
import { Limiter, rl, safeEqual, buildCsp, secure } from "./sec.mjs";

const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), {
  status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...h } });
const enc = new TextEncoder();
const b64 = (s) => btoa(unescape(encodeURIComponent(s)));
const unb64 = (s) => decodeURIComponent(escape(atob(s)));
const clean = (v, n = 120) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const phoneOk = (v) => /^01\d{9}$/.test(v);
const wa = (v) => clean(v, 20).replace(/[^\d]/g, "");
const hexRand = (bytes) => [...crypto.getRandomValues(new Uint8Array(bytes))]
  .map((b) => b.toString(16).padStart(2, "0")).join("");
const uid = (p) => p + hexRand(6);
const MAX_AMOUNT = 10000000;
const SESSION_HOURS = 168;
const COOKIE = `ms_s=%s; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_HOURS * 3600}`;

async function pbkdf2(pass, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const secretOf = (env) => (env.SESSION_SECRET && String(env.SESSION_SECRET).length >= 16 ? String(env.SESSION_SECRET) : "");
async function hmac(env, msg) {
  const s = secretOf(env);
  if (!s) throw new Error("no secret");
  const key = await crypto.subtle.importKey("raw", enc.encode(s), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function cookie(req, name) {
  for (const p of (req.headers.get("cookie") || "").split(";")) {
    const [k, ...v] = p.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}
async function makeToken(env, id) {
  const p = b64(`u.${id}.${Date.now() + SESSION_HOURS * 3600e3}`);
  return p + "." + (await hmac(env, p));
}
async function readToken(env, t) {
  if (!secretOf(env) || !t || !t.includes(".")) return null;
  const [p, sig] = t.split(".");
  if (!p || !sig) return null;
  try {
    if (!(await safeEqual(await hmac(env, p), sig))) return null;
    const [kind, id, exp] = unb64(p).split(".");
    return kind === "u" && id && Number(exp) > Date.now() ? { id } : null;
  } catch { return null; }
}
const limited = (env, ip, key, max, winMs, strict = false) => rl(env, `${key}:${ip}`, max, winMs, strict);
const dir = (env) => env.LEDGER.get(env.LEDGER.idFromName("users"));
const box = (env, uid) => env.LEDGER.get(env.LEDGER.idFromName("u:" + uid));

function csvEscape(v) {
  let s = String(v == null ? "" : v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

const inner = {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api/, "");
    const m = req.method;
    const ip = req.headers.get("cf-connecting-ip") || "local";

    if (!url.pathname.startsWith("/api/")) {
      const res = await env.ASSETS.fetch(req);
      if (res.status !== 404) return res;
      if (!/\.[a-z0-9]+$/i.test(url.pathname)) {
        const alt = new URL(req.url);
        alt.pathname = "/index.html";
        return env.ASSETS.fetch(new Request(alt.toString(), req));
      }
      return res;
    }

    const sess = await readToken(env, cookie(req, "ms_s"));
    const needAuth = async () => {
      if (!sess) return null;
      const u = await dir(env).getUser(sess.id);
      return u ? u : null;
    };

    try {
      if (path === "/register" && m === "POST") {
        if (await limited(env, ip, "reg", 6, 3600e3)) return json({ error: "محاولات كتير، جرب بعد شوية" }, 429);
        if (await limited(env, "all", "reg", 80, 3600e3)) return json({ error: "محاولات كتير، جرب بعد شوية" }, 429);
        const b = await req.json().catch(() => ({}));
        const name = clean(b.name, 60), phone = wa(b.phone), pass = typeof b.password === "string" ? b.password : "";
        if (name.length < 2) return json({ error: "اكتب اسمك" }, 400);
        if (!phoneOk(phone)) return json({ error: "رقم الموبايل لازم ١١ رقم ويبدأ بـ ٠١" }, 400);
        if (pass.length < 6 || pass.length > 200) return json({ error: "كلمة السر لازم ٦ حروف على الأقل" }, 400);
        const id = uid("u"), salt = hexRand(16);
        const hash = await pbkdf2(pass, salt);
        const r = await dir(env).createUser({ id, name, phone, salt, hash });
        if (r.error) return json({ error: r.error }, 400);
        try { await box(env, id).seedCats(id); } catch { }
        const t = await makeToken(env, id);
        return json({ ok: true, user: { id, name, phone } }, 200, { "set-cookie": COOKIE.replace("%s", t) });
      }

      if (path === "/login" && m === "POST") {
        if (await limited(env, ip, "login", 12, 900e3, true)) return json({ error: "محاولات كتير، جرب بعد شوية" }, 429);
        if (await limited(env, "all", "login", 400, 900e3, true)) return json({ error: "محاولات كتير، جرب بعد شوية" }, 429);
        const b = await req.json().catch(() => ({}));
        const phone = wa(b.phone), pass = typeof b.password === "string" ? b.password.slice(0, 200) : "";
        if (await limited(env, phone || "-", "login-ph", 5, 900e3, true)) return json({ error: "محاولات كتير على الرقم ده، جرب بعد ربع ساعة" }, 429);
        const u = await dir(env).findUser(phone);
        const salt = u ? u.salt : "timing-equaliser-salt";
        const hash = await pbkdf2(pass || "", salt);
        if (!u || !pass || !(await safeEqual(hash, u.hash))) return json({ error: "الرقم أو كلمة السر غلط" }, 401);
        const t = await makeToken(env, u.id);
        return json({ ok: true, user: { id: u.id, name: u.name, phone: u.phone } }, 200, { "set-cookie": COOKIE.replace("%s", t) });
      }

      if (path === "/logout" && m === "POST")
        return json({ ok: true }, 200, { "set-cookie": "ms_s=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" });

      if (path === "/me" && m === "GET") {
        const me = await needAuth();
        return json({ user: me ? { id: me.id, name: me.name, phone: me.phone } : null });
      }

      const u = await needAuth();
      if (!u) return json({ error: "سجل دخول الأول" }, 401);

      if (path === "/data" && m === "GET") {
        let snap = await box(env, u.id).snapshot(u.id);
        if (!snap.categories.length) { try { await box(env, u.id).seedCats(u.id); snap = await box(env, u.id).snapshot(u.id); } catch { } }
        return json({ user: { id: u.id, name: u.name, phone: u.phone }, ...snap });
      }

      if (path === "/tx" && m === "POST") {
        const p = await req.json().catch(() => ({}));
        const type = p.type === "income" ? "income" : "expense";
        const amount = Number(p.amount);
        const date = /^\d{4}-\d{2}-\d{2}$/.test(p.date || "") ? p.date : new Date().toISOString().slice(0, 10);
        if (!(amount > 0)) return json({ error: "اكتب مبلغ أكبر من صفر" }, 400);
        if (!Number.isFinite(amount) || amount > MAX_AMOUNT) return json({ error: "المبلغ كبير جدًا" }, 400);
        const cat = clean(p.cat, 40);
        if (!cat) return json({ error: "اختار التصنيف" }, 400);
        const r = await box(env, u.id).addTx(u.id, { type, amount, cat, date, note: clean(p.note, 200), method: clean(p.method, 20) || "كاش" });
        if (r.error) return json({ error: r.error }, 400);
        return json({ ok: true, id: r.id });
      }

      if (path.startsWith("/tx/") && (m === "PUT" || m === "DELETE")) {
        const id = clean(path.split("/")[2], 40);
        if (!id) return json({ error: "مش موجود" }, 404);
        if (m === "DELETE") return json(await box(env, u.id).deleteTx(u.id, id));
        const p = await req.json().catch(() => ({}));
        const amount = Number(p.amount);
        if (!(amount > 0)) return json({ error: "اكتب مبلغ أكبر من صفر" }, 400);
        if (!Number.isFinite(amount) || amount > MAX_AMOUNT) return json({ error: "المبلغ كبير جدًا" }, 400);
        const cat = clean(p.cat, 40);
        if (!cat) return json({ error: "اختار التصنيف" }, 400);
        return json(await box(env, u.id).updateTx(u.id, id, {
          type: p.type === "income" ? "income" : "expense", amount, cat,
          date: /^\d{4}-\d{2}-\d{2}$/.test(p.date || "") ? p.date : new Date().toISOString().slice(0, 10),
          note: clean(p.note, 200), method: clean(p.method, 20) || "كاش" }));
      }

      if (path === "/cat" && m === "POST") {
        const p = await req.json().catch(() => ({}));
        const name = clean(p.name, 40);
        if (name.length < 2) return json({ error: "اكتب اسم التصنيف" }, 400);
        const type = p.type === "income" ? "income" : "expense";
        const color = /^#[0-9a-f]{6}$/i.test(p.color || "") ? p.color : "#64748b";
        const icon = clean(p.icon, 4) || "🏷️";
        const r = await box(env, u.id).addCat(u.id, { name, type, color, icon });
        if (r.error) return json({ error: r.error }, 400);
        return json({ ok: true, category: r });
      }

      if (path.startsWith("/cat/") && m === "DELETE") {
        const id = clean(path.split("/")[2], 40);
        if (!id) return json({ error: "مش موجود" }, 404);
        return json(await box(env, u.id).deleteCat(u.id, id));
      }

      if (path === "/budget" && m === "POST") {
        const p = await req.json().catch(() => ({}));
        const month = /^\d{4}-\d{2}$/.test(p.month || "") ? p.month : new Date().toISOString().slice(0, 7);
        const amount = Number(p.amount) || 0;
        if (!Number.isFinite(amount) || amount < 0 || amount > 1000000000) return json({ error: "المبلغ مش مظبوط" }, 400);
        return json(await box(env, u.id).setBudget(u.id, month, amount));
      }

      if (path === "/wipe" && m === "POST") return json(await box(env, u.id).wipe(u.id));

      if (path === "/export.csv" && m === "GET") {
        const snap = await box(env, u.id).snapshot(u.id);
        const catName = Object.fromEntries(snap.categories.map((c) => [c.id, c.name]));
        const rows = [["التاريخ", "النوع", "التصنيف", "المبلغ (جنيه)", "طريقة الدفع", "ملاحظات"]];
        for (const t of snap.transactions.slice().sort((a, b) => String(a.date).localeCompare(String(b.date))))
          rows.push([t.date, t.type === "income" ? "دخل" : "مصروف", catName[t.cat] || "—", t.amount, t.method || "", t.note || ""]);
        const csv = "\uFEFF" + rows.map((r) => r.map(csvEscape).join(",")).join("\r\n");
        return new Response(csv, {
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": `attachment; filename="masareef-${new Date().toISOString().slice(0, 10)}.csv"`,
            "cache-control": "no-store",
          },
        });
      }

      return json({ error: "مش موجود" }, 404);
    } catch (e) {
      console.error("api error", String((e && e.message) || e));
      return json({ error: "حصلت مشكلة في السيرفر" }, 500);
    }
  },
};

export default secure(inner, { csp: buildCsp([]), maxBody: 20000 });
export { Ledger, Limiter };
