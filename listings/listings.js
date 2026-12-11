import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// =====================================================================
// จัดการรายการสินค้าต่อช่องทาง (Shopee / Lazada / TikTok / Thaimart)
// - โหมดออนไลน์: ล็อกอินด้วยบัญชีเดียวกับ E-Commerce Dashboard ข้อมูลเก็บใน Supabase ทีมเห็นร่วมกันแบบสด
// - โหมดเดโม: ยังไม่ล็อกอิน (หรือยังไม่สร้างตาราง) ข้อมูลเก็บในเบราว์เซอร์นี้เท่านั้น
// =====================================================================

const CFG = window.APP_CONFIG || {};
const $app = document.getElementById("app");
const XLSX_URL = "https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs";
const PAGE = 100;

const DEFAULT_CHANNELS = [
  { id: "shopee_wpc", name: "Shopee WPC", max_items: 5000, color: "#ee4d2d", sort: 1 },
  { id: "shopee_rtd", name: "Shopee RTD", max_items: 5000, color: "#f59e0b", sort: 2 },
  { id: "lazada_wpc", name: "Lazada WPC", max_items: 5000, color: "#1a1aa6", sort: 3 },
  { id: "tiktok_rtd", name: "TikTok RTD", max_items: 5000, color: "#111111", sort: 4 },
  { id: "thaimart", name: "Thaimart WPC", max_items: 3000, color: "#0e9f6e", sort: 5 },
];
const FIELDS = [
  { k: "sku", label: "รหัสสินค้า / SKU", hint: "ใช้จับคู่กับไฟล์สินค้าทั้งหมด", req: true, keys: ["seller sku", "sellersku", "seller_sku", "sku ของผู้ขาย", "parent sku", "รหัส sku", "sku", "product code", "item code", "รหัสสินค้า", "รหัส"] },
  { k: "sku2", label: "SKU ของตัวเลือก (ถ้ามี)", hint: "ใช้จับคู่เพิ่มเติม", keys: ["เลข sku", "variation sku", "sku ตัวเลือก"] },
  { k: "pid", label: "รหัสสินค้าในร้าน / Product ID", hint: "ถ้ามี ใช้นับจำนวนรายการ สินค้าที่มีหลายตัวเลือกนับเป็น 1", keys: ["product id", "product_id", "item id", "item_id", "รหัสสินค้า"] },
  { k: "name", label: "ชื่อสินค้า", keys: ["ชื่อสินค้า", "product name", "product_name", "item name", "name", "ชื่อ"] },
  { k: "category", label: "ประเภท / หมวดหมู่", keys: ["ประเภทสินค้า", "หมวดหมู่", "ประเภท", "หมวด", "category"] },
  { k: "brand", label: "แบรนด์", keys: ["แบรนด์", "brand", "ยี่ห้อ"] },
  { k: "price", label: "ราคา", keys: ["ราคาขาย", "ราคา", "price"] },
  { k: "stock", label: "สต็อก", keys: ["สต็อก", "stock", "คงเหลือ", "คลัง", "quantity", "qty", "จำนวน"] },
  { k: "sales", label: "ยอดขาย", keys: ["ยอดขาย", "sales", "sold", "ขายได้"] },
];
// แถวคำอธิบายของเทมเพลต Shopee / Lazada / TikTok (เช่น "บังคับ", "จำเป็นต้องกรอก") ไม่ใช่สินค้า
const NOTE_RE = /^(บังคับ|ไม่บังคับ|จำเป็นต้องกรอก|ไม่จำเป็น|ไม่สามารถแก้ไข|ตัวเลือก$|mandatory|optional|required|not editable|conditional)/i;
// แถวที่เป็นหัวตารางซ้ำกลางข้อมูล (เช่นรวมหลายไฟล์ แต่ละไฟล์มีหัวตารางของตัวเอง)
const KNOWN_HEADS = new Set(FIELDS.flatMap((f) => f.keys));
function isHeaderRow(row, columns) {
  const vals = Object.values(row).map((v) => norm(v)).filter(Boolean);
  if (vals.length < 2) return false;
  const cols = new Set((columns || []).map(norm));
  const hits = vals.filter((v) => cols.has(v) || KNOWN_HEADS.has(v)).length;
  return hits >= 3 || (hits >= 2 && hits === vals.length);
}
function isNoteRow(vals) {
  const cells = vals.map((v) => String(v ?? "").trim()).filter(Boolean);
  if (!cells.length) return true;
  if (cells.some((c) => NOTE_RE.test(c))) return true;
  // แถวหัวตารางซ้ำ (เช่น TikTok มีหัวภาษาอังกฤษ + หัวภาษาไทย)
  const keys = FIELDS.flatMap((f) => f.keys);
  if (cells.length >= 3 && cells.filter((c) => c.length <= 30 && keys.some((k) => norm(c) === k || norm(c).includes(k))).length >= Math.max(3, cells.length * 0.6)) return true;
  return cells.length >= 2 && cells.filter((c) => c.length > 45 && /\s/.test(c)).length >= Math.max(2, cells.length * 0.5);
}
// คอลัมน์ที่ซ่อนในทุกตารางทุกช่องทาง (ตามที่ทีมขอ) — ข้อมูลยังอ่านจากไฟล์และยังอยู่ในไฟล์ที่ดาวน์โหลด
// เอาคีย์ออกจากลิสต์นี้เพื่อให้คอลัมน์กลับมาแสดงเหมือนเดิม
const HIDE_COLS_ALL = ["price", "stock"];
// คอลัมน์ที่ไม่แสดงในตารางของบางร้าน (ตามที่ทีมขอ)
// ตารางในหน้าร้าน (ทุกร้าน) ไม่แสดงประเภท แบรนด์ ยอดขาย — ตัวกรองประเภท/แบรนด์ด้านข้างยังใช้ได้
const HIDE_COLS_CH = ["category", "brand", "sales"];
const HIDE_COLS = {};
const shown = (chId, k) => !HIDE_COLS_ALL.includes(k) && !HIDE_COLS_CH.includes(k) && !(HIDE_COLS[chId] || []).includes(k);
const DS_LABEL = { master: "สินค้าทั้งหมดของร้าน (ไฟล์หลัก)" };

