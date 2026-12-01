/* مصاريفي — تطبيق تتبع المصاريف */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (n) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
const egp = (n) => num(n) + " ج";
const pad2 = (n) => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const thisMonth = () => today().slice(0, 7);
const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const monthLabel = (m) => { const [y, mo] = m.split("-"); return `${MONTHS[+mo - 1]} ${y}`; };
const shiftMonth = (m, d) => { const [y, mo] = m.split("-").map(Number); const dt = new Date(y, mo - 1 + d, 1); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`; };

const api = async (p, o = {}) => {
  const r = await fetch("/api" + p, { credentials: "same-origin", headers: { "content-type": "application/json" }, ...o });
  let j = {};
  try { j = await r.json(); } catch { }
  if (!r.ok) throw new Error(j.error || "حصلت مشكلة، جرب تاني");
  return j;
};
const state = { user: null, tx: [], cats: [], budgets: {}, month: thisMonth(), route: "dash", filter: { type: "", cat: "", q: "" } };

/* ---------- icons: inline SVG so every device renders them the same ---------- */
const ICONS = {
  home: '<path d="M3 10.6 12 3l9 7.6"/><path d="M5.6 9.6V21h12.8V9.6"/><path d="M9.8 21v-5.6h4.4V21"/>',
  receipt: '<path d="M6 3.2h12v17.6l-2.6-1.7-2.6 1.7-2.6-1.7L6 20.8z"/><path d="M9 8.6h6M9 12.2h4"/>',
  chart: '<path d="M2.5 20.5h19"/><path d="M5 20V11M10 20V5M15 20v-6.4M20 20V8.6"/>',
  tag: '<path d="M3.6 11.3V4.4a.8.8 0 0 1 .8-.8h6.9l9 9-7.7 7.7-9-9z"/><circle cx="7.7" cy="7.7" r="1.2"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M19.4 14.9a1.7 1.7 0 0 0 .4 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.3a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H2.9a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V2.9a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.3a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.6 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pencil: '<path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.5 6.5 17 10"/>',
  trash: '<path d="M4 7h16"/><path d="M9.5 7V4.6h5V7"/><path d="M6.5 7l.8 12.1a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7"/><path d="M10.5 11v6M13.5 11v6"/>',
  moon: '<path d="M20.2 14.4A8.5 8.5 0 0 1 9.6 3.8a8.5 8.5 0 1 0 10.6 10.6z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.6v2M12 19.4v2M2.6 12h2M19.4 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/>',
  download: '<path d="M12 4v11"/><path d="M7.5 11 12 15.5 16.5 11"/><path d="M4.5 19.5h15"/>',
  cart: '<circle cx="9.5" cy="19.4" r="1.4"/><circle cx="17.5" cy="19.4" r="1.4"/><path d="M2.6 3.6h2.6l2.6 11.1h10.1l2.2-8H6"/>',
  food: '<path d="M8 3v8M6 3v3.8a2 2 0 0 0 4 0V3M8 11v10"/><path d="M17 3c-1.6 1-2.4 2.5-2.4 4.6S15.4 11 17 12v9"/>',
  coffee: '<path d="M4 8h12v6.4a4.5 4.5 0 0 1-4.5 4.5H8.5A4.5 4.5 0 0 1 4 14.4z"/><path d="M16 9.6h1.8a2.4 2.4 0 0 1 0 4.9H16"/><path d="M4.6 21.4h11"/>',
  car: '<path d="M3.8 16.4h16.4"/><path d="M5.6 16.4V12l2-5h8.8l2 5v4.4"/><path d="M3.8 12h16.4"/><circle cx="8" cy="17.6" r="1.5"/><circle cx="16" cy="17.6" r="1.5"/>',
  bus: '<rect x="4" y="3.6" width="16" height="13" rx="2"/><path d="M4 10.6h16M9 3.6v7M15 3.6v7"/><path d="M7 16.6v2M17 16.6v2"/>',
  bolt: '<path d="M13.4 2.6 5 13.4h6l-1 8 8.6-11h-6z"/>',
  signal: '<path d="M3 9.6a13 13 0 0 1 18 0"/><path d="M6.6 13.1a8.5 8.5 0 0 1 10.8 0"/><path d="M10 16.6a4 4 0 0 1 4 0"/><circle cx="12" cy="19.7" r=".9"/>',
  phone: '<rect x="7" y="2.6" width="10" height="18.8" rx="2.2"/><path d="M11 18.4h2"/>',
  health: '<path d="M9.6 3.6h4.8v6h6v4.8h-6v6H9.6v-6h-6V9.6h6z"/>',
  book: '<path d="M4 5.2A2.2 2.2 0 0 1 6.2 3H20v15.4H6.2A2.2 2.2 0 0 0 4 20.6z"/><path d="M4 5.2v15.4"/>',
  film: '<rect x="3" y="4.6" width="18" height="14.8" rx="2"/><path d="M3 9.6h18M3 14.6h18M8 4.6v14.8M16 4.6v14.8"/>',
  shirt: '<path d="M9.2 3.4 4.6 6.2l1.6 4.1 2.1-.9V20.6h7.4V9.4l2.1.9 1.6-4.1-4.6-2.8-1.5 1.9h-2.6z"/>',
  gift: '<rect x="3" y="9" width="18" height="11.6" rx="1.6"/><path d="M3 13.1h18M12 9v11.6"/><path d="M12 9c-1.6-4.1-6.2-4-6.2-1.2C5.8 9 9 9 12 9zM12 9c1.6-4.1 6.2-4 6.2-1.2C18.2 9 15 9 12 9z"/>',
  bank: '<path d="M3 20.6h18"/><path d="M4.8 20.6V10.2M9.6 20.6V10.2M14.4 20.6V10.2M19.2 20.6V10.2"/><path d="M12 3 21 8.6H3z"/>',
  coins: '<ellipse cx="12" cy="6.4" rx="7" ry="2.9"/><path d="M5 6.4v5c0 1.6 3.1 2.9 7 2.9s7-1.3 7-2.9v-5"/><path d="M5 11.4v5c0 1.6 3.1 2.9 7 2.9s7-1.3 7-2.9v-5"/>',
  plane: '<path d="M21 3.2 3.2 10.6l7 2.4 2.4 7z"/><path d="M21 3.2 10.2 13"/>',
  briefcase: '<rect x="3" y="7.4" width="18" height="12.2" rx="2"/><path d="M8.6 7.4V5.6a1.5 1.5 0 0 1 1.5-1.5h3.8a1.5 1.5 0 0 1 1.5 1.5v1.8"/><path d="M3 12.4h18"/>',
  laptop: '<rect x="4.2" y="4.6" width="15.6" height="11" rx="1.6"/><path d="M2.6 19.4h18.8"/>',
  code: '<path d="M8.4 8.4 5 12l3.4 3.6M15.6 8.4 19 12l-3.4 3.6"/>',
  box: '<path d="M3.6 7.6 12 3l8.4 4.6v8.8L12 21l-8.4-4.6z"/><path d="M3.6 7.6 12 12.2l8.4-4.6M12 12.2V21"/>',
  music: '<circle cx="7" cy="17.4" r="2.4"/><circle cx="17.6" cy="15.4" r="2.4"/><path d="M9.4 17.4V5.6l10.6-2v11.8"/>',
  drop: '<path d="M12 3.4c3 3.6 5.5 6.4 5.5 9.5a5.5 5.5 0 0 1-11 0c0-3.1 2.5-5.9 5.5-9.5z"/>',
  fuel: '<rect x="4" y="4" width="8" height="16.6" rx="1.5"/><path d="M4 11h8"/><path d="M12 8.4h2.4a2 2 0 0 1 2 2v4.8a1.9 1.9 0 0 0 3.6 0V9.6l-2-2.6"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.4"/><circle cx="12" cy="12" r="1"/>',
  party: '<path d="M4 20.6 9.2 8.8l6 6z"/><path d="M14.6 3.4v2.2M20.4 6.2l-1.6 1.6M21 12.6h-2.2M16.6 9.8l1.4-1.4"/>',
};
const EMOJI = { "🍽️": "food", "🍔": "food", "☕": "coffee", "🛒": "cart", "🚗": "car", "🚌": "bus", "🏠": "home", "💡": "bolt", "📶": "signal", "📱": "phone", "💊": "health", "🏥": "health", "📚": "book", "🎓": "book", "🎬": "film", "👕": "shirt", "🎁": "gift", "🏦": "bank", "💰": "coins", "✈️": "plane", "💼": "briefcase", "🧑‍💻": "code", "💻": "laptop", "📦": "box", "🏷️": "tag", "🧾": "receipt", "🎵": "music", "💧": "drop", "⛽": "fuel", "➕": "plus", "🎉": "party", "🏋️": "bolt", "📊": "chart", "⚙️": "gear", "🌙": "moon", "☀️": "sun", "✏️": "pencil", "🗑️": "trash" };
const ico = (k) => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k] || ICONS.tag}</svg>`;
const catIco = (v) => ico(ICONS[v] ? v : EMOJI[v] || "tag");
const PALETTE = ["food", "coffee", "cart", "car", "bus", "home", "bolt", "signal", "phone", "health", "book", "film", "shirt", "gift", "bank", "coins", "plane", "briefcase", "laptop", "code", "box", "music", "drop", "fuel", "tag", "receipt"];

function toast(m, bad) {
  const el = document.createElement("div");
  el.className = "toast" + (bad ? " bad" : "");
  el.textContent = m;
  $("#toast").appendChild(el);
  setTimeout(() => el.remove(), 3800);
}
function modal(html, after) {
  $("#modal").innerHTML = `<div class="modal"><div class="box">${html}</div></div>`;
  $("#modal").onclick = (e) => { if (e.target.classList.contains("modal")) closeModal(); };
  $$("[data-close]", $("#modal")).forEach((b) => (b.onclick = closeModal));
  if (after) after($("#modal .box"));
}
const closeModal = () => ($("#modal").innerHTML = "");
const catOf = (id) => state.cats.find((c) => c.id === id) || { name: "بدون تصنيف", color: "#94a3b8", icon: "tag" };

/* ---------- theme ---------- */
function paintTheme() {
  const dark = document.documentElement.dataset.theme === "dark";
  $$("#themeBtn").forEach((b) => (b.innerHTML = ico(dark ? "sun" : "moon")));
}
function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("ms_theme", next); } catch { }
  paintTheme();
}

