function goToNextAction_(tab, sub = "", anchor = "") {
  if (tab === "cards" && sub) activeCardView = sub;
  if (tab && tab !== activeTab) {
    activeTab = tab;
    renderApp();
  }
  if (anchor) {
    requestAnimationFrame(() => {
      const el = document.getElementById(anchor);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
}

const LS_ACTION_ACKS = "fc_action_acks_v1";
const ACTION_REGISTRY_ = {};

function todayIso_() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function nextYm_(ym) {
  const m = String(ym || "").trim().match(/^(\d{4})-(\d{2})$/);
  if (!m) return "";
  const y = Number(m[1]), mo = Number(m[2]);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
}

function daysSinceIso_(isoStr) {
  const d = parseFlexDate_(isoStr);
  if (!d) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((today.getTime() - d.getTime()) / 86400000);
}

function getLocalAcks_() {
  try {
    const raw = localStorage.getItem(LS_ACTION_ACKS);
    const parsed = raw ? JSON.parse(raw) : {};
    return (parsed && typeof parsed === "object") ? parsed : {};
  } catch (e) {
    return {};
  }
}

function saveLocalAcks_(map) {
  try {
    localStorage.setItem(LS_ACTION_ACKS, JSON.stringify(map || {}));
  } catch (e) {}
}

function parseSyncedAcks_(wb) {
  const out = {};
  ((wb && wb.cardRules) || []).filter(r => r.shortName === "__ACK__").forEach(r => {
    const id = String(r.fullName || "").trim();
    if (!id) return;
    out[id] = {
      id,
      type: String(r.bank || "general").trim(),
      card: String(r.last4 || "").trim(),
      status: String(r.rewardType || "pending_verification").trim(),
      billedMonth: String(r.bonusRate || "").trim(),
      billedAmount: Number(r.minSpend || 0),
      verifyAfter: String(r.deadline || "").trim(),
      ackedDate: String(r.verdict || "").trim(),
      note: String(r.rule || "").trim(),
      synced: true
    };
  });
  return out;
}

function getMergedAckMap_(wb, scopeKey = selectedScope) {
  const synced = parseSyncedAcks_(wb);
  const localAll = getLocalAcks_();
  const localScope = (localAll[scopeKey] && typeof localAll[scopeKey] === "object") ? localAll[scopeKey] : {};
  const merged = { ...localScope, ...synced };
  const activeMap = {};
  Object.entries(merged).forEach(([id, a]) => {
    if (!a || !a.status) return;
    // Verified and verification_failed never expire; unverified pending/done acks auto-resurface after 45d
    if (a.status === "pending_verification" || a.status === "done") {
      const age = daysSinceIso_(a.ackedDate);
      if (age !== null && age > 45) return;
    }
    activeMap[id] = a;
  });
  return activeMap;
}

function upsertInMemoryAck_(ackObj) {
  const wb = PAYLOAD && PAYLOAD.workbooks && PAYLOAD.workbooks[selectedScope];
  if (!wb) return;
  if (!Array.isArray(wb.cardRules)) wb.cardRules = [];
  const idx = wb.cardRules.findIndex(r => r.shortName === "__ACK__" && String(r.fullName || "").trim() === ackObj.id);
  const row = {
    shortName: "__ACK__",
    fullName: ackObj.id,
    bank: ackObj.type || "general",
    last4: ackObj.card || "",
    rewardType: ackObj.status || "pending_verification",
    bonusRate: ackObj.billedMonth || "",
    minSpend: Number(ackObj.billedAmount || 0),
    cap: 0,
    annualFee: 0,
    deadline: ackObj.verifyAfter || "",
    verdict: ackObj.ackedDate || todayIso_(),
    rule: ackObj.note || ""
  };
  if (idx >= 0) wb.cardRules[idx] = row;
  else wb.cardRules.push(row);
  try { localStorage.setItem(LS_CACHE, JSON.stringify(PAYLOAD)); } catch (e) {}
}

function removeInMemoryAck_(id) {
  const wb = PAYLOAD && PAYLOAD.workbooks && PAYLOAD.workbooks[selectedScope];
  if (!wb || !Array.isArray(wb.cardRules)) return;
  wb.cardRules = wb.cardRules.filter(r => !(r.shortName === "__ACK__" && String(r.fullName || "").trim() === id));
  try { localStorage.setItem(LS_CACHE, JSON.stringify(PAYLOAD)); } catch (e) {}
}

async function postAckToBridge_(payload) {
  const { bridge, token } = getCreds();
  if (!bridge || !token) return { ok: false, offline: true };
  try {
    const resp = await fetch(bridge, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ token, ...payload }),
      redirect: "follow"
    });
    const text = await resp.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) {}
    if (!resp.ok || !json || !json.ok) {
      return { ok: false, error: (json && json.error) || `HTTP ${resp.status}` };
    }
    return { ok: true, data: json };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

async function ackAction_(id) {
  const item = ACTION_REGISTRY_[id];
  if (!item) return;
  const meta = item.ackMeta || {};
  const isFeeWaiver = meta.type === "fee_waiver";
  const ackObj = {
    id,
    type: meta.type || "general",
    card: meta.card || "",
    status: isFeeWaiver ? "pending_verification" : (meta.defaultStatus || "done"),
    billedMonth: meta.billedMonth || "",
    billedAmount: Number(meta.billedAmount || 0),
    verifyAfter: meta.verifyAfter || "",
    ackedDate: todayIso_(),
    note: meta.note || (isFeeWaiver && meta.verifyAfter ? `Marked done — verify credit on ${meta.verifyAfter} stmt` : "Marked done on dashboard"),
    synced: false
  };

  // Optimistic local + in-memory update
  const localAll = getLocalAcks_();
  if (!localAll[selectedScope]) localAll[selectedScope] = {};
  localAll[selectedScope][id] = ackObj;
  saveLocalAcks_(localAll);
  upsertInMemoryAck_(ackObj);
  renderApp();

  const msg = isFeeWaiver && ackObj.verifyAfter
    ? `Marked done — will verify on ${ackObj.verifyAfter} statement`
    : `Marked done: ${item.label}`;
  showToast(msg, "good", 6500, { label: "Undo", onClick: () => unackAction_(id) });

  const res = await postAckToBridge_({
    op: "ack",
    scope: selectedScope,
    id: ackObj.id,
    type: ackObj.type,
    card: ackObj.card,
    status: ackObj.status,
    billedMonth: ackObj.billedMonth,
    billedAmount: ackObj.billedAmount,
    verifyAfter: ackObj.verifyAfter,
    ackedDate: ackObj.ackedDate,
    note: ackObj.note
  });
  if (res.ok) {
    // Synced to Sheet; remove redundant local copy
    const curLocal = getLocalAcks_();
    if (curLocal[selectedScope]) {
      delete curLocal[selectedScope][id];
      saveLocalAcks_(curLocal);
    }
  } else if (!res.offline) {
    showToast("Saved on this device — re-deploy Bridge.gs once to sync across devices", "warn", 5500);
  }
}

async function unackAction_(id) {
  const localAll = getLocalAcks_();
  if (localAll[selectedScope]) {
    delete localAll[selectedScope][id];
    saveLocalAcks_(localAll);
  }
  removeInMemoryAck_(id);
  renderApp();
  showToast("Restored to Next Actions", "info", 3500);

  const res = await postAckToBridge_({
    op: "unack",
    scope: selectedScope,
    id
  });
  if (!res.ok && !res.offline) {
    showToast("Restored locally — re-deploy Bridge.gs once to sync undo across devices", "warn", 5000);
  }
}

function collectNextActionsWithState_(wb) {
  if (!wb) return { active: [], pending: [], verified: [] };
  const rawActions = [];
  const seenKeys = new Set();
  const pushAction = item => {
    const k = item.id || `${item.tab}|${item.label}`;
    if (seenKeys.has(k)) return;
    seenKeys.add(k);
    rawActions.push({ ...item, id: k });
  };

  // 1. Card billed annual fees, upcoming fee renewals, and verified expiring points
  const billedFeesByCard = {};
  const billedFeeMonthByCard = {};
  (wb.transactions || []).filter(t => t.costType !== "Excluded" && t.channel === "Credit Card" && isAnnualFeePosting_(t)).forEach(t => {
    const src = t.source;
    const m = String(t.month || "").trim();
    if (!billedFeeMonthByCard[src] || m > billedFeeMonthByCard[src]) {
      billedFeeMonthByCard[src] = m;
    }
  });
  (wb.transactions || []).filter(t => t.costType !== "Excluded" && t.channel === "Credit Card" && isAnnualFeePosting_(t)).forEach(t => {
    const src = t.source;
    const latestM = billedFeeMonthByCard[src] || "";
    if (!latestM || String(t.month || "").trim() === latestM) {
      billedFeesByCard[src] = (billedFeesByCard[src] || 0) + Number(t.amount || 0);
    }
  });
  (wb.cardRules || []).filter(r => !String(r.shortName || "").startsWith("__")).forEach(r => {
    const vUp = String(r.verdict || "").toUpperCase();
    const isCutAtRenewal = vUp.includes("CUT AT RENEWAL") || vUp.includes("SAME-BANK");
    const isWaiveAndCut = !isCutAtRenewal && (vUp.includes("CUT") || vUp.includes("WAIVE") || vUp.includes("CANCEL"));
    const billedAmt = Number(billedFeesByCard[r.shortName] || 0);
    const billedMonth = billedFeeMonthByCard[r.shortName] || String(r.deadline || "").slice(0, 7) || todayIso_().slice(0, 7);
    const days = daysUntil_(parseFlexDate_(r.deadline));
    if (billedAmt > 0 || isWaiveAndCut) {
      const feeAmt = billedAmt > 0 ? billedAmt : Number(r.annualFee || 0);
      const verifyAfter = nextYm_(billedMonth);
      const actionLabel = isWaiveAndCut
        ? `Waive & cancel: ${r.shortName}${feeAmt > 0 ? ` (${fmt0(feeAmt)})` : ""}`
        : `Waive ${feeAmt > 0 ? `${fmt0(feeAmt)} ` : ""}fee: ${r.shortName}`;
      const actionHint = isWaiveAndCut
        ? `Request fee waiver and cancel ${r.shortName} via bank app/hotline, then tap ✓.`
        : `Request ${r.shortName} annual fee waiver via bank app/hotline, then tap ✓ (verified on next statement).`;
      pushAction({
        id: `card_fee|${r.shortName}|${billedMonth}`,
        tone: "bad",
        priority: 0,
        badge: billedAmt > 0 ? "Fee billed" : "Waive & Cut",
        label: actionLabel,
        hint: actionHint,
        tab: "cards",
        sub: "lab",
        tabHint: "Cards",
        ackMeta: {
          type: "fee_waiver",
          card: r.shortName,
          billedMonth,
          billedAmount: Number(feeAmt.toFixed(2)),
          verifyAfter,
          note: verifyAfter ? `Waived / handled — verify credit on ${verifyAfter} stmt` : "Waived / handled on dashboard"
        }
      });
    } else if (isCutAtRenewal && days !== null && days >= -14 && days <= 30) {
      const dTxt = days === 0 ? "today" : (days < 0 ? `${Math.abs(days)}d ago` : `${days}d`);
      const dlKey = String(r.deadline || "soon").trim();
      pushAction({
        id: `card_renewal|${r.shortName}|${dlKey}`,
        tone: "warn",
        priority: 2,
        badge: days <= 0 ? "Due" : `${days}d`,
        label: `Cancel before renewal: ${r.shortName} (${dTxt})`,
        hint: `Marked Cut at Renewal (${dlKey}). Cancel before the annual fee posts, then tap ✓.`,
        tab: "cards",
        sub: "lab",
        tabHint: "Cards",
        ackMeta: {
          type: "card_renewal",
          card: r.shortName,
          billedMonth: dlKey.slice(0, 7),
          billedAmount: Number(r.annualFee || 0),
          defaultStatus: "done",
          note: `Cut-at-renewal handled (${dlKey})`
        }
      });
    }
  });
  parseRewardRows_(wb).forEach(r => {
    if (r.expStatus === "verified_exp" && r.expDays !== null && r.expDays <= 60 && r.balance > 0) {
      const urgent = r.expDays <= 30;
      pushAction({
        id: `reward_exp|${r.program}|${r.expiry}`,
        tone: urgent ? "bad" : "warn",
        priority: urgent ? 1 : 2,
        badge: `${r.expDays}d`,
        label: `Redeem/transfer ${r.program} pts`,
        hint: `${r.program} points expire on ${r.expiry}. Redeem or transfer before expiry, then tap ✓.`,
        tab: r.bank === "Singapore Airlines" ? "travel" : "cards",
        sub: "lab",
        tabHint: r.bank === "Singapore Airlines" ? "Travel" : "Cards",
        ackMeta: {
          type: "reward_exp",
          card: r.program,
          defaultStatus: "done",
          note: `Handled ${r.program} expiry (${r.expiry})`
        }
      });
    }
  });

  // 2. Insurance review actions & dated triggers (__INSMETA__ only; passive MediSave/GIRO auto-renewals stay in the policy table)
  const insOwners = insIndividualOwners(wb);
  const primaryOwner = insOwners[0] || "";
  (wb.cardRules || []).filter(r => r.shortName === "__INSMETA__").forEach(r => {
    if (r.fullName === "review") {
      const owner = String(r.last4 || "").trim();
      if (selectedScope === "personal" && primaryOwner && owner && owner !== primaryOwner) return;
      String(r.rule || "").split("•").map(s => s.trim()).filter(Boolean).forEach(seg => {
        if (/^see missing docs/i.test(seg) || /^kiv\b/i.test(seg)) return;
        const isUrgent = /within\s+1\s*mo|urgent|immediately|post-\d{1,2}\s+\w+/i.test(seg);
        const isDatedSoon = /post-rom|mar\s*2027|feb\s*2027|nomination|will/i.test(seg);
        if (!isUrgent && !isDatedSoon) return;
        const clean = seg.replace(/\s+/g, " ").trim();
        const shortSeg = clean.length > 52 ? `${clean.slice(0, 49).replace(/\s+\S*$/, "")}…` : clean;
        const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 40);
        pushAction({
          id: `ins_meta|${owner || "all"}|${slug}`,
          tone: isUrgent ? "bad" : "warn",
          priority: isUrgent ? 0 : 2,
          badge: isUrgent ? "Urgent" : "Plan",
          label: shortSeg,
          hint: `${clean} — review in Cover tab, then tap ✓ when done.`,
          owner,
          tab: "ins",
          tabHint: "Cover",
          ackMeta: {
            type: "ins_action",
            card: owner || "Insurance",
            defaultStatus: "done",
            note: `Completed: ${shortSeg}`
          }
        });
      });
    } else if (r.fullName === "synergy") {
      const days = daysUntil_(parseFlexDate_(r.deadline));
      if (days !== null && days >= -7 && days <= 60) {
        const urgent = days <= 30;
        const title = String(r.bank || "Insurance trigger");
        const dlKey = String(r.deadline || "").trim();
        pushAction({
          id: `ins_synergy|${title}|${dlKey}`,
          tone: urgent ? "bad" : "warn",
          priority: urgent ? 1 : 2,
          badge: `${days}d`,
          label: title,
          hint: `${title} (${dlKey}) — review policy change trigger in Cover tab, then tap ✓ when done.`,
          days,
          tab: "ins",
          tabHint: "Cover",
          ackMeta: {
            type: "ins_action",
            card: title,
            defaultStatus: "done",
            note: `Completed (${dlKey})`
          }
        });
      }
    }
  });

  // 3. Wealth signals (HYSA idle cash cap & single-stock concentration)
  const accounts = wb.accounts || [];
  const wProfRow = (wb.cardRules || []).find(r => r.shortName === "__WPROF__") || null;
  const singleStockCapPct = wProfRow && Number(wProfRow.bonusRate) > 0 ? Number(wProfRow.bonusRate) : 25;
  accounts.filter(a => a.bucket === "Liquid Cash" && Number(a.valueSgd || 0) > 0).forEach(a => {
    const capMatch = String(a.notes || "").match(/cap\s*s?\$?\s*(\d+(?:\.\d+)?)\s*k/i);
    if (capMatch) {
      const capSgd = parseFloat(capMatch[1]) * 1000;
      if (a.valueSgd > capSgd + 500) {
        const shortAcc = String(a.name || "").split("(")[0].trim();
        pushAction({
          id: `wealth_idle|${shortAcc}`,
          tone: "warn",
          priority: 2,
          badge: `+${fmt0(a.valueSgd - capSgd)} idle`,
          label: `Move ${shortAcc} > ${fmt0(capSgd)} cap`,
          hint: `Sweep ${fmt0(a.valueSgd - capSgd)} above the ${fmt0(capSgd)} bonus cap to higher-yield cash/SSB, then tap ✓.`,
          tab: "nw",
          anchor: "nwSignals",
          tabHint: "Wealth",
          ackMeta: {
            type: "wealth_signal",
            card: shortAcc,
            defaultStatus: "done",
            note: "Snoozed for 45d (transfer initiated)"
          }
        });
      }
    }
  });
  const liveEq = accounts.filter(a => a.bucket === "Liquid Equities").reduce((s, a) => s + Number(a.valueSgd || 0), 0);
  const isDivEtf = a => /etf|core|index|world|vwra|fwra|webn|sp500|s&p|msci|fund/i.test(`${a.name || ""} ${a.notes || ""}`);
  const topSingle = accounts.filter(a => a.bucket === "Liquid Equities" && a.valueSgd > 0 && !isDivEtf(a)).sort((a, b) => b.valueSgd - a.valueSgd)[0];
  if (topSingle && liveEq > 0) {
    const share = (topSingle.valueSgd / liveEq) * 100;
    if (share >= singleStockCapPct) {
      const shortStock = String(topSingle.name || "").split("(")[0].trim();
      pushAction({
        id: `wealth_conc|${shortStock}`,
        tone: "warn",
        priority: 2,
        badge: `${share.toFixed(0)}% eq`,
        label: `Review/trim ${shortStock} (>${singleStockCapPct}% cap)`,
        hint: `${shortStock} is ${share.toFixed(0)}% of equities (cap ${singleStockCapPct}%). Trim or tap ✓ to snooze 45d if quarterly plan is on track.`,
        tab: "nw",
        anchor: "nwSignals",
        tabHint: "Wealth",
        ackMeta: {
          type: "wealth_signal",
          card: shortStock,
          defaultStatus: "done",
          note: "Snoozed for 45d (quarterly trim on track)"
        }
      });
    }
  }

  // 4. Missing docs count (__STMT__ + __INSDOC__)
  const missingStmts = (wb.cardRules || []).filter(r => r.shortName === "__STMT__").reduce((s, r) => s + Number(r.annualFee || 0), 0);
  const pendingInsDocs = filterInsDocsForScope_(wb, selectedScope).filter(d => d.badge > 0);
  const missingInsDocs = pendingInsDocs.reduce((s, d) => s + d.badge, 0);
  const totalMissing = missingStmts + missingInsDocs;
  if (totalMissing > 0) {
    const hasUrgentDoc = pendingInsDocs.some(d => /within\s+1\s*mo|post-\d{1,2}\s+\w+|urgent/i.test(`${d.priority} ${d.steps}`));
    const breakdown = missingStmts > 0 && missingInsDocs > 0 ? ` (${missingInsDocs} ins, ${missingStmts} stmt)` : "";
    pushAction({
      id: `missing_docs|${totalMissing}`,
      tone: hasUrgentDoc ? "bad" : "warn",
      priority: hasUrgentDoc ? 1 : 2,
      badge: `${totalMissing} pending`,
      label: `Upload missing docs${breakdown}`,
      hint: `Open Docs tab to view download steps and upload ${totalMissing} pending document${totalMissing > 1 ? "s" : ""}.`,
      tab: "docs",
      tabHint: "Docs",
      ackMeta: {
        type: "missing_docs",
        card: "Docs",
        defaultStatus: "done",
        note: `Snoozed (${totalMissing} pending; auto-resurfaces if new docs become missing)`
      }
    });
  }

  // Register metadata for 1-click ackAction_(id) and partition by ack status
  const ackMap = getMergedAckMap_(wb);
  const active = [];
  const pending = [];
  const verified = [];

  rawActions.forEach(item => {
    ACTION_REGISTRY_[item.id] = item;
    const ack = ackMap[item.id];
    if (!ack) {
      active.push(item);
      return;
    }
    if (ack.status === "verified") {
      verified.push({ ...item, ack });
    } else if (ack.status === "verification_failed") {
      active.push({
        ...item,
        tone: "bad",
        priority: 0,
        badge: "Waiver missing",
        label: `${item.label} — ${ack.note || "verify with bank"}`,
        ack
      });
    } else {
      pending.push({ ...item, ack });
    }
  });

  active.sort((a, b) => a.priority - b.priority || (a.tone === "bad" ? -1 : 1) - (b.tone === "bad" ? -1 : 1));
  return { active, pending, verified };
}