// ---------------------------------------------------------------- icons (Lucide, ISC licence)
const ICONS = {
  home: '<path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  print: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  laptop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
};
const icon = (n, s = 16) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ""}</svg>`;

// ---------------------------------------------------------------- helpers
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = (n) => Number(n || 0).toLocaleString("th-TH");
const th = (a, b) => String(a).localeCompare(String(b), "th");
const num = (v) => { const x = parseFloat(String(v ?? "").replace(/[^0-9.\-]/g, "")); return Number.isFinite(x) ? x : null; };
const norm = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const fmtTime = (t) => t ? new Date(t).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" }) : "";
function toast(msg, ms = 2600) {
  const t = document.getElementById("toast");
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}
let _xlsx;
const loadXLSX = () => (_xlsx ||= import(XLSX_URL));

// ---------------------------------------------------------------- storage: browser (IndexedDB)
const idb = {
  _db: null,
  open() {
    if (this._db) return this._db;
    return (this._db = new Promise((res, rej) => {
      const r = indexedDB.open("listing-manager", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction("kv", mode); const st = t.objectStore("kv");
      const out = fn(st); t.oncomplete = () => res(out instanceof IDBRequest ? out.result : undefined); t.onerror = () => rej(t.error);
    });
  },
  get(k) { return this.tx("readonly", (s) => s.get(k)); },
  set(k, v) { return this.tx("readwrite", (s) => { s.put(v, k); }); },
  del(k) { return this.tx("readwrite", (s) => { s.delete(k); }); },
};

const LocalStore = {
  kind: "local",
  async load() {
    const ids = ["master", ...DEFAULT_CHANNELS.map((c) => c.id)];
    const datasets = {};
    for (const id of ids) { const d = await idb.get("ds:" + id); if (d) datasets[id] = d; }
    const saved = (await idb.get("channels")) || [];
    const channels = DEFAULT_CHANNELS.map((c) => ({ ...c, max_items: saved.find((x) => x.id === c.id)?.max_items ?? c.max_items }));
    const decisions = (await idb.get("decisions")) || {};
    return { channels, datasets, decisions };
  },
  async saveDataset(ds) { await idb.set("ds:" + ds.id, ds); },
  async deleteDataset(id) { await idb.del("ds:" + id); },
  async saveDecisions(list) {
    const all = (await idb.get("decisions")) || {};
    for (const d of list) all[d.channel + "|" + d.sku] = d.action;
    await idb.set("decisions", all);
  },
  async clearDecisions(channel) {
    const all = (await idb.get("decisions")) || {};
    for (const k of Object.keys(all)) if (!channel || k.startsWith(channel + "|")) delete all[k];
    await idb.set("decisions", all);
  },
  async saveChannel(ch) {
    const list = ((await idb.get("channels")) || DEFAULT_CHANNELS).map((c) => (c.id === ch.id ? ch : c));
    await idb.set("channels", list);
  },
  subscribe() {},
};

// ---------------------------------------------------------------- storage: Supabase (shared with team)
const configured = CFG.SUPABASE_URL && !String(CFG.SUPABASE_URL).includes("YOUR-PROJECT") && CFG.SUPABASE_ANON_KEY;
const sb = configured ? createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY) : null;

const CloudStore = {
  kind: "cloud",
  async load() {
    const [{ data: channels, error: e1 }, { data: dsRows, error: e2 }] = await Promise.all([
      sb.from("pl_channels").select("*").order("sort"),
      sb.from("pl_datasets").select("*"),
    ]);
    if (e1) throw e1; if (e2) throw e2;
    const decisions = {};
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("pl_decisions").select("channel,sku,action").range(from, from + 999);
      if (error) throw error;
      for (const d of data) decisions[d.channel + "|" + d.sku] = d.action;
      if (data.length < 1000) break;
    }
    const datasets = {};
    for (const d of dsRows || []) datasets[d.id] = d;
    return { channels: channels?.length ? channels : DEFAULT_CHANNELS, datasets, decisions };
  },
  async saveDataset(ds) {
    const { data, error } = await sb.from("pl_datasets").upsert({ ...ds, updated_by: S.email, updated_at: new Date().toISOString() }).select("updated_at").single();
    if (error) throw error;
    ds.updated_at = data.updated_at; ds.updated_by = S.email;
  },
  async deleteDataset(id) {
    const { error } = await sb.from("pl_datasets").delete().eq("id", id);
    if (error) throw error;
  },
  async saveDecisions(list) {
    const now = new Date().toISOString();
    for (let i = 0; i < list.length; i += 1000) {
      const chunk = list.slice(i, i + 1000).map((d) => ({ ...d, updated_by: S.email, updated_at: now }));
      const { error } = await sb.from("pl_decisions").upsert(chunk);
      if (error) throw error;
    }
  },
  async clearDecisions(channel) {
    let q = sb.from("pl_decisions").delete();
    q = channel ? q.eq("channel", channel) : q.neq("channel", "");
    const { error } = await q;
    if (error) throw error;
  },
  async saveChannel(ch) {
    const { error } = await sb.from("pl_channels").update({ max_items: ch.max_items }).eq("id", ch.id);
    if (error) throw error;
  },
  subscribe() {
    sb.channel("pl-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "pl_decisions" }, (p) => {
        const r = p.new && p.new.channel ? p.new : p.old;
        if (!r?.channel) return;
        if (p.eventType === "DELETE") delete S.dec[r.channel + "|" + r.sku];
        else S.dec[r.channel + "|" + r.sku] = r.action;
        if (p.new?.updated_by !== S.email) scheduleRender();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "pl_channels" }, () => softReload())
      .subscribe();
    // ไฟล์ข้อมูลใหญ่ ไม่ส่งผ่าน realtime: เช็กเวลาที่อัปเดตทุก 30 วินาที / ตอนกลับมาที่แท็บ
    const check = async () => {
      if (document.hidden) return;
      const { data } = await sb.from("pl_datasets").select("id,updated_at");
      const changed = (data || []).some((d) => S.ds[d.id]?.updated_at !== d.updated_at) || (data || []).length !== Object.keys(S.ds).length;
      if (changed) softReload("มีการอัปเดตไฟล์ข้อมูลจากสมาชิกในทีม");
    };
    setInterval(check, 30000);
    document.addEventListener("visibilitychange", check);
  },
};

// ---------------------------------------------------------------- state
const S = {
  store: LocalStore, email: null, member: null, cloudIssue: null,
  channels: DEFAULT_CHANNELS, ds: {}, items: {}, index: {}, dec: {},
  view: {}, sel: new Set(), undo: [],
};
const chById = (id) => S.channels.find((c) => c.id === id);

function guessMapping(columns) {
  const m = {}; const used = new Set();
  for (const f of FIELDS) {
    let best = null;
    for (const key of f.keys) {
      const ok = (c) => !used.has(c) && !(f.k === "sku" && /sku ?\.?id|skuid/i.test(c));
      best = columns.find((c) => ok(c) && norm(c) === key) || columns.find((c) => ok(c) && norm(c).includes(key));
      if (best) break;
    }
    if (best) { m[f.k] = best; used.add(best); }
  }
  return m;
}

// แปลงแถวดิบเป็นรายการ: ร้านที่มี Product ID นับตาม Product ID (หลายตัวเลือก = 1 รายการ) ไม่งั้นนับตาม SKU
// S.skuMap[ร้าน] = SKU ทุกตัวของรายการในร้าน → รายการ (ใช้เช็กว่าสินค้าจากไฟล์หลักลงอยู่แล้วหรือยัง)
function buildItems(id) {
  const ds = S.ds[id];
  S.skuMap ||= {};
  if (!ds) { S.items[id] = []; S.index[id] = new Map(); S.skuMap[id] = new Map(); return; }
  const m = ds.mapping || {};
  const isMaster = id === "master";
  const master = isMaster ? null : S.index.master;
  const idx = new Map(); const skuMap = new Map(); const items = [];
  const str = (row, col) => (col ? String(row[col] ?? "").trim() : "");
  // ไฟล์ร้านที่ไม่มีคอลัมน์รหัสสินค้า (Product ID): นับแบบ Shopee คือแถวติดกันที่ชื่อสินค้าเดียวกัน = สินค้าเดียว (ตัวเลือก/variation)
  const byBlock = !isMaster && !m.pid && !!m.name;
  let prev = null, prevName = null;
  ds.rows.forEach((row, i) => {
    if ((i < 12 && isNoteRow(Object.values(row))) || isHeaderRow(row, ds.columns)) return;
    const sku = str(row, m.sku), sku2 = str(row, m.sku2), pid = isMaster ? "" : str(row, m.pid);
    const name = str(row, m.name);
    let key = pid || sku || sku2;
    if (!key) { if (!name) return; key = "แถว-" + (i + 1); }
    let it = null;
    if (byBlock) {
      if (prev && name && name === prevName && (!m.sku2 || !sku || sku === prev.sku)) it = prev; // Shopee: Parent SKU ต้องตรงกัน · Lazada/TikTok: ชื่อเดียวกันติดกัน = สินค้าเดียว
      else if (idx.has(key)) key = key + "#" + (i + 1); // คนละสินค้าแต่ใช้ SKU ซ้ำ → นับแยกเหมือน Shopee
      prevName = name;
    } else it = idx.get(key);
    if (it) { it.dup++; it.rows.push(row); }
    else {
      it = {
        key, sku: sku || sku2 || (pid ? "" : key),
        name: str(row, m.name), category: str(row, m.category), brand: str(row, m.brand),
        price: m.price ? num(row[m.price]) : null,
        stock: m.stock ? num(row[m.stock]) : null,
        sales: m.sales ? num(row[m.sales]) : null,
        row, rows: [row], i, dup: 0, skus: new Set(),
      };
      idx.set(key, it); items.push(it);
    }
    prev = it;
    if (!it.sku && (sku || sku2)) it.sku = sku || sku2;
    if (!it.name) it.name = str(row, m.name);
    for (const k of [sku, sku2, key]) if (k) { it.skus.add(k); skuMap.set(k, it); }
  });
  for (const it of items) {
    // ไฟล์ของร้านไม่มีประเภท/แบรนด์ → ดึงจากไฟล์สินค้าทั้งหมดตาม SKU
    if (master && (!it.category || !it.brand || !it.name)) {
      let mi = null; for (const k of it.skus) { mi = master.get(k); if (mi) break; }
      if (mi) { it.category ||= mi.category; it.brand ||= mi.brand; it.name ||= mi.name; it.inMaster = true; }
    }
    // TikTok ใส่รหัสตัวเลขต่อท้าย เช่น "ระบบเบรก (814480)" ตัดออกให้อ่านง่าย
    const clean = (v) => String(v || "").replace(/\s*\(\d{4,}\)\s*$/, "");
    it.category = clean(it.category) || "(ไม่ระบุประเภท)"; it.brand = clean(it.brand) || "(ไม่ระบุแบรนด์)";
  }
  S.items[id] = items; S.index[id] = idx; S.skuMap[id] = skuMap;
}
const listedIn = (chId, masterKey) => S.skuMap?.[chId]?.get(masterKey);
function rebuildAll() { for (const id of ["master", ...S.channels.map((c) => c.id)]) buildItems(id); }

// ตัวเลขของแต่ละช่องทาง
function stats(chId) {
  const ch = chById(chId);
  const listed = S.items[chId] || [];
    let remove = 0, add = 0;
  for (const it of listed) if (S.dec[chId + "|" + it.key] === "remove") remove++;
  for (const it of S.items.master || []) if (!listedIn(chId, it.key) && S.dec[chId + "|" + it.key] === "add") add++;
  const now = listed.length, final = now - remove + add, max = ch?.max_items || 0;
  return { now, remove, add, keep: now - remove, final, max, over: final - max };
}
const decOf = (chId, key) => S.dec[chId + "|" + key] || "keep";

// ---------------------------------------------------------------- data loading
async function initStore() {
  S.cloudIssue = null;
  if (sb) {
    const { data: { session } } = await sb.auth.getSession();
    if (session) {
      S.email = session.user.email.toLowerCase();
      const { data: me } = await sb.from("members").select("*").eq("email", S.email).maybeSingle();
      S.member = me;
      if (!me) S.cloudIssue = "บัญชีนี้ยังไม่ได้อยู่ในรายชื่อสมาชิก ใช้โหมดเดโมในเครื่องไปก่อน";
      else {
        const { error } = await sb.from("pl_channels").select("id").limit(1);
        if (error) S.cloudIssue = "ยังไม่ได้สร้างตารางใน Supabase (รันไฟล์ supabase/listings.sql) จึงใช้โหมดเดโมในเครื่องไปก่อน";
        else S.store = CloudStore;
      }
    } else { S.email = null; S.member = null; }
  }
  await reloadData();
  if (S.store.kind === "local" && !Object.keys(S.ds).length) await loadSample(true);
  S.store.subscribe();
}
async function reloadData() {
  const { channels, datasets, decisions } = await S.store.load();
  S.channels = [...channels].sort((a, b) => a.sort - b.sort);
  S.ds = datasets; S.dec = decisions;
  rebuildAll();
}
async function softReload(msg) {
  try { await reloadData(); if (msg) toast(msg); render(); } catch (e) { console.error(e); }
}
let _rt;
function scheduleRender() { clearTimeout(_rt); _rt = setTimeout(render, 250); }

async function loadSample(silent) {
  const { buildSample } = await import("./sample.js");
  const data = buildSample();
  for (const [id, rows] of Object.entries(data)) {
    const columns = Object.keys(rows[0]);
    const ds = { id, file_name: "ข้อมูลตัวอย่าง-" + id + ".xlsx", columns, mapping: guessMapping(columns), rows, row_count: rows.length, is_sample: true, updated_at: new Date().toISOString() };
    await S.store.saveDataset(ds);
    S.ds[id] = ds;
  }
  await S.store.clearDecisions(null); S.dec = {};
  rebuildAll();
  if (!silent) toast("โหลดข้อมูลตัวอย่างแล้ว");
}

// ---------------------------------------------------------------- decisions (with undo)
async function setDecision(chId, keys, action, label) {
  const prev = []; const list = [];
  for (const k of keys) {
    const before = decOf(chId, k);
    if (before === action) continue;
    prev.push({ channel: chId, sku: k, action: before });
    list.push({ channel: chId, sku: k, action });
    S.dec[chId + "|" + k] = action;
  }
  if (!list.length) { toast("ไม่มีรายการที่เปลี่ยน"); return; }
  S.undo.push({ chId, prev, label: `${label} ${nf(list.length)} รายการ` });
  if (S.undo.length > 30) S.undo.shift();
  render();
  try { await S.store.saveDecisions(list); toast(`${label} ${nf(list.length)} รายการ`); }
  catch (e) { console.error(e); toast("บันทึกไม่สำเร็จ: " + e.message, 5000); }
}
async function undoLast() {
  const u = S.undo.pop(); if (!u) return;
  for (const d of u.prev) S.dec[d.channel + "|" + d.sku] = d.action;
  render();
  try { await S.store.saveDecisions(u.prev); toast("ย้อนกลับ: " + u.label); } catch (e) { toast("บันทึกไม่สำเร็จ: " + e.message, 5000); }
}

// ---------------------------------------------------------------- chrome
function renderChrome() {
  const route = location.hash || "#/";
  const links = [["#/", "home", "สรุปผลประชุม"], ["#/master", "file", "สินค้าทั้งหมด"], ...S.channels.map((c) => [`#/ch/${c.id}`, null, c.name, c.color]), ["#/files", "folder", "ไฟล์ข้อมูล"]];
  document.getElementById("nav").innerHTML = links.map(([h, ic, t, color]) => {
    const active = route === h || (h !== "#/" && route.startsWith(h));
    let badge = "";
    if (color) { const s = stats(h.split("/")[2]); badge = `<span class="nav-dot" style="background:${color}"></span>${s.over > 0 ? `<span class="nav-over">+${nf(s.over)}</span>` : ""}`; }
    return `<a href="${h}" class="${active ? "active" : ""}">${ic ? icon(ic) : ""}${badge}${t}</a>`;
  }).join("");
  const ub = document.getElementById("user-box");
  if (S.email) ub.innerHTML = `<span>${esc(S.member?.display_name || S.email)}</span><button class="btn ghost small" id="logout">${icon("logout", 15)}<span class="lbl"> ออกจากระบบ</span></button>`;
  else ub.innerHTML = sb ? `<button class="btn small" id="login-btn">เข้าสู่ระบบ</button>` : "";
  document.getElementById("logout")?.addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); });
  document.getElementById("login-btn")?.addEventListener("click", openLogin);
  const mb = document.getElementById("mode-bar");
  if (S.store.kind === "cloud") mb.innerHTML = `<div class="mode cloud">${icon("cloud", 15)} ข้อมูลออนไลน์ร่วมกับทีม · การเลือกของทุกคนอัปเดตสด</div>`;
  else mb.innerHTML = `<div class="mode local">${icon("laptop", 15)} ${esc(S.cloudIssue || "โหมดเดโม: ข้อมูลอยู่ในเบราว์เซอร์นี้เท่านั้น")}
      ${!S.email && sb ? `<button class="linkbtn" id="login-btn2">เข้าสู่ระบบเพื่อใช้ข้อมูลร่วมกับทีม</button>` : ""}</div>`;
  document.getElementById("login-btn2")?.addEventListener("click", openLogin);
}