/* ---------- data helpers ---------- */
const monthTx = (m = state.month) => state.tx.filter((t) => String(t.date).slice(0, 7) === m);
const sum = (arr) => arr.reduce((n, t) => n + Number(t.amount || 0), 0);
function totals(m = state.month) {
  const list = monthTx(m);
  const inc = sum(list.filter((t) => t.type === "income"));
  const exp = sum(list.filter((t) => t.type === "expense"));
  return { inc, exp, bal: inc - exp, count: list.length, list };
}
function byCategory(list) {
  const map = new Map();
  list.filter((t) => t.type === "expense").forEach((t) => {
    const c = catOf(t.cat);
    const cur = map.get(t.cat) || { id: t.cat, name: c.name, color: c.color, icon: c.icon, total: 0, n: 0 };
    cur.total += Number(t.amount || 0); cur.n++;
    map.set(t.cat, cur);
  });
  return [...map.values()].sort((a, b) => b.total - a.total);
}
function dailySeries(m = state.month) {
  const [y, mo] = m.split("-").map(Number);
  const days = new Date(y, mo, 0).getDate();
  const arr = Array.from({ length: days }, (_, i) => ({ day: i + 1, inc: 0, exp: 0 }));
  monthTx(m).forEach((t) => {
    const d = +String(t.date).slice(8, 10);
    if (arr[d - 1]) arr[d - 1][t.type === "income" ? "inc" : "exp"] += Number(t.amount || 0);
  });
  return arr;
}