function collectNextActions_(wb) {
  return collectNextActionsWithState_(wb).active;
}

let openTripFormId_ = null;
let liveTripSubmitting_ = false;

function toggleLiveTripForm_(tripId) {
  const key = String(tripId || "").trim() || "__default__";
  openTripFormId_ = (openTripFormId_ === key) ? null : key;
  renderApp();
  if (openTripFormId_) {
    setTimeout(() => {
      const el = document.getElementById("ltInpAmt");
      if (el) el.focus();
    }, 30);
  }
}

async function submitLiveTripCharge_(tripId, tripName) {
  if (liveTripSubmitting_) return;
  const srcEl = document.getElementById("ltInpSource");
  const ccyEl = document.getElementById("ltInpCcy");
  const amtEl = document.getElementById("ltInpAmt");
  const merEl = document.getElementById("ltInpMerch");
  const dtEl  = document.getElementById("ltInpDate");

  const nativeAmount = parseFloat(amtEl ? amtEl.value : "");
  if (!Number.isFinite(nativeAmount) || nativeAmount <= 0) {
    showToast("Enter a valid amount greater than 0.", "warn");
    if (amtEl) amtEl.focus();
    return;
  }
  const source = (srcEl && srcEl.value) ? srcEl.value.trim() : "UOB";
  const currency = (ccyEl && ccyEl.value) ? ccyEl.value.trim().toUpperCase() : "SGD";
  const merchant = (merEl && merEl.value && merEl.value.trim()) ? merEl.value.trim() : `${source} Card Tap`;
  const date = (dtEl && dtEl.value) ? dtEl.value.trim() : todayIso_();

  liveTripSubmitting_ = true;
  const btn = document.getElementById("ltBtnSave");
  if (btn) { btn.disabled = true; btn.textContent = "Saving…"; }

  const res = await postAckToBridge_({
    op: "add_live_trip",
    scope: selectedScope,
    tripId,
    tripName,
    date,
    source,
    merchant,
    currency,
    nativeAmount,
    note: "Manual quick-add"
  });

  liveTripSubmitting_ = false;
  if (!res.ok || !res.data || !res.data.row) {
    if (btn) { btn.disabled = false; btn.textContent = "Save Charge"; }
    const errMsg = res.offline
      ? "Connect Google Sheet Bridge in Settings first."
      : (/Unsupported op/i.test(res.error || "")
        ? "Paste latest Bridge.gs & Deploy → New version once to enable + Add Charge."
        : `Could not save charge (${res.error || "network error"}).`);
    showToast(errMsg, "warn");
    return;
  }

  const wb = PAYLOAD && PAYLOAD.workbooks && PAYLOAD.workbooks[selectedScope];
  if (wb) {
    if (!Array.isArray(wb.liveTripLedger)) wb.liveTripLedger = [];
    wb.liveTripLedger.push(res.data.row);
    try { localStorage.setItem(LS_CACHE, JSON.stringify(PAYLOAD)); } catch (e) {}
  }
  openTripFormId_ = null;
  renderApp();
  showToast(`Added ${source} charge (${fmt(res.data.row.amountSgd)}) to ${tripName}.`, "good");
}

