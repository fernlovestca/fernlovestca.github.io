import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const CFG = window.APP_CONFIG || {};
const $app = document.getElementById("app");
const BUCKET = "dashboards";
const TH_MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const KINDS = {
  ecom: "E-Commerce", action_plan: "Action Plan", ads: "ADS", ig: "Instagram",
  line: "LINE OA", tiktok: "TikTok", other: "อื่นๆ",
};
const ROLES = { admin: "แอดมิน", lead: "หัวหน้าทีม", member: "สมาชิก" };

// ---------------------------------------------------------------- icons (Lucide-style line icons, ISC licence)
const ICONS = {
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  logo: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  expand: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  folder: '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
};
const icon = (name, size = 16) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ""}</svg>`;

// ---------------------------------------------------------------- sales-channel logos (decorative)
// Shopee & TikTok glyphs: Simple Icons (CC0). Trademarks belong to their owners; used here only to label the shop's own sales channels.
// Lazada & Thaimart: text badges (no freely licensed logo file was available) — replace with official files in /assets if supplied.
const CHANNEL_LOGOS = [
  { cls: "shopee", label: "Shopee", svg: '<svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M15.9414 17.9633c.229-1.879-.981-3.077-4.1758-4.0969-1.548-.528-2.277-1.22-2.26-2.1719.065-1.056 1.048-1.825 2.352-1.85a5.2898 5.2898 0 0 1 2.8838.89c.116.072.197.06.263-.039.09-.145.315-.494.39-.62.051-.081.061-.187-.068-.281-.185-.1369-.704-.4149-.983-.5319a6.4697 6.4697 0 0 0-2.5118-.514c-1.909.008-3.4129 1.215-3.5389 2.826-.082 1.1629.494 2.1078 1.73 2.8278.262.152 1.6799.716 2.2438.892 1.774.552 2.695 1.5419 2.478 2.6969-.197 1.047-1.299 1.7239-2.818 1.7439-1.2039-.046-2.2878-.537-3.1278-1.19l-.141-.11c-.104-.08-.218-.075-.287.03-.05.077-.376.547-.458.67-.077.108-.035.168.045.234.35.293.817.613 1.134.775a6.7097 6.7097 0 0 0 2.8289.727 4.9048 4.9048 0 0 0 2.0759-.354c1.095-.465 1.8029-1.394 1.9449-2.554zM11.9986 1.4009c-2.068 0-3.7539 1.95-3.8329 4.3899h7.6657c-.08-2.44-1.765-4.3899-3.8328-4.3899zm7.8516 22.5981-.08.001-15.7843-.002c-1.074-.04-1.863-.91-1.971-1.991l-.01-.195L1.298 6.2858a.459.459 0 0 1 .45-.494h4.9748C6.8448 2.568 9.1607 0 11.9996 0c2.8388 0 5.1537 2.5689 5.2757 5.7898h4.9678a.459.459 0 0 1 .458.483l-.773 15.5883-.007.131c-.094 1.094-.979 1.9769-2.0709 2.0059z"/></svg>' },
  { cls: "tiktok", label: "TikTok Shop", svg: '<svg viewBox="-1 -1 26 26" aria-hidden="true"><path transform="translate(-.7 -.7)" fill="#25F4EE" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/><path transform="translate(.7 .7)" fill="#FE2C55" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/><path fill="#fff" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>' },
  { cls: "lazada", label: "Lazada", text: "Lazada" },
  { cls: "thaimart", label: "Thaimart", text: "Thai<br>mart" },
];
function channelLogos() {
  return `<div class="float-logos" aria-hidden="true">${CHANNEL_LOGOS.map((l, i) => `
    <div class="float-card fc-${i}"><div class="logo-tile ${l.cls}">${l.svg || `<span>${l.text}</span>`}</div><span class="logo-name">${l.label}</span></div>`).join("")}</div>`;
}

// ---------------------------------------------------------------- helpers
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad2 = (n) => String(n).padStart(2, "0");
const yy = (yearBE) => String(yearBE).slice(-2);
const monthLabel = (y, m) => `${TH_MONTHS[m - 1]} ${yy(y)}`;
// รอบรายงานเดือน M = 24 ของเดือนก่อน ถึง 23 ของเดือน M
const periodLabel = (y, m) => {
  const pm = m === 1 ? 12 : m - 1;
  const py = m === 1 ? y - 1 : y;
  return `24 ${TH_MONTHS[pm - 1]}${py !== y ? " " + yy(py) : ""} – 23 ${TH_MONTHS[m - 1]} ${yy(y)}`;
};
const currentYearBE = () => new Date().getFullYear() + 543;
function toast(msg, ms = 2500) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast("คัดลอกแล้ว"); }
  catch { prompt("คัดลอกข้อความนี้", text); }
}
function fmtBytes(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.round(n / 1024) + " KB"; }

// ---------------------------------------------------------------- setup check
const configured = CFG.SUPABASE_URL && !CFG.SUPABASE_URL.includes("YOUR-PROJECT") && CFG.SUPABASE_ANON_KEY && !CFG.SUPABASE_ANON_KEY.startsWith("YOUR-");
if (!configured) {
  $app.innerHTML = `<div class="card login"><h1>ยังไม่ได้ตั้งค่า</h1>
    <p class="muted">ใส่ SUPABASE_URL และ SUPABASE_ANON_KEY ในไฟล์ <code>config.js</code> ก่อนใช้งาน</p></div>`;
  throw new Error("APP_CONFIG missing");
}
document.title = CFG.APP_NAME || document.title;
document.getElementById("app-name").textContent = CFG.APP_NAME || "E-Commerce Dashboard";

const sb = createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
const state = { session: null, me: null, brands: [], isAdmin: false };

// ---------------------------------------------------------------- auth
async function loadMe() {
  const email = state.session.user.email.toLowerCase();
  const [{ data: me }, { data: brands }] = await Promise.all([
    sb.from("members").select("*").eq("email", email).maybeSingle(),
    sb.from("brands").select("*").order("sort"),
  ]);
  state.me = me;
  state.isAdmin = me?.role === "admin";
  state.brands = brands || [];
}

function renderLogin(mode = "login", msg = "") {
  document.getElementById("topbar").hidden = true;
  document.body.classList.add("auth");
  $app.className = "";
  $app.innerHTML = `
  <div class="card login stack">
    <div class="login-head"><div class="login-badge">${icon("lock", 18)}</div>
      <div class="eyebrow">Executive Reporting Portal</div>
      <h1 class="grad-text">${esc(CFG.APP_NAME || "E-Commerce Performance Report")}</h1>
      <div class="muted small">ระบบรายงานผลการดำเนินงาน E-Commerce · เฉพาะสมาชิกที่ได้รับเชิญ</div></div>
    <div class="tabs">
      <button data-mode="login" class="${mode === "login" ? "active" : ""}">Sign in</button>
      <button data-mode="signup" class="${mode === "signup" ? "active" : ""}">First-time setup</button>
    </div>
    <form id="auth-form" class="stack">
      <label class="field"><span>Email · อีเมล</span><input type="email" name="email" required autocomplete="email"></label>
      <label class="field"><span>Password · รหัสผ่าน${mode === "signup" ? " (อย่างน้อย 8 ตัว)" : ""}</span>
        <input type="password" name="password" required minlength="${mode === "signup" ? 8 : 6}" autocomplete="${mode === "signup" ? "new-password" : "current-password"}"></label>
      ${mode === "signup" ? `<label class="field"><span>Confirm password · ยืนยันรหัสผ่าน</span><input type="password" name="password2" required minlength="8" autocomplete="new-password"></label>` : ""}
      <div id="auth-msg">${msg}</div>
      <button class="btn" type="submit" style="width:100%;justify-content:center">${mode === "signup" ? "Create password &amp; continue" : "Sign in"}</button>
      <div class="muted small">${mode === "signup"
        ? "ใช้อีเมลที่แอดมินเพิ่มไว้ให้ ถ้ายังไม่ได้รับเชิญจะตั้งรหัสไม่ได้"
        : "ลืมรหัสผ่าน? แจ้งแอดมินให้กด \"ล้างรหัสผ่าน\" แล้วมาตั้งใหม่ที่แท็บ ตั้งรหัสผ่านครั้งแรก"}</div>
    </form>
  </div>`;
  $app.querySelectorAll(".tabs button").forEach((b) => (b.onclick = () => renderLogin(b.dataset.mode)));
  const form = document.getElementById("auth-form");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const email = String(f.get("email")).trim().toLowerCase();
    const password = String(f.get("password"));
    const out = document.getElementById("auth-msg");
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true; out.innerHTML = `<span class="muted">กำลังตรวจสอบ…</span>`;
    try {
      if (mode === "signup") {
        if (password !== f.get("password2")) throw new Error("รหัสผ่านสองช่องไม่ตรงกัน");
        const { data, error } = await sb.auth.signUp({ email, password });
        if (error) {
          if (/database error|not_invited/i.test(error.message)) throw new Error("อีเมลนี้ยังไม่ได้รับเชิญ กรุณาติดต่อแอดมิน");
          if (/already registered|already exists/i.test(error.message)) throw new Error("อีเมลนี้ตั้งรหัสผ่านไว้แล้ว ใช้แท็บ เข้าสู่ระบบ");
          throw error;
        }
        if (!data.session) {
          // ถ้าเปิด Confirm email ไว้ หรืออีเมลนี้มีบัญชีแล้ว
          if (data.user && data.user.identities && data.user.identities.length === 0)
            throw new Error("อีเมลนี้ตั้งรหัสผ่านไว้แล้ว ใช้แท็บ เข้าสู่ระบบ");
          out.innerHTML = `<span class="success">ส่งอีเมลยืนยันแล้ว กรุณากดลิงก์ในอีเมลก่อนเข้าสู่ระบบ</span>`;
          btn.disabled = false; return;
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) {
          if (/invalid login/i.test(error.message)) throw new Error("อีเมลหรือรหัสผ่านไม่ถูกต้อง (ถ้ายังไม่เคยตั้งรหัส ใช้แท็บ ตั้งรหัสผ่านครั้งแรก)");
          if (/not confirmed/i.test(error.message)) throw new Error("อีเมลยังไม่ได้ยืนยัน กรุณากดลิงก์ในอีเมล");
          throw error;
        }
      }
    } catch (err) {
      out.innerHTML = `<span class="error">${esc(err.message)}</span>`;
      btn.disabled = false;
    }
  };
}

function renderChrome() {
  document.getElementById("topbar").hidden = false;
  document.body.classList.remove("auth");
  document.getElementById("user-email").textContent = `${state.me?.display_name || ""} ${state.session.user.email}`.trim();
  const route = location.hash || "#/";
  const links = [["#/", "dashboard", "Dashboards"], ["/listings/", "folder", "จัดการสินค้า"]];
  if (state.isAdmin) links.push(["#/upload", "upload", "Upload"], ["#/members", "users", "Members"]);
  document.getElementById("nav").innerHTML = links
    .map(([h, ic, t]) => `<a href="${h}" class="${route === h || (h !== "#/" && route.startsWith(h)) || (h === "#/" && route.startsWith("#/home")) ? "active" : ""}">${icon(ic)}${t}</a>`).join("");
}
document.getElementById("logout").onclick = () => sb.auth.signOut();