// ---------------------------------------------------------------- modal
function modal(html, { wide } = {}) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `<div class="modal-bg"><div class="modal card ${wide ? "wide" : ""}" role="dialog">${html}</div></div>`;
  const close = () => (root.innerHTML = "");
  root.querySelector(".modal-bg").addEventListener("mousedown", (e) => { if (e.target.classList.contains("modal-bg")) close(); });
  root.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", close));
  return { el: root.querySelector(".modal"), close };
}
function openLogin() {
  const { el, close } = modal(`
    <h2>เข้าสู่ระบบ</h2>
    <p class="muted small">ใช้อีเมลและรหัสผ่านเดียวกับ E-Commerce Dashboard (ยังไม่มีรหัส ตั้งได้ที่ <a href="https://ecom-dashboard-dc5b.netlify.app/" target="_blank" rel="noopener">E-Commerce Dashboard</a> แท็บ First-time setup)</p>
    <form class="stack" id="lf">
      <label class="field"><span>อีเมล</span><input type="email" name="email" required autocomplete="email"></label>
      <label class="field"><span>รหัสผ่าน</span><input type="password" name="password" required autocomplete="current-password"></label>
      <div id="lmsg" class="small"></div>
      <div class="row"><button class="btn" type="submit">เข้าสู่ระบบ</button><button class="btn ghost" type="button" data-close>ยกเลิก</button></div>
    </form>`);
  el.querySelector("#lf").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    el.querySelector("#lmsg").innerHTML = `<span class="muted">กำลังตรวจสอบ…</span>`;
    const { error } = await sb.auth.signInWithPassword({ email: String(f.get("email")).trim().toLowerCase(), password: String(f.get("password")) });
    if (error) { el.querySelector("#lmsg").innerHTML = `<span class="error">อีเมลหรือรหัสผ่านไม่ถูกต้อง</span>`; return; }
    close(); location.reload();
  };
}

// ---------------------------------------------------------------- router
async function render() {
  renderChrome();
  const [, page, arg, tab] = (location.hash || "#/").split("/");
  try {
    if (page === "ch" && chById(arg)) return renderChannel(arg, tab === "add" ? "add" : tab === "removed" ? "removed" : "listed");
    if (page === "files") return renderFiles();
    if (page === "master") return renderMaster();
    return renderSummary();
  } catch (err) {
    console.error(err);
    $app.innerHTML = `<div class="card"><h2>เกิดข้อผิดพลาด</h2><p class="error">${esc(err.message || err)}</p></div>`;
  }
}
let _lastRoute = "";
window.addEventListener("hashchange", () => {
  const r = (location.hash || "#/").split("/").slice(0, 4).join("/");
  if (r !== _lastRoute) { S.sel.clear(); _lastRoute = r; window.scrollTo(0, 0); }
  render();
});

// ---------------------------------------------------------------- gauge
function gauge(s, color) {
  const pct = (v) => Math.min(100, (v / Math.max(s.max, s.final, s.now, 1)) * 100);
  const limitPos = (s.max / Math.max(s.max, s.final, s.now, 1)) * 100;
  const status = s.over > 0
    ? `<span class="st bad">เกินลิมิต ${nf(s.over)} รายการ ต้องลบเพิ่ม</span>`
    : `<span class="st ok">อยู่ในลิมิต · ว่างอีก ${nf(-s.over)} รายการ</span>`;
  return `<div class="gauge">
    <div class="g-track">
      <div class="g-keep" style="width:${pct(s.keep)}%;background:${color}"></div>
      <div class="g-add" style="width:${pct(s.add)}%"></div>
      <div class="g-limit" style="left:${limitPos}%"><span>ลิมิต ${nf(s.max)}</span></div>
    </div>
    <div class="g-legend"><span><i style="background:${color}"></i>คงไว้ ${nf(s.keep)}</span><span><i class="lg-add"></i>ลงเพิ่ม ${nf(s.add)}</span><span><i class="lg-rm"></i>ลบออก ${nf(s.remove)}</span></div>
    ${status}
  </div>`;
}
function statTiles(s) {
  return `<div class="tiles">
    <div class="tile"><div class="t-lbl">อยู่ในร้านตอนนี้</div><div class="t-num">${nf(s.now)}</div></div>
    <div class="tile rm"><div class="t-lbl">เลือกลบออก</div><div class="t-num">−${nf(s.remove)}</div></div>
    <div class="tile add"><div class="t-lbl">เลือกลงเพิ่ม</div><div class="t-num">+${nf(s.add)}</div></div>
    <div class="tile ${s.over > 0 ? "over" : "fin"}"><div class="t-lbl">หลังประชุม / ลิมิต</div><div class="t-num">${nf(s.final)}<small> / ${nf(s.max)}</small></div></div>
  </div>`;
}

