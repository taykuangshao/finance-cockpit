/* TAB 2: Unified Credit Cards Hub (📱 Tap Guide | 🧪 Card Lab) */
let activeTapChip = "ALL";
let activeSimVal = "";
function setTapChip_(c) { activeTapChip = c; renderApp(); }
function setSimVal_(v) { activeSimVal = v; renderApp(); }

function isAnnualFeePosting_(t) {
  if (!t) return false;
  if (String(t.category || "").trim() === "Card Fees") return true;
  const d = String(t.desc || "").toLowerCase();
  const s = String(t.subHabit || "").toLowerCase();
  return d.includes("annual membership fee") || d.includes("annual fee - basic") || d.includes("gst on annual") || d.includes("gst charges sr") || s.includes("annual fee");
}

function parseFlexDate_(str) {
  const s = String(str || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(s + "T00:00:00");
  const dm = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dm) return new Date(`${dm[3]}-${dm[2].padStart(2, "0")}-${dm[1].padStart(2, "0")}T00:00:00`);
  return null;
}

function daysUntil_(dateObj) {
  if (!dateObj || isNaN(dateObj.getTime())) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((dateObj.getTime() - today.getTime()) / 86400000);
}

function cardGridCols_(count, maxCols = 2) {
  if (count <= 1) return "grid-cols-1";
  if (count === 3 && maxCols >= 3) return "grid-cols-1 md:grid-cols-3";
  if (maxCols >= 4 && count === 4) return "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4";
  if (maxCols >= 3 && count >= 3 && count % 3 === 0) return "grid-cols-1 md:grid-cols-3";
  return "grid-cols-1 md:grid-cols-2";
}

function cardSpanCls_(idx, total, maxCols = 2) {
  if (total <= 1 || idx !== total - 1) return "";
  if (total === 3 && maxCols >= 3) return "";
  if (maxCols >= 4 && total === 4) return "";
  if (maxCols >= 3 && total >= 3 && total % 3 === 0) return "";
  return total % 2 === 1 ? "md:col-span-2" : "";
}

function parseTapSubCaps_(subCapsStr) {
  return String(subCapsStr || "")
    .split("|")
    .map(s => s.trim())
    .filter(Boolean)
    .map(pair => {
      const idx = pair.indexOf(":");
      if (idx === -1) return null;
      const rawKey = pair.slice(0, idx).trim().toLowerCase();
      const val = Number(pair.slice(idx + 1) || 0);
      if (!rawKey || !(val > 0)) return null;
      const label = rawKey.replace(/_/g, " ").replace(/\b\w/g, ch => ch.toUpperCase());
      return { key: rawKey, label, cap: val };
    })
    .filter(Boolean);
}

function shortTapChipLabel_(label) {
  const s = String(label || "").trim();
  if (/dining.*shopping/i.test(s)) return "Dining & Shop";
  if (/dining/i.test(s)) return "Dining";
  if (/transit|simplygo|mrt/i.test(s)) return "Transit & Groceries";
  if (/contactless/i.test(s)) return "Contactless";
  if (/online|grab/i.test(s)) return "Online & Grab";
  if (/flight|travel/i.test(s)) return "Travel";
  if (/overseas|fx|reno/i.test(s)) return "FX & Reno";
  if (/utilities|tax/i.test(s)) return "Utilities & Tax";
  return s.split(",")[0].split("&")[0].trim() || s;
}

function classifyTapSubCapKey_(t, subCapKeys) {
  const cat = String((t && t.category) || "").toLowerCase();
  const desc = String((t && t.desc) || "").toLowerCase();
  const sub = String((t && t.subHabit) || "");
  const tripSplit = sub.includes("•") ? sub.split("•").slice(1).join("•").trim().toLowerCase() : "";
  if (subCapKeys.includes("dining") && subCapKeys.includes("travel")) {
    if (tripSplit) {
      return /flight|lodging|hotel|air/.test(tripSplit) ? "travel" : "dining";
    }
    if (cat.includes("travel") || /\b(air|airline|flyscoot|scoot|singapore air|hotel|agoda|klook|booking|airbnb|expedia|trip\.com)\b/i.test(desc)) {
      return "travel";
    }
    return "dining";
  }
  if (subCapKeys.includes("contactless") && subCapKeys.includes("online")) {
    const isOnline = /(krispay\*|shopee|lazada|grab|tada|gojek|ryde|amaze|taobao|amazon|apple\.com|google\*|google \*|youtube|spotify|netflix|paypal|qoo10|foodpanda|deliveroo|agoda|klook|booking|airbnb|trip\.com|expedia|shopback|favepay|singtel|starhub|circles|simba|m1 limited|www\.)/i.test(desc)
      || cat.includes("subscription")
      || cat.includes("grab");
    return isOnline ? "online" : "contactless";
  }
  if (subCapKeys.includes("local_tap") && subCapKeys.includes("fcy")) {
    const isFcy = cat.includes("travel")
      || /\b(usd|eur|jpy|myr|thb|gbp|aud|nzd|krw|twd|cny|hkd|fcy|foreign|overseas)\b/i.test(desc)
      || (desc.length > 0 && !/\bsingapore\b|\bsg\b/i.test(desc));
    return isFcy ? "fcy" : "local_tap";
  }
  return subCapKeys[0];
}

function extractLeakSgd_(t, mileVal) {
  const note = String((t && t.note) || "");
  const m = note.match(/(?:lost|miss(?:ed)?|forfeit(?:ed)?)\s*(?:~)?S\$\s*([\d,]+(?:\.\d+)?)/i)
    || note.match(/(?:~)?S\$\s*([\d,]+(?:\.\d+)?)\s*lost/i);
  if (m) return Number(m[1].replace(/,/g, "")) || 0;
  const amt = Number((t && t.amount) || 0);
  const actualRew = Number((t && t.rewards) || 0);
  const benchRate = Math.max(0.05, 4 * Number(mileVal || 0.0125));
  return Math.max(0, amt * benchRate - actualRew);
}

