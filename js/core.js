const LS_BRIDGE = "fc_bridge_url_v1";
const LS_TOKEN  = "fc_bridge_token_v1";
const LS_CACHE  = "fc_cached_payload_v1";

let PAYLOAD = null;
let selectedScope = "personal"; // "personal" | "household"
let activeTab = "nw";           // "nw" | "inv" | "exp" | "cards" | "travel" | "ins" | "docs"
let activeCardView = "tap";     // "tap" | "lab"
let activeTapMode = "solo";     // "solo" | "joint"
let cardPortfolioFilter = "ALL";// "ALL" | "ACTION" | "CORE" | "BENCH"
let activePeriod = "AUTO";      // "AUTO" | "ALL" | "YYYY" | "YYYY-MM"
let activePool = "ALL";         // "ALL" | "Joint" | owner pool
let recurringChannelFilter = "ALL"; // "ALL" | "CC" | "NONCC"
let activeInsOwner = "AUTO";    // "AUTO" | "ALL" (Couple) | individual owner
let insPortableOnly = false;    // false = Active Today (Personal + Work), true = Portable Only
let activeInvView = "portfolio"; // "portfolio" | "strategy"
let activeInvCategory = "ALL";  // "ALL" | "core" | "employer" | "pick" | "action"
let activeInvWrapper = "ALL";   // "ALL" | "IBKR" | "SRS"

const fmt = v => `${Number(v || 0) < 0 ? "-" : ""}S$${Math.abs(Number(v || 0)).toLocaleString("en-SG", {minimumFractionDigits:2, maximumFractionDigits:2})}`;
const fmt0 = v => `${Number(v || 0) < 0 ? "-" : ""}S$${Math.abs(Number(v || 0)).toLocaleString("en-SG", {maximumFractionDigits:0})}`;