// ---------------------------------------------------------------- router
async function route() {
  if (!state.session) return renderLogin();
  if (!state.me) {
    renderChrome();
    $app.innerHTML = `<div class="card login"><h2>บัญชีนี้ยังไม่ได้รับสิทธิ์</h2><p class="muted">กรุณาติดต่อแอดมินให้เพิ่มอีเมลของคุณ</p></div>`;
    return;
  }
  renderChrome();
  const [, page, arg] = (location.hash || "#/").split("/");
  $app.className = "";
  try {
    if (page === "view" && arg) return await renderViewer(arg);
    if (page === "upload" && state.isAdmin) return await renderUpload();
    if (page === "members" && state.isAdmin) return await renderMembers();
    return await renderHome(arg && /^\d{4}$/.test(arg) ? +arg : null);
  } catch (err) {
    console.error(err);
    $app.innerHTML = `<div class="card"><h2>เกิดข้อผิดพลาด</h2><p class="error">${esc(err.message || err)}</p></div>`;
  }
}
window.addEventListener("hashchange", route);

// ---------------------------------------------------------------- home: เลือกร้าน + เดือน
async function renderHome(yearArg) {
  const { data: dashes, error } = await sb.from("dashboards").select("id,brand_id,year_be,month,kind,title").order("year_be").order("month");
  if (error) throw error;
  // ปีที่มีข้อมูล + ปีปัจจุบัน + ปีหน้า (ปีใหม่จะโผล่เองทุกปีโดยไม่ต้องแก้โค้ด)
  const now = currentYearBE();
  const years = [...new Set([...dashes.map((d) => d.year_be), now, now + 1])].sort((a, b) => a - b);
  const saved = +localStorage.getItem("year") || null;
  const year = yearArg || (saved && years.includes(saved) ? saved : now);
  if (!years.includes(year)) { years.push(year); years.sort((a, b) => a - b); }
  localStorage.setItem("year", year);

  if (!state.brands.length) {
    $app.innerHTML = `<div class="card"><h2>ยังไม่มีร้านที่คุณเห็นได้</h2><p class="muted">ให้แอดมินเพิ่มสิทธิ์ร้านให้คุณในหน้า สมาชิก</p></div>`;
    return;
  }
  const byBrand = {};
  for (const d of dashes.filter((d) => d.year_be === year)) ((byBrand[d.brand_id] ||= {})[d.month] ||= []).push(d);

  const total = (id) => Object.keys(byBrand[id] || {}).length;
  let active = localStorage.getItem("folder") || state.brands[0].id;
  if (!state.brands.some((b) => b.id === active)) active = state.brands[0].id;

  $app.innerHTML = `
  <div class="stack">
    <section class="hero">
      ${channelLogos()}
      <div class="hero-tag">E-Commerce Performance Report · รายงานผลการดำเนินงาน</div>
      <h1 class="hero-title grad-text">Monthly<br>Performance</h1>
      <div class="hero-pill">Dashboard FY ${year}</div>
      <div class="hero-th">แดชบอร์ดรายงานผลรายเดือน ทุกช่องทางออนไลน์</div>
      <div class="hero-sub">Reporting cycle: 24th – 23rd · รอบรายงานวันที่ 24 ถึง 23 ของเดือน · เลือกแฟ้มแบรนด์และเดือนที่ต้องการ</div>
      <div class="hero-actions">
        <div class="year-switch" role="tablist" aria-label="Fiscal year">
          <span class="ys-label">${icon("calendar")} Fiscal year · ปี พ.ศ.</span>
          ${years.map((y) => `<a role="tab" href="#/home/${y}" class="ys-btn ${y === year ? "active" : ""}">${y}${y === now + 1 ? `<small>ปีหน้า</small>` : y === now ? `<small>ปีนี้</small>` : ""}</a>`).join("")}
        </div>
        ${state.isAdmin ? `<a class="btn light" href="#/upload">${icon("upload")} Upload report</a>` : ""}
      </div>
    </section>

    <div class="folder">
      <div class="folder-tabs" role="tablist">
        ${state.brands.map((b, i) => `
          <button class="folder-tab ${b.id === active ? "active" : ""}" data-folder="${esc(b.id)}" role="tab" style="--i:${i}">
            ${icon("folder")}${esc(b.name)}<span class="tab-count">${total(b.id)}</span>
          </button>`).join("")}
      </div>
      ${state.brands.map((b) => `
      <section class="folder-body" data-body="${esc(b.id)}" ${b.id === active ? "" : "hidden"}>
        <div class="folder-head">
          <div><div class="folder-label">Brand portfolio · แฟ้มแบรนด์</div><h2 class="folder-title">${esc(b.name)}</h2></div>
          <div class="folder-meta"><strong>${total(b.id)}</strong><span>/ 12</span><div class="small">reports on file · รายงานในปี ${year}</div></div>
        </div>
        <div class="months">
          ${Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
            const list = (byBrand[b.id] || {})[m] || [];
            return `<div class="month ${list.length ? "has" : ""}">
              <div class="m">${monthLabel(year, m)}</div><div class="p">${periodLabel(year, m)}</div>
              <div class="chips">${list.map((d) => `<a class="chip" href="#/view/${d.id}" title="${esc(d.title || "")}">${icon("file", 13)}${esc(KINDS[d.kind] || d.kind)}</a>`).join("") || `<span class="empty">No report · ยังไม่มีไฟล์</span>`}</div>
            </div>`;
          }).join("")}
        </div>
      </section>`).join("")}
    </div>
  </div>`;
  $app.querySelectorAll(".folder-tab").forEach((t) => (t.onclick = () => {
    localStorage.setItem("folder", t.dataset.folder);
    $app.querySelectorAll(".folder-tab").forEach((x) => x.classList.toggle("active", x === t));
    $app.querySelectorAll(".folder-body").forEach((x) => (x.hidden = x.dataset.body !== t.dataset.folder));
  }));
}