function renderCardsTab(wb) {
  const months = activeMonths(wb);
  const latestMonth = months.length ? months[months.length - 1] : "";
  const allTx = (wb.transactions || []).filter(t => t.costType !== "Excluded");
  const ccTx = allTx.filter(t => t.channel === "Credit Card");

  // Compute fee-excluded YTD spend, per-month card spend, and billed annual fees
  const ytdByCard = {};
  const byMonthCard = {};
  const byMonthCardTx = {};
  const billedFeesByCard = {};
  let totalCC = 0, totalRew = 0, billedFeeTotal = 0;

  ccTx.forEach(t => {
    const amt = Number(t.amount || 0);
    if (isAnnualFeePosting_(t)) {
      billedFeeTotal += amt;
      billedFeesByCard[t.source] = (billedFeesByCard[t.source] || 0) + amt;
      return;
    }
    totalCC += amt;
    totalRew += Number(t.rewards || 0);
    ytdByCard[t.source] = (ytdByCard[t.source] || 0) + amt;
    const m = String(t.month || "");
    if (/^\d{4}-\d{2}$/.test(m)) {
      if (!byMonthCard[m]) byMonthCard[m] = {};
      if (!byMonthCardTx[m]) byMonthCardTx[m] = {};
      byMonthCard[m][t.source] = (byMonthCard[m][t.source] || 0) + amt;
      if (!byMonthCardTx[m][t.source]) byMonthCardTx[m][t.source] = [];
      byMonthCardTx[m][t.source].push(t);
    }
  });

  // Fallback to monthly summary if transactions are empty
  const hasMonthlyCc = (wb.monthly || []).some(m => Number(m.ccSpend || 0) > 0);
  if (!ccTx.length && hasMonthlyCc) {
    (wb.monthly || []).forEach(m => {
      if (!(Number(m.ccSpend || 0) > 0 || Number(m.net || 0) > 0)) return;
      totalCC += Number(m.ccSpend || 0);
      totalRew += Number(m.rewards || 0);
      if (!byMonthCard[m.month]) byMonthCard[m.month] = {};
      Object.entries(m.cards || {}).forEach(([c, v]) => {
        const val = Number(v || 0);
        ytdByCard[c] = (ytdByCard[c] || 0) + val;
        byMonthCard[m.month][c] = (byMonthCard[m.month][c] || 0) + val;
      });
    });
  }

  // Parse card rules, statement rewards (__REWARD__), config Tap Guide (__TAP__), and 3-tier sims (__SIM__)
  const rawCards = (wb.cardRules || []).filter(r => !String(r.shortName || "").startsWith("__"));
  const ruleByName = Object.fromEntries(rawCards.map(r => [r.shortName, r]));
  const rewardRows = parseRewardRows_(wb, { excludeAirline: true });
  const simRows = (wb.cardRules || []).filter(r => r.shortName === "__SIM__");
  const mileVal = Number(wb.mileVal || 0.0125);

  const capOf = (name, fb) => (ruleByName[name] && ruleByName[name].cap) ? Number(ruleByName[name].cap) : fb;
  const last4Of = name => (ruleByName[name] && ruleByName[name].last4) ? ruleByName[name].last4 : "";
  const rateOf = (name, fb) => (ruleByName[name] && ruleByName[name].bonusRate) ? ruleByName[name].bonusRate : fb;

  // Parse __TAP__ static routing entries (col 7 min_spend_sgd, col 8 sub_cap_sgd, col 11 sub_cats||tip||sub_caps||trigger)
  const parsedTapItems = (wb.cardRules || []).filter(r => r.shortName === "__TAP__").map(r => {
    const parts = String(r.verdict || "solo|").split("|");
    const backup = parts.length > 1 ? parts[parts.length - 1] : "";
    const modes = parts.length > 1 ? parts.slice(0, -1).filter(Boolean) : ["solo"];
    const [subCatsStr = "", tip = "", subCapsStr = "", trigger = ""] = String(r.rule || "").split("||");
    const capNum = Number(r.minSpend || 0);
    const primary = r.rewardType || "";
    const ruleObj = ruleByName[primary];
    const minSpendSgd = Number(r.cap || 0) || (ruleObj ? Number(ruleObj.minSpend || 0) : 0);
    const subCapSgd = Number(r.annualFee || 0);
    const subCaps = parseTapSubCaps_(subCapsStr);
    return {
      id: r.fullName || r.bank || primary,
      icon: r.last4 || "💳",
      label: r.bank || "",
      card: primary,
      rate: r.bonusRate || rateOf(primary, ""),
      cap: capNum > 0 ? capNum : null,
      minSpend: minSpendSgd,
      subCap: subCapSgd > 0 ? subCapSgd : null,
      subCaps,
      capLabel: r.deadline || "",
      fallback: backup || "Overflow card",
      modes,
      subCats: subCatsStr,
      tip: tip || "",
      trigger: trigger.trim()
    };
  });

  const fallbackTapItems = [
    { id: "dining_solo", icon: "🍽️", label: "Dining & Restaurants", card: "UOB Lady's", rate: rateOf("UOB Lady's", "4 mpd (5.0%)"), cap: 750, minSpend: 0, subCap: 750, subCaps: [{ key: "dining", label: "Dining", cap: 750 }, { key: "travel", label: "Travel", cap: 750 }], capLabel: "S$750 Dining sub-cap", fallback: "UOB Pref Visa / HSBC Rev", modes: ["solo"], subCats: "Dining", tip: "Select Dining as 1 of your 2 bonus categories (S$750/mo cap per category, S$0 min spend).", trigger: "" },
    { id: "contactless", icon: "📱", label: "Contactless, SimplyGo & Groceries", card: "UOB Pref Visa", rate: rateOf("UOB Pref Visa", "4 mpd (5.0%)"), cap: capOf("UOB Pref Visa", 1200), minSpend: 0, subCap: 600, subCaps: [{ key: "contactless", label: "Contactless", cap: 600 }, { key: "online", label: "Online", cap: 600 }], capLabel: "S$600 contactless + S$600 online", fallback: "HSBC Rev", modes: ["solo", "joint"], subCats: "Public Transit|Groceries", tip: "S$600 contactless (incl. SimplyGo & groceries) + S$600 online (S$0 min spend).", trigger: "" },
    { id: "transit_groceries", icon: "🚇", label: "SimplyGo MRT/Bus & Groceries", card: "Citi SMRT", rate: rateOf("Citi SMRT", "5.0% Cashback"), cap: capOf("Citi SMRT", 1000), minSpend: 500, subCap: null, subCaps: [], capLabel: "S$12k/yr (min S$500/mo)", fallback: "UOB Pref Visa / HSBC Rev", modes: ["joint"], subCats: "Public Transit|Groceries", tip: "5% SimplyGo, Groceries & Online (needs S$500/mo min spend).", trigger: "" },
    { id: "dining_joint", icon: "💳", label: "Dining, Shopping & Lifestyle", card: "Maybank XL CB", rate: rateOf("Maybank XL CB", "5.0% Cashback"), cap: capOf("Maybank XL CB", 1600), minSpend: 500, subCap: null, subCaps: [], capLabel: "S$1,600/mo (min S$500)", fallback: "UOB Pref Visa", modes: ["joint"], subCats: "", tip: "5% up to S$1,600/mo (min S$500/cal mo; supp counts).", trigger: "" }
  ];

  const allTap = parsedTapItems.length ? parsedTapItems : fallbackTapItems;

  // Build per-card sub-caps and primary fallback lookup from __TAP__
  const cardTapMeta = {};
  allTap.forEach(g => {
    if (!g.card) return;
    if (!cardTapMeta[g.card]) cardTapMeta[g.card] = { subCapsMap: new Map(), fallbacks: [] };
    g.subCaps.forEach(sc => {
      if (!cardTapMeta[g.card].subCapsMap.has(sc.key)) cardTapMeta[g.card].subCapsMap.set(sc.key, sc);
    });
    if (g.fallback && !cardTapMeta[g.card].fallbacks.includes(g.fallback)) {
      cardTapMeta[g.card].fallbacks.push(g.fallback);
    }
  });

  // Build portfolio rows & separate Fees Already Billed (Urgent) from Renewal Watch (Low Priority)
  const cardAckMap = getMergedAckMap_(wb);
  const billedFeeMonthByCard = {};
  ccTx.forEach(t => {
    if (!isAnnualFeePosting_(t)) return;
    const m = String(t.month || "").trim();
    if (!billedFeeMonthByCard[t.source] || m > billedFeeMonthByCard[t.source]) {
      billedFeeMonthByCard[t.source] = m;
    }
  });
  const portfolioRows = rawCards.map(r => {
    const dObj = parseFlexDate_(r.deadline);
    const days = daysUntil_(dObj);
    const vUp = String(r.verdict || "").toUpperCase();
    const isCutAtRenewal = vUp.includes("CUT AT RENEWAL") || vUp.includes("SAME-BANK");
    const isWaiveAndCut = !isCutAtRenewal && (vUp.includes("CUT") || vUp.includes("WAIVE") || vUp.includes("CANCEL"));
    const billedAmt = Number(billedFeesByCard[r.shortName] || 0);
    const billedMonth = billedFeeMonthByCard[r.shortName] || String(r.deadline || "").slice(0, 7) || todayIso_().slice(0, 7);
    const feeAck = cardAckMap[`card_fee|${r.shortName}|${billedMonth}`] || null;
    const isFeeVerified = feeAck && feeAck.status === "verified";
    const isFeePendingVerify = feeAck && (feeAck.status === "pending_verification" || feeAck.status === "done");
    const isFeeBilled = !isFeeVerified && (billedAmt > 0 || isWaiveAndCut);
    const isRenewalWatch = !isFeeBilled && Number(r.annualFee || 0) > 0 && (isCutAtRenewal || (days !== null && days >= -45 && days <= 60));
    const group = (isFeeBilled && !isFeePendingVerify)
      ? "ACTION"
      : ((isCutAtRenewal || vUp.includes("BENCH")) ? "BENCH" : "CORE");
    return { ...r, ytd: ytdByCard[r.shortName] || 0, feeDays: days, billedAmt, billedMonth, feeAck, isFeePendingVerify, isCutAtRenewal, isWaiveAndCut, isFeeBilled, isRenewalWatch, group };
  }).sort((a, b) => (a.group === "ACTION" ? -1 : 1) - (b.group === "ACTION" ? -1 : 1) || b.ytd - a.ytd);

  // Auto-detect recurring bills & group credit-card autopay by card (for cancellation safety)
  const { bills: allRecurringBills, totalSyncedMonths: recMonthsCount } = extractRecurringBills_(wb, "ALL");
  const cardRecurringMap = {};
  allRecurringBills.filter(b => b.isCard).forEach(b => {
    if (!cardRecurringMap[b.activeSource]) cardRecurringMap[b.activeSource] = [];
    cardRecurringMap[b.activeSource].push(b);
  });
  const nonCardRecurringCount = allRecurringBills.filter(b => !b.isCard).length;

  const hasCardActivityData = ccTx.length > 0 || rewardRows.length > 0 || simRows.length > 0 || hasMonthlyCc;

  // Urgent banner items: ONLY billed/waive-and-cut fees + verified expiring points <= 90d
  const urgentItems = [];
  const renewalWatchItems = [];
  if (hasCardActivityData) {
    rewardRows.forEach(r => {
      if (r.expStatus === "verified_exp" && r.expDays !== null && r.expDays <= 90 && r.balance > 0) {
        const val = r.kfMiles > 0 ? `${r.kfMiles.toLocaleString("en-SG")} KF mi (~${fmt0(r.kfMiles * mileVal)})` : fmt(r.balance);
        urgentItems.push({
          tone: r.expDays <= 30 ? "bad" : "warn",
          tag: r.expDays < 0 ? "EXPIRED?" : `Expires in ${r.expDays}d`,
          title: `${escHtml_(r.program)} — ${val}`,
          detail: `${escHtml_(r.note || `Statement expiry ${r.expiry}`)}. Convert or redeem before deadline.`
        });
      }
    });
    portfolioRows.forEach(c => {
      if (c.isFeeBilled && c.isFeePendingVerify) {
        const feeShow = c.billedAmt > 0 ? c.billedAmt : Number(c.annualFee || 0);
        const verStr = c.feeAck && c.feeAck.verifyAfter ? `Verify ${c.feeAck.verifyAfter} stmt` : "Pending verification";
        renewalWatchItems.push({
          tone: "good",
          tag: `✓ ${verStr}`,
          title: `${c.shortName}${c.last4 ? ` (${c.last4})` : ""} — ${feeShow > 0 ? fmt(feeShow) : "fee waived"}`,
          detail: (c.feeAck && c.feeAck.note) || "Marked done on dashboard — will auto-verify when next statement arrives."
        });
      } else if (c.isFeeBilled) {
        const attached = cardRecurringMap[c.shortName] || [];
        const autopayWarn = attached.length
          ? ` ⚠️ ${attached.length} recurring bill${attached.length > 1 ? "s" : ""} auto-charged here — move before cancelling.`
          : "";
        const feeShow = c.billedAmt > 0 ? c.billedAmt : Number(c.annualFee || 0);
        const isFailed = c.feeAck && c.feeAck.status === "verification_failed";
        const tag = isFailed ? "Waiver missing" : (c.billedAmt > 0 ? "Fee billed" : "Waive & Cut");
        urgentItems.push({
          tone: "bad",
          tag,
          title: `${c.shortName}${c.last4 ? ` (${c.last4})` : ""} — ${feeShow > 0 ? fmt(feeShow) : "fee action"}`,
          detail: `${isFailed && c.feeAck.note ? `${c.feeAck.note} • ` : ""}${c.rule}${autopayWarn}`
        });
      } else if (c.isRenewalWatch) {
        const dlTag = c.isCutAtRenewal
          ? "Cut at Renewal"
          : (c.feeDays !== null ? (c.feeDays < 0 ? `Renewal check (${Math.abs(c.feeDays)}d ago)` : `Renews in ${c.feeDays}d`) : "Renewal watch");
        renewalWatchItems.push({
          tone: c.isCutAtRenewal ? "neutral" : "warn",
          tag: dlTag,
          title: `${c.shortName}${c.last4 ? ` (${c.last4})` : ""} — ${fmt(c.annualFee)}/yr`,
          detail: c.rule || c.verdict
        });
      }
    });
  }

  const labBadgeCount = urgentItems.length;
  const labCountPill = labBadgeCount > 0
    ? `<span class="px-1.5 py-0.5 rounded-full text-xs font-bold leading-none ${activeCardView === "lab" ? "bg-rose-700 text-white" : "bg-rose-500/20 text-rose-300"}">${labBadgeCount}</span>`
    : "";
  const toggleBar = `
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-2 flex flex-wrap items-center justify-between gap-2 shadow-sm shadow-black/25">
      ${segmentedControl({
        ariaLabel: "Cards sub-view",
        onClickFn: "setCardView_",
        active: activeCardView,
        fullWidthMobile: true,
        options: [
          { id: "tap", label: "📱 Tap Guide" },
          { id: "lab", label: "🧪 Card Lab", badgeHtml: labCountPill }
        ]
      })}
      ${activeCardView === "tap" ? segmentedControl({
        ariaLabel: "Tap mode",
        onClickFn: "setTapMode_",
        active: activeTapMode,
        fullWidthMobile: true,
        options: [
          { id: "solo",     label: "👤 Solo" },
          { id: "joint",    label: "🏠 Joint" },
          { id: "overseas", label: "✈️ Overseas" }
        ]
      }) : `<span class="hidden sm:inline text-xs text-slate-400 pr-2 tabular-nums">${latestMonth ? `Latest stmt: <strong class="text-slate-200">${escHtml_(latestMonth)}</strong> • ` : ""}Miles @ <strong class="text-slate-200">${(mileVal * 100).toFixed(2)}¢</strong></span>`}
    </div>`;

  /* VIEW A: 📱 STATIC TAP GUIDE (Category chips + static card/rate/cap/min-spend/fallback, no live gauges) */
  if (activeCardView === "tap") {
    const primaryTap = activeTapMode === "overseas"
      ? allTap.filter(g => g.modes.includes("overseas"))
      : (activeTapMode === "joint"
        ? allTap.filter(g => g.modes.includes("joint") && !g.modes.includes("one_off"))
        : allTap.filter(g => g.modes.includes("solo") && !g.modes.includes("one_off")));
    const benchTap = activeTapMode === "overseas"
      ? []
      : (activeTapMode === "joint"
        ? allTap.filter(g => g.modes.includes("one_off") && !g.modes.includes("joint"))
        : allTap.filter(g => g.modes.includes("one_off")));

    if (!primaryTap.length && !benchTap.length) {
      return `${toggleBar}${emptyState({
        icon: "📱",
        title: `No Tap Guide rules in ${escHtml_(wb.title || "this scope")} yet`,
        body: "Add card routing rules to your sheet to populate the static Tap Guide."
      })}`;
    }

    if (activeTapChip !== "ALL" && !primaryTap.some(g => g.id === activeTapChip)) {
      activeTapChip = "ALL";
    }
    const visiblePrimary = activeTapChip === "ALL"
      ? primaryTap
      : primaryTap.filter(g => g.id === activeTapChip);

    const chipBtn = (id, label) => {
      const isAct = activeTapChip === id;
      const valJs = String(id).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      return `<button type="button" onclick="setTapChip_('${valJs}')" aria-pressed="${isAct ? "true" : "false"}" class="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition inline-flex items-center gap-1 whitespace-nowrap ${
        isAct
          ? "bg-sky-700 border-sky-500/60 text-white shadow-sm"
          : "bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800"
      }">${label}</button>`;
    };

    const formatTapGuideTip_ = tipStr => {
      const raw = String(tipStr || "").trim();
      if (!raw) return { inlineHtml: "", legacyTip: "" };
      const parts = raw.split(/\s*;\s*(?=Don't use for:|Tap here for:)/i).map(s => s.trim()).filter(Boolean);
      const hasStructured = parts.some(p => /^(Tap here for:|Don't use for:)/i.test(p));
      if (!hasStructured) return { inlineHtml: "", legacyTip: raw };
      const lines = parts.map(p => {
        if (/^Tap here for:/i.test(p)) {
          const body = p.replace(/^Tap here for:\s*/i, "");
          return `<div class="text-xs leading-relaxed text-slate-200 break-words"><span class="font-semibold text-emerald-300">✓ Use for:</span> ${escHtml_(body)}</div>`;
        }
        if (/^Don't use for:/i.test(p)) {
          const body = p.replace(/^Don't use for:\s*/i, "");
          return `<div class="text-xs leading-relaxed text-slate-400 break-words"><span class="font-semibold text-rose-300">✗ Avoid:</span> ${escHtml_(body)}</div>`;
        }
        return `<div class="text-xs leading-relaxed text-slate-300 break-words">${escHtml_(p)}</div>`;
      }).join("");
      return { inlineHtml: `<div class="space-y-1 pt-1 border-t border-slate-800/70">${lines}</div>`, legacyTip: "" };
    };

    const renderStaticTapCard = (g, idx, total, isBench = false) => {
      const spanCls = cardSpanCls_(idx, total, 3);
      const l4 = last4Of(g.card);
      const isLowRate = /1\.\d%/.test(g.rate) && !/mpd/i.test(g.rate);
      const rateTone = isLowRate ? "neutral" : "good";
      const capText = g.capLabel || (g.cap ? `${fmt0(g.cap)}/mo cap` : "Uncapped");
      const capTone = g.cap ? "info" : "good";
      const hasSubCapList = g.subCaps.length > 1;
      const subCapInline = hasSubCapList
        ? g.subCaps.map(sc => `${escHtml_(sc.label)} ${fmt0(sc.cap)}`).join(" · ")
        : "";
      const capLabelAlreadyHasAll = subCapInline && g.subCaps.every(sc => capText.toLowerCase().includes(sc.key.replace(/_/g, " ")) || capText.toLowerCase().includes(sc.key.split("_")[0]));
      const { inlineHtml, legacyTip } = formatTapGuideTip_(g.tip);

      return `
        <div class="${spanCls} bg-slate-900 border ${isBench ? "border-amber-500/25" : "border-slate-800"} rounded-xl p-3.5 space-y-2 shadow-sm shadow-black/25">
          <div class="flex items-start gap-2.5">
            <span class="text-lg leading-none pt-0.5 shrink-0" aria-hidden="true">${g.icon}</span>
            <div class="min-w-0 flex-1 space-y-1">
              <div class="text-xs font-medium text-slate-400 break-words leading-snug">${escHtml_(g.label)}</div>
              <div class="text-sm font-bold text-slate-100 break-words leading-snug">${escHtml_(g.card)}</div>
              ${isBench && g.trigger ? `<div><span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-xs font-semibold text-amber-200">⚡ Trigger: ${escHtml_(g.trigger)}</span></div>` : ""}
              <div class="flex flex-wrap items-center gap-1.5 pt-0.5 tabular-nums">
                ${statusBadge(escHtml_(g.rate), rateTone)}
                ${statusBadge(escHtml_(capText), capTone)}
                ${g.minSpend > 0 ? statusBadge(`Min ${fmt0(g.minSpend)}/mo`, "warn") : ""}
              </div>
            </div>
          </div>
          ${subCapInline && !capLabelAlreadyHasAll ? `<div class="text-xs text-slate-400 tabular-nums">Sub-caps: <span class="text-slate-200">${subCapInline}</span></div>` : ""}
          ${inlineHtml}
          <div class="text-xs text-slate-400 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 pt-1 border-t border-slate-800/70">
            <span>Fallback:</span>
            <strong class="text-slate-200 break-words">${escHtml_(g.fallback)}</strong>
          </div>
          ${(legacyTip || g.subCats || l4) ? `
          <details class="text-xs text-slate-400">
            <summary class="cursor-pointer hover:text-slate-200 select-none">${legacyTip ? "Rule &amp; categories" : "Card details"}</summary>
            <div class="mt-1.5 space-y-1 text-slate-300 leading-relaxed">
              ${legacyTip ? `<p>${escHtml_(legacyTip)}</p>` : ""}
              ${g.subCats ? `<div class="text-xs text-slate-400">Categories: ${escHtml_(g.subCats.split("|").filter(Boolean).join(" · "))}</div>` : ""}
              ${l4 ? `<div class="text-xs text-slate-400 tabular-nums">Card ending ${escHtml_(l4)}</div>` : ""}
            </div>
          </details>` : ""}
        </div>`;
    };

    const allZeroMinSpend = primaryTap.length > 0 && primaryTap.every(g => Number(g.minSpend || 0) <= 0);
    const everydaySubtitle = activeTapMode === "overseas"
      ? `✈️ Overseas Travel Pack (${primaryTap.length} cards) • Always choose local currency (never SGD)`
      : (activeTapMode === "joint"
        ? `🏠 Joint Everyday Core (${primaryTap.length} cards) • Shared monthly routing`
        : `👤 Everyday Monthly Core (${primaryTap.length} cards) • ${allZeroMinSpend ? "Tap every month — S$0 min-spend risk" : "Normal monthly routine"}`);

    return `
      ${toggleBar}
      <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400">
        <span>${everydaySubtitle}</span>
        ${urgentItems.length ? `<button type="button" onclick="setCardView_('lab')" class="text-rose-300 font-semibold hover:underline whitespace-nowrap">${urgentItems.length} fee/points alert${urgentItems.length > 1 ? "s" : ""} →</button>` : ""}
      </div>
      <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Tap Guide categories">
        ${chipBtn("ALL", `All (${primaryTap.length})`)}
        ${primaryTap.map(g => chipBtn(g.id, `${g.icon} ${escHtml_(shortTapChipLabel_(g.label))}`)).join("")}
      </div>
      <div class="grid ${cardGridCols_(visiblePrimary.length, 3)} gap-2.5">
        ${visiblePrimary.map((g, idx) => renderStaticTapCard(g, idx, visiblePrimary.length, false)).join("")}
      </div>
      ${benchTap.length ? `
      <details class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-2 shadow-sm shadow-black/25">
        <summary class="cursor-pointer text-xs font-semibold text-sky-300 select-none">🪑 Bench &amp; One-Off Cards (${benchTap.length} — Pull out only when triggered)</summary>
        <div class="grid ${cardGridCols_(benchTap.length, 3)} gap-2.5 pt-2">
          ${benchTap.map((g, idx) => renderStaticTapCard(g, idx, benchTap.length, true)).join("")}
        </div>
      </details>` : ""}`;
  }

  /* VIEW B: 🧪 CARD LAB */
  if (!hasCardActivityData) {
    return `
      ${toggleBar}
      ${emptyState({
        icon: "🧪",
        title: `No card statements or rewards in ${escHtml_(wb.title || "this scope")} yet`,
        body: "Once credit card statements and reward balances are synced for this scope, last-statement cap checks, 3-tier wallet comparisons, reward leaks, and fee alerts will appear here."
      })}`;
  }

  const totalKfMiles = rewardRows.reduce((s, r) => s + r.kfMiles, 0);
  const transferableKfMiles = rewardRows.reduce((s, r) => s + (r.kfMiles >= 10000 ? Math.floor(r.kfMiles / 10000) * 10000 : 0), 0);
  const milesValueSgd = totalKfMiles * mileVal;
  const totalCashbackSgd = rewardRows.filter(r => r.unit.toLowerCase().includes("cash")).reduce((s, r) => s + r.balance, 0);

  // Leaks sorted by S$ lost descending
  const leakGroups = {};
  allTx.filter(t => t.note).forEach(t => {
    const k = `${t.source} | ${t.note}`;
    if (!leakGroups[k]) leakGroups[k] = { source: t.source, note: t.note, count: 0, total: 0, lostSgd: 0, samples: [] };
    leakGroups[k].count += 1;
    leakGroups[k].total += Number(t.amount || 0);
    leakGroups[k].lostSgd += extractLeakSgd_(t, mileVal);
    if (leakGroups[k].samples.length < 4) {
      leakGroups[k].samples.push(`${t.date} ${t.desc} (${fmt(t.amount)})`);
    }
  });
  const leaks = Object.values(leakGroups).sort((a, b) => b.lostSgd - a.lostSgd || b.total - a.total);
  const topLeaks = leaks.slice(0, 3);
  const minorLeaks = leaks.slice(3);

  // Last statement check (<YYYY-MM>): retrospective spend vs cap (with sub-caps), min-spend hurdle, multi-month pattern
  const evaluateCardMonth_ = (cardName, monthKey) => {
    const rule = ruleByName[cardName];
    const tapMeta = cardTapMeta[cardName];
    const subCaps = tapMeta ? Array.from(tapMeta.subCapsMap.values()) : [];
    const subCapKeys = subCaps.map(s => s.key);
    const txList = (byMonthCardTx[monthKey] && byMonthCardTx[monthKey][cardName]) || [];
    const spent = Number((byMonthCard[monthKey] && byMonthCard[monthKey][cardName]) || 0);
    const cardCap = rule && rule.cap ? Number(rule.cap) : 0;
    const minSpend = rule ? Number(rule.minSpend || 0) : 0;

    let subBreakdown = [];
    let overCapAmt = 0;
    let overSubLabels = [];
    if (subCaps.length > 0 && txList.length > 0) {
      const totalsBySub = {};
      subCapKeys.forEach(k => { totalsBySub[k] = 0; });
      txList.forEach(t => {
        const key = classifyTapSubCapKey_(t, subCapKeys);
        totalsBySub[key] = (totalsBySub[key] || 0) + Number(t.amount || 0);
      });
      subBreakdown = subCaps.map(sc => {
        const subSpent = totalsBySub[sc.key] || 0;
        const subOver = Math.max(0, subSpent - sc.cap);
        if (subOver >= 1) {
          overCapAmt += subOver;
          overSubLabels.push(`${sc.label} +${fmt0(subOver)}`);
        }
        return { ...sc, spent: subSpent, over: subOver };
      });
    } else if (cardCap > 0 && spent > cardCap) {
      const diff = spent - cardCap;
      if (diff >= 1) overCapAmt = diff;
    }

    return { spent, cardCap, minSpend, subBreakdown, overCapAmt, overSubLabels, isOverCap: overCapAmt >= 1 };
  };

  const stmtCheckCards = (() => {
    if (!latestMonth) return [];
    const seen = new Set();
    const candidates = [];
    const latestMap = byMonthCard[latestMonth] || {};
    Object.keys(latestMap).forEach(name => {
      if (latestMap[name] > 0) { seen.add(name); candidates.push(name); }
    });
    portfolioRows.forEach(c => {
      if (seen.has(c.shortName)) return;
      if (c.group === "CORE" || (c.minSpend > 0 && !c.isCutAtRenewal && !c.isFeeBilled)) {
        seen.add(c.shortName);
        candidates.push(c.shortName);
      }
    });

    return candidates.map(name => {
      const cur = evaluateCardMonth_(name, latestMonth);
      const tapMeta = cardTapMeta[name];
      const fallback = (tapMeta && tapMeta.fallbacks.length) ? tapMeta.fallbacks[0].split("/")[0].trim() : "an uncapped overflow card";
      const exceedMonths = months.length >= 2
        ? months.filter(m => evaluateCardMonth_(name, m).isOverCap).length
        : 0;
      const missedMin = cur.minSpend > 0 && cur.spent > 0 && cur.spent < cur.minSpend;
      const priority = cur.isOverCap ? 0 : (missedMin ? 1 : (cur.spent > 0 ? 2 : 3));
      return { name, ...cur, fallback, exceedMonths, missedMin, priority };
    }).filter(r => r.spent > 0 || r.minSpend > 0)
      .sort((a, b) => a.priority - b.priority || b.overCapAmt - a.overCapAmt || b.spent - a.spent);
  })();

  // 3-Tier Wallet Comparison (__SIM__)
  const simValKeys = Array.from(new Set(simRows.map(r => String(r.last4 || "").trim()).filter(Boolean))).sort();
  const defaultSimVal = simValKeys.includes(mileVal.toFixed(4)) ? mileVal.toFixed(4) : (simValKeys[0] || "");
  if (!simValKeys.includes(activeSimVal)) activeSimVal = defaultSimVal;
  const activeSims = simRows.filter(r => String(r.last4 || "").trim() === activeSimVal);
  const simOrder = { ease_of_use: 1, balanced: 2, max_value: 3 };
  activeSims.sort((a, b) => (simOrder[a.fullName] || 9) - (simOrder[b.fullName] || 9));
  const simBaselineParts = activeSims.length ? String(activeSims[0].deadline || "").split("|") : [];
  const actualMoAvg = Number(simBaselineParts[0] || 0);
  const actualEffPct = simBaselineParts[1] ? `${Number(simBaselineParts[1]).toFixed(2)}%` : (totalCC > 0 ? `${((totalRew / totalCC) * 100).toFixed(2)}%` : "0.00%");
  const simTotalSpend = Number(simBaselineParts[2] || totalCC || 0);
  const simNumMonths = Math.max(1, Number(simBaselineParts[3] || months.length || 1));
  const actualPeriodTotal = actualMoAvg > 0 ? actualMoAvg * simNumMonths : totalRew;

  // At-risk / billed fees KPI (excludes benign KEEP card sticker fees)
  const atRiskFeeSum = portfolioRows
    .filter(c => c.isFeeBilled)
    .reduce((s, c) => s + (c.billedAmt > 0 ? c.billedAmt : Number(c.annualFee || 0)), 0);
  const urgentFeeCount = portfolioRows.filter(c => c.isFeeBilled).length;

  const filteredPortfolio = portfolioRows.filter(c => cardPortfolioFilter === "ALL" || c.group === cardPortfolioFilter);
  const portfolioMain = cardPortfolioFilter === "ALL"
    ? filteredPortfolio.filter(c => c.group !== "BENCH")
    : filteredPortfolio;
  const portfolioBench = cardPortfolioFilter === "ALL"
    ? filteredPortfolio.filter(c => c.group === "BENCH")
    : [];
  const counts = {
    ALL: portfolioRows.length,
    ACTION: portfolioRows.filter(c => c.group === "ACTION").length,
    CORE: portfolioRows.filter(c => c.group === "CORE").length,
    BENCH: portfolioRows.filter(c => c.group === "BENCH").length
  };

  const renderPortfolioRowDesktop = c => {
    const dlCls = c.isFeeBilled ? "text-rose-300 font-bold" : (c.isRenewalWatch ? "text-amber-300 font-semibold" : "text-slate-300");
    return `
      <tr class="border-b border-slate-800/70 align-top">
        <td class="py-2 pr-2 font-semibold whitespace-nowrap">
          <div>${escHtml_(c.shortName)} ${c.last4 ? `<span class="text-slate-400 font-normal">(${escHtml_(c.last4)})</span>` : ""}</div>
          ${c.bonusRate ? `<div class="text-xs font-normal text-slate-400">${escHtml_(c.bonusRate)}</div>` : ""}
        </td>
        <td class="py-2 px-2 text-right font-semibold tabular-nums whitespace-nowrap">${fmt(c.ytd)}</td>
        <td class="py-2 px-2 text-right text-slate-300 tabular-nums whitespace-nowrap">
          <div>${c.cap ? fmt0(c.cap) : "Uncapped"}</div>
          ${Number(c.minSpend || 0) > 0 ? `<div class="text-xs text-amber-300">Min ${fmt0(c.minSpend)}</div>` : ""}
        </td>
        <td class="py-2 px-2 text-right tabular-nums whitespace-nowrap">${fmt(c.annualFee)}</td>
        <td class="py-2 px-2 whitespace-nowrap tabular-nums ${dlCls}">${escHtml_(c.deadline || "N/A")}</td>
        <td class="py-2 px-2 whitespace-nowrap">${statusBadge(escHtml_(c.verdict))}</td>
        <td class="py-2 pl-2 text-slate-400 min-w-[220px] break-words leading-snug">${escHtml_(c.rule)}</td>
      </tr>`;
  };

  const renderPortfolioCardMobile = c => {
    const dlCls = c.isFeeBilled ? "text-rose-300 font-semibold" : (c.isRenewalWatch ? "text-amber-300 font-semibold" : "text-slate-400");
    return `
      <div class="rounded-lg fc-surface-2 border ${c.group === "ACTION" ? "border-rose-500/40" : "border-slate-800"} p-3 text-xs space-y-1.5">
        <div class="flex flex-wrap items-start justify-between gap-1.5">
          <div class="font-semibold text-slate-100 break-words leading-snug">${escHtml_(c.shortName)} ${c.last4 ? `<span class="text-slate-400 font-normal">(${escHtml_(c.last4)})</span>` : ""}</div>
          ${statusBadge(escHtml_(c.verdict))}
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums pt-1 border-t border-slate-800/70">
          <span class="text-slate-200">${c.bonusRate ? `${escHtml_(c.bonusRate)} · ` : ""}YTD <strong>${fmt0(c.ytd)}</strong> · Cap ${c.cap ? fmt0(c.cap) : "∞"}${Number(c.minSpend || 0) > 0 ? ` · <span class="text-amber-300">Min ${fmt0(c.minSpend)}</span>` : ""}</span>
          <span class="${dlCls}">Fee ${fmt0(c.annualFee)} · ${escHtml_(c.deadline || "N/A")}</span>
        </div>
        ${c.rule ? `
        <details class="text-xs text-slate-400">
          <summary class="cursor-pointer hover:text-slate-200 select-none">Routing rule &amp; action</summary>
          <p class="mt-1 text-slate-300 leading-snug break-words">${escHtml_(c.rule)}</p>
        </details>` : ""}
      </div>`;
  };

  return `
    ${toggleBar}

    ${urgentItems.length ? `
    <div class="bg-slate-900 border border-rose-500/40 rounded-xl p-4 space-y-2.5 shadow-sm shadow-black/25">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-semibold text-rose-300">🚨 Fees Already Billed &amp; Urgent Alerts (${urgentItems.length})</h2>
        <span class="text-xs text-slate-400 tabular-nums">Waive &amp; Cut + Verified Expiries ≤90d</span>
      </div>
      <div class="grid ${cardGridCols_(urgentItems.length, 2)} gap-2">
        ${urgentItems.map((u, idx) => {
          const ut = getTone_(u.tone);
          return `
          <div class="${cardSpanCls_(idx, urgentItems.length, 2)} p-3 rounded-lg fc-surface-2 border border-slate-800 border-l-4 ${ut.left} text-xs space-y-1.5">
            <div class="flex flex-wrap items-start justify-between gap-1.5">
              <strong class="text-slate-100 break-words leading-snug">${escHtml_(u.title)}</strong>
              ${statusBadge(escHtml_(u.tag), u.tone)}
            </div>
            <div class="text-xs text-slate-300 leading-snug break-words">${escHtml_(u.detail)}</div>
          </div>`;
        }).join("")}
      </div>
    </div>` : ""}

    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      ${kpi({
        label: "Credit Card Miles Pool (KF)",
        value: `${totalKfMiles.toLocaleString("en-SG")} KF mi`,
        valueTone: "warn",
        sub: `<strong class="text-slate-200">${transferableKfMiles.toLocaleString("en-SG")}</strong> ready (10k blocks) • ≈ ${fmt0(milesValueSgd)}`,
        tone: "warn"
      })}
      ${kpi({
        label: "Cashback &amp; Bonus Int.",
        value: fmt(totalCashbackSgd),
        valueTone: "good",
        sub: "Latest statement balances",
        tone: "good"
      })}
      ${kpi({
        label: "YTD Eligible CC Spend",
        value: fmt0(totalCC),
        sub: `Est. earn: ${fmt(totalRew)} (${totalCC > 0 ? ((totalRew / totalCC) * 100).toFixed(2) : "0.00"}%)${billedFeeTotal > 0 ? ` • Excl. ${fmt0(billedFeeTotal)} fees` : ""}`,
        tone: "info"
      })}
      ${kpi({
        label: "Fees Billed / At-Risk",
        value: fmt0(atRiskFeeSum),
        valueTone: atRiskFeeSum > 0 ? "bad" : "good",
        sub: `${urgentFeeCount} waive &amp; cut • ${renewalWatchItems.length} renewal watch`,
        tone: atRiskFeeSum > 0 ? "bad" : "good"
      })}
    </div>

    ${renewalWatchItems.length ? `
    <details class="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm shadow-black/25">
      <summary class="cursor-pointer text-xs font-semibold text-slate-300 select-none">📅 Renewal Watch (${renewalWatchItems.length} low-priority — KEEP waiver checks &amp; same-bank cuts)</summary>
      <div class="grid ${cardGridCols_(renewalWatchItems.length, 2)} gap-2 mt-3">
        ${renewalWatchItems.map((rw, idx) => {
          const rt = getTone_(rw.tone);
          return `
          <div class="${cardSpanCls_(idx, renewalWatchItems.length, 2)} p-3 rounded-lg fc-surface-2 border border-slate-800 border-l-4 ${rt.left} text-xs space-y-1">
            <div class="flex flex-wrap items-start justify-between gap-1.5">
              <strong class="text-slate-100 break-words leading-snug">${escHtml_(rw.title)}</strong>
              ${statusBadge(escHtml_(rw.tag), rw.tone)}
            </div>
            <div class="text-xs text-slate-400 leading-snug break-words">${escHtml_(rw.detail)}</div>
          </div>`;
        }).join("")}
      </div>
    </details>` : ""}

    ${stmtCheckCards.length && latestMonth ? sectionCard({
      title: `🔍 Last Statement Check (${escHtml_(latestMonth)})`,
      subtitle: `Retrospective spend vs cap & min-spend hurdles for ${escHtml_(latestMonth)} statements${months.length >= 2 ? ` • Multi-month check across ${months.length} months` : ""}`,
      bodyHtml: `
        <div class="grid ${cardGridCols_(stmtCheckCards.length, 2)} gap-2.5">
          ${stmtCheckCards.map((c, idx) => {
            const badgeHtml = c.isOverCap
              ? statusBadge(`Over cap +${fmt0(c.overCapAmt)}`, "bad")
              : (c.missedMin
                ? statusBadge("Min missed", "warn")
                : (c.minSpend > 0 && c.spent >= c.minSpend
                  ? statusBadge("Min met ✓", "good")
                  : (c.spent === 0
                    ? statusBadge("Idle S$0", "neutral")
                    : statusBadge("Within cap", "good"))));
            const borderCls = c.isOverCap ? "border-rose-500/45" : (c.missedMin ? "border-amber-500/40" : "border-slate-800");
            const hurdleHtml = c.minSpend > 0 ? progressBar({
              pct: (c.spent / c.minSpend) * 100,
              variant: "hurdle",
              height: "h-2",
              labelLeft: `${escHtml_(latestMonth)} min hurdle: <strong class="text-slate-200">${fmt0(c.spent)}</strong> / ${fmt0(c.minSpend)}`,
              labelRight: c.spent >= c.minSpend
                ? '<span class="text-emerald-300 font-semibold">Met ✓</span>'
                : (c.spent > 0
                  ? `<span class="text-amber-300 font-semibold">Missed by ${fmt0(c.minSpend - c.spent)}</span>`
                  : '<span class="text-slate-400">Idle S$0</span>')
            }) : "";
            const capHtml = c.subBreakdown.length
              ? c.subBreakdown
                  .filter(sc => sc.spent > 0 || c.subBreakdown.length <= 2)
                  .map(sc => {
                    const over = sc.over >= 1;
                    return progressBar({
                      pct: (sc.spent / sc.cap) * 100,
                      variant: "cap",
                      height: "h-1.5",
                      labelLeft: `${escHtml_(sc.label)} (${escHtml_(latestMonth)}): <strong class="text-slate-200">${fmt0(sc.spent)}</strong> / ${fmt0(sc.cap)}`,
                      labelRight: over
                        ? `<span class="text-rose-300 font-semibold">Over by ${fmt0(sc.over)}</span>`
                        : `<span class="text-slate-300">${Math.round((sc.spent / sc.cap) * 100)}%</span>`
                    });
                  }).join("")
              : (c.cardCap > 0 ? progressBar({
                  pct: (c.spent / c.cardCap) * 100,
                  variant: "cap",
                  height: "h-1.5",
                  labelLeft: `${escHtml_(latestMonth)} cap: <strong class="text-slate-200">${fmt0(c.spent)}</strong> / ${fmt0(c.cardCap)}`,
                  labelRight: c.isOverCap
                    ? `<span class="text-rose-300 font-semibold">Over by ${fmt0(c.overCapAmt)}</span>`
                    : `<span class="text-slate-300">${Math.round((c.spent / c.cardCap) * 100)}%</span>`
                }) : `<div class="text-xs text-slate-400 tabular-nums">${escHtml_(latestMonth)} spend: <strong class="text-slate-200">${fmt(c.spent)}</strong> · Uncapped</div>`);

            return `
              <div class="${cardSpanCls_(idx, stmtCheckCards.length, 2)} rounded-lg fc-surface-2 border ${borderCls} p-3 text-xs space-y-2">
                <div class="flex flex-wrap items-start justify-between gap-1.5">
                  <div>
                    <div class="font-bold text-slate-100 break-words leading-snug">${escHtml_(c.name)}</div>
                    <div class="text-xs text-slate-400 tabular-nums">Statement ${escHtml_(latestMonth)} · ${fmt(c.spent)}</div>
                  </div>
                  ${badgeHtml}
                </div>
                ${hurdleHtml}
                ${capHtml}
                ${c.isOverCap ? `<div class="text-xs text-rose-300 font-medium leading-snug">Over cap by ${fmt0(c.overCapAmt)} — switch to <strong>${escHtml_(c.fallback)}</strong> earlier.</div>` : ""}
                ${months.length >= 2 && c.exceedMonths > 0 ? `<div class="text-xs text-amber-300 tabular-nums">Exceeded cap in ${c.exceedMonths} of last ${months.length} months</div>` : ""}
              </div>`;
          }).join("")}
        </div>`
    }) : ""}

    ${activeSims.length ? sectionCard({
      title: "⚖️ 3-Tier Wallet Comparison",
      subtitle: `${simNumMonths}-month CC spend (${fmt0(simTotalSpend)}) simulated at ${(Number(activeSimVal || mileVal) * 100).toFixed(2)}¢/mi`,
      rightHtml: simValKeys.length > 1 ? segmentedControl({
        ariaLabel: "Mile valuation",
        onClickFn: "setSimVal_",
        active: activeSimVal,
        size: "sm",
        options: simValKeys.map(vk => ({ id: vk, label: `${(Number(vk) * 100).toFixed(2)}¢` }))
      }) : "",
      bodyHtml: `
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div class="rounded-lg fc-surface-2 border border-slate-800 p-3 text-xs space-y-1.5">
            <div class="flex flex-wrap items-center justify-between gap-1">
              <strong class="text-slate-100">Actual Stack</strong>
              ${statusBadge("Baseline", "neutral")}
            </div>
            <div class="text-lg font-bold text-slate-100 tabular-nums">${fmt(actualMoAvg || (actualPeriodTotal / simNumMonths))}<span class="text-xs font-normal text-slate-400">/mo</span></div>
            <div class="text-xs text-slate-400 tabular-nums">${escHtml_(actualEffPct)} eff. · ${fmt0(actualPeriodTotal)} / ${simNumMonths} mo</div>
            <div class="text-xs text-slate-400">Your historical routing across used cards.</div>
          </div>
          ${activeSims.map(s => {
            const isRec = s.fullName === "balanced";
            const gain = Number(s.annualFee || 0);
            const [cardsStr = "", summaryStr = ""] = String(s.rule || "").split("||");
            const cardsList = cardsStr.split("|").map(x => x.trim()).filter(Boolean);
            return `
              <div class="rounded-lg fc-surface-2 border ${isRec ? "border-sky-500/45" : "border-slate-800"} p-3 text-xs space-y-1.5">
                <div class="flex flex-wrap items-start justify-between gap-1">
                  <strong class="text-slate-100 break-words leading-snug">${escHtml_(s.bank)}</strong>
                  ${statusBadge(escHtml_(s.rewardType), isRec ? "info" : "neutral")}
                </div>
                <div class="flex items-baseline justify-between gap-2 tabular-nums">
                  <span class="text-lg font-bold ${isRec ? "text-sky-300" : "text-slate-100"}">${fmt(s.minSpend)}<span class="text-xs font-normal text-slate-400">/mo</span></span>
                  <span class="text-xs font-semibold text-emerald-300">+${fmt0(gain)} / ${simNumMonths} mo</span>
                </div>
                <div class="text-xs text-slate-400 tabular-nums">${escHtml_(s.bonusRate)} eff. · ${fmt0(s.cap)} total · ${escHtml_(s.verdict)}</div>
                ${(cardsList.length || summaryStr) ? `
                <details class="text-xs text-slate-400 pt-1 border-t border-slate-800/70">
                  <summary class="cursor-pointer hover:text-slate-200 select-none">Card stack &amp; rationale</summary>
                  <div class="mt-1.5 space-y-1 text-slate-300 leading-snug break-words">
                    ${summaryStr ? `<p>${escHtml_(summaryStr)}</p>` : ""}
                    ${cardsList.length ? `<ul class="list-disc pl-4 space-y-0.5 text-slate-400">${cardsList.map(cl => `<li>${escHtml_(cl)}</li>`).join("")}</ul>` : ""}
                  </div>
                </details>` : ""}
              </div>`;
          }).join("")}
        </div>`
    }) : ""}

    ${rewardRows.length ? (() => {
      const totalCardKf = rewardRows.reduce((s, r) => s + Number(r.kfMiles || 0), 0);
      const totalCardCash = rewardRows.filter(r => r.unit.toLowerCase().includes("cash")).reduce((s, r) => s + Number(r.balance || 0), 0);
      return `
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-2.5 shadow-sm shadow-black/25">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-2 min-w-0">
            <span class="font-semibold text-slate-100">🏆 Card Rewards Wallet:</span>
            ${totalCardKf > 0 ? `<span class="font-bold text-amber-300 tabular-nums">${totalCardKf.toLocaleString("en-SG")} KF mi</span>` : ""}
            ${totalCardCash > 0 ? `<span class="font-bold text-emerald-300 tabular-nums">${fmt(totalCardCash)} cashback</span>` : ""}
          </div>
          <button type="button" onclick="setTravelView_('miles');setTab_('travel')" class="text-xs text-sky-400 font-semibold hover:underline whitespace-nowrap">✈️ Miles &amp; Trips →</button>
        </div>
        <details class="text-xs text-slate-400">
          <summary class="cursor-pointer hover:text-slate-200 select-none font-medium">View bank-by-bank points &amp; expiry breakdown (${rewardRows.length} programs)</summary>
          <div class="mt-2.5 overflow-x-auto">
            <table class="w-full text-xs border-collapse">
              <thead>
                <tr class="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
                  <th class="text-left py-2 pr-2">Program</th>
                  <th class="text-left py-2 pr-2">As Of</th>
                  <th class="text-right py-2 px-2">Balance</th>
                  <th class="text-right py-2 px-2">KrisFlyer Equiv.</th>
                  <th class="text-right py-2 px-2">Est. Value</th>
                  <th class="text-left py-2 pl-2">Expiry &amp; Transferability</th>
                </tr>
              </thead>
              <tbody>
                ${rewardRows.map(r => {
                  const isCash = r.unit.toLowerCase().includes("cash");
                  const valSgd = isCash ? r.balance : r.kfMiles * mileVal;
                  const balDisp = isCash ? fmt(r.balance) : `${r.balance.toLocaleString("en-SG")} ${escHtml_(r.unit)}`;
                  return `
                    <tr class="border-b border-slate-800/70">
                      <td class="py-2 pr-2 font-semibold whitespace-nowrap text-slate-100">${escHtml_(r.program)}</td>
                      <td class="py-2 pr-2 text-slate-400 tabular-nums">${escHtml_(r.month)}</td>
                      <td class="py-2 px-2 text-right font-semibold tabular-nums text-slate-200">${balDisp}</td>
                      <td class="py-2 px-2 text-right font-bold text-amber-300 tabular-nums">${r.kfMiles > 0 ? r.kfMiles.toLocaleString("en-SG") + " KF mi" : "—"}</td>
                      <td class="py-2 px-2 text-right font-semibold text-emerald-300 tabular-nums">${fmt(valSgd)}</td>
                      <td class="py-2 pl-2 space-y-1">
                        <div>${formatExpiryBadge_(r)}</div>
                        ${r.note ? `<div class="text-xs text-slate-400 break-words">${escHtml_(r.note)}</div>` : ""}
                      </td>
                    </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        </details>
      </div>`;
    })() : ""}

    ${leaks.length ? (() => {
      const totalLostSgd = leaks.reduce((s, l) => s + l.lostSgd, 0);
      const renderLeakRow = l => `
        <div class="p-3 rounded-lg fc-surface-2 border border-slate-800 border-l-4 border-l-rose-500 text-xs space-y-1">
          <div class="flex flex-wrap items-start justify-between gap-1.5">
            <span class="font-semibold text-slate-100 tabular-nums break-words">${escHtml_(l.source)} · ${l.count} txn${l.count > 1 ? "s" : ""} (${fmt(l.total)} spend)</span>
            ${statusBadge(`~${fmt(l.lostSgd)} lost`, l.lostSgd >= 10 ? "bad" : "warn")}
          </div>
          <div class="text-slate-300 leading-snug break-words">${escHtml_(l.note)}</div>
          ${l.samples.length ? `
          <details class="text-xs text-slate-400">
            <summary class="cursor-pointer hover:text-slate-200 select-none">Examples (${l.samples.length})</summary>
            <div class="mt-1 text-slate-400 tabular-nums break-words">${l.samples.map(s => escHtml_(s)).join(" • ")}</div>
          </details>` : ""}
        </div>`;
      return `
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5 shadow-sm shadow-black/25">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-semibold text-slate-100">Detected Reward Leaks &amp; Cap Overflows (${leaks.length})</h2>
          <span class="text-xs font-semibold text-rose-300 tabular-nums">Sorted by S$ lost · Est. ~${fmt(totalLostSgd)} total</span>
        </div>
        ${topLeaks.map(renderLeakRow).join("")}
        ${minorLeaks.length ? `
        <details class="text-xs text-slate-400 pt-1">
          <summary class="cursor-pointer hover:text-slate-200 select-none font-semibold">Show ${minorLeaks.length} smaller leak${minorLeaks.length > 1 ? "s" : ""}</summary>
          <div class="space-y-2 mt-2">${minorLeaks.map(renderLeakRow).join("")}</div>
        </details>` : ""}
      </div>`;
    })() : ""}

    ${(() => {
      const cardNames = Object.keys(cardRecurringMap);
      if (!cardNames.length) return "";
      const portfolioByName = Object.fromEntries(portfolioRows.map(p => [p.shortName, p]));
      const groupRank = g => g === "ACTION" ? 0 : (g === "CORE" ? 1 : (g === "BENCH" ? 2 : 3));
      const cardGroups = cardNames.map(name => {
        const bills = cardRecurringMap[name];
        const meta = portfolioByName[name] || null;
        const group = meta ? meta.group : "OTHER";
        const monthlyTotal = bills.reduce((s, b) => s + b.monthlyEquiv, 0);
        const minSpend = meta ? Number(meta.minSpend || 0) : 0;
        return { name, bills, meta, group, monthlyTotal, minSpend };
      }).sort((a, b) => groupRank(a.group) - groupRank(b.group) || b.monthlyTotal - a.monthlyTotal);

      const totalCardBills = cardGroups.reduce((s, g) => s + g.bills.length, 0);
      const totalCardMonthly = cardGroups.reduce((s, g) => s + g.monthlyTotal, 0);

      return `
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold text-slate-100">🔄 Autopay &amp; Recurring Charges by Card (${totalCardBills} bills across ${cardGroups.length} cards)</h2>
            <div class="text-xs text-slate-400 mt-0.5 tabular-nums">Check before cancelling or tracking min-spend • ~${fmt0(totalCardMonthly)}/mo across ${recMonthsCount} synced month${recMonthsCount > 1 ? "s" : ""}</div>
          </div>
          ${nonCardRecurringCount > 0 ? `<button type="button" onclick="activeTab='exp';recurringChannelFilter='NONCC';renderApp()" class="text-xs text-sky-400 hover:underline whitespace-nowrap">+ ${nonCardRecurringCount} GIRO/Bank bills in Expenses →</button>` : ""}
        </div>
        <div class="grid ${cardGridCols_(cardGroups.length, 2)} gap-3">
          ${cardGroups.map((g, idx) => {
            const isAction = g.group === "ACTION";
            const borderCls = isAction ? "border-rose-500/40 border-l-4 border-l-rose-500" : "border-slate-800";
            const minPct = g.minSpend > 0 ? Math.min(100, Math.round((g.monthlyTotal / g.minSpend) * 100)) : 0;
            const billsHtml = `
              <div class="divide-y divide-slate-800/70 border-t border-slate-800/70 pt-1">
                ${g.bills.map(b => `
                  <div class="py-1.5 flex items-center justify-between gap-2 text-xs">
                    <div class="min-w-0">
                      <div class="text-slate-200 font-medium break-words">${escHtml_(b.merchant)}</div>
                      <div class="text-xs text-slate-400">${escHtml_(b.category)} • ${escHtml_(b.cadenceLabel)}</div>
                    </div>
                    <div class="text-right shrink-0 tabular-nums font-semibold text-slate-100">
                      ${b.cadenceType === "monthly" ? `${fmt(b.avgPerActiveMonth)}<span class="text-xs font-normal text-slate-400">/mo</span>` : `${fmt(b.lastAmount)} <span class="text-xs font-normal text-slate-400">1×</span>`}
                    </div>
                  </div>`).join("")}
              </div>`;
            return `
              <div class="${cardSpanCls_(idx, cardGroups.length, 2)} rounded-lg fc-surface-2 border ${borderCls} p-3 space-y-2">
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div class="min-w-0">
                    <div class="text-xs font-bold text-slate-100 break-words leading-snug">
                      💳 ${escHtml_(g.name)}${g.meta && g.meta.last4 ? ` <span class="text-slate-400 font-normal">(${escHtml_(g.meta.last4)})</span>` : ""}
                    </div>
                    <div class="text-xs text-slate-400 tabular-nums mt-0.5">
                      ${g.bills.length} recurring bill${g.bills.length > 1 ? "s" : ""} • ~<strong class="text-slate-200">${fmt0(g.monthlyTotal)}/mo</strong>
                      ${g.minSpend > 0 ? ` • <span class="${minPct >= 100 ? "text-emerald-300" : "text-sky-300"}">Covers ${minPct}% of ${fmt0(g.minSpend)} min</span>` : ""}
                    </div>
                  </div>
                  ${g.meta ? statusBadge(escHtml_(g.meta.verdict)) : ""}
                </div>
                ${isAction ? `<div class="px-2.5 py-1.5 rounded bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300 font-medium">⚠️ Move ${g.bills.length === 1 ? "this bill" : `these ${g.bills.length} bills`} before cancelling or replacing this card.</div>${billsHtml}` : `
                <details class="text-xs text-slate-400">
                  <summary class="cursor-pointer hover:text-slate-200 select-none">Show ${g.bills.length} recurring bill${g.bills.length > 1 ? "s" : ""}</summary>
                  <div class="mt-1.5">${billsHtml}</div>
                </details>`}
              </div>`;
          }).join("")}
        </div>
      </div>`;
    })()}

    <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-semibold text-slate-100">Full Card Portfolio (${filteredPortfolio.length})</h2>
        ${segmentedControl({
          ariaLabel: "Filter card portfolio",
          onClickFn: "setCardFilter_",
          active: cardPortfolioFilter,
          size: "sm",
          options: [
            { id: "ALL",    label: `All (${counts.ALL})` },
            { id: "ACTION", label: `Action (${counts.ACTION})` },
            { id: "CORE",   label: `Core (${counts.CORE})` },
            { id: "BENCH",  label: `Bench (${counts.BENCH})` }
          ]
        })}
      </div>

      <div class="hidden md:block overflow-x-auto">
        <table class="w-full text-xs border-collapse">
          <thead>
            <tr class="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
              <th class="text-left py-2 pr-2">Card &amp; Rate</th>
              <th class="text-right py-2 px-2">YTD Spend</th>
              <th class="text-right py-2 px-2">Cap / Min</th>
              <th class="text-right py-2 px-2">Annual Fee</th>
              <th class="text-left py-2 px-2">Fee Deadline</th>
              <th class="text-left py-2 px-2">Verdict</th>
              <th class="text-left py-2 pl-2">Routing Rule &amp; Action</th>
            </tr>
          </thead>
          <tbody>
            ${portfolioMain.map(renderPortfolioRowDesktop).join("")}
          </tbody>
        </table>
      </div>

      <div class="md:hidden space-y-2">
        ${portfolioMain.map(renderPortfolioCardMobile).join("")}
      </div>

      ${portfolioBench.length ? `
      <details class="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
        <summary class="cursor-pointer text-xs font-semibold text-slate-300 select-none">🪑 Bench &amp; Cut-at-Renewal Cards (${portfolioBench.length} — Click to Expand)</summary>
        <div class="hidden md:block overflow-x-auto mt-2">
          <table class="w-full text-xs border-collapse">
            <tbody>${portfolioBench.map(renderPortfolioRowDesktop).join("")}</tbody>
          </table>
        </div>
        <div class="md:hidden space-y-2 mt-2">
          ${portfolioBench.map(renderPortfolioCardMobile).join("")}
        </div>
      </details>` : ""}
    </div>`;
}