function escHtml_(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* 0. Shared Design Tokens & UI Component Helpers */
const TONES = {
  good:    { text: "text-emerald-300", bg: "bg-emerald-500/15", border: "border-emerald-500/35", left: "border-l-emerald-400", top: "border-t-emerald-400", hex: "#10b981" },
  warn:    { text: "text-amber-300",   bg: "bg-amber-500/15",   border: "border-amber-500/35",   left: "border-l-amber-400",   top: "border-t-amber-400",   hex: "#f59e0b" },
  bad:     { text: "text-rose-300",    bg: "bg-rose-500/15",    border: "border-rose-500/35",    left: "border-l-rose-500",    top: "border-t-rose-400",    hex: "#f43f5e" },
  info:    { text: "text-sky-300",     bg: "bg-sky-500/15",     border: "border-sky-500/35",     left: "border-l-sky-400",     top: "border-t-sky-400",     hex: "#38bdf8" },
  neutral: { text: "text-slate-300",   bg: "bg-slate-800",      border: "border-slate-700",      left: "border-l-slate-500",   top: "border-t-slate-600",   hex: "#94a3b8" },
  violet:  { text: "text-violet-300",  bg: "bg-violet-500/15",  border: "border-violet-500/35",  left: "border-l-violet-400",  top: "border-t-violet-400",  hex: "#8b5cf6" },
  pink:    { text: "text-pink-300",    bg: "bg-pink-500/15",    border: "border-pink-500/35",    left: "border-l-pink-400",    top: "border-t-pink-400",    hex: "#ec4899" }
};

function getTone_(tone) {
  return TONES[tone] || TONES.neutral;
}

function kpi({ label, value, sub = "", tone = "neutral", valueTone = "", sparkSvg = "" }) {
  const t = getTone_(tone);
  const valCls = valueTone ? (TONES[valueTone] ? TONES[valueTone].text : valueTone) : "text-slate-100";
  return `
    <div class="bg-slate-900 border border-slate-800 border-t-2 ${t.top} rounded-xl p-4 shadow-sm shadow-black/25">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0 flex-1">
          <div class="text-xs font-medium text-slate-400 uppercase tracking-wider">${label}</div>
          <div class="text-xl sm:text-2xl font-bold mt-1 tabular-nums ${valCls}">${value}</div>
        </div>
        ${sparkSvg ? `<div class="shrink-0 mt-1">${sparkSvg}</div>` : ""}
      </div>
      ${sub ? `<div class="text-xs text-slate-400 mt-1 tabular-nums">${sub}</div>` : ""}
    </div>`;
}

function sectionCard({ title = "", subtitle = "", rightHtml = "", bodyHtml = "", tone = "", id = "", className = "" }) {
  const borderCls = tone && TONES[tone] ? TONES[tone].border : "border-slate-800";
  return `
    <section ${id ? `id="${escHtml_(id)}"` : ""} class="bg-slate-900 border ${borderCls} rounded-xl p-4 space-y-3 shadow-sm shadow-black/25 ${className}">
      ${(title || subtitle || rightHtml) ? `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="min-w-0">
          ${title ? `<h2 class="text-sm font-semibold text-slate-100">${title}</h2>` : ""}
          ${subtitle ? `<p class="text-xs text-slate-400 mt-0.5">${subtitle}</p>` : ""}
        </div>
        ${rightHtml ? `<div class="flex flex-wrap items-center gap-2 max-w-full min-w-0">${rightHtml}</div>` : ""}
      </div>` : ""}
      ${bodyHtml}
    </section>`;
}

function inferBadgeTone_(text) {
  const s = String(text || "");
  if (s.includes("Cut at Renewal") || s.includes("Same-Bank") || s.includes("Pending") || s.includes("Needs Review") || s.includes("Expir") || s.includes("Due in") || s.includes("Company")) {
    return "warn";
  }
  if (s.includes("CUT") || s.includes("Cancel") || s.includes("Over") || s.includes("Cut") || s.includes("Waive") || s.includes("WAIVE") || s.includes("FULL") || s.includes("Avoid") || s.includes("Gap") || s.includes("Liability") || s.includes("Missing")) {
    return "bad";
  }
  if (s.includes("KEEP") || s === "On Track" || s.includes("GOOD") || s.startsWith("Core") || s.includes("Sweet Spot") || s.includes("Best Non-KF") || s.includes("Best 2-Pax") || s.includes("Almost Ready") || s.includes("Covered") || s.includes("Liquid") || s.includes("Ported") || s.includes("Verified") || s.includes("Household") || s.includes("0 exp") || s.includes("Booked") || s.includes("Completed")) {
    return "good";
  }
  if (s.includes("Tactical") || s.includes("Max Value") || s.includes("Balanced") || s.includes("Joint") || s.includes("Primary Goal") || s.includes("Partner Arbitrage") || s.includes("Pay Cash") || s.includes("Work-Boosted") || s.includes("Locked") || s.includes("Personal") || s.includes("Fixed") || s.includes("Subscription")) {
    return "info";
  }
  if (s === "Idle" || s === "—" || s.includes("BENCH") || s.includes("Bench") || s.includes("N/A")) {
    return "neutral";
  }
  return "warn";
}

function statusBadge(label, toneOrAuto) {
  const s = String(label || "");
  const tone = (toneOrAuto && TONES[toneOrAuto]) ? toneOrAuto : inferBadgeTone_(s);
  const t = getTone_(tone);
  return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${t.bg} ${t.text} ${t.border}">${s}</span>`;
}

function progressBar({
  pct = 0,
  tone = null,
  height = "h-2",
  segments = null,
  markerPct = null,
  markerTitle = "",
  variant = "cap",
  targetPct = 100,
  labelLeft = "",
  labelRight = ""
} = {}) {
  const clamped = Math.min(100, Math.max(0, Number(pct) || 0));
  let resolvedTone = tone;
  if (!resolvedTone) {
    if (variant === "hurdle") {
      resolvedTone = clamped >= targetPct ? "good" : (clamped >= 50 ? "info" : "warn");
    } else {
      resolvedTone = clamped >= 95 ? "bad" : (clamped >= 80 ? "warn" : "good");
    }
  }
  const t = getTone_(resolvedTone);
  const trackBorder = variant === "hurdle"
    ? (clamped >= targetPct ? "border border-emerald-500/40" : "border border-sky-500/30")
    : "border border-slate-800/80";
  const effectiveMarker = markerPct !== null && markerPct !== undefined
    ? Math.min(100, Math.max(0, Number(markerPct)))
    : (variant === "hurdle" && targetPct > 0 && targetPct < 100 ? targetPct : null);

  const inner = Array.isArray(segments) && segments.length
    ? `<div class="flex h-full w-full">${segments.map(seg => {
        const sp = Math.min(100, Math.max(0, Number(seg.pct) || 0));
        if (sp <= 0) return "";
        const hex = seg.color || getTone_(seg.tone || "info").hex;
        return `<div class="h-full transition-all" style="width:${sp.toFixed(1)}%;background:${hex}"></div>`;
      }).join("")}</div>`
    : `<div class="h-full rounded-full transition-all" style="width:${clamped.toFixed(1)}%;background:${t.hex}"></div>`;

  const header = (labelLeft || labelRight)
    ? `<div class="flex items-center justify-between gap-2 text-xs text-slate-400 mb-1 tabular-nums"><span>${labelLeft}</span><span>${labelRight}</span></div>`
    : "";

  return `
    <div>
      ${header}
      <div class="relative ${height} rounded-full bg-slate-950 ${trackBorder} overflow-hidden">
        ${inner}
        ${effectiveMarker !== null ? `<div class="absolute top-0 bottom-0 w-0.5 bg-white/90" style="left:${effectiveMarker.toFixed(1)}%"${markerTitle ? ` title="${escHtml_(markerTitle)}"` : ""}></div>` : ""}
      </div>
    </div>`;
}

function alertBanner({ tone = "info", title = "", body = "", actionHtml = "", leftAccent = false, id = "" } = {}) {
  const t = getTone_(tone);
  const frameCls = leftAccent
    ? `bg-slate-900 border border-slate-800 border-l-4 ${t.left}`
    : `${t.bg} border ${t.border}`;
  return `
    <div ${id ? `id="${escHtml_(id)}"` : ""} class="${frameCls} rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
      <div class="min-w-0 flex-1 space-y-0.5">
        ${title ? `<div class="font-bold ${t.text}">${title}</div>` : ""}
        ${body ? `<div class="text-slate-200 leading-relaxed">${body}</div>` : ""}
      </div>
      ${actionHtml ? `<div class="shrink-0">${actionHtml}</div>` : ""}
    </div>`;
}

function segmentedControl({
  options = [],
  active = "",
  onClickFn = "",
  ariaLabel = "Options",
  fullWidthMobile = false,
  size = "md",
  id = "",
  className = ""
} = {}) {
  const hCls = size === "sm" ? "min-h-[36px] px-2.5 py-1.5" : "min-h-[44px] px-3 py-2";
  const wrapCls = fullWidthMobile
    ? "grid grid-cols-2 sm:inline-flex w-full sm:w-auto"
    : "inline-flex flex-wrap";
  return `
    <div ${id ? `id="${escHtml_(id)}"` : ""} role="tablist" aria-label="${escHtml_(ariaLabel)}" class="${wrapCls} max-w-full bg-slate-950 border border-slate-800 rounded-xl p-1 gap-1 ${className}">
      ${options.map(opt => {
        const isActive = opt.id === active;
        const btnCls = `${hCls} min-w-0 rounded-lg text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
          isActive
            ? "bg-sky-700 text-white shadow-sm"
            : "text-slate-300 hover:text-white hover:bg-slate-800/70"
        } ${fullWidthMobile ? "flex-1 sm:flex-initial" : ""}`;
        return `<button type="button" role="tab" aria-selected="${isActive ? "true" : "false"}"${opt.ariaLabel ? ` aria-label="${escHtml_(opt.ariaLabel)}"` : ""} data-seg="${escHtml_(opt.id)}" onclick="${onClickFn}(this.dataset.seg)" class="${btnCls}">${opt.label}${opt.badgeHtml || ""}</button>`;
      }).join("")}
    </div>`;
}

function emptyState({ icon = "📭", title = "Nothing here yet", body = "", actionHtml = "" } = {}) {
  return `
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center space-y-2.5 shadow-sm shadow-black/25">
      <div class="text-2xl" aria-hidden="true">${icon}</div>
      <h3 class="text-sm font-semibold text-slate-100">${title}</h3>
      ${body ? `<p class="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">${body}</p>` : ""}
      ${actionHtml ? `<div class="pt-1">${actionHtml}</div>` : ""}
    </div>`;
}