// ---------------------------------------------------------------- viewer
const LINK_FIX = `<script>document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[href]");if(!a)return;var h=a.getAttribute("href")||"";if(/^https?:/i.test(h)){e.preventDefault();window.open(a.href,"_blank","noopener");}},true);<\/script>`;

async function renderViewer(id) {
  const { data: d, error } = await sb.from("dashboards").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!d) { $app.innerHTML = `<div class="card"><h2>ไม่พบแดชบอร์ดนี้ หรือคุณไม่มีสิทธิ์ดู</h2><a href="#/">กลับหน้าแรก</a></div>`; return; }
  const brand = state.brands.find((b) => b.id === d.brand_id) || { name: d.brand_id };

  const { data: sibs } = await sb.from("dashboards").select("id,year_be,month").eq("brand_id", d.brand_id).eq("kind", d.kind).order("year_be").order("month");
  const idx = (sibs || []).findIndex((s) => s.id === d.id);
  const prev = idx > 0 ? sibs[idx - 1] : null;
  const next = idx >= 0 && idx < sibs.length - 1 ? sibs[idx + 1] : null;

  $app.className = "full";
  $app.innerHTML = `
    <div class="viewer-bar">
      <a class="btn ghost small" href="#/home/${d.year_be}">${icon("back")}<span class="lbl"> Back</span></a>
      <div class="vb-title"><strong>${esc(brand.name)} · ${esc(KINDS[d.kind] || d.kind)} · ${monthLabel(d.year_be, d.month)}</strong>
      <span class="muted small">${periodLabel(d.year_be, d.month)}</span></div>
      <span class="spacer"></span>
      <button class="btn ghost small" id="prev" ${prev ? "" : "disabled"}>${icon("left")}<span class="lbl"> Previous</span></button>
      <button class="btn ghost small" id="next" ${next ? "" : "disabled"}><span class="lbl">Next </span>${icon("right")}</button>
      <button class="btn ghost small" id="line">${icon("send")}<span class="lbl-m"> LINE</span><span class="lbl"> Share to LINE</span></button>
      <button class="btn ghost small" id="full">${icon("expand")}<span class="lbl"> Full screen</span></button>
      <button class="btn ghost small" id="dl">${icon("download")}<span class="lbl"> Download</span></button>
      ${state.isAdmin ? `<button class="btn danger small" id="del">${icon("trash")}<span class="lbl"> Delete</span></button>` : ""}
    </div>
    <div id="frame-wrap"><div class="center muted">กำลังเปิดแดชบอร์ด…</div></div>`;

  if (prev) document.getElementById("prev").onclick = () => (location.hash = `#/view/${prev.id}`);
  if (next) document.getElementById("next").onclick = () => (location.hash = `#/view/${next.id}`);
  document.getElementById("line").onclick = () => copyText(
    `[Monthly Report] ${brand.name} ${KINDS[d.kind] || ""} เดือน ${monthLabel(d.year_be, d.month)} (${periodLabel(d.year_be, d.month)}) ขึ้นระบบแล้ว\nดูได้ที่: ${location.origin}${location.pathname}#/view/${d.id}`);

  const { data: blob, error: dlErr } = await sb.storage.from(BUCKET).download(d.storage_path);
  if (dlErr) throw dlErr;
  let html = await blob.text();
  html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + LINK_FIX) : LINK_FIX + html;

  const iframe = document.createElement("iframe");
  iframe.className = "viewer-frame";
  // sandbox ไม่มี allow-same-origin: สคริปต์ในแดชบอร์ดทำงานได้ แต่เข้าถึงข้อมูลล็อกอินของแอปไม่ได้
  iframe.setAttribute("sandbox", "allow-scripts allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads");
  iframe.srcdoc = html;
  const wrap = document.getElementById("frame-wrap");
  wrap.innerHTML = ""; wrap.appendChild(iframe);

  document.getElementById("full").onclick = () => iframe.requestFullscreen?.();
  document.getElementById("dl").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `dashboard_${d.brand_id}_${d.kind}_${yy(d.year_be)}-${pad2(d.month)}.html`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const del = document.getElementById("del");
  if (del) del.onclick = async () => {
    if (!confirm(`ลบแดชบอร์ด ${brand.name} ${monthLabel(d.year_be, d.month)} ?`)) return;
    await sb.storage.from(BUCKET).remove([d.storage_path]);
    const { error } = await sb.from("dashboards").delete().eq("id", d.id);
    if (error) return toast("ลบไม่สำเร็จ: " + error.message);
    toast("ลบแล้ว"); location.hash = `#/home/${d.year_be}`;
  };
}