async function deleteLiveTripCharge_(msgId) {
  if (!msgId || !String(msgId).startsWith("manual_")) return;
  const wb = PAYLOAD && PAYLOAD.workbooks && PAYLOAD.workbooks[selectedScope];
  const prevRows = (wb && Array.isArray(wb.liveTripLedger)) ? [...wb.liveTripLedger] : [];
  if (wb && Array.isArray(wb.liveTripLedger)) {
    wb.liveTripLedger = wb.liveTripLedger.filter(r => r.msgId !== msgId);
    try { localStorage.setItem(LS_CACHE, JSON.stringify(PAYLOAD)); } catch (e) {}
    renderApp();
  }
  const res = await postAckToBridge_({
    op: "del_live_trip",
    scope: selectedScope,
    msgId
  });
  if (!res.ok) {
    if (wb) {
      wb.liveTripLedger = prevRows;
      try { localStorage.setItem(LS_CACHE, JSON.stringify(PAYLOAD)); } catch (e) {}
      renderApp();
    }
    showToast(`Could not remove charge (${res.error || "offline"}).`, "warn");
    return;
  }
  showToast("Removed manual charge.", "info");
}

/* Unified Active & Booked Trip Cards (sorted closest-to-today on top; powered by Trips tab + Live Trip Ledger) */
function renderActiveTripCards_(wb) {
  const rows = Array.isArray(wb.liveTripLedger) ? wb.liveTripLedger : [];
  const tripCfgs = (Array.isArray(wb.trips) && wb.trips.length)
    ? wb.trips
        .filter(t => ["booked", "completed"].includes(String(t.stage || "").toLowerCase()))
        .map(t => ({
          id: String(t.id || "").trim(),
          name: String(t.name || t.id || "Trip").trim(),
          stage: String(t.stage || "Booked").trim(),
          startDate: String(t.startDate || "").trim(),
          endDate: String(t.endDate || "").trim(),
          currency: String(t.currency || "").trim().toUpperCase(),
          budgetSgd: Number(t.budgetSgd || 0),
          bookings: String(t.bookings || "").trim(),
          note: String(t.note || "").trim(),
          expenseSheetUrl: String(t.expenseSheetUrl || "").trim(),
          expenseSheet: (t.expenseSheet && !t.expenseSheet.error) ? t.expenseSheet : null
        }))
    : (wb.cardRules || [])
        .filter(r => r.shortName === "__TRIPCFG__")
        .map(r => ({
          id: String(r.fullName || "").trim(),
          name: String(r.bank || r.fullName || "Trip").trim(),
          stage: String(r.verdict || "booked").trim(),
          startDate: String(r.last4 || "").trim(),
          endDate: String(r.rewardType || "").trim(),
          currency: String(r.bonusRate || "").trim().toUpperCase(),
          budgetSgd: Number(r.minSpend || 0),
          bookings: "",
          note: String(r.rule || "").trim(),
          expenseSheetUrl: "",
          expenseSheet: null
        }));

  const todayIso = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  const todayMs = Date.parse(todayIso + "T00:00:00Z");
  const msDay = 86400000;
  const shiftIso_ = (iso, days) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return "";
    const d = new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };

  // Include every Booked trip, plus any trip that still has provisional/unmatched ledger rows
  const byId = new Map();
  tripCfgs.forEach(t => {
    if (String(t.stage || "").toLowerCase() === "booked") {
      byId.set(t.id || t.name, t);
    }
  });
  rows
    .filter(r => r.status === "provisional" || r.status === "unmatched")
    .forEach(r => {
      const key = String(r.tripId || r.tripName || "live_trip").trim();
      if (!byId.has(key)) {
        const matched = tripCfgs.find(t => t.id === r.tripId);
        byId.set(key, matched || {
          id: r.tripId || "live_trip",
          name: r.tripName || "Active Trip",
          stage: "Booked",
          startDate: r.date || "",
          endDate: r.date || "",
          currency: r.currency || "",
          budgetSgd: 0,
          bookings: "",
          note: ""
        });
      }
    });

  const activeTrips = Array.from(byId.values());
  if (!activeTrips.length) return "";

  const isLiveNow_ = t => Boolean(
    t.startDate && t.endDate &&
    todayIso >= shiftIso_(t.startDate, -1) &&
    todayIso <= shiftIso_(t.endDate, 2)
  );
  const distDays_ = t => {
    const sMs = /^\d{4}-\d{2}-\d{2}$/.test(t.startDate || "") ? Date.parse(t.startDate + "T00:00:00Z") : NaN;
    const eMs = /^\d{4}-\d{2}-\d{2}$/.test(t.endDate || "") ? Date.parse(t.endDate + "T00:00:00Z") : NaN;
    if (Number.isFinite(sMs) && Number.isFinite(eMs)) {
      if (todayMs >= sMs && todayMs <= eMs) return 0;
      return Math.min(Math.abs(todayMs - sMs), Math.abs(todayMs - eMs)) / msDay;
    }
    if (Number.isFinite(sMs)) return Math.abs(todayMs - sMs) / msDay;
    return 99999;
  };

  activeTrips.sort((a, b) => {
    const liveDiff = Number(isLiveNow_(b)) - Number(isLiveNow_(a));
    if (liveDiff !== 0) return liveDiff;
    const distDiff = distDays_(a) - distDays_(b);
    if (distDiff !== 0) return distDiff;
    return String(a.startDate || "").localeCompare(String(b.startDate || ""));
  });

  return activeTrips.map(t => renderSingleTripCard_(wb, t, rows, todayIso, shiftIso_)).join("");
}