/* Inline Toast, Confirm Modal, Skeleton & Sync Status Helpers */
function showToast(msg, tone = "info", durationMs = 4500, action = null) {
  const root = document.getElementById("fcToastRoot");
  if (!root) return;
  const t = getTone_(tone);
  const el = document.createElement("div");
  el.setAttribute("role", tone === "bad" ? "alert" : "status");
  el.className = `pointer-events-auto bg-slate-900 border ${t.border} rounded-xl px-3.5 py-3 shadow-lg shadow-black/40 flex items-center justify-between gap-2.5 text-xs`;
  el.innerHTML = `
    <span class="${t.text} font-medium leading-relaxed">${escHtml_(msg)}</span>
    <div class="flex items-center gap-1.5 shrink-0">
      ${action && action.label ? `<button type="button" data-toast-action="1" class="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-semibold text-xs transition">${escHtml_(action.label)}</button>` : ""}
      <button type="button" data-toast-close="1" aria-label="Dismiss notification" class="text-slate-400 hover:text-white px-1 leading-none">✕</button>
    </div>`;
  const dismiss = () => { if (el.parentNode) el.parentNode.removeChild(el); };
  const closeBtn = el.querySelector("[data-toast-close]");
  if (closeBtn) closeBtn.addEventListener("click", dismiss);
  const actBtn = el.querySelector("[data-toast-action]");
  if (actBtn && action && typeof action.onClick === "function") {
    actBtn.addEventListener("click", () => {
      dismiss();
      action.onClick();
    });
  }
  root.appendChild(el);
  if (durationMs > 0) setTimeout(dismiss, durationMs);
}

function showConfirm({ title = "Confirm action", body = "", confirmLabel = "Confirm", cancelLabel = "Cancel", tone = "bad" } = {}) {
  return new Promise(resolve => {
    const root = document.getElementById("fcModalRoot");
    const tEl = document.getElementById("fcModalTitle");
    const bEl = document.getElementById("fcModalBody");
    const cBtn = document.getElementById("fcModalConfirm");
    const xBtn = document.getElementById("fcModalCancel");
    if (!root || !tEl || !bEl || !cBtn || !xBtn) {
      resolve(false);
      return;
    }
    tEl.textContent = title;
    bEl.textContent = body;
    cBtn.textContent = confirmLabel;
    xBtn.textContent = cancelLabel;
    cBtn.className = `min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold text-white transition ${
      tone === "bad" ? "bg-rose-700 hover:bg-rose-600" : "bg-sky-700 hover:bg-sky-600"
    }`;
    root.classList.remove("hidden");

    const cleanup = ans => {
      root.classList.add("hidden");
      cBtn.removeEventListener("click", onConfirm);
      xBtn.removeEventListener("click", onCancel);
      root.removeEventListener("click", onBackdrop);
      document.removeEventListener("keydown", onKey);
      resolve(ans);
    };
    const onConfirm = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onBackdrop = e => { if (e.target === root) cleanup(false); };
    const onKey = e => { if (e.key === "Escape") cleanup(false); };

    cBtn.addEventListener("click", onConfirm);
    xBtn.addEventListener("click", onCancel);
    root.addEventListener("click", onBackdrop);
    document.addEventListener("keydown", onKey);
    xBtn.focus();
  });
}

function renderSyncSkeleton_() {
  const el = document.getElementById("appView");
  if (!el) return;
  el.classList.remove("hidden");
  el.innerHTML = `
    <div aria-busy="true" aria-label="Syncing financial data" class="space-y-4">
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        ${[0, 1, 2, 3].map(() => `
          <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5">
            <div class="h-3 w-24 rounded fc-skeleton"></div>
            <div class="h-7 w-32 rounded fc-skeleton"></div>
            <div class="h-3 w-28 rounded fc-skeleton"></div>
          </div>`).join("")}
      </div>
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <div class="h-4 w-48 rounded fc-skeleton"></div>
          <div class="h-44 w-full rounded-lg fc-skeleton"></div>
        </div>
        <div class="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3">
          <div class="h-4 w-40 rounded fc-skeleton"></div>
          ${[0, 1, 2, 3].map(() => `<div class="h-6 w-full rounded fc-skeleton"></div>`).join("")}
        </div>
      </div>
    </div>`;
}

function setSyncBanner_(state, detail = "") {
  const el = document.getElementById("syncStatusBanner");
  if (!el) return;
  if (!state) {
    el.classList.add("hidden");
    el.innerHTML = "";
    return;
  }
  const retryBtn = `<button type="button" onclick="syncLive(true)" class="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-700 hover:bg-sky-600 text-white whitespace-nowrap transition">↻ Retry</button>`;
  if (state === "cached_offline") {
    el.innerHTML = alertBanner({
      tone: "warn",
      title: "Showing cached offline snapshot",
      body: `Could not reach your Google Sheet bridge (${escHtml_(detail || "network error")}). Displayed figures are from your last saved sync.`,
      actionHtml: retryBtn
    });
  } else {
    el.innerHTML = alertBanner({
      tone: "bad",
      title: "Sync failed",
      body: `Unable to load live data (${escHtml_(detail || "network error")}). Check your Bridge URL and Token or retry.`,
      actionHtml: `<div class="flex items-center gap-2">${retryBtn}<button type="button" onclick="toggleSettings(true)" class="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 whitespace-nowrap transition">Settings</button></div>`
    });
  }
  el.classList.remove("hidden");
}

/* Shared Reward Row Parser + Expiry Badge (shared by Cards & Travel) */
function parseRewardRows_(wb, { excludeAirline = false } = {}) {
  return (wb.cardRules || []).filter(r => {
    if (r.shortName !== "__REWARD__") return false;
    if (!excludeAirline) return true;
    const b = String(r.bank || "").toLowerCase();
    const u = String(r.rewardType || "").toLowerCase();
    return b !== "singapore airlines" && !u.includes("airline");
  }).map(r => {
    const expStr = String(r.deadline || "N/A").trim();
    const isVerifiedZero = /^stmt:\s*0\s*exp/i.test(expStr);
    const isInferredRule = /^rule:/i.test(expStr);
    const expDate = (isVerifiedZero || isInferredRule) ? null : parseFlexDate_(expStr);
    const expDays = expDate ? daysUntil_(expDate) : null;
    const expStatus = isVerifiedZero ? "verified_zero" : (isInferredRule ? "inferred" : (expDate ? "verified_exp" : "none"));
    return {
      program: r.fullName,
      bank: r.bank,
      unit: r.rewardType,
      rateHint: r.bonusRate || "",
      balance: Number(r.minSpend || 0),
      earned: Number(r.annualFee || 0),
      kfMiles: Number(r.cap || 0),
      expiry: expStr,
      expDays,
      expStatus,
      month: r.verdict || "",
      note: r.rule || ""
    };
  });
}