// ---------------------------------------------------------------- summary page
function breakdown(chId, field) {
  const rm = new Map(), ad = new Map();
  for (const it of S.items[chId] || []) if (decOf(chId, it.key) === "remove") rm.set(it[field], (rm.get(it[field]) || 0) + 1);
  for (const it of S.items.master || []) if (!listedIn(chId, it.key) && decOf(chId, it.key) === "add") ad.set(it[field], (ad.get(it[field]) || 0) + 1);
  const top = (m) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  return { rm: top(rm), ad: top(ad) };
}
function renderSummary() {
  const noData = !Object.keys(S.ds).length;
  const cards = S.channels.map((c) => {
    const s = stats(c.id); const b = breakdown(c.id, "category");
    const has = !!S.ds[c.id];
    return `<a class="card ch-card" href="#/ch/${c.id}" style="--chc:${c.color}">
      <div class="row"><span class="ch-badge" style="background:${c.color}">${esc(c.name)}</span><span class="spacer"></span>
        <span class="muted small">${has ? esc(S.ds[c.id].file_name || "") : "ยังไม่มีไฟล์"}</span></div>
      ${statTiles(s)}
      ${gauge(s, c.color)}
      <div class="row no-print" style="margin:8px 0 4px"><span class="btn danger small" data-href="#/ch/${c.id}/removed">${icon("trash", 14)} รายการที่ลบออก ${nf(s.remove)}</span></div>
      <div class="bd">
        <div><div class="bd-h">ลบมากสุด (ตามประเภท)</div>${b.rm.length ? b.rm.map(([k, v]) => `<div class="bd-r"><span>${esc(k)}</span><b class="neg">−${nf(v)}</b></div>`).join("") : `<div class="muted small">ยังไม่ได้เลือก</div>`}</div>
        <div><div class="bd-h">ลงเพิ่มมากสุด (ตามประเภท)</div>${b.ad.length ? b.ad.map(([k, v]) => `<div class="bd-r"><span>${esc(k)}</span><b class="pos">+${nf(v)}</b></div>`).join("") : `<div class="muted small">ยังไม่ได้เลือก</div>`}</div>
      </div>
    </a>`;
  }).join("");
  const anySample = Object.values(S.ds).some((d) => d.is_sample);
  $app.innerHTML = `
    <div class="page-head">
      <div><div class="eyebrow">Meeting · Listing Limit</div><h1 class="grad-text">สรุปผลการคัดเลือกสินค้า</h1>
      <div class="muted">เลือกร้านเพื่อคัดสินค้าออก/ลงเพิ่มให้อยู่ในลิมิต ${S.channels.map((c) => `${esc(c.name)} ${nf(c.max_items)}`).join(" · ")}</div></div>
      <div class="row no-print">
        <button class="btn light" id="copy-sum">${icon("copy")} คัดลอกสรุป (ส่ง LINE)</button>
        <button class="btn light" id="print">${icon("print")} พิมพ์</button>
        <button class="btn" id="xl-all">${icon("download")} ดาวน์โหลด Excel ทุกช่องทาง</button>
      </div>
    </div>
    ${anySample ? `<div class="note no-print">${icon("file", 15)} ตอนนี้ใช้ <b>ข้อมูลตัวอย่าง</b> (สินค้าสมมติ) อัปโหลดไฟล์จริงได้ที่หน้า <a href="#/files">ไฟล์ข้อมูล</a></div>` : ""}
    ${noData ? `<div class="card center"><h2>ยังไม่มีข้อมูล</h2><p class="muted">อัปโหลดไฟล์สินค้าทั้งหมดและไฟล์ของแต่ละช่องทาง หรือลองใช้ข้อมูลตัวอย่างก่อน</p>
      <div class="row" style="justify-content:center"><a class="btn" href="#/files">${icon("upload")} ไปหน้าอัปโหลดไฟล์</a><button class="btn light" id="sample">ใช้ข้อมูลตัวอย่าง</button></div></div>` : ""}
    <div class="ch-grid">${cards}</div>`;
  document.getElementById("xl-all").onclick = () => exportExcel(null);
  document.getElementById("print").onclick = () => window.print();
  document.getElementById("copy-sum").onclick = () => copySummary();
  $app.querySelectorAll("[data-href]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); location.hash = b.dataset.href; }));
  const sm = document.getElementById("sample");
  if (sm) sm.onclick = async () => { sm.disabled = true; await loadSample(); render(); };
}
async function copySummary() {
  const d = new Date().toLocaleDateString("th-TH", { dateStyle: "long" });
  const lines = [`สรุปประชุมคัดเลือกรายการสินค้า (${d})`];
  for (const c of S.channels) {
    const s = stats(c.id);
    lines.push("", `■ ${c.name} (ลิมิต ${nf(s.max)})`, `  ตอนนี้ ${nf(s.now)} | ลบ ${nf(s.remove)} | ลงเพิ่ม ${nf(s.add)}`,
      `  หลังประชุม ${nf(s.final)} รายการ ${s.over > 0 ? `(เกินลิมิต ${nf(s.over)})` : `(ว่าง ${nf(-s.over)})`}`);
  }
  const text = lines.join("\n");
  try { await navigator.clipboard.writeText(text); toast("คัดลอกสรุปแล้ว"); } catch { prompt("คัดลอกข้อความนี้", text); }
}

// ---------------------------------------------------------------- channel page
function getView(chId, tab) {
  const k = chId + ":" + tab;
  return (S.view[k] ||= { q: "", cat: "", brand: "", status: "", sort: tab === "listed" ? "file" : "name", page: 0, group: "category" });
}
function rowsFor(chId, tab) {
  if (tab === "listed") return S.items[chId] || [];
  return (S.items.master || []).filter((it) => !listedIn(chId, it.key));
}
function filtered(chId, tab, v) {
  const q = norm(v.q);
  let rows = rowsFor(chId, tab).filter((it) =>
    (!v.cat || it.category === v.cat) && (!v.brand || it.brand === v.brand) &&
    (!v.status || decOf(chId, it.key) === v.status || (v.status === "keep" && tab === "add" && decOf(chId, it.key) !== "add")) &&
    (!q || norm(it.key).includes(q) || norm(it.sku || "").includes(q) || norm(it.name).includes(q)));
  const by = {
    "name": (a, b) => th(a.name, b.name),
    "sales-asc": (a, b) => (a.sales ?? -1) - (b.sales ?? -1) || th(a.name, b.name),
    "sales-desc": (a, b) => (b.sales ?? -1) - (a.sales ?? -1),
    "file": (a, b) => a.i - b.i,
  }[v.sort] || ((a, b) => a.i - b.i);
  return rows.sort(by);
}
function groups(chId, tab, field) {
  const marked = tab === "listed" ? "remove" : "add";
  const m = new Map();
  for (const it of rowsFor(chId, tab)) {
    const g = m.get(it[field]) || { name: it[field], total: 0, marked: 0 };
    g.total++; if (decOf(chId, it.key) === marked) g.marked++;
    m.set(it[field], g);
  }
  return [...m.values()].sort((a, b) => b.total - a.total || th(a.name, b.name));
}

function renderChannel(chId, tab) {
  const ch = chById(chId); const s = stats(chId); const v = getView(chId, tab);
  const hasCh = !!S.ds[chId], hasMaster = !!S.ds.master;
  const active = document.activeElement?.id; const caret = document.activeElement?.selectionStart;
  const sy = window.scrollY;
  const gl = document.querySelector(".groups .g-list")?.scrollTop || 0;

  const head = `
    <div class="page-head">
      <div><div class="row"><span class="ch-badge big" style="background:${ch.color}">${esc(ch.name)}</span>
        <button class="linkbtn small" id="edit-limit">${icon("sliders", 14)} ลิมิต ${nf(ch.max_items)} รายการ</button></div>
        <div class="muted small" style="margin-top:6px">${hasCh ? `ไฟล์: ${esc(S.ds[chId].file_name)} · อัปเดต ${fmtTime(S.ds[chId].updated_at)}` : "ยังไม่มีไฟล์รายการของช่องทางนี้"}</div></div>
      <div class="row no-print">
        <button class="btn ghost" id="undo" ${S.undo.length ? "" : "disabled"} title="${esc(S.undo.at(-1)?.label || "")}">${icon("undo")} ย้อนกลับ</button>
        <a class="btn ${tab === "removed" ? "" : "danger"}" href="#/ch/${chId}/removed">${icon("trash")} รายการที่ลบออก <span class="rm-count">${nf(s.remove)}</span></a>
        <button class="btn light" id="xl-ch">${icon("download")} Excel ช่องทางนี้</button>
      </div>
    </div>
    <div class="card sticky-sum">${statTiles(s)}${gauge(s, ch.color)}</div>
    <div class="seg no-print">
      <a href="#/ch/${chId}" class="${tab === "listed" ? "active" : ""}">สินค้าที่ลงอยู่ · เลือกลบ/เก็บ <b>${nf(s.now)}</b></a>
      <a href="#/ch/${chId}/add" class="${tab === "add" ? "active" : ""}">ลงเพิ่มจากสินค้าทั้งหมด <b>${nf(rowsFor(chId, "add").length)}</b></a>
      <a href="#/ch/${chId}/removed" class="${tab === "removed" ? "active" : ""}">${icon("trash", 14)} รายการที่ลบออก <b>${nf(s.remove)}</b></a>
    </div>`;
  if (tab === "removed") { renderRemoved(chId, head); bindHead(chId); return; }

  if ((tab === "listed" && !hasCh) || (tab === "add" && !hasMaster)) {
    $app.innerHTML = head + `<div class="card center"><h2>ยังไม่มีไฟล์${tab === "add" ? "สินค้าทั้งหมด (ไฟล์หลัก)" : "รายการที่ลงอยู่ใน " + esc(ch.name)}</h2>
      <p class="muted">อัปโหลดไฟล์ Excel หรือ CSV ได้ที่หน้าไฟล์ข้อมูล${tab === "listed" && hasMaster ? ` · หรือเลือกสินค้าจากไฟล์หลักไปลงได้ที่แท็บ <a href="#/ch/${chId}/add">ลงเพิ่มจากสินค้าทั้งหมด</a>` : ""}</p>
      <div class="row" style="justify-content:center"><a class="btn" href="#/files">${icon("upload")} ไปหน้าอัปโหลดไฟล์</a>${tab === "listed" && hasMaster ? `<a class="btn light" href="#/ch/${chId}/add">${icon("plus")} ลงเพิ่มจากสินค้าทั้งหมด</a>` : ""}</div></div>`;
    bindHead(chId);
    return;
  }

  const all = filtered(chId, tab, v);
  const pages = Math.max(1, Math.ceil(all.length / PAGE));
  v.page = Math.min(v.page, pages - 1);
  const pageRows = all.slice(v.page * PAGE, v.page * PAGE + PAGE);
  const cats = groups(chId, tab, "category"), brands = groups(chId, tab, "brand");
  const gList = v.group === "brand" ? brands : cats;
  const marked = tab === "listed" ? "remove" : "add";
  const selN = S.sel.size;
  const allPageSel = pageRows.length && pageRows.every((r) => S.sel.has(r.key));
  const optList = (list, val) => list.slice().sort((a, b) => th(a.name, b.name)).map((g) => `<option ${g.name === val ? "selected" : ""} value="${esc(g.name)}">${esc(g.name)} (${nf(g.total)})</option>`).join("");
  const sc = (k) => shown(chId, k);
  const cols = [`<th>SKU</th><th>ชื่อสินค้า</th>`, sc("category") ? `<th>ประเภท</th>` : "", sc("brand") ? `<th>แบรนด์</th>` : "",
    sc("price") ? `<th class="num">ราคา</th>` : "", sc("stock") ? `<th class="num">สต็อก</th>` : "",
    tab === "listed" && sc("sales") ? `<th class="num">ยอดขาย</th>` : ""].join("");

  $app.innerHTML = head + `
    <div class="ws">
      <aside class="card groups">
        <div class="tabs mini"><button data-g="category" class="${v.group === "category" ? "active" : ""}">ตามประเภท</button><button data-g="brand" class="${v.group === "brand" ? "active" : ""}">ตามแบรนด์</button></div>
        <div class="muted small">${tab === "listed" ? "ติ๊กกลุ่มแล้วกด ลบทั้งกลุ่ม / เก็บทั้งกลุ่ม" : "ติ๊กกลุ่มแล้วกด ลงเพิ่มทั้งกลุ่ม"} · กดชื่อกลุ่มเพื่อกรองตาราง</div>
        <div class="g-list">${gList.map((g) => `
          <div class="g-row ${(v.group === "brand" ? v.brand : v.cat) === g.name ? "on" : ""}">
            <input type="checkbox" class="gchk" value="${esc(g.name)}">
            <button class="g-name" data-name="${esc(g.name)}">${esc(g.name)}</button>
            <span class="g-cnt">${g.marked ? `<b class="${marked === "remove" ? "neg" : "pos"}">${marked === "remove" ? "−" : "+"}${nf(g.marked)}</b> / ` : ""}${nf(g.total)}</span>
            <div class="g-bar"><i style="width:${(g.marked / g.total) * 100}%" class="${marked}"></i></div>
          </div>`).join("")}</div>
        <div class="g-actions">
          ${tab === "listed"
            ? `<button class="btn danger small" id="g-mark" disabled>${icon("trash", 14)} ลบทั้งกลุ่ม</button><button class="btn ghost small" id="g-unmark" disabled>${icon("check", 14)} เก็บทั้งกลุ่ม</button>`
            : `<button class="btn small add-btn" id="g-mark" disabled>${icon("plus", 14)} ลงเพิ่มทั้งกลุ่ม</button><button class="btn ghost small" id="g-unmark" disabled>${icon("x", 14)} ยกเลิกทั้งกลุ่ม</button>`}
        </div>
      </aside>
      <section class="card tbl-card">
        <div class="filters no-print">
          <input id="q" placeholder="ค้นหา SKU หรือชื่อสินค้า" value="${esc(v.q)}">
          <select id="f-cat"><option value="">ทุกประเภท</option>${optList(cats, v.cat)}</select>
          <select id="f-brand"><option value="">ทุกแบรนด์</option>${optList(brands, v.brand)}</select>
          <select id="f-status">
            <option value="">ทุกสถานะ</option>
            ${tab === "listed"
              ? `<option value="keep" ${v.status === "keep" ? "selected" : ""}>คงไว้</option><option value="remove" ${v.status === "remove" ? "selected" : ""}>เลือกลบ</option>`
              : `<option value="add" ${v.status === "add" ? "selected" : ""}>เลือกลงเพิ่ม</option><option value="keep" ${v.status === "keep" ? "selected" : ""}>ยังไม่เลือก</option>`}
          </select>
          <select id="f-sort">
            ${[...(sc("sales") ? [["sales-asc", "ยอดขายน้อย → มาก"], ["sales-desc", "ยอดขายมาก → น้อย"]] : []), ["file", "ตามลำดับในไฟล์"], ["name", "ชื่อ ก-ฮ"]]
              .map(([k, t]) => `<option value="${k}" ${v.sort === k ? "selected" : ""}>${t}</option>`).join("")}
          </select>
          ${v.q || v.cat || v.brand || v.status ? `<button class="linkbtn" id="clear-f">ล้างตัวกรอง</button>` : ""}
        </div>
        <div class="bulk no-print">
          <span><b>${nf(all.length)}</b> รายการตามตัวกรอง${selN ? ` · เลือกไว้ <b>${nf(selN)}</b>` : ""}</span>
          <button class="linkbtn" id="sel-all">เลือกทั้งหมด ${nf(all.length)} รายการ</button>
          ${selN ? `<button class="linkbtn" id="sel-none">ยกเลิกที่เลือก</button>` : ""}
          <span class="spacer"></span>
          ${tab === "listed"
            ? `<button class="btn danger small" id="b-mark" ${selN ? "" : "disabled"}>${icon("trash", 14)} ลบที่เลือก</button><button class="btn ghost small" id="b-unmark" ${selN ? "" : "disabled"}>${icon("check", 14)} เก็บที่เลือก</button>`
            : `<button class="btn small add-btn" id="b-mark" ${selN ? "" : "disabled"}>${icon("plus", 14)} ลงเพิ่มที่เลือก</button><button class="btn ghost small" id="b-unmark" ${selN ? "" : "disabled"}>${icon("x", 14)} ยกเลิกที่เลือก</button>`}
        </div>
        <div class="tbl-wrap"><table class="tbl">
          <thead><tr><th class="cb"><input type="checkbox" id="chk-page" ${allPageSel ? "checked" : ""}></th>${cols}<th>สถานะ</th><th></th></tr></thead>
          <tbody>${pageRows.map((it) => {
            const d = decOf(chId, it.key);
            const isMarked = d === marked;
            return `<tr class="${isMarked ? "m-" + marked : ""}" data-k="${esc(it.key)}">
              <td class="cb"><input type="checkbox" class="rchk" ${S.sel.has(it.key) ? "checked" : ""}></td>
              <td class="mono">${esc(it.sku || it.key)}${it.dup ? ` <span class="muted small" title="สินค้านี้มี ${it.dup + 1} แถว/ตัวเลือกในไฟล์ นับเป็น 1 รายการ">×${it.dup + 1}</span>` : ""}</td>
              <td class="nm">${esc(it.name)}</td>${sc("category") ? `<td>${esc(it.category)}</td>` : ""}${sc("brand") ? `<td>${esc(it.brand)}</td>` : ""}
              ${sc("price") ? `<td class="num">${it.price != null ? nf(it.price) : ""}</td>` : ""}${sc("stock") ? `<td class="num">${it.stock != null ? nf(it.stock) : ""}</td>` : ""}
              ${tab === "listed" && sc("sales") ? `<td class="num">${it.sales != null ? nf(it.sales) : ""}</td>` : ""}
              <td><button class="tog ${isMarked ? marked : "keep"}" data-tog="${esc(it.key)}">${tab === "listed" ? (isMarked ? "ลบออก" : "คงไว้") : (isMarked ? "ลงเพิ่ม" : "—")}</button></td>
              <td><button class="iconbtn" data-edit="${esc(it.key)}" title="แก้ไขข้อมูลสินค้า">${icon("pencil", 14)}</button></td>
            </tr>`;
          }).join("") || `<tr><td colspan="8" class="center muted">ไม่พบรายการ</td></tr>`}</tbody>
        </table></div>
        <div class="pager no-print">
          <button class="btn ghost small" id="pg-prev" ${v.page ? "" : "disabled"}>ก่อนหน้า</button>
          <span class="muted small">หน้า ${v.page + 1} / ${pages}</span>
          <button class="btn ghost small" id="pg-next" ${v.page < pages - 1 ? "" : "disabled"}>ถัดไป</button>
        </div>
      </section>
    </div>`;

  bindHead(chId);
  const rerender = () => renderChannel(chId, tab);
  // filters
  const q = document.getElementById("q");
  q.oninput = () => { v.q = q.value; v.page = 0; clearTimeout(q._t); q._t = setTimeout(rerender, 200); };
  document.getElementById("f-cat").onchange = (e) => { v.cat = e.target.value; v.page = 0; rerender(); };
  document.getElementById("f-brand").onchange = (e) => { v.brand = e.target.value; v.page = 0; rerender(); };
  document.getElementById("f-status").onchange = (e) => { v.status = e.target.value; v.page = 0; rerender(); };
  document.getElementById("f-sort").onchange = (e) => { v.sort = e.target.value; v.page = 0; rerender(); };
  document.getElementById("clear-f")?.addEventListener("click", () => { Object.assign(v, { q: "", cat: "", brand: "", status: "", page: 0 }); rerender(); });
  document.getElementById("pg-prev").onclick = () => { v.page--; rerender(); };
  document.getElementById("pg-next").onclick = () => { v.page++; rerender(); };
  // groups
  $app.querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => { v.group = b.dataset.g; rerender(); }));
  $app.querySelectorAll(".g-name").forEach((b) => (b.onclick = () => {
    const f = v.group === "brand" ? "brand" : "cat";
    v[f] = v[f] === b.dataset.name ? "" : b.dataset.name; v.page = 0; rerender();
  }));
  const gChecked = () => [...$app.querySelectorAll(".gchk:checked")].map((c) => c.value);
  $app.querySelectorAll(".gchk").forEach((c) => (c.onchange = () => {
    const n = gChecked().length;
    document.getElementById("g-mark").disabled = !n; document.getElementById("g-unmark").disabled = !n;
  }));
  const groupKeys = () => {
    const names = new Set(gChecked()); const field = v.group;
    return rowsFor(chId, tab).filter((it) => names.has(it[field])).map((it) => it.key);
  };
  const groupLabel = () => `${v.group === "brand" ? "แบรนด์" : "ประเภท"} ${gChecked().join(", ")}`;
  document.getElementById("g-mark").onclick = () => {
    const keys = groupKeys();
    if (!confirmBig(keys.length, tab === "listed" ? "ลบ" : "ลงเพิ่ม", groupLabel())) return;
    setDecision(chId, keys, marked, tab === "listed" ? "ลบ" : "ลงเพิ่ม");
  };
  document.getElementById("g-unmark").onclick = () => setDecision(chId, groupKeys(), "keep", tab === "listed" ? "เก็บไว้" : "ยกเลิกลงเพิ่ม");
  // selection
  document.getElementById("sel-all").onclick = () => { all.forEach((r) => S.sel.add(r.key)); rerender(); };
  document.getElementById("sel-none")?.addEventListener("click", () => { S.sel.clear(); rerender(); });
  document.getElementById("chk-page").onchange = (e) => { pageRows.forEach((r) => (e.target.checked ? S.sel.add(r.key) : S.sel.delete(r.key))); rerender(); };
  $app.querySelectorAll(".rchk").forEach((c) => (c.onchange = () => {
    const k = c.closest("tr").dataset.k; c.checked ? S.sel.add(k) : S.sel.delete(k); rerender();
  }));
  document.getElementById("b-mark").onclick = () => { const keys = [...S.sel]; S.sel.clear(); setDecision(chId, keys, marked, tab === "listed" ? "ลบ" : "ลงเพิ่ม"); };
  document.getElementById("b-unmark").onclick = () => { const keys = [...S.sel]; S.sel.clear(); setDecision(chId, keys, "keep", tab === "listed" ? "เก็บไว้" : "ยกเลิกลงเพิ่ม"); };
  $app.querySelectorAll("[data-tog]").forEach((b) => (b.onclick = () => {
    const k = b.dataset.tog; const cur = decOf(chId, k);
    setDecision(chId, [k], cur === marked ? "keep" : marked, cur === marked ? (tab === "listed" ? "เก็บไว้" : "ยกเลิกลงเพิ่ม") : (tab === "listed" ? "ลบ" : "ลงเพิ่ม"));
  }));
  $app.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => editRow(tab === "listed" ? chId : "master", b.dataset.edit)));

  // restore focus/scroll after re-render
  if (active) { const el = document.getElementById(active); if (el) { el.focus(); if (caret != null && el.setSelectionRange) el.setSelectionRange(caret, caret); } }
  window.scrollTo(0, sy);
  const gle = document.querySelector(".groups .g-list"); if (gle) gle.scrollTop = gl;
}
function confirmBig(n, verb, what) {
  return n < 300 || confirm(`${verb} ${nf(n)} รายการ (${what}) ใช่ไหม?\nกด ย้อนกลับ ได้ถ้าเปลี่ยนใจ`);
}
function bindHead(chId) {
  document.getElementById("undo").onclick = undoLast;
  document.getElementById("xl-ch").onclick = () => exportExcel(chId);
  document.getElementById("edit-limit").onclick = async () => {
    const ch = chById(chId);
    const v = prompt(`ลิมิตจำนวนรายการของ ${ch.name}`, ch.max_items);
    const n = parseInt(v, 10);
    if (!n || n < 1) return;
    ch.max_items = n; render();
    try { await S.store.saveChannel(ch); toast("บันทึกลิมิตแล้ว"); } catch (e) { toast("บันทึกไม่สำเร็จ: " + e.message, 5000); }
  };
}