/* ---------- charts (SVG) ---------- */
function donutSVG(parts, size = 168) {
  const total = parts.reduce((n, p) => n + p.total, 0) || 1;
  const r = size / 2 - 14, cx = size / 2, cy = size / 2, stroke = 20;
  let offset = 0;
  const circ = 2 * Math.PI * r;
  const arcs = parts.map((p) => {
    const len = (p.total / total) * circ;
    const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${p.color}" stroke-width="${stroke}"
      stroke-dasharray="${len - 2} ${circ - len + 2}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"
      style="transition:stroke-dasharray .4s"><title>${esc(p.name)}: ${egp(p.total)} (${Math.round((p.total / total) * 100)}%)</title></circle>`;
    offset += len;
    return el;
  }).join("");
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="توزيع المصاريف">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--line)" stroke-width="${stroke}"/>
    ${arcs}
    <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="12" fill="var(--mut)">إجمالي المصروف</text>
    <text x="${cx}" y="${cy + 20}" text-anchor="middle" font-size="16" font-weight="800" fill="var(--ink)">${egp(total)}</text>
  </svg>`;
}
function monthlyBars() {
  const months = Array.from({ length: 6 }, (_, i) => shiftMonth(state.month, -(5 - i)));
  const data = months.map((m) => { const t = totals(m); return { m, inc: t.inc, exp: t.exp }; });
  const max = Math.max(1, ...data.flatMap((d) => [d.inc, d.exp]));
  return `<div class="bars">${data.map((d) => `<a class="col" href="#/analysis?m=${d.m}" title="روح لشهر ${monthLabel(d.m)}">
      <div class="pair">
        <i class="inc" style="height:${Math.max(2, Math.round((d.inc / max) * 118))}px" title="دخل ${monthLabel(d.m)}: ${egp(d.inc)}"></i>
        <i class="exp" style="height:${Math.max(2, Math.round((d.exp / max) * 118))}px" title="مصروف ${monthLabel(d.m)}: ${egp(d.exp)}"></i>
      </div>
      <span>${MONTHS[+d.m.slice(5) - 1].slice(0, 4)}</span></a>`).join("")}</div>
    <div class="chips" style="margin-top:10px"><span class="small mut"><i class="sq inc"></i> دخل</span><span class="small mut" style="margin-inline-start:14px"><i class="sq exp"></i> مصروف</span></div>`;
}
function sparkSVG() {
  const d = dailySeries();
  const w = 620, h = 110, pad = 6;
  const max = Math.max(1, ...d.map((x) => x.exp));
  const step = (w - pad * 2) / Math.max(1, d.length - 1);
  const pts = d.map((x, i) => [pad + i * step, h - pad - (x.exp / max) * (h - pad * 2)]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${h - pad} L${pts[0][0].toFixed(1)},${h - pad} Z`;
  const dots = pts.map((p, i) => `<circle class="dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.5"><title>${d[i].day}: ${egp(d[i].exp)}</title></circle>`).join("");
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" role="img" aria-label="المصروف اليومي">
    <defs><linearGradient id="g1" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#0d9488"/><stop offset="1" stop-color="#0d9488" stop-opacity="0"/></linearGradient></defs>
    <path class="area" d="${area}"/><path class="line" d="${line}"/>${dots}</svg>`;
}

/* ---------- auth ---------- */
function renderAuth(mode = "login") {
  $("#app").innerHTML = `<div class="auth">
    <div class="side">
      <div>
        <div class="logo" style="color:#fff"><span class="mark">ج</span><span>مصاريفي</span></div>
        <h1>اعرف فلوسك راحت فين</h1>
        <p>سجّل دخلك ومصاريفك بالجنيه المصري، حدّد ميزانية شهرية، وشوف تحليل واضح لكل جنيه.</p>
        <ul>
          <li>${ico("receipt")} تسجيل سريع بالدخل والمصاريف في ثواني</li>
          <li>${ico("chart")} رسوم تفاعلية لكل تصنيف وشهر</li>
          <li>${ico("target")} ميزانية شهرية وتنبيه لما تقرب تخلص</li>
          <li>${ico("download")} تصدير كل بياناتك CSV في أي وقت</li>
        </ul>
      </div>
      <div class="small" style="color:#9fc7c3">تطوير: المهندس محمود المليجي</div>
    </div>
    <div class="formwrap"><div class="box">
      <div class="seg" style="margin-bottom:16px">
        <button id="mLogin" class="${mode === "login" ? "on" : ""}">دخول</button>
        <button id="mReg" class="${mode === "register" ? "on" : ""}">حساب جديد</button>
      </div>
      <h2 style="font-size:24px;margin-bottom:4px">${mode === "login" ? "أهلاً بيك تاني" : "ابدأ تتابع مصاريفك"}</h2>
      <p class="mut small" style="margin-top:0">${mode === "login" ? "ادخل برقم موبايلك وكلمة السر." : "دقيقة واحدة وتكون جاهز."}</p>
      <form id="authForm" style="margin-top:14px">
        ${mode === "register" ? `<div class="field"><label>اسمك</label><input name="name" maxlength="60" placeholder="مثال: محمود" required></div>` : ""}
        <div class="field"><label>رقم الموبايل</label><input name="phone" inputmode="numeric" maxlength="11" placeholder="01xxxxxxxxx" required></div>
        <div class="field"><label>كلمة السر</label><input name="password" type="password" minlength="6" placeholder="٦ حروف على الأقل" required></div>
        <button class="btn p" style="width:100%" type="submit">${mode === "login" ? "دخول" : "إنشاء الحساب"}</button>
      </form>
      <div id="authErr"></div>
      <p class="small mut" style="margin-top:14px">بياناتك بتتخزن على حسابك بس، ومحدش تاني بيشوفها.</p>
    </div></div>
  </div>`;
  $("#mLogin").onclick = () => renderAuth("login");
  $("#mReg").onclick = () => renderAuth("register");
  $("#authForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const btn = e.target.querySelector("button");
    btn.disabled = true;
    try {
      const r = await api(mode === "register" ? "/register" : "/login", { method: "POST", body: JSON.stringify(f) });
      state.user = r.user;
      await loadData();
      renderApp();
    } catch (err) {
      $("#authErr").innerHTML = `<div class="err">${esc(err.message)}</div>`;
      btn.disabled = false;
    }
  };
}

/* ---------- shell ---------- */
async function loadData() {
  const d = await api("/data");
  state.tx = d.transactions || [];
  state.cats = d.categories || [];
  state.budgets = Object.fromEntries((d.budgets || []).map((b) => [b.month, Number(b.amount)]));
  state.user = d.user;
}
const NAV = [["dash", "الرئيسية", "home"], ["tx", "الحركات", "receipt"], ["analysis", "التحليل", "chart"], ["cats", "التصنيفات", "tag"], ["settings", "الإعدادات", "gear"]];

function renderApp() {
  $("#app").innerHTML = `<div class="shell">
    <aside class="sidebar">
      <div class="logo" style="color:#fff"><span class="mark">ج</span><span>مصاريفي</span></div>
      ${NAV.map(([k, l, i]) => `<a class="nav ${state.route === k ? "on" : ""}" href="#/${k}"><span class="ic">${ico(i)}</span><span>${l}</span></a>`).join("")}
      <div class="foot">تطوير: المهندس محمود المليجي<br>البيانات بتتخزن على حسابك</div>
    </aside>
    <main class="main"><div id="view"></div></main>
  </div>
  <button class="fab" id="fab" title="أضف حركة">${ico("plus")}</button>`;
  $("#fab").onclick = () => txModal();
  renderView();
}
function topbar(title, sub, extra = "") {
  return `<div class="topbar">
    <div><h1>${esc(title)}</h1><p class="mut small" style="margin:2px 0 0">${sub}</p></div>
    <div class="sp">${extra}
      <button class="btn sm" id="prevM" title="الشهر السابق">‹</button>
      <b style="min-width:110px;text-align:center">${monthLabel(state.month)}</b>
      <button class="btn sm" id="nextM" title="الشهر التالي">›</button>
      <button class="themeBtn" id="themeBtn" title="الوضع الليلي"></button>
    </div></div>`;
}
function wireTopbar() {
  $("#prevM") && ($("#prevM").onclick = () => { state.month = shiftMonth(state.month, -1); renderView(); });
  $("#nextM") && ($("#nextM").onclick = () => { state.month = shiftMonth(state.month, 1); renderView(); });
  $("#themeBtn") && ($("#themeBtn").onclick = toggleTheme);
  paintTheme();
}

function renderView() {
  const v = $("#view");
  if (state.route === "dash") v.innerHTML = viewDash();
  else if (state.route === "tx") v.innerHTML = viewTx();
  else if (state.route === "analysis") v.innerHTML = viewAnalysis();
  else if (state.route === "cats") v.innerHTML = viewCats();
  else v.innerHTML = viewSettings();
  wireTopbar();
  if (state.route === "tx") wireTx();
  if (state.route === "dash") wireDash();
  if (state.route === "cats") wireCats();
  if (state.route === "settings") wireSettings();
}

/* ---------- dashboard ---------- */
function viewDash() {
  const t = totals();
  const budget = state.budgets[state.month] || 0;
  const pct = budget ? Math.min(100, Math.round((t.exp / budget) * 100)) : 0;
  const cats = byCategory(t.list);
  const recent = t.list.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 7);
  const barCls = !budget ? "" : pct >= 100 ? "over" : pct >= 80 ? "warn" : "";
  return `${topbar("نظرة على الشهر", `${t.count} حركة في ${monthLabel(state.month)}`, `<button class="btn sm p" id="addTop">+ حركة جديدة</button>`)}
    <div class="kpis">
      <div class="card kpi inc"><span>الدخل</span><b>${egp(t.inc)}</b><div class="sub">${t.list.filter((x) => x.type === "income").length} مصدر دخل</div></div>
      <div class="card kpi exp"><span>المصروف</span><b>${egp(t.exp)}</b><div class="sub">${cats.length} تصنيف</div></div>
      <div class="card kpi bal"><span>المتبقي</span><b>${egp(t.bal)}</b><div class="sub">${t.inc ? Math.round((t.exp / t.inc) * 100) : 0}% من الدخل اتصرف</div></div>
      <div class="card kpi"><span>الميزانية</span><b>${budget ? egp(budget) : "—"}</b>
        <div class="sub">${budget ? (pct >= 100 ? "تعديت الميزانية" : `فاضل ${egp(Math.max(0, budget - t.exp))}`) : "حدّد ميزانية من الإعدادات"}</div>
        ${budget ? `<div class="bar ${barCls}" style="margin-top:8px"><i style="width:${pct}%"></i></div>` : ""}
      </div>
    </div>
    <div class="grid2">
      <div class="card panel"><h3>المصروف اليومي <span class="sp">${monthLabel(state.month)}</span></h3>${sparkSVG()}
        <div class="small mut" style="margin-top:6px">أعلى يوم: ${egp(Math.max(0, ...dailySeries().map((d) => d.exp)))} · متوسط اليوم: ${egp(t.exp / new Date(+state.month.slice(0, 4), +state.month.slice(5), 0).getDate())}</div>
      </div>
      <div class="card panel"><h3>التصنيفات <span class="sp">${cats.length}</span></h3>
        ${cats.length ? `<div class="donut">${donutSVG(cats.slice(0, 6))}
          <div class="legend">${cats.slice(0, 6).map((c) => `<a class="row" href="#/tx?cat=${encodeURIComponent(c.id)}" title="اعرض حركات ${esc(c.name)}"><span class="dot" style="background:${c.color}"></span>${catIco(c.icon)} ${esc(c.name)}<b>${egp(c.total)}</b></a>`).join("")}</div></div>`
      : `<div class="empty">لسه مفيش مصاريف الشهر ده.<br><button class="btn p sm" id="addEmpty" style="margin-top:10px">أضف أول حركة</button></div>`}
      </div>
    </div>
    <div class="card panel" style="margin-top:16px"><h3>آخر الحركات <span class="sp"><a href="#/tx" style="color:var(--brand)">كل الحركات ←</a></span></h3>
      ${recent.length ? recent.map(txRow).join("") : `<div class="empty">مفيش حركات مسجلة الشهر ده.</div>`}
    </div>`;
}
function txRow(t) {
  const c = catOf(t.cat);
  return `<div class="tx">
    <div class="ic" style="background:${c.color}22;color:${c.color}">${catIco(c.icon)}</div>
    <div class="body"><b>${esc(c.name)}${t.note ? " — " + esc(t.note) : ""}</b><span>${esc(t.date)} · ${esc(t.method || "كاش")}</span></div>
    <div class="amt ${t.type === "income" ? "inc" : "exp"}">${t.type === "income" ? "+" : "−"}${egp(t.amount)}</div>
  </div>`;
}
function wireDash() {
  $("#addTop") && ($("#addTop").onclick = () => txModal());
  $("#addEmpty") && ($("#addEmpty").onclick = () => txModal());
}

/* ---------- transactions ---------- */
function viewTx() {
  const all = monthTx().slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const f = state.filter;
  const list = all.filter((t) => (!f.type || t.type === f.type) && (!f.cat || t.cat === f.cat) &&
    (!f.q || (t.note || "").includes(f.q) || catOf(t.cat).name.includes(f.q)));
  const t = totals();
  return `${topbar("الحركات", `${list.length} من ${all.length} حركة`, `<button class="btn sm p" id="addTop">+ حركة جديدة</button>`)}
    <div class="filters">
      <input id="fq" placeholder="دوّر في الملاحظات أو التصنيف…" value="${esc(f.q)}">
      <select id="ftype"><option value="">كل الأنواع</option><option value="expense" ${f.type === "expense" ? "selected" : ""}>مصروف</option><option value="income" ${f.type === "income" ? "selected" : ""}>دخل</option></select>
      <select id="fcat"><option value="">كل التصنيفات</option>${state.cats.map((c) => `<option value="${esc(c.id)}" ${f.cat === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
      <button class="btn sm" id="fclear">مسح الفلتر</button>
    </div>
    <div class="card panel">
      <div class="small mut" style="display:flex;gap:16px;margin-bottom:8px">
        <span>دخل: <b style="color:var(--ok)">${egp(t.inc)}</b></span>
        <span>مصروف: <b style="color:var(--bad)">${egp(t.exp)}</b></span>
        <span>الصافي: <b>${egp(t.bal)}</b></span>
      </div>
      ${list.length ? list.map(txRowFull).join("") : `<div class="empty">مفيش حركات مطابقة. جرّب تغيّر الفلتر أو أضف حركة جديدة.</div>`}
    </div>`;
}
function txRowFull(t) {
  const c = catOf(t.cat);
  return `<div class="tx">
    <div class="ic" style="background:${c.color}22;color:${c.color}">${catIco(c.icon)}</div>
    <div class="body"><b>${esc(c.name)}${t.note ? " — " + esc(t.note) : ""}</b><span>${esc(t.date)} · ${esc(t.method || "كاش")}</span></div>
    <div class="amt ${t.type === "income" ? "inc" : "exp"}">${t.type === "income" ? "+" : "−"}${egp(t.amount)}</div>
    <div class="acts"><button class="iconbtn" data-edit="${esc(t.id)}" title="تعديل">${ico("pencil")}</button><button class="iconbtn" data-del="${esc(t.id)}" title="حذف">${ico("trash")}</button></div>
  </div>`;
}
function wireTx() {
  $("#addTop") && ($("#addTop").onclick = () => txModal());
  $("#fq").oninput = () => { state.filter.q = $("#fq").value; renderView(); setTimeout(() => { const el = $("#fq"); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 0); };
  $("#ftype").onchange = () => { state.filter.type = $("#ftype").value; renderView(); };
  $("#fcat").onchange = () => { state.filter.cat = $("#fcat").value; renderView(); };
  $("#fclear").onclick = () => { state.filter = { type: "", cat: "", q: "" }; renderView(); };
  $$("[data-del]").forEach((b) => (b.onclick = async () => {
    if (!confirm("تحذف الحركة دي؟")) return;
    try { await api("/tx/" + b.dataset.del, { method: "DELETE" }); await loadData(); renderView(); toast("اتحذفت"); }
    catch (e) { toast(e.message, true); }
  }));
  $$("[data-edit]").forEach((b) => (b.onclick = () => {
    const t = state.tx.find((x) => x.id === b.dataset.edit);
    if (t) txModal(t);
  }));
}

/* ---------- transaction modal ---------- */
function txModal(t) {
  const isEdit = !!t;
  const cats = state.cats;
  modal(`<h3>${isEdit ? "تعديل حركة" : "حركة جديدة"}</h3>
    <form id="txForm">
      <div class="seg" style="width:100%;margin-bottom:12px" id="typeSeg">
        <button type="button" data-t="expense" class="${!isEdit || t.type === "expense" ? "on" : ""}" style="flex:1">مصروف</button>
        <button type="button" data-t="income" class="${isEdit && t.type === "income" ? "on" : ""}" style="flex:1">دخل</button>
      </div>
      <div class="field"><label>المبلغ (جنيه)</label><input name="amount" inputmode="decimal" required placeholder="مثال: 250" value="${isEdit ? esc(t.amount) : ""}"></div>
      <div class="field"><label>التصنيف</label><select name="cat" id="catSel" required>${cats.map((c) => `<option value="${esc(c.id)}" data-type="${esc(c.type)}" ${isEdit && t.cat === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div class="field"><label>التاريخ</label><input type="date" name="date" required value="${isEdit ? esc(t.date) : today()}"></div>
        <div class="field"><label>طريقة الدفع</label><select name="method">${["كاش", "فيزا", "محفظة إلكترونية", "تحويل بنكي"].map((x) => `<option ${isEdit && t.method === x ? "selected" : ""}>${x}</option>`).join("")}</select></div>
      </div>
      <div class="field"><label>ملاحظة (اختياري)</label><input name="note" maxlength="200" value="${isEdit ? esc(t.note || "") : ""}" placeholder="مثال: عشاء مع الشغل"></div>
      <div style="display:flex;gap:8px;margin-top:6px">
        <button class="btn p" type="submit" style="flex:1">${isEdit ? "حفظ التعديل" : "إضافة"}</button>
        <button class="btn" type="button" data-close>إلغاء</button>
      </div>
    </form>`, (boxEl) => {
    let type = isEdit ? t.type : "expense";
    const catSel = $("#catSel", boxEl);
    const filterCats = () => {
      [...catSel.options].forEach((o) => (o.hidden = o.dataset.type !== type));
      const first = [...catSel.options].find((o) => !o.hidden);
      if (catSel.selectedOptions[0]?.hidden && first) catSel.value = first.value;
    };
    filterCats();
    $$("#typeSeg button", boxEl).forEach((b) => (b.onclick = () => {
      type = b.dataset.t;
      $$("#typeSeg button", boxEl).forEach((x) => x.classList.toggle("on", x === b));
      filterCats();
    }));
    $("#txForm", boxEl).onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      f.type = type;
      f.amount = Number(String(f.amount).replace(/[^\d.]/g, ""));
      const btn = e.target.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        if (isEdit) await api("/tx/" + t.id, { method: "PUT", body: JSON.stringify(f) });
        else await api("/tx", { method: "POST", body: JSON.stringify(f) });
        closeModal(); await loadData(); renderView(); toast(isEdit ? "اتحفظت" : "اتضافت");
      } catch (err) { toast(err.message, true); btn.disabled = false; }
    };
  });
}

/* ---------- analysis ---------- */
function viewAnalysis() {
  const t = totals();
  const cats = byCategory(t.list);
  const days = dailySeries();
  const top = t.list.filter((x) => x.type === "expense").sort((a, b) => b.amount - a.amount).slice(0, 5);
  const prev = totals(shiftMonth(state.month, -1));
  const diff = prev.exp ? Math.round(((t.exp - prev.exp) / prev.exp) * 100) : 0;
  const dayCount = days.filter((d) => d.exp > 0).length || 1;
  return `${topbar("التحليل", `مقارنة وتوزيع مصاريف ${monthLabel(state.month)}`)}
    <div class="kpis">
      <div class="card kpi"><span>متوسط المصروف اليومي</span><b>${egp(t.exp / dayCount)}</b><div class="sub">${dayCount} يوم فيهم مصاريف</div></div>
      <div class="card kpi"><span>أكبر مصروف</span><b>${egp(top[0] ? top[0].amount : 0)}</b><div class="sub">${top[0] ? esc(catOf(top[0].cat).name) : "—"}</div></div>
      <div class="card kpi"><span>مقارنة بالشهر اللي فات</span><b style="color:${diff > 0 ? "var(--bad)" : "var(--ok)"}">${diff > 0 ? "+" : ""}${diff}%</b><div class="sub">${monthLabel(shiftMonth(state.month, -1))}: ${egp(prev.exp)}</div></div>
      <div class="card kpi"><span>نسبة الادخار</span><b>${t.inc ? Math.max(0, Math.round((t.bal / t.inc) * 100)) : 0}%</b><div class="sub">من دخل الشهر</div></div>
    </div>
    <div class="grid2">
      <div class="card panel"><h3>آخر ٦ شهور</h3>${monthlyBars()}</div>
      <div class="card panel"><h3>توزيع المصاريف</h3>
        ${cats.length ? `<div class="donut">${donutSVG(cats, 150)}<div class="legend">${cats.map((c) => `<a class="row" href="#/tx?cat=${encodeURIComponent(c.id)}" title="اعرض حركات ${esc(c.name)}"><span class="dot" style="background:${c.color}"></span>${esc(c.name)}<b>${egp(c.total)}</b></a>`).join("")}</div></div>` : `<div class="empty">مفيش بيانات الشهر ده.</div>`}
      </div>
    </div>
    <div class="card panel" style="margin-top:16px"><h3>أكبر ٥ مصاريف</h3>
      ${top.length ? top.map((x) => `<div class="tx"><div class="ic" style="background:${catOf(x.cat).color}22;color:${catOf(x.cat).color}">${catIco(catOf(x.cat).icon)}</div>
        <div class="body"><b>${esc(catOf(x.cat).name)}</b><span>${esc(x.date)}${x.note ? " · " + esc(x.note) : ""}</span></div>
        <div class="amt exp">${egp(x.amount)}</div></div>`).join("") : `<div class="empty">مفيش مصاريف مسجلة.</div>`}
    </div>`;
}

/* ---------- categories ---------- */
function viewCats() {
  const exp = state.cats.filter((c) => c.type === "expense");
  const inc = state.cats.filter((c) => c.type === "income");
  const tot = new Map();
  state.tx.forEach((t) => tot.set(t.cat, (tot.get(t.cat) || 0) + Number(t.amount || 0)));
  const totalOf = (id) => tot.get(id) || 0;
  const row = (c) => `<div class="catrow"><span class="ic" style="background:${c.color}22;color:${c.color}">${catIco(c.icon)}</span>
    <span>${esc(c.name)}</span><span class="sp small mut">${totalOf(c.id) ? egp(totalOf(c.id)) : ""}</span>
    <button class="iconbtn" data-catdel="${esc(c.id)}" title="حذف">${ico("trash")}</button></div>`;
  return `${topbar("التصنيفات", "نظّم مصاريفك بالطريقة اللي تناسبك")}
    <div class="grid2">
      <div class="card panel"><h3>تصنيفات المصاريف <span class="sp">${exp.length}</span></h3><div class="catlist">${exp.map(row).join("")}</div></div>
      <div class="card panel"><h3>تصنيفات الدخل <span class="sp">${inc.length}</span></h3><div class="catlist">${inc.map(row).join("")}</div></div>
    </div>
    <div class="card panel" style="margin-top:16px;max-width:560px">
      <h3>تصنيف جديد</h3>
      <form id="catForm">
        <div style="display:grid;grid-template-columns:1fr 120px 90px;gap:10px">
          <div class="field"><label>الاسم</label><input name="name" required maxlength="40" placeholder="مثال: قهوة"></div>
          <div class="field"><label>النوع</label><select name="type"><option value="expense">مصروف</option><option value="income">دخل</option></select></div>
          <div class="field"><label>اللون</label><input type="color" name="color" value="#0d9488" style="padding:4px;height:42px"></div>
        </div>
        <div class="field"><label>الرمز</label>
          <input type="hidden" name="icon" value="tag" id="iconVal">
          <div class="icopick" id="icopick">${PALETTE.map((k, i) => `<button type="button" data-k="${k}" class="${i === 0 ? "on" : ""}" title="${k}">${ico(k)}</button>`).join("")}</div>
        </div>
        <button class="btn p">إضافة التصنيف</button>
      </form>
    </div>`;
}
function wireCats() {
  $$("#icopick button").forEach((b) => (b.onclick = () => {
    $$("#icopick button").forEach((x) => x.classList.toggle("on", x === b));
    $("#iconVal").value = b.dataset.k;
  }));
  $$("[data-catdel]").forEach((b) => (b.onclick = async () => {
    if (!confirm("تحذف التصنيف؟ الحركات المرتبطة بيه هتفضل موجودة لكن من غير تصنيف.")) return;
    try { await api("/cat/" + b.dataset.catdel, { method: "DELETE" }); await loadData(); renderView(); toast("اتحذف"); }
    catch (e) { toast(e.message, true); }
  }));
  $("#catForm").onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    try { await api("/cat", { method: "POST", body: JSON.stringify(f) }); await loadData(); renderView(); toast("اتضاف"); }
    catch (err) { toast(err.message, true); }
  };
}

/* ---------- settings ---------- */
function viewSettings() {
  const budget = state.budgets[state.month] || "";
  return `${topbar("الإعدادات", "بياناتك وميزانيتك")}
    <div class="grid2">
      <div class="card panel"><h3>الميزانية الشهرية</h3>
        <p class="small mut">حدّد سقف مصروفك في ${monthLabel(state.month)}، وهنحسبلك الباقي وننبهك لما تقرب تخلص.</p>
        <form id="budgetForm" style="display:flex;gap:8px;align-items:flex-end">
          <div class="field" style="flex:1;margin:0"><label>الميزانية (جنيه)</label><input name="amount" inputmode="decimal" value="${esc(budget)}" placeholder="مثال: 12000"></div>
          <button class="btn p">حفظ</button>
        </form>
      </div>
      <div class="card panel"><h3>حسابك</h3>
        <div class="small" style="display:grid;gap:6px">
          <div>الاسم: <b>${esc(state.user.name)}</b></div>
          <div>الموبايل: <b>${esc(state.user.phone)}</b></div>
          <div>عدد الحركات: <b>${state.tx.length}</b></div>
        </div>
        <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
          <a class="btn p" href="/api/export.csv">${ico("download")} تصدير CSV</a>
          <button class="btn" id="logoutBtn">تسجيل الخروج</button>
        </div>
      </div>
    </div>
    <div class="card panel" style="margin-top:16px;max-width:620px;border-color:#f3d7d3">
      <h3 style="color:var(--bad)">حذف البيانات</h3>
      <p class="small mut">بيمسح كل الحركات والميزانيات على حسابك، ومش ممكن التراجع. التصنيفات بتفضل.</p>
      <button class="btn r" id="wipeBtn">امسح كل حركاتي</button>
    </div>`;
}
function wireSettings() {
  $("#budgetForm").onsubmit = async (e) => {
    e.preventDefault();
    const amount = Number(String(new FormData(e.target).get("amount")).replace(/[^\d.]/g, "")) || 0;
    try { await api("/budget", { method: "POST", body: JSON.stringify({ month: state.month, amount }) }); await loadData(); renderView(); toast("اتحفظت الميزانية"); }
    catch (err) { toast(err.message, true); }
  };
  $("#logoutBtn").onclick = async () => { await api("/logout", { method: "POST" }); state.user = null; renderAuth(); };
  $("#wipeBtn").onclick = async () => {
    if (prompt('للتأكيد اكتب كلمة: مسح') !== "مسح") return;
    try { await api("/wipe", { method: "POST" }); await loadData(); renderView(); toast("اتمسحت كل الحركات"); }
    catch (e) { toast(e.message, true); }
  };
}

/* ---------- router ---------- */
function route() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [seg, qs] = raw.split("?");
  const q = new URLSearchParams(qs || "");
  state.route = NAV.some(([k]) => k === (seg || "dash")) ? (seg || "dash") : "dash";
  if (q.has("cat")) state.filter.cat = q.get("cat");
  if (q.get("m") && /^\d{4}-\d{2}$/.test(q.get("m"))) state.month = q.get("m");
  if (!state.user) return renderAuth();
  renderApp();
}
window.addEventListener("hashchange", route);

(async function boot() {
  paintTheme();
  try {
    const me = await api("/me");
    if (me.user) { await loadData(); state.user = me.user; }
  } catch { }
  if (state.user) route(); else renderAuth();
})();
