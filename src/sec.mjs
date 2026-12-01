// Shared hardening helpers: rate limiting (Durable Object), signed tokens, admin password check,
// request guard (CSRF origin check, body size) and security headers.
import { DurableObject } from "cloudflare:workers";

const enc = new TextEncoder();
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/* ---------- rate limiter (atomic, shared by all isolates) ---------- */
export class Limiter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS rl (k TEXT PRIMARY KEY, n INTEGER, reset INTEGER)");
  }
  hit(key, max, winMs) {
    const now = Date.now();
    if (Math.random() < 0.02) this.sql.exec("DELETE FROM rl WHERE reset < ?", now);
    const row = [...this.sql.exec("SELECT n, reset FROM rl WHERE k = ?", key)][0];
    if (!row || row.reset <= now) {
      this.sql.exec("INSERT OR REPLACE INTO rl (k, n, reset) VALUES (?, 1, ?)", key, now + winMs);
      return { limited: 1 > max, n: 1 };
    }
    const n = row.n + 1;
    this.sql.exec("UPDATE rl SET n = ? WHERE k = ?", n, key);
    return { limited: n > max, n };
  }
}

// true = blocked. strict: if the limiter is unreachable, block (use for logins).
export async function rl(env, key, max, winMs, strict = false) {
  try {
    const stub = env.LIMITER.get(env.LIMITER.idFromName("rl"));
    const r = await stub.hit(String(key).slice(0, 200), max, winMs);
    return !!r.limited;
  } catch {
    return strict;
  }
}

/* ---------- constant-time compare ---------- */
async function digest(s) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(String(s))));
}
export async function safeEqual(a, b) {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

/* ---------- passwords ---------- */
export async function pbkdf2Hex(pass, salt, iterations = 100000) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(salt), iterations, hash: "SHA-256" }, key, 256);
  return toHex(bits);
}
// Admin password: prefers ADMIN_PASSWORD_HASH ("pbkdf2$<iterations>$<salt>$<hex>"), falls back to ADMIN_PASSWORD.
export async function checkAdminPassword(env, pass) {
  if (typeof pass !== "string" || !pass || pass.length > 200) return false;
  const h = env.ADMIN_PASSWORD_HASH;
  if (h) {
    const [kind, it, salt, hex] = String(h).split("$");
    if (kind !== "pbkdf2" || !it || !salt || !hex) return false;
    return safeEqual(await pbkdf2Hex(pass, salt, Number(it)), hex);
  }
  const want = env.ADMIN_PASSWORD || "";
  if (!want) return false;
  return safeEqual(pass, want);
}

/* ---------- signed tokens (fail closed when the secret is missing) ---------- */
async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}
const secretOf = (env) => (env.SESSION_SECRET && String(env.SESSION_SECRET).length >= 16 ? String(env.SESSION_SECRET) : "");
const b64u = (s) => btoa(String.fromCharCode(...enc.encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

export async function signToken(env, kind, id, hours, gen = 0) {
  const secret = secretOf(env);
  if (!secret) throw new Error("no secret");
  const p = b64u(JSON.stringify({ k: kind, i: String(id), e: Date.now() + hours * 3600e3, g: Number(gen) || 0 }));
  return "v2." + p + "." + (await hmacHex(secret, "v2." + p));
}
export async function verifyToken(env, token, kind) {
  const secret = secretOf(env);
  if (!secret || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v2") return null;
  if (!(await safeEqual(await hmacHex(secret, "v2." + parts[1]), parts[2]))) return null;
  try {
    const o = JSON.parse(unb64u(parts[1]));
    if (o.k !== kind || !(o.e > Date.now())) return null;
    return { id: o.i, kind: o.k, gen: Number(o.g) || 0 };
  } catch { return null; }
}
export function cookieOf(req, name) {
  for (const part of (req.headers.get("cookie") || "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}

/* ---------- request guard + headers ---------- */
const jsonErr = (status, msg) => new Response(JSON.stringify({ error: msg }), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});

export function apiGuard(req, url, maxBody) {
  const m = req.method;
  if (m === "OPTIONS") return jsonErr(405, "مش مسموح");
  if (m === "GET" || m === "HEAD") return null;
  if (!["POST", "PUT", "DELETE"].includes(m)) return jsonErr(405, "مش مسموح");
  const origin = req.headers.get("origin");
  if (origin) {
    let ok = false;
    try { ok = new URL(origin).host === url.host; } catch { ok = false; }
    if (!ok) return jsonErr(403, "مش مسموح");
  }
  const sfs = req.headers.get("sec-fetch-site");
  if (sfs && sfs !== "same-origin" && sfs !== "none" && sfs !== "same-site") return jsonErr(403, "مش مسموح");
  const cl = req.headers.get("content-length");
  if (cl === null) {
    if (req.headers.get("transfer-encoding")) return jsonErr(411, "الطلب مش مظبوط");
  } else {
    const n = Number(cl);
    if (!Number.isFinite(n) || n < 0 || n > maxBody) return jsonErr(413, "حجم الطلب كبير");
  }
  return null;
}

export function withHeaders(res, { csp, geolocation = false } = {}) {
  const r = new Response(res.body, res);
  const h = r.headers;
  h.set("x-content-type-options", "nosniff");
  h.set("x-frame-options", "DENY");
  h.set("referrer-policy", "strict-origin-when-cross-origin");
  h.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  h.set("permissions-policy", `camera=(), microphone=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=(), display-capture=(), geolocation=(${geolocation ? "self" : ""})`);
  h.set("cross-origin-opener-policy", "same-origin");
  h.set("cross-origin-resource-policy", "same-origin");
  if (csp) h.set("content-security-policy", csp);
  h.delete("server");
  h.delete("x-powered-by");
  return r;
}

export function buildCsp(scriptHashes = [], { attrNone = true } = {}) {
  const hs = scriptHashes.map((x) => `'sha256-${x}'`).join(" ");
  return [
    "default-src 'self'",
    `script-src 'self' ${hs}`.trim(),
    ...(attrNone ? ["script-src-attr 'none'"] : []),
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "manifest-src 'self'",
    "media-src 'self'",
    "child-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
  ].join("; ");
}

// Wrap a worker so every response gets headers, API requests are guarded and errors stay generic.
export function secure(inner, { csp, maxBody = 20000, geolocation = false, bodyFor } = {}) {
  return {
    async fetch(req, env, ctx) {
      const url = new URL(req.url);
      let res = null;
      try {
        if (url.pathname.startsWith("/api/")) {
          const max = bodyFor ? bodyFor(url.pathname, req.method) : maxBody;
          res = apiGuard(req, url, max);
        }
        if (!res) res = await inner.fetch(req, env, ctx);
      } catch {
        res = jsonErr(500, "حصلت مشكلة. جرب تاني بعد شوية.");
      }
      return withHeaders(res, { csp, geolocation });
    },
  };
}