// ---------------------------------------------------------------- master product list
function renderMaster() {
  const v = (S.view.master ||= { q: "", cat: "", brand: "", page: 0 });
  const ds = S.ds.master;
  const head = `<div class="page-head"><div><div class="eyebrow">Master list</div><h1 class="grad-text">สินค้าทั้งหมดของร้าน</h1>
    <div class="muted">${ds ? `ไฟล์: ${esc(ds.file_name)} · ${nf(S.items.master.length)} รายการ · อัปเดต ${fmtTime(ds.updated_at)}` : "ยังไม่มีไฟล์หลัก"}</div></div>
    <div class="row no-print"><a class="btn light" href="#/files">${icon("upload")} จัดการไฟล์</a></div></div>`;
  if (!ds) { $app.innerHTML = head + `<div class="card center"><h2>ยังไม่มีไฟล์สินค้าทั้งหมด</h2><a class="btn" href="#/files">${icon("upload")} ไปหน้าอัปโหลดไฟล์</a></div>`; return; }
  const active = document.activeElement?.id, caret = document.activeElement?.selectionStart;
  const q = norm(v.q);
  const all = S.items.master.filter((it) => (!v.cat || it.category === v.cat) && (!v.brand || it.brand === v.brand) && (!q || norm(it.key).includes(q) || norm(it.sku || "").includes(q) || norm(it.name).includes(q)));
  const pages = Math.max(1, Math.ceil(all.length / PAGE)); v.page = Math.min(v.page, pages - 1);
  const rows = all.slice(v.page * PAGE, v.page * PAGE + PAGE);
  const opts = (field, val) => [...new Map(S.items.master.map((it) => [it[field], 0])).keys()].sort(th).map((n) => `<option ${n === val ? "selected" : ""} value="${esc(n)}">${esc(n)}</option>`).join("");
  const cell = (c, it) => {
    const li = listedIn(c.id, it.key);
    if (li) { const d = decOf(c.id, li.key); return d === "remove" ? `<span class="pres rm" title="ลงอยู่ · เลือกลบ">ลบ</span>` : `<span class="pres on" title="ลงอยู่แล้ว">✓</span>`; }
    return decOf(c.id, it.key) === "add" ? `<span class="pres add" title="เลือกลงเพิ่ม">+</span>` : `<span class="pres off">—</span>`;
  };
  $app.innerHTML = head + `<section class="card tbl-card">
    <div class="filters"><input id="q" placeholder="ค้นหา SKU หรือชื่อสินค้า" value="${esc(v.q)}">
      <select id="f-cat"><option value="">ทุกประเภท</option>${opts("category", v.cat)}</select>
      <select id="f-brand"><option value="">ทุกแบรนด์</option>${opts("brand", v.brand)}</select>
      ${v.q || v.cat || v.brand ? `<button class="linkbtn" id="clear-f">ล้างตัวกรอง</button>` : ""}</div>
    <div class="bulk"><span><b>${nf(all.length)}</b> รายการ</span><span class="spacer"></span>
      <span class="muted small">✓ ลงอยู่แล้ว · + เลือกลงเพิ่ม · ลบ = เลือกลบ · — ยังไม่ลง · เลือกลงเพิ่มได้ที่หน้าช่องทาง แท็บ "ลงเพิ่มจากสินค้าทั้งหมด"</span></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>SKU</th><th>ชื่อสินค้า</th><th>ประเภท</th><th>แบรนด์</th>
      ${S.channels.map((c) => `<th class="ctr"><a href="#/ch/${c.id}/add" style="color:${c.color}">${esc(c.name.replace(/ Shop$/, ""))}</a></th>`).join("")}<th></th></tr></thead>
      <tbody>${rows.map((it) => `<tr><td class="mono">${esc(it.key)}</td><td class="nm">${esc(it.name)}</td><td>${esc(it.category)}</td><td>${esc(it.brand)}</td>
        ${S.channels.map((c) => `<td class="ctr">${cell(c, it)}</td>`).join("")}
        <td><button class="iconbtn" data-edit="${esc(it.key)}" title="แก้ไขข้อมูลสินค้า">${icon("pencil", 14)}</button></td></tr>`).join("") || `<tr><td colspan="10" class="center muted">ไม่พบรายการ</td></tr>`}</tbody></table></div>
    <div class="pager"><button class="btn ghost small" id="pg-prev" ${v.page ? "" : "disabled"}>ก่อนหน้า</button><span class="muted small">หน้า ${v.page + 1} / ${pages}</span>
      <button class="btn ghost small" id="pg-next" ${v.page < pages - 1 ? "" : "disabled"}>ถัดไป</button></div></section>`;
  const qi = document.getElementById("q");
  qi.oninput = () => { v.q = qi.value; v.page = 0; clearTimeout(qi._t); qi._t = setTimeout(renderMaster, 200); };
  document.getElementById("f-cat").onchange = (e) => { v.cat = e.target.value; v.page = 0; renderMaster(); };
  document.getElementById("f-brand").onchange = (e) => { v.brand = e.target.value; v.page = 0; renderMaster(); };
  document.getElementById("clear-f")?.addEventListener("click", () => { Object.assign(v, { q: "", cat: "", brand: "", page: 0 }); renderMaster(); });
  document.getElementById("pg-prev").onclick = () => { v.page--; renderMaster(); window.scrollTo(0, 0); };
  document.getElementById("pg-next").onclick = () => { v.page++; renderMaster(); window.scrollTo(0, 0); };
  $app.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => editRow("master", b.dataset.edit)));
  if (active) { const el = document.getElementById(active); if (el) { el.focus(); if (caret != null && el.setSelectionRange) el.setSelectionRange(caret, caret); } }
}