function formatExpiryBadge_(r) {
  if (r.expStatus === "verified_zero") {
    return statusBadge(`✅ ${escHtml_(r.expiry)}`, "good");
  }
  if (r.expStatus === "verified_exp" && r.expDays !== null && r.expDays <= 90) {
    return statusBadge(`🚨 Exp ${escHtml_(r.expiry)} (${r.expDays}d)`, r.expDays <= 30 ? "bad" : "warn");
  }
  if (r.expStatus === "inferred") {
    return statusBadge(`ℹ️ ${escHtml_(r.expiry)}`, "info");
  }
  return `<span class="text-xs text-slate-400 whitespace-nowrap">${escHtml_(r.expiry)}</span>`;
}

/* 1. Magic Hash Pairing (#bridge=...&token=...) */
function consumeMagicHash() {
  if (!window.location.hash || window.location.hash.length < 5) return;
  const params = new URLSearchParams(window.location.hash.slice(1));
  const b = params.get("bridge");
  const t = params.get("token");
  if (b && t) {
    localStorage.setItem(LS_BRIDGE, b.trim());
    localStorage.setItem(LS_TOKEN, t.trim());
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
}

function getCreds() {
  return {
    bridge: localStorage.getItem(LS_BRIDGE) || "",
    token: localStorage.getItem(LS_TOKEN) || ""
  };
}

function toggleSettings(forceOpen) {
  const el = document.getElementById("settingsPanel");
  const btn = document.getElementById("btnSettings");
  const show = typeof forceOpen === "boolean" ? forceOpen : el.classList.contains("hidden");
  el.classList.toggle("hidden", !show);
  if (btn) btn.setAttribute("aria-expanded", show ? "true" : "false");
  if (show) {
    const c = getCreds();
    document.getElementById("inpBridge").value = c.bridge;
    document.getElementById("inpToken").value = c.token;
  }
}

function saveCredentials() {
  const b = document.getElementById("inpBridge").value.trim();
  const t = document.getElementById("inpToken").value.trim();
  if (!b || !t) {
    showToast("Please enter both Bridge URL and Secret Token.", "warn");
    return;
  }
  localStorage.setItem(LS_BRIDGE, b);
  localStorage.setItem(LS_TOKEN, t);
  toggleSettings(false);
  showToast("Credentials saved — syncing live data…", "info", 2500);
  syncLive(true);
}

function copyPartnerLink() {
  const c = getCreds();
  if (!c.bridge || !c.token) {
    showToast("Save & connect your Bridge URL and Token first.", "warn");
    return;
  }
  const url = `${window.location.origin}${window.location.pathname}#bridge=${encodeURIComponent(c.bridge)}&token=${encodeURIComponent(c.token)}`;
  navigator.clipboard.writeText(url).then(() => {
    const msg = document.getElementById("shareCopiedMsg");
    msg.textContent = "✓ Copied 1-tap pairing link! Send it privately on WhatsApp/Telegram — when opened, it pairs automatically and hides the token from the address bar.";
    msg.classList.remove("hidden");
    showToast("Copied 1-tap pairing link for partner.", "good");
    setTimeout(() => msg.classList.add("hidden"), 7000);
  }).catch(() => {
    showToast("Could not copy to clipboard — check browser permissions.", "bad");
  });
}

async function disconnectBridge() {
  const ok = await showConfirm({
    title: "Disconnect this device?",
    body: "This clears your saved Apps Script Bridge URL, Secret Token, and cached financial snapshot from this browser.",
    confirmLabel: "Clear & Disconnect",
    tone: "bad"
  });
  if (!ok) return;
  localStorage.removeItem(LS_BRIDGE);
  localStorage.removeItem(LS_TOKEN);
  localStorage.removeItem(LS_CACHE);
  location.reload();
}

/* 2. Data Fetching + Instant Cache */
function setSyncPill_(label, tone) {
  const pill = document.getElementById("syncPill");
  if (!pill) return;
  const t = getTone_(tone);
  pill.textContent = label;
  pill.className = `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 ${t.bg} ${t.text} ${t.border}`;
}

async function syncLive(manual) {
  const { bridge, token } = getCreds();
  if (!bridge || !token) {
    setSyncBanner_(null);
    document.getElementById("onboardingBox").classList.remove("hidden");
    document.getElementById("appView").classList.add("hidden");
    document.getElementById("navStrip").classList.add("hidden");
    return;
  }

  document.getElementById("onboardingBox").classList.add("hidden");
  setSyncPill_("Syncing…", "info");
  if (!PAYLOAD) renderSyncSkeleton_();

  try {
    const resp = await fetch(bridge, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ op: "sync", token }),
      redirect: "follow"
    });
    const json = await resp.json();
    if (!json || !json.ok) {
      throw new Error((json && json.error) || "Bridge returned an error");
    }
    PAYLOAD = json;
    localStorage.setItem(LS_CACHE, JSON.stringify(json));
    // Auto-select Household once Household Finance has transactions, otherwise Personal
    if (!manual && json.workbooks) {
      const wHH = json.workbooks.household || json.workbooks["2027"];
      const hasHH = wHH && (wHH.transactions || []).length > 0;
      selectedScope = hasHH ? "household" : "personal";
    }
    setSyncBanner_(null);
    setSyncPill_("Live ✓", "good");
    document.getElementById("appSub").textContent = `Synced live from Google Sheets • ${json.syncedAt}`;
    renderApp();
    if (manual) showToast("Synced live from Google Sheets.", "good", 2500);
  } catch (err) {
    const errMsg = err.message || String(err);
    setSyncPill_("Offline / Error", "bad");
    document.getElementById("appSub").textContent = `Sync failed: ${errMsg}`;
    if (PAYLOAD) {
      setSyncBanner_("cached_offline", errMsg);
      renderApp();
    } else {
      setSyncBanner_("offline_error", errMsg);
      document.getElementById("appView").classList.add("hidden");
      toggleSettings(true);
    }
  }
}

function getWB(scope) {
  if (!PAYLOAD || !PAYLOAD.workbooks) return null;
  if (scope === "household") return PAYLOAD.workbooks.household || PAYLOAD.workbooks["2027"] || null;
  return PAYLOAD.workbooks.personal || PAYLOAD.workbooks["2026"] || null;
}

function curWB() {
  return getWB(selectedScope);
}