// ---------------------------------------------------------------- upload (admin)
export function guessFromFile(name, title) {
  const text = `${name} ${title || ""}`;
  const up = text.toUpperCase();
  let brand = null;
  if (/ATELIER/.test(up)) brand = "ATELIER";
  else if (/WPC|RTD/.test(up)) brand = "WPC-RTD";
  else if (/LUCK/.test(up)) brand = "LUCK";

  let year = null, month = null;
  // 1) จากชื่อไฟล์ เช่น 69-10, 6908, _69_04
  const m1 = name.match(/(?:^|[^0-9])(6\d|7\d)[-_. ]?(0[1-9]|1[0-2])(?![0-9])/);
  if (m1) { year = 2500 + +m1[1]; month = +m1[2]; }
  // 2) จากชื่อเดือนภาษาไทยใน title เช่น "ต.ค. 69" หรือ "23 ต.ค. 2569" 
  if (!month && title) {
    const re = new RegExp(`(${TH_MONTHS.map((x) => x.replace(/\./g, "\\.")).join("|")})\\s*(25\\d\\d|\\d\\d)?`, "g");
    // เอาเดือนแรกที่มีปีกำกับ (เช่น "23 ต.ค. 2569" หรือ "ต.ค. 69 (แผนงาน พ.ย. 69)" → ต.ค.)
    let mm, last = null;
    while ((mm = re.exec(title))) {
      last = TH_MONTHS.indexOf(mm[1]) + 1;
      if (mm[2]) { month = last; year = mm[2].length === 4 ? +mm[2] : 2500 + +mm[2]; break; }
    }
    if (!month && last) month = last;
  }
  let kind = "ecom";
  if (/ACTION[_ -]?PLAN/.test(up)) kind = "action_plan";
  else if (/(^|[^A-Z])ADS([^A-Z]|$)/.test(up)) kind = "ads";
  else if (/LINE[_ ]?OA/.test(up)) kind = "line";
  else if (/TIKTOK/.test(up) && !/E-?COM/.test(up)) kind = "tiktok";
  else if (/(^|[^A-Z])IG([^A-Z]|$)|INSTAGRAM/.test(up) && !/E-?COM/.test(up)) kind = "ig";
  return { brand, year, month, kind };
}