// ---------------------------------------------------------------- items chosen for removal (all stores)
function removedItems(chId) {
  const out = [];
  for (const c of S.channels) {
    if (chId && c.id !== chId) continue;
    for (const it of S.items[c.id] || []) if (decOf(c.id, it.key) === "remove") out.push({ ch: c, it });
  }
  return out;
}
// รายการที่เลือกลบของร้านนี้ (แท็บในหน้าร้าน) พร้อมดาวน์โหลด
function renderRemoved(chId, head) {
  const v = (S.view["removed:" + chId] ||= { ch: chId, q: "", cat: "", brand: "", page: 0 });
  const active = document.activeElement?.id, caret = document.activeElement?.selectionStart;
  const base = removedItems(v.ch);
  const q = norm(v.q);
  const all = base.filter(({ it }) => (!v.cat || it.category === v.cat) && (!v.brand || it.brand === v.brand) && (!q || norm(it.key).includes(q) || norm(it.sku || "").includes(q) || norm(it.name).includes(q)));
  const pages = Math.max(1, Math.ceil(all.length / PAGE)); v.page = Math.min(v.page, pages - 1);
  const rows = all.slice(v.page * PAGE, v.page * PAGE + PAGE);
  const opts = (field, val) => [...new Set(base.map(({ it }) => it[field]))].sort(th).map((n) => `<option ${n === val ? "selected" : ""} value="${esc(n)}">${esc(n)}</option>`).join("");
  const filtered = v.q || v.cat || v.brand;
  $app.innerHTML = head + `
    <div class="row no-print" style="justify-content:space-between;margin-bottom:12px">
      <div class="muted">สินค้าที่เลือกลบออกจาก ${esc(chById(chId).name)} · ดาวน์โหลดไปใช้ลบสินค้าในหลังร้านได้</div>
      <div class="row"><button class="btn light" id="dl-csv" ${all.length ? "" : "disabled"}>${icon("download")} CSV</button>
        <button class="btn" id="dl-xl" ${all.length ? "" : "disabled"}>${icon("download")} ดาวน์โหลด Excel ${nf(all.length)} รายการ</button></div>
    </div>
    <section class="card tbl-card">
      <div class="filters"><input id="q" placeholder="ค้นหา SKU หรือชื่อสินค้า" value="${esc(v.q)}">
        <select id="f-cat"><option value="">ทุกประเภท</option>${opts("category", v.cat)}</select>
        <select id="f-brand"><option value="">ทุกแบรนด์</option>${opts("brand", v.brand)}</select>
        ${filtered ? `<button class="linkbtn" id="clear-f">ล้างตัวกรอง</button>` : ""}</div>
      <div class="bulk"><span><b>${nf(all.length)}</b> รายการ${filtered ? " ตามตัวกรอง" : ""}</span><span class="spacer"></span>
        <span class="muted small">ไฟล์ที่ดาวน์โหลดจะมีเฉพาะรายการที่แสดงตามตัวกรองนี้ พร้อมคอลัมน์เดิมจากไฟล์ของร้าน</span></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>SKU</th><th>ชื่อสินค้า</th>${shown(chId, "category") ? "<th>ประเภท</th>" : ""}${shown(chId, "brand") ? "<th>แบรนด์</th>" : ""}${shown(chId, "price") ? `<th class="num">ราคา</th>` : ""}${shown(chId, "stock") ? `<th class="num">สต็อก</th>` : ""}${shown(chId, "sales") ? `<th class="num">ยอดขาย</th>` : ""}<th></th></tr></thead>
        <tbody>${rows.map(({ ch, it }) => `<tr class="m-remove"><td class="mono">${esc(it.sku || it.key)}</td><td class="nm">${esc(it.name)}</td>${shown(chId, "category") ? `<td>${esc(it.category)}</td>` : ""}${shown(chId, "brand") ? `<td>${esc(it.brand)}</td>` : ""}
          ${shown(chId, "price") ? `<td class="num">${it.price != null ? nf(it.price) : ""}</td>` : ""}${shown(chId, "stock") ? `<td class="num">${it.stock != null ? nf(it.stock) : ""}</td>` : ""}${shown(chId, "sales") ? `<td class="num">${it.sales != null ? nf(it.sales) : ""}</td>` : ""}
          <td><button class="btn ghost small" data-keep="${ch.id}|${esc(it.key)}" title="ยกเลิกการลบ">${icon("undo", 14)} เก็บไว้</button></td></tr>`).join("")
          || `<tr><td colspan="6" class="center muted">ยังไม่มีรายการที่เลือกลบ · เลือกได้ที่แท็บ "สินค้าที่ลงอยู่"</td></tr>`}</tbody></table></div>
      <div class="pager"><button class="btn ghost small" id="pg-prev" ${v.page ? "" : "disabled"}>ก่อนหน้า</button><span class="muted small">หน้า ${v.page + 1} / ${pages}</span>
        <button class="btn ghost small" id="pg-next" ${v.page < pages - 1 ? "" : "disabled"}>ถัดไป</button></div>
    </section>`;
  const re = () => { renderRemoved(chId, head); bindHead(chId); };
  const qi = document.getElementById("q");
  qi.oninput = () => { v.q = qi.value; v.page = 0; clearTimeout(qi._t); qi._t = setTimeout(re, 200); };
  document.getElementById("f-cat").onchange = (e) => { v.cat = e.target.value; v.page = 0; re(); };
  document.getElementById("f-brand").onchange = (e) => { v.brand = e.target.value; v.page = 0; re(); };
  document.getElementById("clear-f")?.addEventListener("click", () => { Object.assign(v, { q: "", cat: "", brand: "", page: 0 }); re(); });
  document.getElementById("pg-prev").onclick = () => { v.page--; re(); window.scrollTo(0, 0); };
  document.getElementById("pg-next").onclick = () => { v.page++; re(); window.scrollTo(0, 0); };
  $app.querySelectorAll("[data-keep]").forEach((b) => (b.onclick = () => { const [chId, ...k] = b.dataset.keep.split("|"); setDecision(chId, [k.join("|")], "keep", "เก็บไว้"); }));
  document.getElementById("dl-xl").onclick = () => downloadRemoved(all, v.ch, "xlsx");
  document.getElementById("dl-csv").onclick = () => downloadRemoved(all, v.ch, "csv");
  if (active) { const el = document.getElementById(active); if (el) { el.focus(); if (caret != null && el.setSelectionRange) el.setSelectionRange(caret, caret); } }
}
async function downloadRemoved(list, chId, type) {
  const XLSX = await loadXLSX();
  const stamp = new Date().toISOString().slice(0, 10);
  const name = `รายการที่ลบออก-${chId ? chById(chId).name : "ทุกร้าน"}-${stamp}`;
  if (type === "csv") {
    const rows = list.map(({ ch, it }) => ({ "ร้าน": ch.name, "รหัสในร้าน": it.key, "SKU": it.sku, "ชื่อสินค้า": it.name, "ประเภท": it.category, "แบรนด์": it.brand, "ราคา": it.price ?? "", "สต็อก": it.stock ?? "", "ยอดขาย": it.sales ?? "" }));
    const csv = "\uFEFF" + XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(rows));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = name + ".csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return;
  }
  const wb = XLSX.utils.book_new();
  const all = list.map(({ ch, it }) => ({ "ร้าน": ch.name, "รหัสในร้าน": it.key, "SKU": it.sku, "ชื่อสินค้า": it.name, "ประเภท": it.category, "แบรนด์": it.brand, "ราคา": it.price ?? "", "สต็อก": it.stock ?? "", "ยอดขาย": it.sales ?? "" }));
  const sh = XLSX.utils.json_to_sheet(all);
  sh["!cols"] = [{ wch: 12 }, { wch: 18 }, { wch: 50 }, { wch: 18 }, { wch: 16 }, { wch: 8 }, { wch: 8 }, { wch: 8 }];
  XLSX.utils.book_append_sheet(wb, sh, chId ? "สรุปรายการ" : "รวมทุกร้าน");
  for (const c of S.channels) {
    const part = list.filter((x) => x.ch.id === c.id);
    if (!part.length) continue;
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(part.flatMap(({ it }) => it.rows || [it.row]), { header: S.ds[c.id]?.columns }), c.name.slice(0, 31));
  }
  XLSX.writeFile(wb, name + ".xlsx");
}

// ---------------------------------------------------------------- edit a single product row
function editRow(dsId, key) {
  const ds = S.ds[dsId]; const it = S.index[dsId]?.get(key); if (!ds || !it) return;
  const { el, close } = modal(`
    <h2>แก้ไขข้อมูลสินค้า</h2>
    <div class="muted small">ไฟล์: ${esc(dsId === "master" ? DS_LABEL.master : chById(dsId).name)} · แก้แล้วบันทึกลงไฟล์นี้</div>
    <form class="stack" id="ef"><div class="edit-grid">
      ${ds.columns.map((c, i) => `<label class="field"><span>${esc(c)}</span><input name="c${i}" value="${esc(it.row[c])}"></label>`).join("")}
    </div>
    <div class="row"><button class="btn" type="submit">บันทึก</button><button class="btn ghost" type="button" data-close>ยกเลิก</button></div></form>`, { wide: true });
  el.querySelector("#ef").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const oldKey = it.key;
    ds.columns.forEach((c, i) => (it.row[c] = f.get("c" + i)));
    dsId === "master" ? rebuildAll() : buildItems(dsId);
    const newKey = String(it.row[ds.mapping.sku] ?? "").trim();
    if (newKey && newKey !== oldKey) {
      // ย้ายผลการเลือกไปที่ SKU ใหม่
      const moves = [];
      for (const c of S.channels) {
        const d = S.dec[c.id + "|" + oldKey];
        if (d && d !== "keep" && (dsId === "master" || dsId === c.id)) { moves.push({ channel: c.id, sku: newKey, action: d }, { channel: c.id, sku: oldKey, action: "keep" }); S.dec[c.id + "|" + newKey] = d; S.dec[c.id + "|" + oldKey] = "keep"; }
      }
      if (moves.length) await S.store.saveDecisions(moves);
    }
    close(); render();
    try { await S.store.saveDataset(ds); toast("บันทึกแล้ว"); } catch (err) { toast("บันทึกไม่สำเร็จ: " + err.message, 5000); }
  };
}