function renderSingleTripCard_(wb, chosen, rows, todayIso, shiftIso_) {
  const msDay = 86400000;
  const todayMs = Date.parse(todayIso + "T00:00:00Z");
  const isActiveNow = Boolean(
    chosen.startDate && chosen.endDate &&
    todayIso >= shiftIso_(chosen.startDate, -1) &&
    todayIso <= shiftIso_(chosen.endDate, 2)
  );
  const isUpcoming = Boolean(chosen.startDate && todayIso < shiftIso_(chosen.startDate, -1));
  const formOpen = openTripFormId_ === (chosen.id || "__default__");

  const tripRows = rows
    .filter(r => (chosen.id ? r.tripId === chosen.id : r.tripName === chosen.name))
    .sort((a, b) => String(b.timestamp || b.date || "").localeCompare(String(a.timestamp || a.date || "")));

  // Include statement-backed transactions already tagged with this trip (e.g. pre-booked flights/hotels)
  const tripPrefix = chosen.name.toLowerCase();
  const stmtTripRows = (wb.transactions || []).filter(t => {
    if (t.costType === "Excluded") return false;
    const sh = String(t.subHabit || "").trim().toLowerCase();
    return tripPrefix && (sh === tripPrefix || sh.startsWith(tripPrefix + " ") || sh.startsWith(tripPrefix + "•"));
  });
  const stmtTripTotal = stmtTripRows.reduce((s, t) => s + Number(t.amount || 0), 0);

  // Separate pre-booked OTA/airline booking emails from daily on-trip spend so hotels don't skew daily pace
  const isBookingSrc_ = src => /^Booking\b/i.test(String(src || "").trim());
  const bookingLiveRows = tripRows.filter(r => isBookingSrc_(r.source));
  const onTripLiveRows = tripRows.filter(r => !isBookingSrc_(r.source));

  const provCount = tripRows.filter(r => r.status === "provisional").length;
  const recCount = tripRows.filter(r => r.status === "reconciled").length;
  const unmCount = tripRows.filter(r => r.status === "unmatched").length;

  const onTripTotal = onTripLiveRows.reduce((s, r) => s + Number(r.amountSgd || 0), 0);
  const unrecOnTripTotal = onTripLiveRows
    .filter(r => r.status !== "reconciled")
    .reduce((s, r) => s + Number(r.amountSgd || 0), 0);
  const unrecBookingTotal = bookingLiveRows
    .filter(r => r.status !== "reconciled")
    .reduce((s, r) => s + Number(r.amountSgd || 0), 0);

  const exp = chosen.expenseSheet;
  const hasExpSot = Boolean(exp && Array.isArray(exp.items));
  const expItems = hasExpSot ? exp.items : [];
  const preBookedTotal = stmtTripTotal + unrecBookingTotal;
  const fallbackTotal = stmtTripTotal > 0
    ? (stmtTripTotal + unrecBookingTotal + unrecOnTripTotal)
    : (unrecBookingTotal + onTripTotal);
  const allInTotal = hasExpSot ? Number(exp.totalSgd || 0) : fallbackTotal;

  let elapsedDays = 1;
  let totalDays = 1;
  let daysUntilStart = 0;
  if (/^\d{4}-\d{2}-\d{2}$/.test(chosen.startDate) && /^\d{4}-\d{2}-\d{2}$/.test(chosen.endDate)) {
    const startMs = Date.parse(chosen.startDate + "T00:00:00Z");
    const endMs = Date.parse(chosen.endDate + "T00:00:00Z");
    const capMs = Math.min(todayMs, endMs);
    totalDays = Math.max(1, Math.round((endMs - startMs) / msDay) + 1);
    elapsedDays = Math.max(1, Math.min(totalDays, Math.round((capMs - startMs) / msDay) + 1));
    daysUntilStart = Math.max(0, Math.round((startMs - todayMs) / msDay));
  }
  const dailyPace = onTripTotal / elapsedDays;

  const bySource = {};
  if (hasExpSot && exp.byCategory) {
    Object.entries(exp.byCategory).forEach(([cat, amt]) => {
      if (Number(amt || 0) > 0) bySource[cat] = { source: cat, total: Number(amt), count: expItems.filter(it => it.category === cat && String(it.status || "").toLowerCase() !== "planned").length };
    });
  } else {
    if (stmtTripTotal > 0) {
      bySource["Pre-Booked / Stmt"] = { source: "Pre-Booked / Stmt", total: stmtTripTotal, count: stmtTripRows.length };
    }
    tripRows.forEach(r => {
      const src = r.source || "Other";
      if (!bySource[src]) bySource[src] = { source: src, total: 0, count: 0 };
      bySource[src].total += Number(r.amountSgd || 0);
      bySource[src].count += 1;
    });
  }
  const sourcePills = Object.values(bySource).sort((a, b) => b.total - a.total);

  const hasBudget = chosen.budgetSgd > 0;
  const budgetPct = hasBudget ? Math.min(100, (allInTotal / chosen.budgetSgd) * 100) : 0;
  const budgetRem = hasBudget ? chosen.budgetSgd - allInTotal : 0;
  const budgetTone = !hasBudget ? "info" : (budgetRem < 0 ? "bad" : (budgetPct >= 80 ? "warn" : "good"));

  // Infer sensible defaults for + Add Charge (trip currency + date clamped to trip window or today for upcoming)
  const inferredForeignCcy = chosen.currency
    || (onTripLiveRows.find(r => r.currency && r.currency !== "SGD") || {}).currency
    || (tripRows.find(r => r.currency && r.currency !== "SGD") || {}).currency
    || "SGD";
  const ccyOptions = Array.from(new Set([inferredForeignCcy, "IDR", "SGD", "MYR", "JPY", "THB", "NZD", "AUD", "USD", "EUR", "GBP", "CNY", "KRW", "TWD", "VND", "ZAR"].filter(Boolean)));
  let defaultChargeDate = todayIso;
  if (!isUpcoming) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(chosen.startDate) && defaultChargeDate < chosen.startDate) defaultChargeDate = chosen.startDate;
    if (/^\d{4}-\d{2}-\d{2}$/.test(chosen.endDate) && defaultChargeDate > chosen.endDate) defaultChargeDate = chosen.endDate;
  }

  const statusPill_ = st => {
    const sl = String(st || "").toLowerCase();
    if (sl === "reconciled" || sl === "booked") return statusBadge(sl === "booked" ? "Booked" : "Reconciled", "good");
    if (sl === "unmatched" || sl === "planned") return statusBadge(sl === "planned" ? "Planned" : "Unmatched", "warn");
    return statusBadge("Provisional", "info");
  };

  const borderCls = isActiveNow
    ? "border-sky-500/45"
    : (isUpcoming ? "border-emerald-500/35" : "border-amber-500/35");
  const dotCls = isActiveNow
    ? "bg-sky-400 animate-pulse"
    : (isUpcoming ? "bg-emerald-400" : "bg-amber-400");
  const headerBadge = isActiveNow
    ? statusBadge(`Live · Day ${elapsedDays}/${totalDays}`, "info")
    : (isUpcoming ? statusBadge("Booked", "good") : statusBadge("Returned · Awaiting Statement", "warn"));

  const settlementHtml = (hasExpSot && (exp.ksPaid > 0 || exp.mlPaid > 0 || exp.togetherPaid > 0)) ? (() => {
    const net = Number(exp.mlOwesKs || 0);
    const netBadge = Math.abs(net) < 0.5
      ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 font-semibold">Settled ✓</span>`
      : (net > 0
        ? `<span class="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/35 font-semibold tabular-nums">ML owes KS ${fmt(net)}</span>`
        : `<span class="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-500/35 font-semibold tabular-nums">KS owes ML ${fmt(Math.abs(net))}</span>`);
    return `
      <div class="rounded-lg fc-surface-2 border border-slate-800 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-300 tabular-nums">
          <span class="font-semibold text-slate-200">2/3–1/3 Split</span>
          <span>KS paid <strong class="text-slate-100">${fmt(exp.ksPaid)}</strong></span>
          <span>ML paid <strong class="text-slate-100">${fmt(exp.mlPaid)}</strong></span>
          ${exp.togetherPaid > 0 ? `<span>Together <strong class="text-slate-100">${fmt(exp.togetherPaid)}</strong></span>` : ""}
        </div>
        ${netBadge}
      </div>`;
  })() : "";

  return `
    <div class="bg-slate-900 border ${borderCls} rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="inline-block w-2.5 h-2.5 shrink-0 rounded-full ${dotCls}"></span>
          <h2 class="text-sm font-semibold text-slate-100 break-words">${escHtml_(chosen.name)}</h2>
        </div>
        <div class="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 max-w-full min-w-0">
          ${chosen.startDate && chosen.endDate ? `<span class="tabular-nums">${escHtml_(chosen.startDate)} → ${escHtml_(chosen.endDate)}</span>` : ""}
          ${headerBadge}
          ${unmCount > 0 ? statusBadge(`${unmCount} Unmatched`, "warn") : ""}
          ${chosen.expenseSheetUrl ? `<a href="${escHtml_(chosen.expenseSheetUrl)}" target="_blank" rel="noopener" class="min-h-[34px] inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-semibold transition">Expense Sheet ↗</a>` : ""}
          <button type="button" data-trip-id="${escHtml_(chosen.id || "__default__")}" onclick="toggleLiveTripForm_(this.dataset.tripId)" class="min-h-[34px] px-2.5 py-1 rounded-lg ${formOpen ? "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700" : "bg-emerald-700 hover:bg-emerald-600 text-white"} text-xs font-semibold transition">
            ${formOpen ? "Close" : "+ Add Charge"}
          </button>
        </div>
      </div>

      ${formOpen ? `
        <div class="fc-surface-2 border border-slate-700/90 rounded-xl p-3 space-y-2.5">
          <div class="text-xs font-semibold text-slate-200">Quick-Log Card Charge (${escHtml_(chosen.name)})</div>
          <div class="grid grid-cols-2 sm:grid-cols-12 gap-2">
            <select id="ltInpSource" aria-label="Card or payment source" class="col-span-1 sm:col-span-2 min-w-0 w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100">
              <option value="UOB" selected>UOB</option>
              <option value="OCBC">OCBC</option>
              <option value="Citi">Citi</option>
              <option value="HSBC">HSBC</option>
              <option value="Maybank">Maybank</option>
              <option value="Amex">Amex</option>
              <option value="Other">Other</option>
            </select>
            <select id="ltInpCcy" aria-label="Transaction currency" class="col-span-1 sm:col-span-2 min-w-0 w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100">
              ${ccyOptions.map(c => `<option value="${escHtml_(c)}" ${c === inferredForeignCcy ? "selected" : ""}>${escHtml_(c)}</option>`).join("")}
            </select>
            <input id="ltInpAmt" aria-label="Amount in selected currency" type="number" inputmode="decimal" step="any" min="0" placeholder="Amount (e.g. 450)" onkeydown="if(event.key==='Enter'){event.preventDefault();document.getElementById('ltBtnSave').click();}" class="col-span-2 sm:col-span-3 min-w-0 w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 tabular-nums" />
            <input id="ltInpMerch" aria-label="Merchant or note" type="text" maxlength="80" placeholder="Merchant (e.g. Motorhome / Hotel)" onkeydown="if(event.key==='Enter'){event.preventDefault();document.getElementById('ltBtnSave').click();}" class="col-span-2 sm:col-span-3 min-w-0 w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100" />
            <input id="ltInpDate" aria-label="Transaction date" type="date" value="${escHtml_(defaultChargeDate)}" class="col-span-2 sm:col-span-2 min-w-0 w-full min-h-[40px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100" />
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>Converts to S$ automatically &amp; reconciles when your statement arrives.</span>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" data-trip-id="${escHtml_(chosen.id || "__default__")}" onclick="toggleLiveTripForm_(this.dataset.tripId)" class="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium transition">Cancel</button>
              <button id="ltBtnSave" type="button" data-trip-id="${escHtml_(chosen.id)}" data-trip-name="${escHtml_(chosen.name)}" onclick="submitLiveTripCharge_(this.dataset.tripId, this.dataset.tripName)" class="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition">Save Charge</button>
            </div>
          </div>
        </div>` : ""}

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        ${kpi({
          label: hasExpSot ? "2-Pax Trip Spend (Sheet SOT)" : (isUpcoming ? "Pre-Booked / Tagged" : (preBookedTotal > 0 ? "All-In Trip Total" : "Live Spent So Far")),
          value: fmt(allInTotal),
          sub: hasExpSot
            ? `${exp.bookedCount} booked item${exp.bookedCount === 1 ? "" : "s"}${exp.plannedSgd > 0 ? ` • +${fmt0(exp.plannedSgd)} planned` : ""}`
            : (isUpcoming
              ? ((tripRows.length || stmtTripRows.length)
                ? `${stmtTripRows.length} stmt • ${tripRows.length} live logged`
                : "Awaiting statement or manual pre-bookings")
              : (preBookedTotal > 0
                ? `Pre-booked ${fmt0(preBookedTotal)} + On-trip ${fmt0(stmtTripTotal > 0 ? unrecOnTripTotal : onTripTotal)} (${provCount} live)`
                : (tripRows.length
                  ? `${tripRows.length} item${tripRows.length === 1 ? "" : "s"} (${provCount} live${recCount ? ` • ${recCount} matched` : ""})`
                  : "No live emails or manual charges yet"))),
          tone: "good"
        })}
        ${isUpcoming ? kpi({
          label: "Countdown & Refs",
          value: `In ${daysUntilStart} day${daysUntilStart === 1 ? "" : "s"}`,
          sub: chosen.bookings
            ? `<span class="text-emerald-300 font-medium break-words">${escHtml_(chosen.bookings)}</span>`
            : `${totalDays} day${totalDays === 1 ? "" : "s"}${chosen.currency ? ` · ${escHtml_(chosen.currency)}` : ""}`,
          tone: "info"
        }) : kpi({
          label: "On-Trip Daily Pace",
          value: `${fmt0(dailyPace)}<span class="text-xs font-normal text-slate-400">/day</span>`,
          sub: `${fmt0(onTripTotal)} on-trip across ${elapsedDays} of ${totalDays} day${totalDays === 1 ? "" : "s"}`,
          tone: "info"
        })}
        ${kpi({
          label: "Trip Budget",
          value: hasBudget ? fmt0(chosen.budgetSgd) : "No cap set",
          sub: hasBudget
            ? `<span class="${budgetRem >= 0 ? "text-emerald-300" : "text-rose-300"}">${budgetRem >= 0 ? `${fmt0(budgetRem)} left` : `${fmt0(Math.abs(budgetRem))} over`} (${Math.round((allInTotal / chosen.budgetSgd) * 100)}%)</span>`
            : "Set Budget (SGD) in the Trips tab to track pace",
          tone: budgetTone
        })}
      </div>

      ${settlementHtml}

      ${hasBudget ? progressBar({ pct: budgetPct, tone: budgetTone, height: "h-2" }) : ""}

      ${sourcePills.length ? `
        <div class="flex flex-wrap gap-2 text-xs">
          ${sourcePills.map(sp => `
            <span class="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 tabular-nums">
              <strong class="text-slate-100">${escHtml_(sp.source)}</strong>: ${fmt(sp.total)} <span class="text-slate-400">(${sp.count})</span>
            </span>`).join("")}
        </div>` : ""}

      ${(expItems.length || tripRows.length || stmtTripRows.length) ? `
        <details class="border-t border-slate-800/80 pt-2">
          <summary class="cursor-pointer text-xs font-semibold text-sky-300 hover:text-sky-200 select-none">
            View ${expItems.length ? `${expItems.length} sheet item${expItems.length === 1 ? "" : "s"}` : `${tripRows.length} live item${tripRows.length === 1 ? "" : "s"}`}${!expItems.length && stmtTripRows.length ? ` + ${stmtTripRows.length} statement pre-booked` : (expItems.length && tripRows.length ? ` • ${tripRows.length} live tap${tripRows.length === 1 ? "" : "s"}` : "")}
          </summary>
          <div class="mt-2 divide-y divide-slate-800/70 max-h-64 overflow-y-auto">
            ${expItems.map(it => `
              <div class="py-2 flex items-start justify-between gap-2 text-xs">
                <div class="min-w-0 space-y-0.5">
                  <div class="font-medium text-slate-100 break-words">${escHtml_(it.item)}</div>
                  <div class="flex flex-wrap items-center gap-1.5 text-slate-400">
                    ${it.date ? `<span>${escHtml_(it.date)}</span><span>•</span>` : ""}
                    <span>${escHtml_(it.payer)}</span>
                    ${it.category ? `<span>• ${escHtml_(it.category)}</span>` : ""}
                    ${it.card ? `<span>• ${escHtml_(it.card)}</span>` : ""}
                    ${it.ref ? `<span>• ${escHtml_(it.ref)}</span>` : ""}
                    ${it.currency && it.currency !== "SGD" ? `<span>• ${escHtml_(it.currency)} ${Number(it.nativeAmount || 0).toLocaleString("en-SG", { maximumFractionDigits: 2 })}</span>` : ""}
                  </div>
                </div>
                <div class="text-right tabular-nums space-y-1 shrink-0">
                  <div class="font-semibold text-slate-100">${fmt(it.sgd)}</div>
                  <div>${statusPill_(it.status)}</div>
                </div>
              </div>`).join("")}
            ${!expItems.length ? tripRows.map(r => `
              <div class="py-2 flex items-start justify-between gap-2 text-xs">
                <div class="min-w-0 space-y-0.5">
                  <div class="font-medium text-slate-100 break-words">${escHtml_(r.merchant || r.source)}</div>
                  <div class="flex flex-wrap items-center gap-1.5 text-slate-400">
                    <span>${escHtml_(r.date)}</span>
                    <span>•</span>
                    <span>${escHtml_(r.source)}</span>
                    ${r.currency && r.currency !== "SGD" ? `<span>• ${escHtml_(r.currency)} ${Number(r.nativeAmount || 0).toLocaleString("en-SG", { maximumFractionDigits: 2 })}</span>` : ""}
                  </div>
                </div>
                <div class="text-right tabular-nums space-y-1">
                  <div class="font-semibold text-slate-100">${fmt(r.amountSgd)}</div>
                  <div class="flex flex-wrap items-center justify-end gap-1.5">
                    ${statusPill_(r.status)}
                    ${String(r.msgId || "").startsWith("manual_") ? `<button type="button" data-msg-id="${escHtml_(r.msgId)}" onclick="deleteLiveTripCharge_(this.dataset.msgId)" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-rose-900/70 text-slate-300 hover:text-rose-200 text-xs transition" title="Remove manual charge">✕</button>` : ""}
                  </div>
                </div>
              </div>`).join("") : ""}
            ${!expItems.length ? stmtTripRows.map(t => `
              <div class="py-2 flex items-start justify-between gap-2 text-xs">
                <div class="min-w-0 space-y-0.5">
                  <div class="font-medium text-slate-100 break-words">${escHtml_(t.desc || t.subHabit)}</div>
                  <div class="flex flex-wrap items-center gap-1.5 text-slate-400">
                    <span>${escHtml_(t.date)} ${escHtml_(t.month)}</span>
                    <span>•</span>
                    <span>${escHtml_(t.source)}</span>
                  </div>
                </div>
                <div class="text-right tabular-nums space-y-1">
                  <div class="font-semibold text-slate-100">${fmt(t.amount)}</div>
                  <div>${statusBadge("Statement", "good")}</div>
                </div>
              </div>`).join("") : ""}
          </div>
        </details>` : ""}

      ${chosen.note ? `<p class="text-xs text-slate-400 leading-relaxed pt-1 border-t border-slate-800/70 break-words">${escHtml_(chosen.note)}</p>` : `
      <p class="text-xs text-slate-400 leading-relaxed">
        Auto-reads MariBank, Trust ATM, Grab &amp; hotel/flight/tour booking emails daily at 12am SGT. Tap <strong class="text-slate-300">+ Add Charge</strong> for in-person UOB/OCBC taps — everything reconciles automatically on monthly statement sync.
      </p>`}
    </div>`;
}