function activeMonths(wb) {
  const fromTx = Array.from(new Set(
    (wb.transactions || [])
      .filter(t => t.costType !== "Excluded" && /^\d{4}-\d{2}$/.test(String(t.month || "")))
      .map(t => String(t.month))
  )).sort();
  if (fromTx.length) return fromTx;
  return (wb.monthly || []).filter(m => m.net > 0).map(m => m.month);
}

function resolvePeriod_(wb) {
  const months = activeMonths(wb);
  const years = Array.from(new Set(months.map(m => m.slice(0, 4)))).sort().reverse();
  const latestYear = years[0] || "ALL";
  if (activePeriod === "AUTO") return latestYear;
  if (activePeriod === "ALL") return "ALL";
  if (years.includes(activePeriod) || months.includes(activePeriod)) return activePeriod;
  return latestYear;
}

function isTravelCategory_(cat) {
  return String(cat || "").trim() === "Travel & Holidays";
}

function insIndividualOwners(wb) {
  const isIndividual = s => s && !s.includes("&") && !s.includes("|") && s.toLowerCase() !== "joint" && s.toLowerCase() !== "household";
  return Array.from(new Set([
    ...(wb.cardRules || []).filter(r => r.shortName === "__INS__").map(r => String(r.rewardType || "").split("|")[0].trim()).filter(isIndividual),
    ...(wb.cardRules || []).filter(r => r.shortName === "__INSTGT__").map(r => String(r.last4 || "").trim()).filter(isIndividual),
    ...(wb.cardRules || []).filter(r => r.shortName === "__INSMETA__" && r.fullName === "review").map(r => String(r.last4 || "").trim()).filter(isIndividual),
    ...(wb.cardRules || []).filter(r => r.shortName === "__INSDOC__").map(r => String(r.last4 || "").trim()).filter(isIndividual)
  ]));
}

function resolveInsOwner(wb) {
  const owners = insIndividualOwners(wb);
  if (activeInsOwner === "AUTO") {
    return selectedScope === "household" ? "ALL" : (owners[0] || "ALL");
  }
  if (activeInsOwner !== "ALL" && !owners.includes(activeInsOwner)) {
    return selectedScope === "household" ? "ALL" : (owners[0] || "ALL");
  }
  return activeInsOwner;
}

function parseInsDocs_(wb) {
  return (wb && wb.cardRules || [])
    .filter(r => r.shortName === "__INSDOC__")
    .map(r => {
      const [folder = "Finance/Insurance/", status = "", cadence = "", lastUpdated = ""] = String(r.rewardType || "").split("|");
      const badge = Number(r.annualFee || 0);
      return {
        raw: r,
        title: r.fullName,
        category: r.bank,
        owner: String(r.last4 || "").trim(),
        folder: folder || "Finance/Insurance/",
        status: status || (badge > 0 ? "missing" : "verified"),
        cadence,
        lastUpdated,
        badge,
        priority: r.bonusRate || "",
        portal: r.deadline || "",
        why: r.verdict || "",
        steps: r.rule || ""
      };
    });
}

function filterInsDocsForScope_(wb, scope = selectedScope) {
  const docs = parseInsDocs_(wb);
  if (scope !== "household") return docs;
  return docs.filter(d => {
    const isPersonalFolder = /\/personal\//i.test(d.folder) || /^payslip\//i.test(d.folder) || /^personal\b/i.test(d.category);
    if (isPersonalFolder) return false;
    return /household/i.test(d.folder) || /household/i.test(d.category) || /housing\//i.test(d.folder) || /[&|]/.test(d.owner);
  });
}