// ---------------------------------------------------------------- files page
function renderFiles() {
  const list = [{ id: "master", name: DS_LABEL.master, color: "#3a3b41", desc: "รายการสินค้าทั้งหมดที่ร้านมี ใช้เลือกลงเพิ่มในแต่ละช่องทาง" },
    ...S.channels.map((c) => ({ id: c.id, name: `รายการที่ลงอยู่ใน ${c.name}`, color: c.color, desc: `ลิมิต ${nf(c.max_items)} รายการ` }))];
  $app.innerHTML = `
    <div class="page-head"><div><div class="eyebrow">Data files</div><h1 class="grad-text">ไฟล์ข้อมูลสินค้า</h1>
      <div class="muted">อัปโหลดไฟล์ Excel (.xlsx, .xls) หรือ CSV ได้ทีละหลายไฟล์ (ระบบรวมเป็นชุดเดียว) ระบบเดาคอลัมน์ SKU / ชื่อ / ประเภท / แบรนด์ ให้ และแก้ได้ก่อนบันทึก</div></div>
      <div class="row"><button class="btn light" id="sample">${icon("refresh")} โหลดข้อมูลตัวอย่างใหม่</button>
      <button class="btn danger" id="clear-dec">${icon("x")} ล้างผลการเลือกทั้งหมด</button></div></div>
    <div class="files">${list.map((d) => {
      const ds = S.ds[d.id]; const items = S.items[d.id] || [];
      const dups = items.reduce((a, it) => a + it.dup, 0);
      const miss = ds ? FIELDS.filter((f) => !ds.mapping?.[f.k] && ["sku", "category", "brand"].includes(f.k)).map((f) => f.label) : [];
      return `<div class="card file-card" style="--chc:${d.color}">
        <div class="row"><span class="dot" style="background:${d.color}"></span><h2 style="margin:0">${esc(d.name)}</h2>${ds?.is_sample ? `<span class="tag">ข้อมูลตัวอย่าง</span>` : ""}</div>
        <div class="muted small">${esc(d.desc)}</div>
        ${ds ? `<div class="f-meta">
            <div>${icon("file", 14)} ${esc(ds.file_name || "")}</div>
            <div><b>${nf(items.length)}</b> รายการ (SKU ไม่ซ้ำ)${dups ? ` · รวมแถวซ้ำ ${nf(dups)} แถว` : ""} · ${nf(ds.columns.length)} คอลัมน์</div>
            <div class="muted small">อัปเดต ${fmtTime(ds.updated_at)}${ds.updated_by ? " โดย " + esc(ds.updated_by) : ""}</div>
            ${miss.length ? `<div class="warn small">ยังไม่ได้เลือกคอลัมน์: ${miss.join(", ")}</div>` : ""}
          </div>` : `<div class="f-meta muted">ยังไม่มีไฟล์</div>`}
        <div class="row">
          <button class="btn small" data-up="${d.id}" data-mode="replace">${icon("upload", 14)} ${ds ? "อัปโหลดแทนที่" : "อัปโหลดไฟล์"}</button>
          ${ds ? `<button class="btn ghost small" data-up="${d.id}" data-mode="merge" title="เพิ่มแถวใหม่และอัปเดตแถวที่ SKU ตรงกัน">${icon("plus", 14)} เพิ่ม/อัปเดตจากไฟล์</button>
            <button class="btn ghost small" data-map="${d.id}">${icon("sliders", 14)} คอลัมน์</button>
            <button class="btn ghost small" data-dl="${d.id}">${icon("download", 14)} ดาวน์โหลด</button>
            <button class="btn danger small" data-del="${d.id}">${icon("trash", 14)}</button>` : ""}
        </div>
      </div>`;
    }).join("")}</div>`;
  $app.querySelectorAll("[data-up]").forEach((b) => (b.onclick = () => pickFile(b.dataset.up, b.dataset.mode)));
  $app.querySelectorAll("[data-map]").forEach((b) => (b.onclick = () => mappingDialog(b.dataset.map)));
  $app.querySelectorAll("[data-dl]").forEach((b) => (b.onclick = () => downloadDataset(b.dataset.dl)));
  $app.querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
    const id = b.dataset.del;
    if (!confirm("ลบไฟล์นี้ออกจากระบบ? (ผลการเลือกที่ทำไว้ยังอยู่)")) return;
    await S.store.deleteDataset(id); delete S.ds[id]; buildItems(id); render(); toast("ลบไฟล์แล้ว");
  }));
  document.getElementById("sample").onclick = async (e) => {
    if (!confirm("แทนที่ไฟล์ทั้งหมดด้วยข้อมูลตัวอย่าง และล้างผลการเลือกทั้งหมด?")) return;
    e.target.disabled = true;
    try { await loadSample(); } catch (err) { toast("ไม่สำเร็จ: " + err.message, 5000); }
    render();
  };
  document.getElementById("clear-dec").onclick = async () => {
    if (!confirm("ล้างผลการเลือก ลบ/ลงเพิ่ม ของทุกช่องทาง?")) return;
    await S.store.clearDecisions(null); S.dec = {}; S.undo = []; render(); toast("ล้างผลการเลือกแล้ว");
  };
}

function pickFile(dsId, mode) {
  const inp = document.createElement("input");
  inp.type = "file"; inp.accept = ".xlsx,.xls,.csv,.txt"; inp.multiple = true;
  inp.onchange = () => inp.files.length && importDialog(dsId, mode, [...inp.files]);
  inp.click();
}

function detectHeader(aoa) {
  // หัวตาราง = แถวที่มีชื่อคอลัมน์สั้น ๆ หลายช่อง และตรงกับชื่อที่รู้จัก (ข้ามแถวคำอธิบายยาว ๆ ของเทมเพลต)
  let best = 0, score = -1;
  const keys = FIELDS.flatMap((f) => f.keys);
  for (let r = 0; r < Math.min(20, aoa.length); r++) {
    const cells = (aoa[r] || []).map(norm).filter(Boolean);
    if (!cells.length || cells.some((c) => NOTE_RE.test(c))) continue;
    const short = cells.filter((c) => c.length <= 40);
    const long = cells.length - short.length;
    const sc = short.length + short.filter((c) => keys.some((k) => c === k || c.includes(k))).length * 5 - long * 3;
    if (sc > score) { score = sc; best = r; }
  }
  return best;
}
// ไฟล์ที่มีหลายชีต: เลือกชีตที่มีข้อมูลมากที่สุด (เช่นไฟล์ TikTok/Lazada ที่มีชีตคำแนะนำอยู่หน้าแรก)
// บางไฟล์ (เช่น export จาก TikTok) บอกขนาดตารางไว้ผิด ทำให้อ่านได้แค่ไม่กี่แถว: คำนวณขนาดจริงจากข้อมูล
function fixRef(XLSX, ws) {
  if (!ws) return;
  let maxR = -1, maxC = -1;
  const dense = Array.isArray(ws["!data"]) ? ws["!data"] : Array.isArray(ws) ? ws : null;
  if (dense) {
    dense.forEach((row, r) => { if (row) row.forEach((cell, c) => { if (cell != null) { if (r > maxR) maxR = r; if (c > maxC) maxC = c; } }); });
  } else {
    for (const k of Object.keys(ws)) { if (!/^[A-Z]+[0-9]+$/.test(k)) continue; const a = XLSX.utils.decode_cell(k); if (a.r > maxR) maxR = a.r; if (a.c > maxC) maxC = a.c; }
  }
  if (maxR >= 0) ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: maxR, c: maxC } });
}
function biggestSheet(XLSX, wb) {
  wb.SheetNames.forEach((n) => fixRef(XLSX, wb.Sheets[n]));
  let best = wb.SheetNames[0], n = -1;
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name]; if (!ws || !ws["!ref"]) continue;
    const r = XLSX.utils.decode_range(ws["!ref"]); const rows = r.e.r - r.s.r;
    if (rows > n) { n = rows; best = name; }
  }
  return best;
}
function aoaToRows(aoa, hdr) {
  const raw = (aoa[hdr] || []).map((c, i) => String(c ?? "").trim() || `คอลัมน์ ${i + 1}`);
  const seen = {}; const columns = raw.map((c) => (seen[c] = (seen[c] || 0) + 1) > 1 ? `${c} (${seen[c]})` : c);
  const rows = [];
  for (let r = hdr + 1; r < aoa.length; r++) {
    const a = aoa[r] || [];
    if (!a.some((v) => String(v ?? "").trim() !== "")) continue;
    if (r - hdr <= 12 && isNoteRow(a)) continue;
    const o = {}; columns.forEach((c, i) => (o[c] = a[i] ?? "")); rows.push(o);
  }
  return { columns, rows };
}

async function readWorkbook(XLSX, file) {
  const buf = await file.arrayBuffer();
  if (/\.(csv|txt)$/i.test(file.name)) {
    // CSV: อ่านเป็น UTF-8 ก่อน ถ้าไม่ใช่ให้ลองภาษาไทยแบบ Windows (TIS-620/874)
    let text;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { text = new TextDecoder("windows-874").decode(buf); }
    return XLSX.read(text.replace(/^\uFEFF/, ""), { type: "string", raw: true, dense: true });
  }
  return XLSX.read(buf, { type: "array", dense: true });
}