async function renderUpload() {
  const rows = []; // {file, text, title, brand, year, month, kind, status}
  const yearOpts = (sel) => Array.from({ length: 8 }, (_, i) => currentYearBE() - 5 + i)
    .map((y) => `<option ${y === sel ? "selected" : ""}>${y}</option>`).join("");

  $app.innerHTML = `
  <div class="stack">
    <div><div class="eyebrow">Report Management</div><h1 class="grad-text">Upload Monthly Reports</h1><div class="hero-th small-th">อัปโหลดแดชบอร์ดรายเดือน</div>
      <div class="muted small">เลือกไฟล์ HTML ได้หลายไฟล์พร้อมกัน ระบบเดาร้าน/เดือนจากชื่อไฟล์ให้ ตรวจแล้วแก้ได้ก่อนกดบันทึก ถ้าเดือนนั้นมีไฟล์แล้วจะถูกแทนที่</div></div>
    <label class="drop" id="drop">
      <input type="file" id="files" accept=".html,.htm,text/html" multiple hidden>
      <div class="drop-icon">${icon("folder", 30)}</div><strong>Drag &amp; drop .html files · ลากไฟล์มาวางที่นี่</strong><div class="muted small">หรือคลิกเพื่อเลือกไฟล์</div>
    </label>
    <div class="card" id="tbl-card" hidden>
      <table class="list stackable"><thead><tr><th>File · ไฟล์</th><th>Brand · แบรนด์</th><th>Year · ปี</th><th>Month · เดือน</th><th>Type · ประเภท</th><th>Status · สถานะ</th><th></th></tr></thead><tbody id="tbody"></tbody></table>
      <div class="row" style="margin-top:14px"><span class="spacer"></span><button class="btn" id="save">${icon("upload")} Save all · บันทึกทั้งหมด</button></div>
    </div>
  </div>`;

  const tbody = document.getElementById("tbody");
  const draw = () => {
    document.getElementById("tbl-card").hidden = !rows.length;
    tbody.innerHTML = rows.map((r, i) => `
      <tr data-i="${i}">
        <td class="td-main"><div>${esc(r.file.name)}</div><div class="muted small">${esc(r.title || "")} · ${fmtBytes(r.file.size)}</div></td>
        <td data-label="Brand · แบรนด์"><select data-k="brand"><option value="">– เลือก –</option>${state.brands.map((b) => `<option value="${esc(b.id)}" ${b.id === r.brand ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select></td>
        <td data-label="Year · ปี"><select data-k="year">${yearOpts(r.year || currentYearBE())}</select></td>
        <td data-label="Month · เดือน"><select data-k="month"><option value="">–</option>${TH_MONTHS.map((t, j) => `<option value="${j + 1}" ${j + 1 === r.month ? "selected" : ""}>${t}</option>`).join("")}</select></td>
        <td data-label="Type · ประเภท"><select data-k="kind">${Object.entries(KINDS).map(([k, t]) => `<option value="${k}" ${k === r.kind ? "selected" : ""}>${t}</option>`).join("")}</select></td>
        <td data-label="Status · สถานะ" class="${r.status === "สำเร็จ" ? "status-ok" : r.status?.startsWith("ผิดพลาด") ? "status-bad" : "status-wait"}">${esc(r.status || "รอบันทึก")}</td>
        <td class="td-rm"><button class="btn ghost small" data-rm title="Remove">${icon("x")}</button></td>
      </tr>`).join("");
    tbody.querySelectorAll("select").forEach((s) => (s.onchange = () => {
      const r = rows[+s.closest("tr").dataset.i]; const k = s.dataset.k;
      r[k] = k === "year" || k === "month" ? +s.value || null : s.value || null;
    }));
    tbody.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { rows.splice(+b.closest("tr").dataset.i, 1); draw(); }));
  };
  const addFiles = async (files) => {
    for (const file of files) {
      if (!/\.html?$/i.test(file.name)) { toast(`ข้าม ${file.name} (ไม่ใช่ไฟล์ HTML)`); continue; }
      const text = await file.text();
      const title = (text.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.trim() || "";
      const g = guessFromFile(file.name, title);
      rows.push({ file, text, title, ...g, year: g.year || currentYearBE() });
    }
    draw();
  };
  const input = document.getElementById("files");
  input.onchange = () => { const list = [...input.files]; input.value = ""; addFiles(list); };
  const drop = document.getElementById("drop");
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove("over"); addFiles([...e.dataTransfer.files]); };

  document.getElementById("save").onclick = async (e) => {
    const btn = e.target; btn.disabled = true;
    let ok = 0;
    for (const r of rows) {
      if (r.status === "สำเร็จ") continue;
      if (!r.brand || !r.year || !r.month) { r.status = "ผิดพลาด: เลือกร้าน/เดือนให้ครบ"; continue; }
      r.status = "กำลังอัปโหลด…"; draw();
      const path = `${r.brand}/${r.year}-${pad2(r.month)}/${r.kind}.html`;
      const up = await sb.storage.from(BUCKET).upload(path, new Blob([r.text], { type: "text/html;charset=utf-8" }), { upsert: true, contentType: "text/html;charset=utf-8" });
      if (up.error) { r.status = "ผิดพลาด: " + up.error.message; draw(); continue; }
      const { error } = await sb.from("dashboards").upsert({
        brand_id: r.brand, year_be: r.year, month: r.month, kind: r.kind, title: r.title || null,
        storage_path: path, file_size: r.file.size, uploaded_by: state.session.user.email, updated_at: new Date().toISOString(),
      }, { onConflict: "brand_id,year_be,month,kind" });
      r.status = error ? "ผิดพลาด: " + error.message : "สำเร็จ";
      if (!error) ok++;
      draw();
    }
    btn.disabled = false;
    toast(`บันทึกสำเร็จ ${ok} ไฟล์`);
  };
}

// ---------------------------------------------------------------- members (admin)
async function renderMembers() {
  const [{ data: members, error }, { data: mbs }, { data: status }] = await Promise.all([
    sb.from("members").select("*").order("created_at"),
    sb.from("member_brands").select("*"),
    sb.rpc("member_login_status"),
  ]);
  if (error) throw error;
  const brandsOf = (email) => (mbs || []).filter((x) => x.email === email).map((x) => x.brand_id);
  const st = Object.fromEntries((status || []).map((s) => [s.email, s]));
  const brandBoxes = (email, selected) => state.brands.map((b) =>
    `<label class="small" style="white-space:nowrap"><input type="checkbox" data-brand="${esc(b.id)}" ${selected.includes(b.id) ? "checked" : ""}${email ? ` data-email="${esc(email)}"` : ""}> ${esc(b.name)}</label>`).join(" ");

  $app.innerHTML = `
  <div class="stack">
    <div><div class="eyebrow">Access Control</div><h1 class="grad-text">Member Management</h1><div class="hero-th small-th">จัดการสมาชิกและสิทธิ์รายแบรนด์</div><div class="muted small">ระบบเชิญเท่านั้น: เพิ่มอีเมลที่นี่ แล้วส่งลิงก์เว็บให้สมาชิกไปตั้งรหัสผ่านที่แท็บ "ตั้งรหัสผ่านครั้งแรก" แอดมินเห็นทุกร้านเสมอ</div></div>
    <form class="card stack" id="add">
      <h2>Invite member · เพิ่มสมาชิก</h2>
      <div class="row">
        <input name="email" type="email" placeholder="อีเมล" required class="grow">
        <input name="name" placeholder="ชื่อเล่น" class="grow">
        <select name="role">${Object.entries(ROLES).map(([k, t]) => `<option value="${k}" ${k === "member" ? "selected" : ""}>${t}</option>`).join("")}</select>
      </div>
      <div class="row brand-boxes"><span class="muted small">Brand access · เห็นแบรนด์:</span> ${brandBoxes(null, [])}</div>
      <div class="row"><button class="btn">${icon("plus")} Add member · เพิ่มสมาชิก</button><span class="spacer"></span></div>
    </form>
    <div class="card">
      <table class="list stackable"><thead><tr><th>Member · สมาชิก</th><th>Role · บทบาท</th><th>Brand access · สิทธิ์แบรนด์</th><th>Login · สถานะ</th><th></th></tr></thead>
      <tbody>${members.map((m) => `
        <tr>
          <td class="td-main"><div class="name-line" data-name-line="${esc(m.email)}">
            <span class="name-text">${m.display_name ? esc(m.display_name) : `<span class="muted">ยังไม่มีชื่อ</span>`}</span>
            <button class="icon-btn" type="button" data-edit-name="${esc(m.email)}" data-name="${esc(m.display_name || "")}" title="แก้ไขชื่อ · Edit name" aria-label="แก้ไขชื่อ">${icon("pencil", 15)}</button>
          </div><div class="muted small">${esc(m.email)}</div></td>
          <td data-label="Role · บทบาท"><select data-role="${esc(m.email)}" ${m.email === state.me.email ? "disabled" : ""}>${Object.entries(ROLES).map(([k, t]) => `<option value="${k}" ${k === m.role ? "selected" : ""}>${t}</option>`).join("")}</select></td>
          <td data-label="Brands · แบรนด์">${m.role === "admin" ? `<span class="muted small">ทุกร้าน</span>` : brandBoxes(m.email, brandsOf(m.email))}</td>
          <td data-label="Login · สถานะ" class="small">${st[m.email]?.has_login ? `<span class="status-ok">ตั้งแล้ว</span>` : `<span class="status-wait">ยังไม่ตั้ง</span>`}</td>
          <td class="td-act"><div class="row" style="gap:6px">
            ${st[m.email]?.has_login && m.email !== state.me.email ? `<button class="btn ghost small" data-reset="${esc(m.email)}">ล้างรหัสผ่าน</button>` : ""}
            ${m.email !== state.me.email ? `<button class="btn danger small" data-del="${esc(m.email)}">ลบ</button>` : ""}
          </div></td>
        </tr>`).join("")}</tbody></table>
    </div>
    <div class="card row"><span class="muted small">ลิงก์ที่ส่งให้สมาชิก:</span> <code>${esc(location.origin + location.pathname)}</code>
      <button class="btn ghost small" id="copy-invite">${icon("copy")} Copy invitation</button></div>
  </div>`;

  document.getElementById("copy-invite").onclick = () => copyText(
    `เชิญเข้าใช้งาน ${CFG.APP_NAME || "E-Commerce Dashboard"}\n1) เปิด ${location.origin + location.pathname}\n2) กดแท็บ "ตั้งรหัสผ่านครั้งแรก" ใส่อีเมลที่ใช้สมัครกับทีม และตั้งรหัสผ่าน\n3) ครั้งต่อไปใช้แท็บ "เข้าสู่ระบบ"`);

  const form = document.getElementById("add");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const email = String(f.get("email")).trim().toLowerCase();
    const { error } = await sb.from("members").insert({ email, display_name: String(f.get("name") || "").trim() || null, role: f.get("role") });
    if (error) return toast(/duplicate/.test(error.message) ? "อีเมลนี้มีอยู่แล้ว" : "เพิ่มไม่สำเร็จ: " + error.message);
    const picks = [...form.querySelectorAll("[data-brand]:checked")].map((c) => ({ email, brand_id: c.dataset.brand }));
    if (picks.length) await sb.from("member_brands").insert(picks);
    toast("เพิ่มสมาชิกแล้ว"); renderMembers();
  };
  $app.querySelectorAll("select[data-role]").forEach((s) => (s.onchange = async () => {
    const { error } = await sb.from("members").update({ role: s.value }).eq("email", s.dataset.role);
    toast(error ? "บันทึกไม่สำเร็จ: " + error.message : "บันทึกบทบาทแล้ว"); renderMembers();
  }));
  $app.querySelectorAll("input[data-email]").forEach((c) => (c.onchange = async () => {
    const row = { email: c.dataset.email, brand_id: c.dataset.brand };
    const { error } = c.checked
      ? await sb.from("member_brands").insert(row)
      : await sb.from("member_brands").delete().match(row);
    toast(error ? "บันทึกไม่สำเร็จ: " + error.message : "บันทึกสิทธิ์แล้ว");
  }));
  $app.querySelectorAll("[data-edit-name]").forEach((b) => (b.onclick = () => {
    const email = b.dataset.editName;
    const line = b.closest(".name-line");
    line.innerHTML = `<form class="name-edit"><input name="n" value="${esc(b.dataset.name)}" placeholder="ชื่อเล่น" maxlength="60" aria-label="ชื่อเล่น">
      <button class="icon-btn ok" title="บันทึก · Save" aria-label="บันทึก">${icon("check", 15)}</button>
      <button class="icon-btn" type="button" data-cancel title="ยกเลิก · Cancel" aria-label="ยกเลิก">${icon("x", 15)}</button></form>`;
    const f = line.querySelector("form"), input = f.n;
    input.focus(); input.select();
    f.querySelector("[data-cancel]").onclick = () => renderMembers();
    input.onkeydown = (e) => { if (e.key === "Escape") renderMembers(); };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const name = input.value.trim() || null;
      const { error } = await sb.from("members").update({ display_name: name }).eq("email", email);
      if (error) return toast("บันทึกไม่สำเร็จ: " + error.message);
      if (email === state.me.email) { state.me.display_name = name; renderChrome(); }
      toast("บันทึกชื่อแล้ว"); renderMembers();
    };
  }));
  $app.querySelectorAll("[data-reset]").forEach((b) => (b.onclick = async () => {
    if (!confirm(`ล้างรหัสผ่านของ ${b.dataset.reset}? สมาชิกจะต้องตั้งรหัสใหม่ที่แท็บ "ตั้งรหัสผ่านครั้งแรก"`)) return;
    const { error } = await sb.rpc("admin_reset_login", { target_email: b.dataset.reset });
    toast(error ? "ไม่สำเร็จ: " + error.message : "ล้างรหัสผ่านแล้ว"); renderMembers();
  }));
  $app.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
    if (!confirm(`ลบสมาชิก ${b.dataset.del}? จะเข้าระบบไม่ได้อีก`)) return;
    await sb.rpc("admin_reset_login", { target_email: b.dataset.del });
    const { error } = await sb.from("members").delete().eq("email", b.dataset.del);
    toast(error ? "ลบไม่สำเร็จ: " + error.message : "ลบสมาชิกแล้ว"); renderMembers();
  }));
}

// ---------------------------------------------------------------- start
sb.auth.onAuthStateChange(async (event, session) => {
  const was = state.session?.user?.id;
  state.session = session;
  if (!session) { state.me = null; return renderLogin(); }
  if (was !== session.user.id) {
    setTimeout(async () => { await loadMe(); route(); }, 0); // อย่า await ใน callback (ข้อแนะนำของ supabase-js)
  }
});