/* Navigation & Control State Setters */
let activeSelectedTrip = "";
function setScope_(scope) {
  selectedScope = scope;
  activePeriod = "AUTO";
  activePool = "ALL";
  nwLiqFilter = "ALL";
  recurringChannelFilter = "ALL";
  activeSelectedTrip = "";
  activeInsOwner = "AUTO";
  insPortableOnly = false;
  renderApp();
}
function setTab_(tab) { activeTab = tab; renderApp(); }
function setPeriod_(p) { activePeriod = p; renderApp(); }
function setInsOwner_(o) { activeInsOwner = o; renderApp(); }
function setInsPortable_(val) { insPortableOnly = val === "portable"; renderApp(); }
function setCardView_(v) { activeCardView = v; renderApp(); }
function setTapMode_(m) { activeTapMode = m; renderApp(); }
function setCardFilter_(f) { cardPortfolioFilter = f; renderApp(); }
function setNwLiqFilter_(f) { nwLiqFilter = f; renderApp(); }
function setRecFilter_(f) { recurringChannelFilter = f; renderApp(); }
function toggleTripBreakdown_(tripName) {
  const next = String(tripName || "");
  const opening = next && activeSelectedTrip !== next;
  activeSelectedTrip = opening ? next : "";
  const y = window.scrollY;
  renderApp();
  window.scrollTo(0, y);
  if (opening) {
    const panel = document.getElementById("tripBreakdownPanel");
    if (panel) panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

/* 3. Render Navigation & Views */
function renderHeaderControls(wb) {
  document.getElementById("scopeToggle").classList.remove("hidden");
  document.getElementById("btnRefresh").classList.remove("hidden");
  document.getElementById("navStrip").classList.remove("hidden");
  document.getElementById("appView").classList.remove("hidden");
  document.getElementById("appTitle").textContent = wb.title || (selectedScope === "household" ? "Household Finance" : "Personal Finance");

  // Use crisp currentColor inline SVGs so icons stay high-contrast inside active bg-sky-700 pill
  const userSvg = `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10" cy="6.5" r="3.2"/><path d="M4 16.5c0-2.8 2.7-4.5 6-4.5s6 1.7 6 4.5" stroke-linecap="round"/></svg>`;
  const homeSvg = `<svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 9.5L10 3.5l7 6" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 8.5v7.5h9V8.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  document.getElementById("scopeToggle").outerHTML = segmentedControl({
    id: "scopeToggle",
    ariaLabel: "Account scope",
    onClickFn: "setScope_",
    active: selectedScope,
    className: "flex-nowrap",
    options: [
      { id: "personal",  label: `${userSvg}<span>Personal</span>` },
      { id: "household", label: `${homeSvg}<span>Household</span>` }
    ]
  });

  const missingStmtsCount = (wb.cardRules || [])
    .filter(r => r.shortName === "__STMT__")
    .reduce((sum, r) => sum + Number(r.annualFee || 0), 0);
  const missingInsDocsCount = filterInsDocsForScope_(wb, selectedScope)
    .reduce((sum, d) => sum + d.badge, 0);
  const totalMissingDocs = missingStmtsCount + missingInsDocsCount;

  const docsBtn = document.getElementById("btnDocs");
  if (docsBtn) {
    const docsAct = activeTab === "docs";
    docsBtn.classList.remove("hidden");
    docsBtn.setAttribute("aria-label", `Missing Docs${totalMissingDocs > 0 ? ` (${totalMissingDocs})` : ""}`);
    if (docsAct) docsBtn.setAttribute("aria-current", "page");
    else docsBtn.removeAttribute("aria-current");
    docsBtn.className = `relative min-h-[44px] px-2.5 sm:px-3 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap transition inline-flex items-center gap-1.5 ${
      docsAct
        ? "bg-sky-700 border-sky-500 text-white shadow-sm"
        : "bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200"
    }`;
    docsBtn.innerHTML = `<span aria-hidden="true">📋</span><span class="hidden sm:inline">Docs</span>${
      totalMissingDocs > 0
        ? `<span class="px-1.5 py-0.5 rounded-full text-xs font-bold leading-none tabular-nums ${docsAct ? "bg-rose-700 text-white" : "bg-rose-500/25 text-rose-300"}">${totalMissingDocs}</span>`
        : ""
    }`;
  }

  const invActionCount = (wb.cardRules || [])
    .filter(r => r.shortName === "__INVTHESIS__" && String(r.bonusRate || "").trim().toLowerCase() === "exit")
    .length;

  // Mobile-First Contract: keep at most 6 primary tabs in #mainTabs so the mobile bottom bar never scrolls or wraps.
  // Secondary utility views (like Missing Docs) live in the top header (#btnDocs) or as sub-tabs.
  const tabs = [
    { id: "nw",     icon: "📊", short: "Wealth", full: "Wealth" },
    { id: "inv",    icon: "📈", short: "Invest", full: `Investments${invActionCount > 0 ? ` (${invActionCount})` : ""}`, badgeCount: invActionCount },
    { id: "exp",    icon: "🏠", short: "Spend",  full: "Expenses" },
    { id: "cards",  icon: "💳", short: "Cards",  full: "Cards" },
    { id: "travel", icon: "✈️", short: "Travel", full: "Travel" },
    { id: "ins",    icon: "🛡️", short: "Cover",  full: "Insurance" }
  ];
  const tabsEl = document.getElementById("mainTabs");
  tabsEl.innerHTML = tabs.map(t => {
    const isAct = activeTab === t.id;
    return `
      <button type="button" data-tab="${t.id}" onclick="setTab_('${t.id}')"${isAct ? ' aria-current="page"' : ""} aria-label="${escHtml_(t.full)}" class="relative min-w-0 w-full md:w-auto overflow-hidden min-h-[52px] md:min-h-[44px] px-1 py-1.5 md:px-3 md:py-2 rounded-lg text-xs font-semibold transition flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 whitespace-nowrap md:shrink-0 ${
        isAct ? "bg-sky-700 text-white shadow-sm" : "text-slate-300 hover:text-white md:hover:bg-slate-800/70"
      }">
        <span class="text-base md:text-xs leading-none" aria-hidden="true">${t.icon}</span>
        <span class="md:hidden text-xs font-semibold leading-tight truncate max-w-full">${t.short}</span>
        <span class="hidden md:inline">${t.full}</span>
        ${t.badgeCount > 0 ? `<span class="md:hidden absolute top-1 right-1 px-1.5 rounded-full text-xs font-bold leading-4 ${isAct ? "bg-rose-700 text-white" : "bg-rose-500/25 text-rose-300"}">${t.badgeCount}</span>` : ""}
      </button>`;
  }).join("");

  const sub = document.getElementById("subControls");
  if (activeTab === "exp") {
    const months = activeMonths(wb);
    const years = Array.from(new Set(months.map(m => m.slice(0, 4)))).sort().reverse();
    const latestYear = years[0] || "";
    const resolvedPeriod = resolvePeriod_(wb);
    const periodOpts = [
      ...years.map(y => {
        const cnt = months.filter(m => m.startsWith(y)).length;
        return { id: y, label: `${y === latestYear ? `${y} YTD` : y} (${cnt}m)` };
      }),
      ...[...months].reverse().map(m => ({ id: m, label: m })),
      ...(years.length > 1 || !years.length ? [{ id: "ALL", label: months.length ? `All (${months.length}m)` : "All" }] : [])
    ];
    const pools = ["ALL", ...Array.from(new Set((wb.transactions || []).filter(t => t.costType !== "Excluded").map(t => t.pool || "Primary")))];
    sub.innerHTML = `
      ${segmentedControl({
        ariaLabel: "Expense period",
        onClickFn: "setPeriod_",
        active: resolvedPeriod,
        className: "max-w-full overflow-x-auto",
        options: periodOpts
      })}
      ${pools.length > 2 ? `
      <select aria-label="Filter by pool" onchange="activePool=this.value;renderApp()" class="min-h-[44px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-200">
        ${pools.map(pl => `<option value="${escHtml_(pl)}" ${activePool===pl?'selected':''}>Pool: ${escHtml_(pl)}</option>`).join("")}
      </select>` : ""}
    `;
  } else {
    sub.innerHTML = "";
  }
}

/* Shared Auto-Detector: Recurring Bills & Subscriptions (across all synced months) */
function normalizeRecurringKey_(t) {
  const raw = String(t.desc || "").trim();
  const up = raw.toUpperCase();
  let cleaned = up
    .replace(/\b(SINGAPORE|SGP|SG)\b/g, " ")
    .replace(/\b\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?\b/g, " ")
    .replace(/\b[A-Z0-9]*\d{4,}[A-Z0-9]*\b/g, " ")
    .replace(/[^A-Z0-9\s.&/*+-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length < 3) cleaned = up.replace(/\s+/g, " ").trim();
  const key = cleaned.slice(0, 32);
  const label = raw.replace(/\s+/g, " ").trim() || key;
  return { key, label };
}

function extractRecurringBills_(wb, poolFilter = "ALL") {
  const syncedMonths = activeMonths(wb);
  const totalSyncedMonths = Math.max(1, syncedMonths.length);

  // Load curated __BILL__ commitment metadata from Card Strategy & Rules
  const billMetaMap = {};
  (wb.cardRules || []).filter(r => r.shortName === "__BILL__").forEach(r => {
    const name = String(r.fullName || "").trim();
    if (!name) return;
    billMetaMap[name] = {
      name,
      costType: String(r.bank || "Fixed"),
      category: String(r.last4 || ""),
      cadence: String(r.rewardType || "monthly").toLowerCase(),
      zeroMonthsOk: String(r.bonusRate || "").toLowerCase() === "yes",
      note: String(r.rule || "").trim(),
    };
  });

  // Strictly deterministic: only Fixed obligations & Subscription autopays (never guess from Variable spend)
  const txList = (wb.transactions || []).filter(t =>
    (t.costType === "Fixed" || t.costType === "Subscription") &&
    Number(t.amount || 0) > 0 &&
    !isAnnualFeePosting_(t) &&
    (poolFilter === "ALL" || t.pool === poolFilter)
  );

  const groups = {};
  txList.forEach(t => {
    const subHabit = String(t.subHabit || "").trim();
    const matchedMeta = billMetaMap[subHabit] || null;
    const { key, label } = matchedMeta
      ? { key: `__BILL__:${matchedMeta.name}`, label: matchedMeta.name }
      : normalizeRecurringKey_(t);
    if (!key) return;
    if (!groups[key]) {
      groups[key] = {
        key,
        merchant: label,
        meta: matchedMeta,
        category: matchedMeta?.category || t.category || "Uncategorized",
        costType: matchedMeta?.costType || t.costType || "Fixed",
        txns: [],
        months: new Set(),
      };
    }
    const g = groups[key];
    g.txns.push(t);
    if (t.month) g.months.add(String(t.month));
  });

  const bills = [];
  const annualTxSet = new Set();
  Object.values(groups).forEach(g => {
    const monthsCount = g.months.size;
    const txCount = g.txns.length;
    const meta = g.meta;

    // Sort txns oldest -> newest
    const sorted = [...g.txns].sort((a, b) =>
      String(a.month || "").localeCompare(String(b.month || "")) ||
      String(a.date || "").localeCompare(String(b.date || ""))
    );
    const latest = sorted[sorted.length - 1];
    const lastMonth = String(latest.month || "");

    // Aggregate payment rails used in the latest active month (e.g. IRAS via EzBill + GIRO)
    const latestMonthTxns = sorted.filter(x => String(x.month || "") === lastMonth);
    const railMap = {};
    latestMonthTxns.forEach(x => {
      const src = String(x.source || "Unknown").trim();
      const ch = String(x.channel || "").trim();
      if (!railMap[src]) railMap[src] = { source: src, channel: ch, isCard: ch === "Credit Card", amt: 0 };
      railMap[src].amt += Number(x.amount || 0);
    });
    const latestRails = Object.values(railMap).sort((a, b) => b.amt - a.amt);
    const primaryRail = latestRails[0] || {
      source: String(latest.source || "Unknown").trim(),
      channel: String(latest.channel || "").trim(),
      isCard: String(latest.channel || "").trim() === "Credit Card",
      amt: Number(latest.amount || 0),
    };
    const activeSource = primaryRail.source;
    const activeChannel = primaryRail.channel;
    const isCard = latestRails.some(r => r.isCard);
    const latestSourceSet = new Set(latestRails.map(r => r.source));
    const priorSources = Array.from(new Set(
      sorted.map(x => String(x.source || "").trim()).filter(s => s && !latestSourceSet.has(s))
    ));
    const railBreakdown = latestRails.length > 1
      ? latestRails.map(r => `${r.source} ${fmt0(r.amt)}`).join(" + ")
      : "";

    const totalAmount = sorted.reduce((s, x) => s + Number(x.amount || 0), 0);
    const avgPerActiveMonth = totalAmount / Math.max(1, monthsCount);
    const lastAmount = latestMonthTxns.reduce((s, x) => s + Number(x.amount || 0), 0);

    let cadenceType = "single";
    let cadenceLabel = totalSyncedMonths <= 1 ? g.costType : `1× ${g.costType}`;
    let monthlyEquiv = avgPerActiveMonth;

    if (meta?.cadence === "annual" || (!meta && monthsCount === 1 && totalSyncedMonths >= 2 && (g.category === "Insurance" || lastAmount >= 250))) {
      cadenceType = "annual";
      cadenceLabel = "Annual (÷12)";
      monthlyEquiv = lastAmount / 12;
      g.txns.forEach(x => annualTxSet.add(x));
    } else if (meta?.zeroMonthsOk) {
      cadenceType = "monthly";
      cadenceLabel = monthsCount < totalSyncedMonths
        ? `Monthly (${monthsCount}/${totalSyncedMonths}m • S$0 ok)`
        : `Monthly (${monthsCount}/${totalSyncedMonths}m)`;
      monthlyEquiv = totalAmount / totalSyncedMonths;
    } else if (monthsCount >= 2) {
      cadenceType = "monthly";
      cadenceLabel = `Monthly (${monthsCount}/${totalSyncedMonths}m)`;
      monthlyEquiv = avgPerActiveMonth;
    }

    const displayMerchant = meta
      ? meta.name
      : String(latest.desc || g.merchant).replace(/\s+/g, " ").trim();

    bills.push({
      key: g.key,
      merchant: displayMerchant,
      category: g.category,
      costType: g.costType,
      isSubscription: g.costType === "Subscription",
      activeSource,
      activeChannel,
      isCard,
      priorSources,
      railBreakdown,
      note: meta?.note || "",
      monthsCount,
      totalSyncedMonths,
      txCount,
      lastMonth,
      lastDate: String(latest.date || ""),
      lastAmount,
      totalAmount,
      avgPerActiveMonth,
      monthlyEquiv,
      cadenceType,
      cadenceLabel
    });
  });

  bills.sort((a, b) => b.monthlyEquiv - a.monthlyEquiv || b.lastAmount - a.lastAmount);
  return { bills, totalSyncedMonths, annualTxSet };
}

/* Shared Value-Map, Clean Spend/Burn, Inline SVG Chart & Cross-Tab Next-Actions Helpers */
function parseValMap_(wb) {
  const byCategory = {};
  const exceptions = [];
  (wb.cardRules || []).filter(r => r.shortName === "__VALMAP__").forEach(r => {
    const name = String(r.fullName || "").trim();
    if (!name) return;
    const entry = {
      name,
      costType: String(r.bank || "").trim(),
      tier: String(r.last4 || r.verdict || "unrated").trim().toLowerCase(),
      partnerTier: String(r.rewardType || "unrated").trim().toLowerCase(),
      kind: String(r.bonusRate || "category").trim().toLowerCase(),
      note: String(r.rule || "").trim()
    };
    if (entry.kind === "exception") exceptions.push(entry);
    else byCategory[name] = entry;
  });
  return { byCategory, exceptions, hasAny: Object.keys(byCategory).length > 0 || exceptions.length > 0 };
}

function resolveValMapEntry_(valMap, category, subHabit = "") {
  if (!valMap || !valMap.hasAny) return null;
  if (subHabit && valMap.exceptions.length) {
    const sh = String(subHabit).toLowerCase();
    const exc = valMap.exceptions.find(e => sh.includes(e.name.toLowerCase()));
    if (exc) return exc;
  }
  return valMap.byCategory[category] || null;
}

function valTierBadge_(tier, note = "") {
  const t = String(tier || "").toLowerCase();
  if (!t) return "";
  const titleAttr = note ? ` title="${escHtml_(note)}"` : "";
  if (t === "value") return `<span${titleAttr}>${statusBadge("💚 Value", "good")}</span>`;
  if (t === "watch" || t === "cut") return `<span${titleAttr}>${statusBadge("⚠️ Watch / Trim", "warn")}</span>`;
  if (t === "essential") return `<span${titleAttr}>${statusBadge("Essential", "info")}</span>`;
  if (t === "unrated") return `<span${titleAttr}>${statusBadge("Unrated", "neutral")}</span>`;
  return "";
}

function computeCleanSpendSummary_(wb, { period = "ALL", pool = "ALL" } = {}) {
  const allActive = activeMonths(wb);
  const txPeriod = (wb.transactions || []).filter(t =>
    t.costType !== "Excluded" &&
    (period === "ALL" || String(t.month || "").startsWith(period)) &&
    (pool === "ALL" || t.pool === pool)
  );
  const monthsCount = period === "ALL"
    ? Math.max(1, allActive.length)
    : (period.length === 4
      ? Math.max(1, allActive.filter(m => m.startsWith(period)).length)
      : 1);

  const { bills, annualTxSet } = extractRecurringBills_(wb, pool);
  const annualBills = bills.filter(b => b.cadenceType === "annual");
  const waivableFeeTx = txPeriod.filter(t => isAnnualFeePosting_(t));
  const waivableFeesSum = waivableFeeTx.reduce((s, t) => s + Number(t.amount || 0), 0);
  const txClean = txPeriod.filter(t => !isAnnualFeePosting_(t));

  let fix = 0, sub = 0, vari = 0, travel = 0, one = 0, cc = 0, noncc = 0;
  const catSpend = {};
  const annualCatMeta = {};

  txClean.forEach(t => {
    const amt = Number(t.amount || 0);
    if (t.channel === "Credit Card") cc += amt;
    else noncc += amt;

    if (annualTxSet.has(t) && t.costType === "Fixed") {
      const cat = t.category || "Uncategorized";
      if (!annualCatMeta[cat]) annualCatMeta[cat] = { rawTotal: 0, amortizedPeriod: 0, monthlyEquiv: 0 };
      annualCatMeta[cat].rawTotal += amt;
      return;
    }

    if (isTravelCategory_(t.category)) travel += amt;
    else if (t.costType === "Fixed") fix += amt;
    else if (t.costType === "Subscription") sub += amt;
    else if (t.costType === "Variable") vari += amt;
    else if (t.costType === "One-Off") one += amt;
    catSpend[t.category] = (catSpend[t.category] || 0) + amt;
  });

  // Replace raw annual Fixed postings with ÷12 monthly equivalent × monthsCount
  let annualFixedCount = 0;
  annualBills.forEach(b => {
    const postedInPeriod = txClean.some(t => annualTxSet.has(t) && (t.category || "Uncategorized") === b.category);
    if (!postedInPeriod) return;
    annualFixedCount++;
    const periodAmt = b.monthlyEquiv * monthsCount;
    fix += periodAmt;
    catSpend[b.category] = (catSpend[b.category] || 0) + periodAmt;
    if (!annualCatMeta[b.category]) annualCatMeta[b.category] = { rawTotal: b.lastAmount, amortizedPeriod: 0, monthlyEquiv: 0 };
    annualCatMeta[b.category].amortizedPeriod += periodAmt;
    annualCatMeta[b.category].monthlyEquiv += b.monthlyEquiv;
  });

  // Fallback to wb.monthly if workbook has summary rows but no granular transactions
  const nonZeroMonthly = (wb.monthly || []).filter(m => Number(m.net || 0) > 0 && (period === "ALL" || String(m.month || "").startsWith(period)));
  const hasTx = (wb.transactions || []).some(t => t.costType !== "Excluded");
  if (!hasTx && nonZeroMonthly.length) {
    fix = nonZeroMonthly.reduce((s, m) => s + Number(m.fixed || 0), 0);
    vari = nonZeroMonthly.reduce((s, m) => s + Number(m.variable || 0), 0);
    one = nonZeroMonthly.reduce((s, m) => s + Number(m.oneOff || 0), 0);
    sub = Math.max(0, nonZeroMonthly.reduce((s, m) => s + Number(m.net || 0), 0) - fix - vari - one);
  }

  const net = fix + sub + vari + travel + one;
  const recurring = fix + sub + vari;
  return {
    hasData: hasTx || nonZeroMonthly.length > 0,
    monthsCount,
    txAll: txPeriod,
    txClean,
    waivableFeeTx,
    waivableFeesSum,
    annualBills,
    annualTxSet,
    annualCatMeta,
    annualFixedCount,
    fix,
    sub,
    vari,
    travel,
    one,
    net,
    cc,
    noncc,
    recurring,
    fixPerMo: fix / monthsCount,
    subPerMo: sub / monthsCount,
    varPerMo: vari / monthsCount,
    recurringPerMo: recurring / monthsCount,
    travelPerMo: travel / monthsCount,
    onePerMo: one / monthsCount,
    catSpend
  };
}

function monthsRemaining_(targetDateStr) {
  const s = String(targetDateStr || "").trim();
  const m = s.match(/^(\d{4})-(\d{2})/);
  if (!m) return null;
  const ty = Number(m[1]);
  const tm = Number(m[2]) - 1;
  const now = new Date();
  return Math.max(0, (ty - now.getFullYear()) * 12 + (tm - now.getMonth()));
}

function fmtShortK_(v) {
  const n = Number(v || 0);
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1000000) return `${sign}${(abs / 1000000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (abs >= 1000) return `${sign}${Math.round(abs / 1000)}k`;
  return `${sign}${Math.round(abs)}`;
}