// อัปโหลดได้หลายไฟล์พร้อมกัน: แต่ละไฟล์เลือกชีต/แถวหัวตารางเองได้ แล้วรวมเป็นข้อมูลชุดเดียว
async function importDialog(dsId, mode, fileList) {
  const XLSX = await loadXLSX();
  const st = { files: [], cols: [], rows: [], map: {} };
  const loadFile = (f, keepHdr) => {
    const aoa = XLSX.utils.sheet_to_json(f.wb.Sheets[f.sheet], { header: 1, raw: false, defval: "", blankrows: false });
    if (!keepHdr) f.hdr = detectHeader(aoa);
    const { columns, rows } = aoaToRows(aoa, f.hdr);
    f.cols = columns; f.rows = rows;
  };
  const addFiles = async (list) => {
    for (const file of list) {
      try { const wb = await readWorkbook(XLSX, file); const f = { file, wb, sheet: biggestSheet(XLSX, wb), hdr: 0 }; loadFile(f, false); st.files.push(f); }
      catch (e) { toast(`อ่านไฟล์ ${file.name} ไม่ได้: ${e.message}`, 5000); }
    }
  };
  // รวมทุกไฟล์: คอลัมน์ที่ชื่อไม่ตรงกันแต่เป็นข้อมูลเดียวกัน (SKU/ชื่อ/ประเภท/แบรนด์...) จะถูกจับให้ตรงกับไฟล์แรก
  const combine = () => {
    const cols = []; const rows = [];
    const base = st.files.length ? guessMapping(st.files[0].cols) : {};
    for (const f of st.files) {
      const g = guessMapping(f.cols); const ren = {};
      for (const fl of FIELDS) if (g[fl.k] && base[fl.k] && g[fl.k] !== base[fl.k] && !f.cols.includes(base[fl.k])) ren[g[fl.k]] = base[fl.k];
      for (const c of f.cols) { const cc = ren[c] || c; if (!cols.includes(cc)) cols.push(cc); }
      for (const r of f.rows) { if (!Object.keys(ren).length) { rows.push(r); continue; } const o = {}; for (const [k, v] of Object.entries(r)) o[ren[k] || k] = v; rows.push(o); }
    }
    st.cols = cols; st.rows = rows;
    const prev = S.ds[dsId]?.mapping || {}; const g = guessMapping(cols);
    for (const f of FIELDS) if (!cols.includes(st.map[f.k])) st.map[f.k] = cols.includes(prev[f.k]) ? prev[f.k] : g[f.k] || "";
  };
  await addFiles(fileList);
  if (!st.files.length) return;
  combine();
  const title = dsId === "master" ? DS_LABEL.master : `รายการใน ${chById(dsId).name}`;
  const { el, close } = modal(`<div id="imp"></div>`, { wide: true });
  const draw = () => {
    const kOf = (r) => ["pid", "sku", "sku2"].map((k) => (st.map[k] ? String(r[st.map[k]] ?? "").trim() : "")).find(Boolean) || "";
    const keys = st.map.sku || st.map.pid ? st.rows.map(kOf) : [];
    const uniq = new Set(keys.filter(Boolean)).size; const empty = keys.filter((k) => !k).length;
    el.querySelector("#imp").innerHTML = `
      <h2>${mode === "merge" ? "เพิ่ม/อัปเดตข้อมูล" : "อัปโหลด"}: ${esc(title)}</h2>
      <h3 class="sub">ไฟล์ที่เลือก (${nf(st.files.length)} ไฟล์ · รวมเป็นข้อมูลชุดเดียว)</h3>
      <div class="tbl-wrap"><table class="tbl files-tbl"><thead><tr><th>ไฟล์</th><th>ชีต</th><th>หัวตารางแถวที่</th><th class="num">แถว</th><th></th></tr></thead><tbody>
        ${st.files.map((f, i) => `<tr><td>${icon("file", 14)} ${esc(f.file.name)}</td>
          <td>${f.wb.SheetNames.length > 1 ? `<select data-sheet="${i}">${f.wb.SheetNames.map((n) => `<option ${n === f.sheet ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>` : esc(f.sheet)}</td>
          <td><input data-hdr="${i}" type="number" min="1" value="${f.hdr + 1}" style="width:80px"></td>
          <td class="num">${nf(f.rows.length)}</td>
          <td>${st.files.length > 1 ? `<button class="iconbtn" data-rmf="${i}" title="เอาไฟล์นี้ออก">${icon("x", 14)}</button>` : ""}</td></tr>`).join("")}
      </tbody></table></div>
      <button class="btn ghost small" id="i-add" style="margin-top:8px">${icon("plus", 14)} เพิ่มไฟล์</button>
      <h3 class="sub">จับคู่คอลัมน์</h3>
      <div class="map-grid">${FIELDS.map((f) => `<label class="field"><span>${f.label}${f.req ? " *" : ""}${f.hint ? ` <i class="muted">(${f.hint})</i>` : ""}</span>
        <select data-f="${f.k}"><option value="">— ไม่มี —</option>${st.cols.map((c) => `<option ${st.map[f.k] === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>`).join("")}</div>
      <div class="imp-stats"><span><b>${nf(st.rows.length)}</b> แถว</span><span><b>${nf(uniq)}</b> รายการสินค้า${st.map.pid && dsId !== "master" ? " (นับตาม Product ID)" : ""}</span>${empty ? `<span class="warn">${nf(empty)} แถวไม่มี SKU</span>` : ""}
        ${mode === "merge" && S.ds[dsId] ? `<span class="muted">SKU ที่ตรงกับของเดิมจะถูกอัปเดต ที่เหลือเพิ่มเป็นแถวใหม่</span>` : ""}</div>
      <div class="tbl-wrap prev"><table class="tbl"><thead><tr>${st.cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
        <tbody>${st.rows.slice(0, 6).map((r) => `<tr>${st.cols.map((c) => `<td>${esc(r[c])}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <div id="i-msg"></div>
      <div class="row"><button class="btn" id="i-save" ${st.map.sku && st.rows.length ? "" : "disabled"}>${icon("check")} บันทึก</button><button class="btn ghost" data-close>ยกเลิก</button>
        ${!st.map.sku ? `<span class="warn small">ต้องเลือกคอลัมน์ SKU</span>` : ""}</div>`;
    el.querySelectorAll("[data-close]").forEach((b) => (b.onclick = close));
    el.querySelectorAll("[data-sheet]").forEach((x) => (x.onchange = () => { const f = st.files[+x.dataset.sheet]; f.sheet = x.value; loadFile(f, false); combine(); draw(); }));
    el.querySelectorAll("[data-hdr]").forEach((x) => (x.onchange = () => { const f = st.files[+x.dataset.hdr]; f.hdr = Math.max(0, (parseInt(x.value, 10) || 1) - 1); loadFile(f, true); combine(); draw(); }));
    el.querySelectorAll("[data-rmf]").forEach((x) => (x.onclick = () => { st.files.splice(+x.dataset.rmf, 1); combine(); draw(); }));
    el.querySelector("#i-add").onclick = () => {
      const inp = document.createElement("input"); inp.type = "file"; inp.multiple = true; inp.accept = ".xlsx,.xls,.csv,.txt";
      inp.onchange = async () => { await addFiles([...inp.files]); combine(); draw(); }; inp.click();
    };
    el.querySelectorAll("[data-f]").forEach((s) => (s.onchange = () => { st.map[s.dataset.f] = s.value; draw(); }));
    el.querySelector("#i-save").onclick = async (e) => {
      e.target.disabled = true; el.querySelector("#i-msg").innerHTML = `<span class="muted">กำลังบันทึก…</span>`;
      const mapping = {}; for (const f of FIELDS) if (st.map[f.k]) mapping[f.k] = st.map[f.k];
      let ds;
      const old = S.ds[dsId];
      if (mode === "merge" && old) {
        // คอลัมน์ใหม่ใช้ชื่อตามไฟล์ใหม่; จับคู่ด้วย SKU
        const oldSku = old.mapping.sku;
        const byKey = new Map(old.rows.map((r) => [String(r[oldSku] ?? "").trim(), r]));
        const rename = {}; for (const f of FIELDS) if (old.mapping[f.k] && mapping[f.k]) rename[mapping[f.k]] = old.mapping[f.k];
        const columns = [...old.columns]; let added = 0, updated = 0;
        for (const r of st.rows) {
          const k = String(r[mapping.sku] ?? "").trim(); if (!k) continue;
          const o = {}; for (const [c, val] of Object.entries(r)) { const cc = rename[c] || c; o[cc] = val; if (!columns.includes(cc)) columns.push(cc); }
          const ex = byKey.get(k);
          if (ex) { Object.assign(ex, o); updated++; } else { old.rows.push(o); byKey.set(k, o); added++; }
        }
        ds = { ...old, columns, row_count: old.rows.length, is_sample: false, file_name: old.file_name + " + " + st.files.map((f) => f.file.name).join(" + ") };
        toast(`เพิ่ม ${nf(added)} · อัปเดต ${nf(updated)} รายการ`);
      } else {
        ds = { id: dsId, file_name: st.files.map((f) => f.file.name).join(" + "), columns: st.cols, mapping, rows: st.rows, row_count: st.rows.length, is_sample: false };
      }
      ds.updated_at = new Date().toISOString(); ds.updated_by = S.email;
      try {
        await S.store.saveDataset(ds);
        S.ds[dsId] = ds; dsId === "master" ? rebuildAll() : buildItems(dsId); close();
        if (dsId === "master" && location.hash !== "#/master") location.hash = "#/master";
        else if (dsId !== "master" && location.hash !== "#/ch/" + dsId) location.hash = "#/ch/" + dsId;
        else render();
        if (mode !== "merge") toast("บันทึกไฟล์แล้ว");
      } catch (err) {
        console.error(err); e.target.disabled = false;
        el.querySelector("#i-msg").innerHTML = `<p class="error">บันทึกไม่สำเร็จ: ${esc(err.message)}</p>`;
      }
    };
  };
  draw();
}

function mappingDialog(dsId) {
  const ds = S.ds[dsId];
  const { el, close } = modal(`<h2>จับคู่คอลัมน์</h2><div class="muted small">${esc(ds.file_name)}</div>
    <div class="map-grid" style="margin-top:12px">${FIELDS.map((f) => `<label class="field"><span>${f.label}${f.req ? " *" : ""}</span>
      <select data-f="${f.k}"><option value="">— ไม่มี —</option>${ds.columns.map((c) => `<option ${ds.mapping[f.k] === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></label>`).join("")}</div>
    <div class="row" style="margin-top:16px"><button class="btn" id="m-save">บันทึก</button><button class="btn ghost" data-close>ยกเลิก</button></div>`, { wide: true });
  el.querySelector("#m-save").onclick = async () => {
    const m = {}; el.querySelectorAll("[data-f]").forEach((s) => s.value && (m[s.dataset.f] = s.value));
    if (!m.sku) return toast("ต้องเลือกคอลัมน์ SKU");
    ds.mapping = m; dsId === "master" ? rebuildAll() : buildItems(dsId); close(); render();
    try { await S.store.saveDataset(ds); toast("บันทึกแล้ว"); } catch (e) { toast("บันทึกไม่สำเร็จ: " + e.message, 5000); }
  };
}

async function downloadDataset(dsId) {
  const XLSX = await loadXLSX(); const ds = S.ds[dsId];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(ds.rows, { header: ds.columns }), "data");
  XLSX.writeFile(wb, (ds.file_name || dsId).replace(/\.(xlsx|xls|csv|txt)$/i, "") + "-ล่าสุด.xlsx");
}

// ---------------------------------------------------------------- export meeting result
async function exportExcel(onlyCh) {
  const XLSX = await loadXLSX();
  const wb = XLSX.utils.book_new();
  const chs = onlyCh ? [chById(onlyCh)] : S.channels;
  const date = new Date().toLocaleDateString("th-TH", { dateStyle: "long" });
  const summary = chs.map((c) => {
    const s = stats(c.id);
    return { "ช่องทาง": c.name, "ลิมิต": s.max, "อยู่ในร้านตอนนี้": s.now, "ลบออก": s.remove, "คงไว้": s.keep, "ลงเพิ่ม": s.add, "หลังประชุม": s.final, "เกิน(+)/ว่าง(−)": s.over };
  });
  const sh = XLSX.utils.json_to_sheet(summary);
  XLSX.utils.sheet_add_aoa(sh, [[`สรุปประชุมคัดเลือกรายการสินค้า ${date}`]], { origin: { r: summary.length + 2, c: 0 } });
  sh["!cols"] = [{ wch: 14 }, { wch: 8 }, { wch: 16 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 12 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, sh, "สรุป");
  const pack = (it, extra) => (it.rows || [it.row]).map((r) => ({ "ผลประชุม": extra, ...r }));
  for (const c of chs) {
    const short = c.name.replace(/\s+Shop$/, "").slice(0, 12);
    const listed = S.items[c.id] || [];
    const rm = listed.filter((it) => decOf(c.id, it.key) === "remove").flatMap((it) => pack(it, "ลบออก"));
    const keep = listed.filter((it) => decOf(c.id, it.key) !== "remove").flatMap((it) => pack(it, "คงไว้"));
    const add = (S.items.master || []).filter((it) => !listedIn(c.id, it.key) && decOf(c.id, it.key) === "add").flatMap((it) => pack(it, "ลงเพิ่ม"));
    const put = (rows, name, cols) => XLSX.utils.book_append_sheet(wb, rows.length ? XLSX.utils.json_to_sheet(rows) : XLSX.utils.aoa_to_sheet([["ผลประชุม", ...(cols || [])], ["(ไม่มีรายการ)"]]), `${short}-${name}`.slice(0, 31));
    put(rm, "ลบออก", S.ds[c.id]?.columns); put(add, "ลงเพิ่ม", S.ds.master?.columns); put(keep, "คงไว้", S.ds[c.id]?.columns);
  }
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `สรุปประชุมรายการสินค้า-${onlyCh ? chById(onlyCh).name + "-" : ""}${stamp}.xlsx`);
}

// ---------------------------------------------------------------- start
(async () => {
  try {
    await initStore();
    _lastRoute = (location.hash || "#/").split("/").slice(0, 4).join("/");
    render();
    sb?.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") location.reload(); });
  } catch (e) {
    console.error(e);
    $app.innerHTML = `<div class="card"><h2>โหลดข้อมูลไม่สำเร็จ</h2><p class="error">${esc(e.message || e)}</p></div>`;
  }
})();
