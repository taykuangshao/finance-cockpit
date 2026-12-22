/* TAB 5: Scenario-Driven Insurance Coverage Cockpit (Passive View) */
let LAST_PLAYBOOK_TEXT = "";
function copyInsPlaybook(btn) {
  if (!LAST_PLAYBOOK_TEXT) return;
  const done = () => {
    showToast("Copied emergency claim summary to clipboard.", "good");
    if (!btn) return;
    const orig = btn.textContent;
    btn.textContent = "✓ Copied!";
    setTimeout(() => { btn.textContent = orig; }, 1800);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(LAST_PLAYBOOK_TEXT).then(done).catch(() => {
      showToast("Could not copy to clipboard.", "bad");
    });
  }
}

const LS_DOCS_CHECKED = "fc_docs_checked_v1";
const checkedDocsSession = new Set((() => {
  try {
    const raw = sessionStorage.getItem(LS_DOCS_CHECKED);
    return raw ? JSON.parse(raw) : [];
  } catch (_) { return []; }
})());

function toggleDocDone_(docKey) {
  if (!docKey) return;
  if (checkedDocsSession.has(docKey)) checkedDocsSession.delete(docKey);
  else checkedDocsSession.add(docKey);
  try {
    sessionStorage.setItem(LS_DOCS_CHECKED, JSON.stringify(Array.from(checkedDocsSession)));
  } catch (_) {}
  renderApp();
}

function copyDocPath_(pathText) {
  if (!pathText) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(pathText)
      .then(() => showToast(`Copied folder path: ${pathText}`, "good"))
      .catch(() => showToast("Could not copy folder path.", "bad"));
  }
}

function renderCompletionRingSvg_(pct, strokeHex = "#10b981") {
  const clamped = Math.min(100, Math.max(0, Number(pct) || 0));
  const r = 16;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);
  return `
    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true" class="shrink-0">
      <circle cx="22" cy="22" r="${r}" fill="none" stroke="#1e293b" stroke-width="4" />
      <circle cx="22" cy="22" r="${r}" fill="none" stroke="${strokeHex}" stroke-width="4"
        stroke-linecap="round" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
        transform="rotate(-90 22 22)" />
      ${clamped >= 99.9 ? `<path d="M16.5 22.5l3.5 3.5 7.5-7.5" fill="none" stroke="${strokeHex}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />` : ""}
    </svg>`;
}

function renderInsuranceTab(wb) {
  const allPolicies = (wb.cardRules || [])
    .filter(r => r.shortName === "__INS__")
    .map(r => {
      const [owner = "Primary", layer = "Personal", funding = "Cash", verFlag = "yes"] = String(r.rewardType || "").split("|");
      const [hosp = "", death = "0", eci = "0", lci = "0", dis = "0", ltc = "0", ancillary = ""] = String(r.bonusRate || "").split("|");
      const [expiry = "", sv = "0", contact = ""] = String(r.verdict || "").split("|");
      const cashPrem = Number(r.minSpend || 0);
      const medisavePrem = Number(r.cap || 0);
      const cashBonus = Number(r.annualFee || 0);
      return {
        name: r.fullName,
        insurer: r.bank,
        policyNo: r.last4 || "",
        owner: owner.trim(),
        layer: layer.trim(),
        funding: funding.trim(),
        verified: verFlag.trim() === "yes",
        hosp: hosp.trim(),
        death: Number(death || 0),
        eci: Number(eci || 0),
        lci: Number(lci || 0),
        dis: Number(dis || 0),
        ltc: Number(ltc || 0),
        ancillary: ancillary.trim(),
        cashPrem,
        netCashPrem: Math.max(0, cashPrem - cashBonus),
        cashBonus,
        medisavePrem,
        surrenderVal: Number(sv || 0),
        renewal: r.deadline || "—",
        expiry: expiry.trim(),
        contact: contact.trim(),
        coverage: r.rule || ""
      };
    });

  const allTargets = (wb.cardRules || [])
    .filter(r => r.shortName === "__INSTGT__")
    .map(r => {
      const unit = r.rewardType || "lump";
      const rawText = String(r.bonusRate || "");
      let targetText = rawText;
      let targetBasis = "";
      let combinedCapSgd = 0;
      if (unit !== "ward") {
        const [basisPart, capPart] = rawText.split("||cap:");
        targetBasis = (basisPart || "").trim();
        combinedCapSgd = capPart ? (Number(capPart) || 0) : 0;
        targetText = "";
      }
      return {
        key: r.fullName,
        label: r.bank,
        owner: (r.last4 || "Primary").trim(),
        unit,
        targetText,
        targetBasis,
        combinedCapSgd,
        targetSgd: Number(r.minSpend || 0),
        horizonAge: Number(r.cap || 65),
        selfInsurable: Number(r.annualFee || 0) === 1,
        stepDownYear: r.deadline || "",
        strategyNote: r.verdict || "",
        rationale: r.rule || ""
      };
    });

  const allMeta = (wb.cardRules || [])
    .filter(r => r.shortName === "__INSMETA__")
    .map(r => ({
      kind: r.fullName,
      title: r.bank,
      owner: (r.last4 || "").trim(),
      totalSgd: Number(r.minSpend || 0),
      shareSgd: Number(r.cap || 0),
      monthlySgd: Number(r.annualFee || 0),
      date: r.deadline || "",
      verdict: r.verdict || "",
      note: r.rule || ""
    }));

  if (!allPolicies.length) {
    return emptyState({
      icon: "🛡️",
      title: `No insurance policies loaded in ${escHtml_(wb.title || "this scope")} yet`,
      body: `Open <button type="button" onclick="setTab_('docs')" class="text-sky-400 underline font-semibold">📋 Missing Docs</button> for step-by-step upload instructions.`
    });
  }

  const insProfRow = (wb.cardRules || []).find(r => r.shortName === "__INSPROF__") || null;
  const insProf = insProfRow ? (() => {
    const [romDate = "", childDate = "", partnerDate = ""] = String(insProfRow.last4 || "").split("|").map(s => s.trim());
    const [retireNote = "", hospPrefNote = ""] = String(insProfRow.rule || "").split("||").map(s => s.trim());
    const revDate = parseFlexDate_(insProfRow.deadline);
    const reviewedDays = revDate ? Math.floor((Date.now() - revDate.getTime()) / 86400000) : null;
    return {
      primaryOwner: String(insProfRow.fullName || "").trim(),
      wardPref: String(insProfRow.bank || "").trim(),
      romDate,
      childDate,
      partnerDate,
      maritalNotes: String(insProfRow.rewardType || "").trim(),
      healthNotes: String(insProfRow.bonusRate || "").trim(),
      horizonAge: Number(insProfRow.minSpend || 0),
      fiDropTarget: Number(insProfRow.cap || 0),
      parentsMonthly: Number(insProfRow.annualFee || 0),
      lastReviewed: String(insProfRow.deadline || "").trim(),
      reviewedDays,
      isStale: reviewedDays !== null && reviewedDays > 365,
      careerNotes: String(insProfRow.verdict || "").trim(),
      retireNote,
      hospPrefNote
    };
  })() : null;

  const owners = insIndividualOwners(wb);
  const resolvedOwner = resolveInsOwner(wb);
  const mortgageMeta = allMeta.find(m => m.kind === "mortgage") || null;
  const synergyItems = allMeta.filter(m => m.kind === "synergy");
  const reviewByOwner = {};
  allMeta.filter(m => m.kind === "review").forEach(m => { reviewByOwner[m.owner] = m; });

  // Wealth / Net Worth linkage (graceful fallback when Personal NW is absent)
  const personalWb = getWB("personal");
  const accounts = (wb.accounts && wb.accounts.length)
    ? wb.accounts
    : ((personalWb && personalWb.accounts) || []);
  const nwHist = (wb.nwHistory && wb.nwHistory.length)
    ? wb.nwHistory
    : ((personalWb && personalWb.nwHistory) || []);
  const latestNw = nwHist.length ? nwHist[nwHist.length - 1] : null;
  const liquidBufferSgd = accounts.length
    ? accounts.filter(a => a.liquidity === "Liquid").reduce((s, a) => s + Number(a.valueSgd || 0), 0)
    : (latestNw ? Number(latestNw.liquid || 0) : 0);
  const liveCash = accounts.length
    ? accounts.filter(a => a.bucket === "Liquid Cash").reduce((s, a) => s + Number(a.valueSgd || 0), 0)
    : (latestNw ? Number(latestNw.netCash || 0) : 0);
  const liveYield = accounts.length
    ? accounts.filter(a => a.bucket === "Liquid Yield").reduce((s, a) => s + Number(a.valueSgd || 0), 0)
    : (latestNw ? Number(latestNw.stInv || 0) : 0);
  const liveEquities = accounts.length
    ? accounts.filter(a => a.bucket === "Liquid Equities").reduce((s, a) => s + Number(a.valueSgd || 0), 0)
    : (latestNw ? Number(latestNw.stocks || 0) : 0);

  const goalRules = (wb.cardRules && wb.cardRules.some(r => r.shortName === "__WGOAL__"))
    ? wb.cardRules
    : ((personalWb && personalWb.cardRules) || []);
  const committedGoalTotal = goalRules
    .filter(r => r.shortName === "__WGOAL__" && (r.bonusRate === "Committed" || r.verdict === "Committed"))
    .reduce((s, r) => s + Number(r.minSpend || 0), 0);
  const hasCushionBreakdown = (liveCash + liveYield + liveEquities) > 0;
  const uncommittedCashYield = Math.max(0, liveCash + liveYield - committedGoalTotal);

  const wProfRow = (wb.cardRules || []).find(r => r.shortName === "__WPROF__")
    || ((personalWb && personalWb.cardRules) || []).find(r => r.shortName === "__WPROF__")
    || null;
  const takeHomeMonthly = wProfRow ? Number(wProfRow.minSpend || 0) : 0;

  const isJointPol = p => p.layer === "Household" || p.owner.includes("&") || p.owner.includes("|");

  function formatExpiryLines(expStr) {
    const raw = String(expStr || "").trim();
    if (!raw) return ["—"];
    const m = raw.match(/^([^(]+)\(([^)]+)\)$/);
    if (m) {
      const main = m[1].trim();
      const sub = m[2].trim().replace(/^ECI:/i, "Early CI:");
      return [main, sub];
    }
    return raw.split("•").map(s => s.trim()).filter(Boolean);
  }

  function linkifyContact(str) {
    let out = escHtml_(String(str || ""));
    out = out.replace(
      /\(\s*(\+65[\s-]?\d{4}[\s-]?\d{4}|1800[\s-]?\d{3}[\s-]?\d{4}|\b[689]\d{3}[\s-]?\d{4}\b)\s*\)|(\+65[\s-]?\d{4}[\s-]?\d{4}|1800[\s-]?\d{3}[\s-]?\d{4}|\b[689]\d{3}[\s-]?\d{4}\b)/g,
      (_, p1, p2) => {
        const m = p1 || p2;
        const tel = m.replace(/[\s-]/g, "");
        return `<a href="tel:${tel}" class="inline-flex items-center min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-sky-300 hover:bg-slate-800 hover:text-sky-200 font-medium tabular-nums whitespace-nowrap transition">${m}</a>`;
      }
    );
    out = out.replace(
      /\(\s*([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\s*\)|([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
      (_, e1, e2) => {
        const m = e1 || e2;
        return `<a href="mailto:${m}" class="inline-flex items-center min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-sky-300 hover:bg-slate-800 hover:text-sky-200 font-medium break-all transition">${m}</a>`;
      }
    );
    return out;
  }

  function buildDeduplicatedContacts(policies) {
    const byKey = new Map();
    policies.forEach(p => {
      if (!p.contact) return;
      const parts = p.contact.split("•").map(s => s.trim()).filter(Boolean);
      const shortName = p.name.split("(")[0].trim();
      parts.forEach(part => {
        const stripped = part.replace(/[\s-]+/g, "");
        const digits = (stripped.match(/\d{8,}/g) || [])
          .map(d => d.replace(/^65(\d{8})$/, "$1"))
          .join(",");
        const normKey = digits || part.toLowerCase();
        if (!byKey.has(normKey)) {
          byKey.set(normKey, { label: part, policies: new Set([shortName]) });
        } else {
          const entry = byKey.get(normKey);
          entry.policies.add(shortName);
          if (part.length > entry.label.length) entry.label = part;
        }
      });
    });
    return Array.from(byKey.values()).map(v => ({
      policiesLabel: Array.from(v.policies).join(", "),
      contactPlain: v.label,
      contactHtml: linkifyContact(v.label)
    }));
  }

  function twoToneBar(portAmt, workAmt, targetSgd) {
    const effWork = insPortableOnly ? 0 : workAmt;
    const totalHave = portAmt + effWork;
    const scale = Math.max(targetSgd || 0, totalHave, 1);
    const portPct = Math.min(100, (portAmt / scale) * 100);
    const workPct = Math.min(100 - portPct, (effWork / scale) * 100);
    const tgtPct = targetSgd > 0 ? Math.min(100, (targetSgd / scale) * 100) : 0;
    const showMarker = targetSgd > 0 && totalHave > targetSgd && tgtPct < 98;
    return progressBar({
      height: "h-2.5",
      segments: [
        { pct: portPct, tone: "good" },
        { pct: workPct, tone: "info" }
      ],
      markerPct: showMarker ? tgtPct : null,
      markerTitle: showMarker ? `Target: ${fmt0(targetSgd)}` : ""
    });
  }

  function statusBadgeFor(havePort, haveWork, targetSgd, unitSuffix = "") {
    const effTotal = havePort + (insPortableOnly ? 0 : haveWork);
    if (targetSgd <= 0) {
      return effTotal > 0 ? statusBadge("✅ Covered", "good") : statusBadge("—", "neutral");
    }
    if (havePort >= targetSgd) {
      return statusBadge("✅ Portable Covered", "good");
    }
    if (!insPortableOnly && effTotal >= targetSgd) {
      return statusBadge("⚡ Work-Boosted", "info");
    }
    const gap = targetSgd - effTotal;
    return statusBadge(`⚠️ Gap ${fmt0(gap)}${unitSuffix}`, "bad");
  }

  function summarizeOwner(ownerName) {
    const ownPols = allPolicies.filter(p => p.owner === ownerName && p.verified);
    const tgts = {};
    allTargets.filter(t => t.owner === ownerName).forEach(t => { tgts[t.key] = t; });
    const isPort = p => p.layer !== "Company";
    const isWork = p => p.layer === "Company";
    const sum = (fn, pred) => ownPols.filter(pred).reduce((s, p) => s + fn(p), 0);

    return {
      owner: ownerName,
      policies: ownPols,
      hasPolicies: ownPols.length > 0,
      tgts,
      portHosp: ownPols.filter(isPort).map(p => p.hosp).filter(Boolean).join(" • "),
      workHosp: ownPols.filter(isWork).map(p => p.hosp).filter(Boolean).join(" • "),
      workAncillary: ownPols.filter(isWork).map(p => p.ancillary).filter(Boolean).join(" • "),
      portEci: sum(p => p.eci, isPort),
      workEci: sum(p => p.eci, isWork),
      portLci: sum(p => p.lci, isPort),
      workLci: sum(p => p.lci, isWork),
      portDis: sum(p => p.dis, isPort),
      workDis: sum(p => p.dis, isWork),
      portLtc: sum(p => p.ltc, isPort),
      workLtc: sum(p => p.ltc, isWork),
      portDeath: sum(p => p.death, isPort),
      workDeath: sum(p => p.death, isWork)
    };
  }

  function calcCappedDis(portAmt, workAmt, capSgd, forcePortable = insPortableOnly) {
    const rawWork = forcePortable ? 0 : workAmt;
    const rawTotal = portAmt + rawWork;
    const capped = !forcePortable && capSgd > 0 && rawTotal > capSgd;
    const effTotal = capped ? capSgd : rawTotal;
    const effWork = Math.max(0, effTotal - portAmt);
    return { effTotal, effWork, rawWork, capped };
  }

  function countPortablePillars(prof) {
    if (!prof || !prof.hasPolicies) return { ready: 0, total: 6 };
    const tEci = prof.tgts.eci || {};
    const tLci = prof.tgts.lci || {};
    const tDis = prof.tgts.disability || {};
    const tLtc = prof.tgts.ltc || {};
    const tDth = prof.tgts.death || {};
    const checks = [
      Boolean(prof.portHosp),
      (tEci.targetSgd <= 0 && tEci.selfInsurable) || prof.portEci >= (tEci.targetSgd || 0),
      (tLci.targetSgd || 0) > 0 ? prof.portLci >= tLci.targetSgd : prof.portLci > 0,
      (tDis.targetSgd || 0) > 0 ? prof.portDis >= tDis.targetSgd : prof.portDis > 0,
      prof.portLtc >= (tLtc.targetSgd || 0) || (Boolean(tLtc.selfInsurable) && prof.portLtc > 0 && prof.portLtc >= (tLtc.targetSgd || 0) * 0.75),
      (tDth.targetSgd || 0) > 0 ? prof.portDeath >= tDth.targetSgd : prof.portDeath > 0
    ];
    return { ready: checks.filter(Boolean).length, total: 6 };
  }

  function detectClaimCues(prof) {
    if (!prof || !prof.hasPolicies) return { hasTpd60: false, accelReduction: 0, postCiDeath: 0 };
    const tLci = prof.tgts.lci || {};
    const tDis = prof.tgts.disability || {};
    const tDth = prof.tgts.death || {};
    const combinedText = [
      tDth.rationale, tDis.rationale, tLci.rationale,
      ...prof.policies.map(p => p.coverage)
    ].join(" ");
    const hasTpd60 = /60\s*days?.*continuation|continuation.*60\s*days?/i.test(combinedText);
    const accelReduction = prof.policies
      .filter(p => p.layer !== "Company" && p.death > 0 && p.lci > 0 && /accelerat/i.test(`${p.coverage} ${tLci.rationale || ""}`))
      .reduce((s, p) => s + Math.min(p.death, p.lci), 0);
    const postCiDeath = Math.max(0, prof.portDeath - accelReduction);
    return { hasTpd60, accelReduction, postCiDeath };
  }

  function formatHorizonTag(t) {
    const parts = [];
    if (t.stepDownYear && t.stepDownYear !== "—") {
      parts.push(t.stepDownYear === "Lifetime" ? "Lifetime" : `to ${t.stepDownYear}`);
    }
    if (t.horizonAge > 0 && t.horizonAge < 99 && t.stepDownYear !== "Lifetime") {
      parts.push(`Age ${t.horizonAge}`);
    }
    return parts.length ? `(${parts.join(", ")})` : "";
  }

  function renderCushionHtml(compact = false) {
    if (hasCushionBreakdown) {
      return `
        <div class="rounded-lg fc-surface-2 border border-slate-800 divide-y divide-slate-800/70 tabular-nums text-xs">
          <div class="px-3 py-2 flex items-center justify-between gap-2">
            <span class="text-slate-400">Uncommitted Cash+Yield${committedGoalTotal > 0 ? ` <span class="text-slate-400">(net of S$${fmtShortK_(committedGoalTotal)} goals)</span>` : ""}</span>
            <span class="font-semibold text-emerald-300 shrink-0">${fmt0(uncommittedCashYield)}</span>
          </div>
          ${!compact && liveEquities > 0 ? `
          <div class="px-3 py-2 flex items-center justify-between gap-2 bg-slate-950/60">
            <span class="text-slate-400">Liquid Equities Backstop</span>
            <span class="font-semibold text-violet-300 shrink-0">${fmt0(liveEquities)}</span>
          </div>` : ""}
        </div>`;
    }
    if (liquidBufferSgd > 0) {
      return `
        <div class="px-3 py-2 rounded-lg fc-surface-2 border border-slate-800 flex items-center justify-between gap-2 tabular-nums text-xs">
          <span class="text-slate-400">Liquid NW Self-Insurance Cushion</span>
          <span class="font-semibold text-emerald-300">${fmt0(liquidBufferSgd)}</span>
        </div>`;
    }
    return "";
  }

  function renderSynergiesBlock() {
    if (!synergyItems.length) return "";
    return sectionCard({
      title: "🤝 Upcoming Triggers &amp; Shared Unlocks",
      subtitle: "Dated life-stage &amp; property milestones from policy metadata",
      bodyHtml: `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          ${synergyItems.map(syn => {
            const metaChips = [];
            if (syn.date) metaChips.push(statusBadge(escHtml_(syn.date), "info"));
            if (syn.totalSgd > 0) metaChips.push(statusBadge(`<span class="tabular-nums">${fmt0(syn.totalSgd)}</span>`, "good"));
            if (syn.monthlySgd > 0) metaChips.push(statusBadge(`<span class="tabular-nums">${fmt(syn.monthlySgd)}/mo</span>`, "neutral"));
            return `
              <div class="p-3 rounded-lg fc-surface-2 border border-slate-800 space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-1.5">
                  <div class="font-bold text-slate-100">${escHtml_(syn.title)}</div>
                  <div class="flex flex-wrap items-center gap-1">${metaChips.join("")}</div>
                </div>
                <div class="text-xs font-semibold text-violet-300">${escHtml_(syn.verdict)}</div>
                <p class="text-slate-400 leading-relaxed">${escHtml_(syn.note)}</p>
              </div>`;
          }).join("")}
        </div>`
    });
  }

  function renderIndividualScenarios(ownerName) {
    const prof = summarizeOwner(ownerName);
    if (!prof.hasPolicies) {
      const rev = reviewByOwner[ownerName];
      return `
        ${emptyState({
          icon: "📋",
          title: `${escHtml_(ownerName)} — ${rev ? escHtml_(rev.title) : "Partner policies not loaded yet"}`,
          body: rev && rev.note ? escHtml_(rev.note) : "No verified policy schedules uploaded yet. Zero figures are assumed until PDFs are added.",
          actionHtml: `<button type="button" onclick="setTab_('docs')" class="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold bg-sky-700 hover:bg-sky-600 text-white transition">Open Step-by-Step Upload Checklist →</button>`
        })}
        ${renderSynergiesBlock()}`;
    }

    const tHosp = prof.tgts.hospital || { targetText: "Restructured A-Ward", horizonAge: 99, stepDownYear: "Lifetime", strategyNote: "", rationale: "" };
    const tEci  = prof.tgts.eci || { targetSgd: 0, horizonAge: 50, stepDownYear: "—", strategyNote: "", rationale: "" };
    const tLci  = prof.tgts.lci || { targetSgd: 0, horizonAge: 65, stepDownYear: "—", strategyNote: "", rationale: "" };
    const tDis  = prof.tgts.disability || { targetSgd: 0, horizonAge: 65, stepDownYear: "—", strategyNote: "", rationale: "" };
    const tLtc  = prof.tgts.ltc || { targetSgd: 0, horizonAge: 99, stepDownYear: "Lifetime", strategyNote: "", rationale: "" };
    const tDth  = prof.tgts.death || { targetSgd: 0, horizonAge: 65, stepDownYear: "—", strategyNote: "", rationale: "" };

    const cues = detectClaimCues(prof);

    const lostItems = [];
    if (prof.workHosp) lostItems.push(`Employer Medical (${prof.workHosp})`);
    if (prof.workDis > 0) lostItems.push(`${fmt0(prof.workDis)}/mo Work Disability`);
    if (prof.workDeath > 0) lostItems.push(`${fmt0(prof.workDeath)} Employer Group Life`);
    if (prof.workAncillary) lostItems.push(prof.workAncillary);

    const lostBanner = (insPortableOnly && lostItems.length)
      ? alertBanner({
          tone: "warn",
          title: "🛡️ Lost if you leave your job",
          body: `<span class="tabular-nums">${lostItems.map(x => escHtml_(x)).join(" • ")}</span>`
        })
      : "";

    // 1. Hospital Scenario Card
    const hospBadge = (!insPortableOnly && prof.workHosp)
      ? statusBadge("⚡ S$0 Co-Pay (Work 1st)", "good")
      : (prof.portHosp ? statusBadge("✅ Portable Shield Active", "good") : statusBadge("⚠️ Pending Policy", "warn"));
    const hospPols = prof.policies.filter(p => p.hosp && (!insPortableOnly || p.layer !== "Company"));
    const hospNote = insPortableOnly
      ? (prof.portHosp
          ? `Portable lifetime floor active: ${prof.portHosp}. Request panel pre-authorization before admission to cap out-of-pocket bills.`
          : "No portable Hospital Shield policy recorded yet.")
      : (tHosp.strategyNote || tHosp.rationale);

    // 2. Critical Illness Scenario Card (Early + Severe)
    const eciEff = prof.portEci + (insPortableOnly ? 0 : prof.workEci);
    const lciEff = prof.portLci + (insPortableOnly ? 0 : prof.workLci);
    const eciSelfInsuredOnly = tEci.targetSgd <= 0 && tEci.selfInsurable;
    const ciAllOk = (eciSelfInsuredOnly || prof.portEci >= tEci.targetSgd) && prof.portLci >= tLci.targetSgd;
    const ciEffOk = (eciSelfInsuredOnly || eciEff >= tEci.targetSgd) && lciEff >= tLci.targetSgd;
    const ciBadge = ciAllOk
      ? statusBadge("✅ Portable Covered", "good")
      : (ciEffOk ? statusBadge("⚡ Work-Boosted", "info") : statusBadge("⚠️ Gap Detected", "bad"));
    const ciPols = prof.policies.filter(p => p.eci > 0 || p.lci > 0);

    // 3. Disability Scenario Card (Working-Age + Lifetime Daily Living Care)
    const disCalc = calcCappedDis(prof.portDis, prof.workDis, tDis.combinedCapSgd);
    const disEff = disCalc.effTotal;
    const ltcEff = prof.portLtc + (insPortableOnly ? 0 : prof.workLtc);
    const ltcGap = Math.max(0, tLtc.targetSgd - ltcEff);
    const ltcSelfOk = ltcEff >= tLtc.targetSgd || (tLtc.selfInsurable && ltcEff > 0 && ltcEff >= tLtc.targetSgd * 0.75);
    const disAllOk = prof.portDis >= tDis.targetSgd && (prof.portLtc >= tLtc.targetSgd || ltcSelfOk);
    const disEffOk = disEff >= tDis.targetSgd && ltcSelfOk;
    const disBadge = disAllOk
      ? statusBadge("✅ Portable Covered", "good")
      : (disEffOk ? statusBadge("⚡ Work-Boosted", "info") : statusBadge("⚠️ Gap Detected", "bad"));
    const disPols = prof.policies.filter(p => (p.dis > 0 || p.ltc > 0) && (!insPortableOnly || p.layer !== "Company"));
    const disNote = insPortableOnly
      ? `Portable income floor: ${fmt0(prof.portDis)}/mo ${formatHorizonTag(tDis)} + ${fmt0(prof.portLtc)}/mo lifetime Daily Living Care (ADL).`
      : (tDis.strategyNote || tLtc.strategyNote);

    // 4. Death / TPD & Mortgage Scenario Card
    const dthEff = prof.portDeath + (insPortableOnly ? 0 : prof.workDeath);
    const dthBadge = statusBadgeFor(prof.portDeath, prof.workDeath, tDth.targetSgd);
    const dthPols = prof.policies.filter(p => p.death > 0 && (!insPortableOnly || p.layer !== "Company"));
    const ownerInMortgage = mortgageMeta && mortgageMeta.owner.split("|").map(s => s.trim()).includes(ownerName);
    const mortShare = ownerInMortgage ? mortgageMeta.shareSgd : 0;
    const mortSurplus = prof.portDeath - mortShare;
    const netFamilyIns = dthEff - mortShare;
    const dthNote = insPortableOnly
      ? (mortShare > 0
          ? (mortSurplus >= 0
              ? `Portable payout (${fmt0(prof.portDeath)}) clears your ${fmt0(mortShare)} mortgage share with ${fmt0(mortSurplus)} remaining for family.`
              : `Portable payout (${fmt0(prof.portDeath)}) leaves a ${fmt0(Math.abs(mortSurplus))} mortgage shortfall before liquid net worth.`)
          : `Portable Death / TPD payout: ${fmt0(prof.portDeath)} (employer group life excluded).`)
      : (tDth.strategyNote || tDth.rationale);

    const ancillaryPols = allPolicies.filter(p =>
      p.verified && p.ancillary && (p.owner === ownerName || isJointPol(p))
    );

    return `
      ${lostBanner}

      <!-- 2x2 Laptop Scenario Coverage Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">

        <!-- SCENARIO 1: HOSPITAL & SURGERY -->
        <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between space-y-3.5 shadow-sm shadow-black/25">
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-xs text-slate-400 uppercase tracking-wider font-semibold">Scenario 1</div>
                <h3 class="text-base font-bold text-slate-100 mt-0.5">🏥 Hospitalized or Surgery</h3>
              </div>
              ${hospBadge}
            </div>

            <div class="rounded-lg fc-surface-2 border border-slate-800 divide-y divide-slate-800/70 text-xs">
              ${prof.workHosp ? `
              <div class="px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 ${insPortableOnly ? "opacity-45 line-through" : ""}">
                <span class="text-sky-300 font-medium">● Employer Medical (Claim 1st)</span>
                <span class="font-semibold text-slate-100 sm:text-right">${escHtml_(prof.workHosp)}</span>
              </div>` : ""}
              <div class="px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2">
                <span class="text-emerald-300 font-medium">● Portable Lifetime Floor</span>
                <span class="font-semibold text-slate-100 sm:text-right">${escHtml_(prof.portHosp || "None")}</span>
              </div>
              <div class="px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 bg-slate-950/60">
                <span class="text-slate-400">Target Benchmark</span>
                <span class="font-medium text-slate-300 sm:text-right">${escHtml_(tHosp.targetText || "Restructured A-Ward")}</span>
              </div>
            </div>
          </div>

          <div class="space-y-2 pt-2 border-t border-slate-800/70 text-xs">
            <p class="text-slate-300 leading-relaxed">${escHtml_(hospNote)}</p>
            <details class="text-slate-400">
              <summary class="cursor-pointer hover:text-slate-200 font-medium select-none">Details &amp; Policy Breakdown (${hospPols.length})</summary>
              <div class="mt-2 space-y-1.5 pl-2 border-l-2 border-slate-800">
                ${hospPols.map(p => `<div><strong class="text-slate-200">${escHtml_(p.name)}</strong> (${escHtml_(p.layer)}) — ${escHtml_(p.layer === "Company" ? p.hosp : p.coverage)}</div>`).join("")}
                ${tHosp.rationale && !insPortableOnly ? `<div class="text-slate-400 pt-1">${escHtml_(tHosp.rationale)}</div>` : ""}
              </div>
            </details>
          </div>
        </div>

        <!-- SCENARIO 2: CRITICAL ILLNESS & CANCER -->
        <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between space-y-3.5 shadow-sm shadow-black/25">
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-xs text-slate-400 uppercase tracking-wider font-semibold">Scenario 2</div>
                <h3 class="text-base font-bold text-slate-100 mt-0.5">🎗️ Critical Illness &amp; Cancer</h3>
              </div>
              ${ciBadge}
            </div>

            <div class="space-y-3 text-xs">
              <div class="space-y-1.5">
                <div class="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
                  <span class="text-slate-300 font-medium">Early-Stage CI <span class="text-slate-400 font-normal">${escHtml_(formatHorizonTag(tEci))}</span></span>
                  ${eciSelfInsuredOnly
                    ? `<span class="tabular-nums"><strong class="text-emerald-300 text-sm">${eciEff > 0 ? `${fmt0(eciEff)} bonus` : "Self-Insured"}</strong> <span class="text-slate-400">• S$0 target</span></span>`
                    : `<span class="tabular-nums"><strong class="text-slate-100 text-sm">${fmt0(eciEff)}</strong> <span class="text-slate-400">/ ${fmt0(tEci.targetSgd)} target</span></span>`}
                </div>
                ${eciSelfInsuredOnly
                  ? `<div>${statusBadge(eciEff > 0 ? `✅ Self-Insured + S$${fmtShortK_(eciEff)} Bonus Rider` : "✅ 100% Self-Insured (S$0 target)", "good")}</div>`
                  : twoToneBar(prof.portEci, prof.workEci, tEci.targetSgd)}
              </div>

              <div class="space-y-1">
                <div class="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
                  <span class="text-slate-300 font-medium">Severe CI &amp; Cancer Drugs <span class="text-slate-400 font-normal">${escHtml_(formatHorizonTag(tLci))}</span></span>
                  <span class="tabular-nums"><strong class="text-slate-100 text-sm">${fmt0(lciEff)}</strong> <span class="text-slate-400">/ ${fmt0(tLci.targetSgd)} target</span></span>
                </div>
                ${twoToneBar(prof.portLci, prof.workLci, tLci.targetSgd)}
              </div>

              ${renderCushionHtml(false)}
            </div>
          </div>

          <div class="space-y-2 pt-2 border-t border-slate-800/70 text-xs">
            <p class="text-slate-300 leading-relaxed">${escHtml_(tLci.strategyNote || tEci.strategyNote)}</p>
            <details class="text-slate-400">
              <summary class="cursor-pointer hover:text-slate-200 font-medium select-none">Details &amp; Step-Down Plan (${ciPols.length})</summary>
              <div class="mt-2 space-y-1.5 pl-2 border-l-2 border-slate-800">
                ${ciPols.map(p => `<div><strong class="text-slate-200">${escHtml_(p.name)}</strong> (${escHtml_(p.expiry)}) — ${escHtml_(p.coverage)}</div>`).join("")}
                ${tEci.targetBasis ? `<div class="pt-1"><strong>Early CI Basis:</strong> ${escHtml_(tEci.targetBasis)}</div>` : ""}
                ${tLci.targetBasis ? `<div><strong>Severe CI Basis:</strong> ${escHtml_(tLci.targetBasis)}</div>` : ""}
                ${tEci.rationale ? `<div class="pt-1"><strong>Early-Stage CI:</strong> ${escHtml_(tEci.rationale)}</div>` : ""}
                ${tLci.rationale ? `<div><strong>Severe CI:</strong> ${escHtml_(tLci.rationale)}</div>` : ""}
              </div>
            </details>
          </div>
        </div>

        <!-- SCENARIO 3: UNABLE TO WORK / SEVERE DISABILITY -->
        <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between space-y-3.5 shadow-sm shadow-black/25">
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-xs text-slate-400 uppercase tracking-wider font-semibold">Scenario 3</div>
                <h3 class="text-base font-bold text-slate-100 mt-0.5">🦽 Unable to Work / Severe Disability</h3>
              </div>
              ${disBadge}
            </div>

            <div class="space-y-3 text-xs">
              <div class="space-y-1">
                <div class="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
                  <span class="text-slate-300 font-medium">Working-Age Income <span class="text-slate-400 font-normal">${escHtml_(formatHorizonTag(tDis))}</span></span>
                  <span class="tabular-nums"><strong class="text-slate-100 text-sm">${fmt0(disEff)}/mo</strong> <span class="text-slate-400">/ ${fmt0(tDis.targetSgd)}/mo target</span></span>
                </div>
                ${twoToneBar(prof.portDis, disCalc.effWork, tDis.targetSgd)}
                <div class="text-xs text-slate-400 tabular-nums">
                  <span class="text-emerald-300">●</span> ${fmt0(prof.portDis)}/mo portable${!insPortableOnly && disCalc.rawWork > 0
                    ? ` · <span class="text-sky-300">●</span> +${fmt0(disCalc.effWork)}/mo work${disCalc.capped ? ` (${fmt0(disCalc.rawWork)}/mo capped at ${fmt0(tDis.combinedCapSgd)}/mo)` : ""}`
                    : (prof.workDis > 0 ? " (employer cover excluded)" : "")}
                </div>
              </div>

              <div class="space-y-1">
                <div class="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
                  <span class="text-slate-300 font-medium">Daily Living Care (ADL) <span class="text-slate-400 font-normal">(${escHtml_(tLtc.stepDownYear || "Lifetime")})</span></span>
                  <span class="tabular-nums"><strong class="text-slate-100 text-sm">${fmt0(ltcEff)}/mo</strong> <span class="text-slate-400">/ ${fmt0(tLtc.targetSgd)}/mo benchmark</span></span>
                </div>
                ${twoToneBar(prof.portLtc, prof.workLtc, tLtc.targetSgd)}
                <div class="text-xs text-slate-400 tabular-nums">
                  ${ltcGap > 0 && tLtc.selfInsurable ? `<span class="text-emerald-300 font-medium">${fmt0(ltcGap)}/mo self-insured</span> • ` : ""}100% MediSave-funded
                </div>
              </div>
            </div>
          </div>

          <div class="space-y-2 pt-2 border-t border-slate-800/70 text-xs">
            <p class="text-slate-300 leading-relaxed">${escHtml_(disNote)}</p>
            <details class="text-slate-400">
              <summary class="cursor-pointer hover:text-slate-200 font-medium select-none">Details &amp; Payout Terms (${disPols.length})</summary>
              <div class="mt-2 space-y-1.5 pl-2 border-l-2 border-slate-800">
                ${disPols.map(p => `<div><strong class="text-slate-200">${escHtml_(p.name)}</strong> (${escHtml_(p.layer)}) — ${escHtml_(p.coverage)}</div>`).join("")}
                ${tDis.targetBasis ? `<div class="pt-1"><strong>Target Basis:</strong> ${escHtml_(tDis.targetBasis)}</div>` : ""}
                ${tDis.rationale ? `<div class="pt-1"><strong>Working-Age Income:</strong> ${escHtml_(tDis.rationale)}</div>` : ""}
                ${tLtc.rationale ? `<div><strong>Daily Living Care:</strong> ${escHtml_(tLtc.rationale)}</div>` : ""}
              </div>
            </details>
          </div>
        </div>

        <!-- SCENARIO 4: DEATH / TPD & MORTGAGE -->
        <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col justify-between space-y-3.5 shadow-sm shadow-black/25">
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-xs text-slate-400 uppercase tracking-wider font-semibold">Scenario 4</div>
                <h3 class="text-base font-bold text-slate-100 mt-0.5">🏠 Premature Death / TPD &amp; Mortgage</h3>
              </div>
              ${dthBadge}
            </div>

            <div class="space-y-2.5 text-xs">
              <div class="space-y-1">
                <div class="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5">
                  <span class="text-slate-300 font-medium">Lump-Sum Payout <span class="text-slate-400 font-normal">${escHtml_(formatHorizonTag(tDth))}</span></span>
                  <span class="tabular-nums"><strong class="text-slate-100 text-sm">${fmt0(dthEff)}</strong> <span class="text-slate-400">/ ${fmt0(tDth.targetSgd)} target</span></span>
                </div>
                ${twoToneBar(prof.portDeath, prof.workDeath, tDth.targetSgd)}
                <div class="text-xs text-slate-400 tabular-nums">
                  <span class="text-emerald-300">●</span> ${fmt0(prof.portDeath)} portable${!insPortableOnly && prof.workDeath > 0 ? ` · <span class="text-sky-300">●</span> +${fmt0(prof.workDeath)} employer group life` : ""}
                </div>
              </div>

              ${(mortShare > 0 || liquidBufferSgd > 0 || hasCushionBreakdown) ? `
              <div class="rounded-lg fc-surface-2 border border-slate-800 divide-y divide-slate-800/70 tabular-nums">
                ${mortShare > 0 ? `
                <div class="px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2">
                  <span class="text-slate-400">1. Clear 50% Mortgage Share</span>
                  <span class="font-semibold ${mortSurplus >= 0 ? "text-emerald-300" : "text-rose-300"}">-${fmt0(mortShare)} <span class="font-normal text-xs">${mortSurplus >= 0 ? "(✅ Portable clears)" : "(⚠️ Shortfall)"}</span></span>
                </div>
                <div class="px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2">
                  <span class="text-slate-400">2. Net Insurance Left for Family</span>
                  <span class="font-semibold ${netFamilyIns >= 0 ? "text-slate-100" : "text-rose-300"}">${netFamilyIns >= 0 ? "+" : ""}${fmt0(netFamilyIns)}${!insPortableOnly && prof.workDeath > 0 && mortSurplus >= 0 ? ` <span class="text-slate-400 font-normal text-xs">(${fmt0(mortSurplus)} portable)</span>` : ""}</span>
                </div>` : ""}
                ${hasCushionBreakdown ? `
                <div class="px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 bg-slate-950/60">
                  <span class="text-slate-400">${mortShare > 0 ? "3." : "1."} Plus Estate Uncommitted Cash+Yield / Equities</span>
                  <span class="font-semibold text-emerald-300">+${fmt0(uncommittedCashYield)} <span class="text-slate-400 font-normal text-xs">+ ${fmt0(liveEquities)} eq</span></span>
                </div>` : (liquidBufferSgd > 0 ? `
                <div class="px-3 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 bg-slate-950/60">
                  <span class="text-slate-400">${mortShare > 0 ? "3." : "1."} Plus Estate Liquid Net Worth</span>
                  <span class="font-semibold text-emerald-300">+${fmt0(liquidBufferSgd)} <span class="text-slate-400 font-normal text-xs">(unlocked on death)</span></span>
                </div>` : "")}
              </div>` : ""}

              ${(cues.accelReduction > 0 || cues.hasTpd60) ? `
              <div class="space-y-1.5">
                ${cues.accelReduction > 0 ? alertBanner({
                  tone: "warn",
                  title: "⚠️ CI Acceleration Catch",
                  body: `<span class="tabular-nums">A ${fmt0(cues.accelReduction)} Severe CI claim accelerates Term Death/TPD, reducing portable cover from ${fmt0(prof.portDeath)} to <strong>${fmt0(cues.postCiDeath)}</strong>${mortShare > 0 && cues.postCiDeath < mortShare ? ` (${fmt0(cues.postCiDeath - mortShare)} vs. mortgage share; estate NW backstops)` : ""}.</span>`
                }) : ""}
                ${cues.hasTpd60 ? alertBanner({
                  tone: "info",
                  title: "⏱️ TPD 60-Day Continuation Rule",
                  body: "If claiming Term TPD, exercise Disability Income Continuation of Coverage within <strong>60 days</strong> (no medical check) so monthly payouts continue."
                }) : ""}
              </div>` : ""}
            </div>
          </div>

          <div class="space-y-2 pt-2 border-t border-slate-800/70 text-xs">
            <p class="text-slate-300 leading-relaxed">${escHtml_(dthNote)}</p>
            <details class="text-slate-400">
              <summary class="cursor-pointer hover:text-slate-200 font-medium select-none">Details &amp; Step-Down Plan (${dthPols.length})</summary>
              <div class="mt-2 space-y-1.5 pl-2 border-l-2 border-slate-800">
                ${dthPols.map(p => `<div><strong class="text-slate-200">${escHtml_(p.name)}</strong> (${escHtml_(p.layer)} • ${escHtml_(p.expiry)}) — ${escHtml_(p.coverage)}</div>`).join("")}
                ${tDth.targetBasis ? `<div class="pt-1"><strong>Target Basis:</strong> ${escHtml_(tDth.targetBasis)}</div>` : ""}
                ${tDth.rationale ? `<div class="pt-1">${escHtml_(tDth.rationale)}</div>` : ""}
              </div>
            </details>
          </div>
        </div>

      </div>

      ${ancillaryPols.length ? `
      <div class="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm shadow-black/25">
        <span class="text-slate-400 font-semibold uppercase tracking-wider">Secondary Cover</span>
        <div class="flex flex-wrap items-center gap-2">
          ${ancillaryPols.map(p => {
            const muted = insPortableOnly && p.layer === "Company";
            return `<span class="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 ${muted ? "text-slate-400 line-through opacity-60" : "text-slate-200"}">
              <strong class="${muted ? "text-slate-400" : (p.layer === "Company" ? "text-sky-300" : "text-violet-300")}">${escHtml_(p.layer)}:</strong> ${escHtml_(p.ancillary)}${muted ? " (Inactive)" : ""}
            </span>`;
          }).join("")}
        </div>
      </div>` : ""}

      ${renderSynergiesBlock()}`;
  }

  function renderCoupleOverview() {
    const profiles = owners.map(o => summarizeOwner(o));
    const missingOwners = profiles.filter(p => !p.hasPolicies);
    const cellFor = (prof, scenarioKey) => {
      if (!prof.hasPolicies) {
        return `<span class="text-slate-400">📋 Pending Docs</span>`;
      }
      if (scenarioKey === "hosp") {
        if (!insPortableOnly && prof.workHosp) return `<span class="text-emerald-300 font-semibold md:whitespace-nowrap">⚡ S$0 Co-Pay (Work)</span><div class="text-xs text-slate-400">${escHtml_(prof.portHosp)}</div>`;
        return `<span class="text-emerald-300 font-semibold">✅ ${escHtml_(prof.portHosp || "Covered")}</span>`;
      }
      if (scenarioKey === "ci") {
        const eTgtObj = prof.tgts.eci || {};
        const eTgt = eTgtObj.targetSgd || 0;
        const lTgt = (prof.tgts.lci && prof.tgts.lci.targetSgd) || 0;
        const eHave = prof.portEci + (insPortableOnly ? 0 : prof.workEci);
        const lHave = prof.portLci + (insPortableOnly ? 0 : prof.workLci);
        const ok = (eTgt <= 0 || eHave >= eTgt) && lHave >= lTgt;
        return `<span class="${ok ? "text-emerald-300" : "text-rose-300"} font-semibold tabular-nums md:whitespace-nowrap">${ok ? "✅" : "⚠️"} ${fmt0(lHave)} Severe</span>
                <div class="text-xs text-slate-400 tabular-nums">${eTgt <= 0 && eTgtObj.selfInsurable ? (eHave > 0 ? `Early: Self-Insured (+${fmt0(eHave)})` : "Early: Self-Insured") : `Early: ${fmt0(eHave)}`}</div>`;
      }
      if (scenarioKey === "dis") {
        const dTgtObj = prof.tgts.disability || {};
        const dTgt = dTgtObj.targetSgd || 0;
        const dCalc = calcCappedDis(prof.portDis, prof.workDis, dTgtObj.combinedCapSgd || 0);
        const ok = dCalc.effTotal >= dTgt;
        return `<span class="${ok ? "text-emerald-300" : "text-rose-300"} font-semibold tabular-nums md:whitespace-nowrap">${ok ? "✅" : "⚠️"} ${fmt0(dCalc.effTotal)}/mo${dCalc.capped ? " (capped)" : ""}</span>
                <div class="text-xs text-slate-400 tabular-nums">${fmt0(prof.portDis)}/mo port • Care ${fmt0(prof.portLtc)}/mo</div>`;
      }
      const dthTgt = (prof.tgts.death && prof.tgts.death.targetSgd) || 0;
      const dthHave = prof.portDeath + (insPortableOnly ? 0 : prof.workDeath);
      const ok = dthHave >= dthTgt;
      return `<span class="${ok ? "text-emerald-300" : "text-rose-300"} font-semibold tabular-nums md:whitespace-nowrap">${ok ? "✅" : "⚠️"} ${fmt0(dthHave)}</span>
              <div class="text-xs text-slate-400 tabular-nums">${fmt0(prof.portDeath)} portable</div>`;
    };

    return `
      <!-- 1. Couple 4-Scenario Readiness Matrix (Table on Desktop, Cards on Mobile) -->
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h3 class="text-sm font-semibold text-slate-100">Couple Scenario Readiness Matrix</h3>
          <span class="text-xs text-slate-400">Open either partner for their full 2×2 scenario breakdown</span>
        </div>

        <!-- Desktop Table -->
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-xs border-collapse">
            <thead>
              <tr class="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
                <th class="text-left py-2 pr-3">Partner</th>
                <th class="text-left py-2 px-2">🏥 Hospital</th>
                <th class="text-left py-2 px-2">🎗️ Critical Illness</th>
                <th class="text-left py-2 px-2">🦽 Disability</th>
                <th class="text-left py-2 px-2">🏠 Death / Mortgage</th>
                <th class="text-right py-2 pl-2">Detail</th>
              </tr>
            </thead>
            <tbody>
              ${profiles.map(pr => {
                return `
                  <tr class="border-b border-slate-800/70 hover:bg-slate-800/30">
                    <td class="py-2.5 pr-3 font-bold text-slate-100 whitespace-nowrap">👤 ${escHtml_(pr.owner)}</td>
                    <td class="py-2.5 px-2">${cellFor(pr, "hosp")}</td>
                    <td class="py-2.5 px-2">${cellFor(pr, "ci")}</td>
                    <td class="py-2.5 px-2">${cellFor(pr, "dis")}</td>
                    <td class="py-2.5 px-2">${cellFor(pr, "death")}</td>
                    <td class="py-2.5 pl-2 text-right whitespace-nowrap">
                      ${pr.hasPolicies
                        ? `<button type="button" data-owner="${escHtml_(pr.owner)}" onclick="setInsOwner_(this.dataset.owner)" class="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold transition">Open 2×2 →</button>`
                        : `<button type="button" onclick="setTab_('docs')" class="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-semibold transition">Onboarding →</button>`}
                    </td>
                  </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>

        <!-- Mobile Partner Cards -->
        <div class="md:hidden space-y-2.5">
          ${profiles.map(pr => {
            return `
              <div class="rounded-lg fc-surface-2 border border-slate-800 p-3 space-y-2 text-xs">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-bold text-slate-100">👤 ${escHtml_(pr.owner)}</span>
                  ${pr.hasPolicies
                    ? `<button type="button" data-owner="${escHtml_(pr.owner)}" onclick="setInsOwner_(this.dataset.owner)" class="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 text-sky-300 font-semibold">Open 2×2 →</button>`
                    : `<button type="button" onclick="setTab_('docs')" class="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-300 font-semibold">Onboarding →</button>`}
                </div>
                <div class="grid grid-cols-2 gap-2.5 pt-1.5 border-t border-slate-800/70">
                  <div class="min-w-0 break-words"><div class="text-xs text-slate-400">🏥 Hospital</div>${cellFor(pr, "hosp")}</div>
                  <div class="min-w-0 break-words"><div class="text-xs text-slate-400">🎗️ Critical Illness</div>${cellFor(pr, "ci")}</div>
                  <div class="min-w-0 break-words"><div class="text-xs text-slate-400">🦽 Disability</div>${cellFor(pr, "dis")}</div>
                  <div class="min-w-0 break-words"><div class="text-xs text-slate-400">🏠 Death / Mortgage</div>${cellFor(pr, "death")}</div>
                </div>
              </div>`;
          }).join("")}
        </div>
      </div>

      ${missingOwners.length ? emptyState({
        icon: "📋",
        title: "Partner policies not loaded yet",
        body: `${missingOwners.map(m => escHtml_(m.owner)).join(", ")}: zero policy figures are assumed until schedules and CPF dashboards are uploaded.`,
        actionHtml: `<button type="button" onclick="setTab_('docs')" class="min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold bg-sky-700 hover:bg-sky-600 text-white transition">Open Partner Onboarding Checklist →</button>`
      }) : ""}

      <!-- 2. Shared Mortgage Stress-Test & Spousal Synergies -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        ${mortgageMeta ? `
        <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-3 shadow-sm shadow-black/25">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="text-xs text-slate-400 uppercase tracking-wider font-semibold">Shared Liability Check</div>
              <h3 class="text-base font-bold text-slate-100 mt-0.5">🏠 ${escHtml_(mortgageMeta.title)}</h3>
            </div>
            ${statusBadge(`<span class="tabular-nums">${fmt0(mortgageMeta.totalSgd)} Total</span>`, "info")}
          </div>
          <div class="text-xs font-medium text-slate-300">${escHtml_(mortgageMeta.verdict)}</div>
          <div class="space-y-1.5 text-xs">
            ${mortgageMeta.owner.split("|").map(s => s.trim()).filter(Boolean).map(coOwner => {
              const pr = summarizeOwner(coOwner);
              const diff = pr.portDeath - mortgageMeta.shareSgd;
              return `
                <div class="px-3 py-2 rounded-lg fc-surface-2 border border-slate-800 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <span class="text-slate-300 font-medium">${escHtml_(coOwner)} Share (${fmt0(mortgageMeta.shareSgd)})</span>
                  ${pr.hasPolicies
                    ? `<span class="font-semibold ${diff >= 0 ? "text-emerald-300" : "text-rose-300"}">${diff >= 0 ? `✅ ${fmt0(pr.portDeath)} portable (+${fmt0(diff)})` : `⚠️ ${fmt0(pr.portDeath)} portable (${fmt0(diff)})`}</span>`
                    : `<span class="text-amber-300 font-medium">CPF HPS Active (Verify Term)</span>`}
                </div>`;
            }).join("")}
          </div>
          <p class="text-xs text-slate-400 leading-relaxed">${escHtml_(mortgageMeta.note)}</p>
        </div>` : ""}

        ${synergyItems.length ? `
        <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 sm:p-5 space-y-3 shadow-sm shadow-black/25">
          <div>
            <div class="text-xs text-slate-400 uppercase tracking-wider font-semibold">Household Optimization</div>
            <h3 class="text-base font-bold text-slate-100 mt-0.5">🤝 Spousal Synergies &amp; Shared Cover</h3>
          </div>
          <div class="space-y-2.5 text-xs">
            ${synergyItems.map(syn => `
              <div class="p-3 rounded-lg fc-surface-2 border border-slate-800 space-y-1">
                <div class="font-bold text-slate-100">${escHtml_(syn.title)}</div>
                <div class="text-xs font-semibold text-violet-300">${escHtml_(syn.verdict)}</div>
                <p class="text-slate-400 leading-relaxed">${escHtml_(syn.note)}</p>
              </div>
            `).join("")}
          </div>
        </div>` : ""}
      </div>`;
  }

  // Ledger scope: individual policies + shared household policies
  const ledgerPolicies = resolvedOwner === "ALL"
    ? allPolicies
    : allPolicies.filter(p => p.owner === resolvedOwner || isJointPol(p));
  const verPolicies = ledgerPolicies.filter(p => p.verified);
  const grossCashYr = verPolicies.reduce((s, p) => s + p.cashPrem, 0);
  const cashBonusYr = verPolicies.reduce((s, p) => s + p.cashBonus, 0);
  const netCashYr = Math.max(0, grossCashYr - cashBonusYr);
  const medisaveYr = verPolicies.reduce((s, p) => s + p.medisavePrem, 0);
  const totalSurrenderVal = verPolicies.reduce((s, p) => s + p.surrenderVal, 0);
  const upcomingRenewals = verPolicies
    .filter(p => /^\d{4}-\d{2}-\d{2}$/.test(p.renewal))
    .sort((a, b) => a.renewal.localeCompare(b.renewal));
  const nextRen = upcomingRenewals[0] || null;

  // Reuse collectNextActions_ for Insurance deadline chips
  const insActionChips = collectNextActions_(wb)
    .filter(a => a.tab === "ins" && (!a.owner || resolvedOwner === "ALL" || a.owner === resolvedOwner));
  const urgentInsActions = insActionChips.filter(a => a.tone === "bad");

  // Multi-owner review status pills
  const reviewList = resolvedOwner === "ALL"
    ? owners.map(o => reviewByOwner[o]).filter(Boolean)
    : (reviewByOwner[resolvedOwner] ? [reviewByOwner[resolvedOwner]] : []);
  const fallbackReview = resolvedOwner === "ALL"
    ? (allMeta.find(m => m.kind === "review") || null)
    : (reviewByOwner[resolvedOwner] || null);
  const fallbackChips = (!insActionChips.length && fallbackReview && fallbackReview.note && !/^see missing docs/i.test(fallbackReview.note))
    ? fallbackReview.note.split("•").map(s => s.trim()).filter(Boolean).map(seg => ({
        tone: /within\s+1\s*mo|urgent/i.test(seg) ? "bad" : "warn",
        badge: /within\s+1\s*mo|urgent/i.test(seg) ? "Urgent" : "Plan",
        label: seg,
        owner: fallbackReview.owner || ""
      }))
    : [];
  const deadlineChips = insActionChips.length ? insActionChips : fallbackChips;

  // Top 4-tile KPI Strip computations
  const loadedOwners = owners.map(o => summarizeOwner(o)).filter(p => p.hasPolicies);
  const missingOwnersList = owners.filter(o => !summarizeOwner(o).hasPolicies);
  const isPartialCouple = resolvedOwner === "ALL" && missingOwnersList.length > 0 && loadedOwners.length > 0;
  const loadedOwnersLabel = loadedOwners.map(o => o.owner).join(" & ");
  const missingOwnersLabel = missingOwnersList.join(", ");
  const kpiOwnerName = resolvedOwner === "ALL"
    ? (loadedOwners[0] ? loadedOwners[0].owner : (owners[0] || ""))
    : resolvedOwner;
  const kpiProf = kpiOwnerName ? summarizeOwner(kpiOwnerName) : null;
  const portScore = countPortablePillars(kpiProf);

  let kpi1Value = `${portScore.ready}/${portScore.total} pillars ready`;
  let kpi1Tone = portScore.ready === portScore.total ? (urgentInsActions.length > 0 ? "warn" : "good") : (portScore.ready >= 4 ? "warn" : "bad");
  let kpi1Sub = portScore.ready === portScore.total
    ? (urgentInsActions.length > 0 ? `${urgentInsActions.length} urgent action${urgentInsActions.length > 1 ? "s" : ""} • 0 cover gaps` : "All 6 portable pillars covered")
    : `${portScore.total - portScore.ready} portable gap${portScore.total - portScore.ready > 1 ? "s" : ""} detected`;

  if (resolvedOwner === "ALL") {
    if (!loadedOwners.length) {
      kpi1Value = "0/6 pillars ready";
      kpi1Tone = "warn";
      kpi1Sub = "No partner policies loaded yet";
    } else if (missingOwnersList.length) {
      kpi1Tone = "warn";
      kpi1Sub = `${loadedOwners.length}/${owners.length} loaded • ${escHtml_(missingOwnersLabel)} pending`;
    }
  } else if (!kpiProf || !kpiProf.hasPolicies) {
    kpi1Value = "0/6 pillars ready";
    kpi1Tone = "warn";
    kpi1Sub = "Policy schedules pending upload";
  }

  const netCashMo = netCashYr / 12;
  const payPct = takeHomeMonthly > 0 ? (netCashMo / takeHomeMonthly) * 100 : null;
  const kpi2Sub = [
    payPct !== null ? `${payPct.toFixed(1)}% of pay` : `${fmt0(netCashYr)}/yr net`,
    `${fmt0(medisaveYr)}/yr MediSave`,
    totalSurrenderVal > 0 ? `SV S$${fmtShortK_(totalSurrenderVal)}` : ""
  ].filter(Boolean).join(" • ");

  const nextRenDays = nextRen ? daysUntil_(parseFlexDate_(nextRen.renewal)) : null;
  const kpi3Value = nextRen && nextRenDays !== null
    ? (nextRenDays === 0 ? "Today" : (nextRenDays > 0 ? `In ${nextRenDays}d` : `${Math.abs(nextRenDays)}d ago`))
    : "—";
  const kpi3Tone = (nextRenDays !== null && nextRenDays <= 30) || urgentInsActions.length > 0 ? "warn" : "neutral";
  const nextRenOwnerPrefix = (resolvedOwner === "ALL" && nextRen && nextRen.owner) ? `${escHtml_(nextRen.owner)}: ` : "";
  const kpi3Sub = nextRen
    ? `${nextRenOwnerPrefix}${escHtml_(nextRen.name.split("(")[0].trim())} • ${escHtml_(nextRen.renewal)}${urgentInsActions.length > 0 ? ` • ${urgentInsActions.length} urgent` : ""}`
    : "No upcoming dated renewals";

  let kpi4Value = "No Work Delta";
  let kpi4Tone = "neutral";
  let kpi4Sub = "100% portable cover";
  if (kpiProf && kpiProf.hasPolicies) {
    const workWardShort = kpiProf.workHosp ? (/private/i.test(kpiProf.workHosp) ? "Private" : kpiProf.workHosp.split("(")[0].trim()) : "";
    const portWardShort = kpiProf.portHosp ? (/a-ward/i.test(kpiProf.portHosp) ? "A-Ward" : kpiProf.portHosp.split("•")[0].trim()) : "None";
    const wardDelta = workWardShort ? `${workWardShort} → ${portWardShort}` : "";
    const tDisKpi = (kpiProf.tgts && kpiProf.tgts.disability) || {};
    const activeDis = calcCappedDis(kpiProf.portDis, kpiProf.workDis, tDisKpi.combinedCapSgd || 0, false).effTotal;
    const dropDis = Math.max(0, activeDis - kpiProf.portDis);
    const dropDeath = kpiProf.workDeath;
    const hasWorkDelta = Boolean(wardDelta || dropDis > 0 || dropDeath > 0);
    if (hasWorkDelta) {
      kpi4Value = insPortableOnly
        ? "Employer Off"
        : (dropDeath > 0 ? `-S$${fmtShortK_(dropDeath)} Life` : (wardDelta || "Work Delta"));
      kpi4Tone = insPortableOnly ? "warn" : "violet";
      kpi4Sub = [
        wardDelta,
        dropDis > 0 ? `DI -${fmt0(dropDis)}/mo` : "",
        dropDeath > 0 ? `Life -S$${fmtShortK_(dropDeath)}` : ""
      ].filter(Boolean).join(" • ");
    }
  }

  const sortedLedger = ledgerPolicies.slice().sort((a, b) =>
    (a.verified === b.verified ? String(a.renewal).localeCompare(String(b.renewal)) : (a.verified ? -1 : 1))
  );

  const layerToneFor = layer => layer === "Personal"
    ? "info"
    : layer === "Company"
      ? "warn"
      : layer === "Household"
        ? "good"
        : "violet";

  // Unified Playbook scoping (individual personal policies + shared household policies)
  const ownerPersonalPols = resolvedOwner === "ALL"
    ? verPolicies
    : verPolicies.filter(p => p.owner === resolvedOwner);
  const sharedPols = verPolicies.filter(p => isJointPol(p));
  const playbookScopePols = resolvedOwner === "ALL"
    ? verPolicies
    : (ownerPersonalPols.length ? verPolicies : sharedPols);
  const dedupContacts = buildDeduplicatedContacts(playbookScopePols);
  const hasWorkMed = ownerPersonalPols.some(p => p.layer === "Company" && p.hosp);
  const ciInsurers = Array.from(new Set(playbookScopePols.filter(p => p.eci > 0 || p.lci > 0 || p.dis > 0 || p.ltc > 0 || p.death > 0).map(p => p.insurer)));
  const playbookCues = detectClaimCues(kpiProf);

  LAST_PLAYBOOK_TEXT = [
    `EMERGENCY CLAIM SUMMARY (${resolvedOwner === "ALL" ? "Household" : resolvedOwner})`,
    `1) Hospital: ${hasWorkMed ? "Claim Employer Group Medical first (preserves personal no-claim discount). If using personal Shield, request Panel Pre-Auth / Letter of Guarantee." : "Request Panel Pre-Auth / Letter of Guarantee on personal Hospital Shield before admission."}`,
    `2) Critical Illness / Disability / Death: Notify ${ciInsurers.length ? ciInsurers.join(", ") : "insurers"} + Employer HR (if employed) + CPF Board.`,
    ...(playbookCues.hasTpd60 ? ["3) TPD 60-Day Rule: Exercise Disability Income Continuation of Coverage within 60 days of any Term TPD claim."] : []),
    ``,
    `24/7 HOTLINES:`,
    ...dedupContacts.map(c => `- ${c.contactPlain} (${c.policiesLabel})`),
    ``,
    `ACTIVE POLICIES:`,
    ...playbookScopePols.map(p => `- ${p.name} (${p.insurer} #${p.policyNo})`)
  ].join("\n");

  const playbookHtml = (resolvedOwner !== "ALL" && ownerPersonalPols.length === 0)
    ? `<div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5 text-xs text-slate-400 shadow-sm shadow-black/25">
         <div class="flex flex-wrap items-center justify-between gap-2">
           <strong class="text-slate-200 text-sm">🚨 Emergency Claim Playbook — ${escHtml_(resolvedOwner)}</strong>
           <button type="button" onclick="setTab_('docs')" class="min-h-[36px] px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white font-semibold transition">Open Missing Docs →</button>
         </div>
         <p class="leading-relaxed">Personal policy schedules for ${escHtml_(resolvedOwner)} are not uploaded yet.${sharedPols.length ? ` Shared property contacts (${sharedPols.map(p => escHtml_(p.name.split("(")[0].trim())).join(", ")}) are listed below.` : ""}</p>
         ${dedupContacts.length ? `
         <div class="p-3 rounded-lg fc-surface-2 border border-slate-800 space-y-2">
           <div class="font-bold text-amber-300">Shared Property Hotlines</div>
           <div class="space-y-2">${dedupContacts.map(c => `<div class="flex flex-wrap items-center gap-2">${c.contactHtml}<span class="text-slate-400">(${escHtml_(c.policiesLabel)})</span></div>`).join("")}</div>
         </div>` : ""}
       </div>`
    : `<div class="bg-slate-900 border border-rose-500/35 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
         <div class="flex items-center justify-between flex-wrap gap-2">
           <div>
             <h2 class="text-sm font-semibold text-rose-300">🚨 Emergency Claim Playbook${resolvedOwner !== "ALL" ? ` — ${escHtml_(resolvedOwner)}` : (isPartialCouple ? ` — ${escHtml_(loadedOwnersLabel)} &amp; Shared` : "")}</h2>
             <p class="text-xs text-slate-400">${isPartialCouple ? `Step-by-step claim order + hotlines (${escHtml_(missingOwnersLabel)} policies pending upload)` : "Step-by-step claim order + tap-to-call hotlines (positioned above ledger for fast crisis access)"}</p>
           </div>
           <button type="button" onclick="copyInsPlaybook(this)" class="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 transition">📋 Copy Partner Summary</button>
         </div>

         <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
           <div class="p-3 rounded-lg fc-surface-2 border border-slate-800 space-y-1.5">
             <div class="flex items-center justify-between gap-2">
               <span class="font-bold text-emerald-300">🏥 Hospital &amp; Surgery</span>
               ${insPortableOnly && hasWorkMed ? statusBadge("Step 1: Employed only", "warn") : ""}
             </div>
             ${hasWorkMed ? `<p class="text-slate-300 leading-relaxed ${insPortableOnly ? "opacity-60" : ""}"><strong>1. Employer Medical first${insPortableOnly ? " (skip if between jobs)" : ""}:</strong> Claim work medical before personal Shield to protect your 20% no-claim discount.</p>` : ""}
             <p class="text-slate-300 leading-relaxed"><strong>${hasWorkMed ? "2." : "1."} Personal Shield Pre-Auth:</strong> Request a <strong>Letter of Guarantee / Pre-Authorization</strong> via panel specialists or restructured A-Ward so co-pay stays capped at 5% (max S$3,000/yr).</p>
           </div>

           <div class="p-3 rounded-lg fc-surface-2 border border-slate-800 space-y-1.5">
             <div class="font-bold text-sky-300">🎗️ Critical Illness • 🦽 Disability • 🏠 Death</div>
             <p class="text-slate-300 leading-relaxed"><strong>Critical Illness / Disability:</strong> Obtain specialist diagnosis report and file directly with <strong>${ciInsurers.length ? escHtml_(ciInsurers.join(" / ")) : "your insurer"}</strong>${!insPortableOnly && hasWorkMed ? " + Employer HR (Group Disability)" : ""}.</p>
             <p class="text-slate-300 leading-relaxed"><strong>Death / TPD:</strong> Notify personal Term/Whole Life insurer, <strong>CPF Board</strong> (DPS &amp; CPF Nomination), and Employer HR (Group Life / Survivor Income Benefit).</p>
             ${playbookCues.hasTpd60 ? `<p class="text-amber-300 leading-relaxed"><strong>⏱️ TPD 60-Day Continuation:</strong> Exercise Disability Income Continuation within 60 days of a Term TPD payout (no medical check).</p>` : ""}
           </div>
         </div>

         <div class="p-3 rounded-lg fc-surface-2 border border-slate-800 space-y-2 text-xs">
           <div class="font-bold text-amber-300">24/7 Hotlines &amp; Servicing Contacts (Tap to Call / Email)</div>
           <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-slate-300">
             ${dedupContacts.map(c => `
               <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                 ${c.contactHtml}
                 <span class="text-xs text-slate-400 break-words">(${escHtml_(c.policiesLabel)})</span>
               </div>`).join("")}
           </div>
         </div>
       </div>`;

  const ownerOpts = [...owners, "ALL"];
  const profileSection = insProf ? `
    <div class="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 text-xs space-y-2 shadow-sm shadow-black/25">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5 tabular-nums">
          <span class="text-slate-400 font-semibold uppercase tracking-wider mr-1">Life-Stage &amp; Horizon</span>
          ${insProf.horizonAge > 0 ? statusBadge(`Horizon: Age ${insProf.horizonAge}`, "info") : ""}
          ${insProf.fiDropTarget > 0 ? statusBadge(`Drop DI at S$${fmtShortK_(insProf.fiDropTarget)} FI`, "violet") : ""}
          ${insProf.parentsMonthly > 0 ? statusBadge(`Parents: ${fmt0(insProf.parentsMonthly)}/mo`, "neutral") : ""}
          ${insProf.romDate ? statusBadge(`💍 ROM ${escHtml_(insProf.romDate)}`, "info") : ""}
          ${insProf.partnerDate ? statusBadge(`🤝 Onboarding ${escHtml_(insProf.partnerDate)}`, "warn") : ""}
          ${insProf.childDate ? statusBadge(`👶 Child ${escHtml_(insProf.childDate)}`, "neutral") : ""}
        </div>
        <div class="flex items-center gap-1.5">
          ${insProf.lastReviewed ? statusBadge(`Assumptions ${escHtml_(insProf.lastReviewed)}`, insProf.isStale ? "warn" : "good") : ""}
          ${insProf.isStale ? statusBadge("Review &gt;12mo", "warn") : ""}
        </div>
      </div>
      <details class="text-slate-400">
        <summary class="cursor-pointer hover:text-slate-200 font-medium select-none">Profile &amp; Self-Insurance Preferences (${escHtml_(insProf.wardPref || "Summary")})</summary>
        <div class="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2 pl-2 border-l-2 border-slate-800 text-slate-300">
          ${insProf.maritalNotes ? `<div><strong class="text-slate-200">Household:</strong> ${escHtml_(insProf.maritalNotes)}</div>` : ""}
          ${insProf.healthNotes ? `<div><strong class="text-slate-200">Health:</strong> ${escHtml_(insProf.healthNotes)}</div>` : ""}
          ${insProf.careerNotes ? `<div><strong class="text-slate-200">Career:</strong> ${escHtml_(insProf.careerNotes)}</div>` : ""}
          ${insProf.retireNote ? `<div><strong class="text-slate-200">Horizon Plan:</strong> ${escHtml_(insProf.retireNote)}</div>` : ""}
          ${insProf.hospPrefNote ? `<div class="md:col-span-2"><strong class="text-slate-200">Care Preference:</strong> ${escHtml_(insProf.hospPrefNote)}</div>` : ""}
        </div>
      </details>
    </div>` : "";

  return `
    <!-- Unified Compact Toolbar (Owner + Active Today / If Left Job Mode) + Deadline Chips -->
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-3 sm:p-4 space-y-2.5 shadow-sm shadow-black/25">
      <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2">
        ${segmentedControl({
          ariaLabel: "Insurance owner view",
          onClickFn: "setInsOwner_",
          active: resolvedOwner,
          fullWidthMobile: true,
          options: ownerOpts.map(o => ({
            id: o,
            label: o === "ALL" ? "🏠 Couple &amp; Shared" : `👤 ${escHtml_(o)}`
          }))
        })}
        ${segmentedControl({
          ariaLabel: "Coverage portability mode",
          onClickFn: "setInsPortable_",
          active: insPortableOnly ? "portable" : "active",
          fullWidthMobile: true,
          options: [
            { id: "active",   label: "💼 Active Today" },
            { id: "portable", label: "🛡️ If Left Job" }
          ]
        })}
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span><span class="text-emerald-300">●</span> Portable (Personal / CPF)</span>
          <span class="${insPortableOnly ? "opacity-45 line-through" : ""}"><span class="text-sky-300">●</span> Employer (Non-Portable)</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          ${reviewList.map(r => statusBadge(`${escHtml_(r.owner)}: ${escHtml_(r.verdict || r.title)}`, /pending/i.test(r.verdict) ? "warn" : "good")).join("")}
        </div>
      </div>

      ${deadlineChips.length ? `
      <div class="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-800/70">
        <span class="text-xs font-semibold text-amber-300 mr-1">📌 Deadlines:</span>
        ${deadlineChips.map(c => {
          const t = getTone_(c.tone);
          const ownerPrefix = (resolvedOwner === "ALL" && c.owner) ? `${escHtml_(c.owner)}: ` : "";
          const idJs = c.id ? String(c.id).replace(/\\/g, "\\\\").replace(/'/g, "\\'") : "";
          const tipAttr = escHtml_(c.hint || c.label || "");
          return `<span title="${tipAttr}" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs ${t.bg} ${t.border} text-slate-200 max-w-full">
            ${statusBadge(escHtml_(c.badge), c.tone)}
            <span class="truncate">${ownerPrefix}${escHtml_(c.label)}</span>
            ${idJs ? `<button type="button" onclick="ackAction_('${idJs}')" title="Mark done (Undo anytime)" aria-label="Mark ${escHtml_(c.label)} done" class="ml-0.5 px-1.5 py-0.5 rounded bg-slate-900/60 hover:bg-emerald-500/20 text-slate-300 hover:text-emerald-300 font-bold leading-none transition">✓</button>` : ""}
          </span>`;
        }).join("")}
      </div>` : ""}
    </div>

    <!-- Top 4-Tile KPI Strip -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      ${kpi({
        label: isPartialCouple ? `Portable-Only (${escHtml_(kpiOwnerName)} only)` : "Portable-Only Verdict",
        value: kpi1Value,
        valueTone: kpi1Tone,
        sub: kpi1Sub,
        tone: kpi1Tone
      })}
      ${kpi({
        label: isPartialCouple ? `Net Cash (${escHtml_(loadedOwnersLabel)} + Shared)` : "Net Cash Cost / Mo",
        value: `${fmt0(netCashMo)}/mo`,
        valueTone: "info",
        sub: kpi2Sub,
        tone: "info"
      })}
      ${kpi({
        label: "Next Renewal / Deadline",
        value: kpi3Value,
        valueTone: kpi3Tone === "warn" ? "warn" : "",
        sub: kpi3Sub,
        tone: kpi3Tone
      })}
      ${kpi({
        label: (resolvedOwner === "ALL" && kpiOwnerName) ? `If ${escHtml_(kpiOwnerName)} Left Job` : "If You Left Your Job",
        value: kpi4Value,
        valueTone: kpi4Tone,
        sub: kpi4Sub,
        tone: kpi4Tone
      })}
    </div>

    ${profileSection}

    <!-- Main Coverage Content (Individual 2x2 Scenarios vs. Couple Overview) -->
    ${resolvedOwner === "ALL" ? renderCoupleOverview() : renderIndividualScenarios(resolvedOwner)}

    <!-- Emergency Claim Playbook & Contacts (Elevated Above Ledger) -->
    ${playbookHtml}

    <!-- Full Policy Ledger & Annual Renewal Calendar (Collapsed on Mobile <768px) -->
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-semibold text-slate-100">${isPartialCouple ? `${escHtml_(loadedOwnersLabel)} &amp; Shared Policies (${sortedLedger.length} loaded — Partner Pending)` : "Full Policy Ledger &amp; Annual Renewal Calendar"}</h2>
          <p class="text-xs text-slate-400">${isPartialCouple ? `Totals below reflect ${escHtml_(loadedOwnersLabel)} + shared policies only (${escHtml_(missingOwnersLabel)} not loaded yet) • Sorted by renewal date` : "Sorted by upcoming renewal date"}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          <span class="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">Net Cash: <strong class="text-emerald-300">${fmt0(netCashMo)}/mo</strong> <span class="text-slate-400">(${fmt0(netCashYr)}/yr)</span></span>
          <span class="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">Gross: <strong>${fmt0(grossCashYr)}/yr</strong></span>
          <span class="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">MediSave: <strong class="text-sky-300">${fmt0(medisaveYr)}/yr</strong></span>
          ${totalSurrenderVal > 0 ? `<span class="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200">Surrender Val: <strong class="text-violet-300">${fmt0(totalSurrenderVal)}</strong></span>` : ""}
        </div>
      </div>

      <!-- Desktop 4-Col Table -->
      <div class="hidden md:block">
        <table class="w-full text-xs border-collapse">
          <thead>
            <tr class="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
              <th class="text-left py-2 pr-3 w-[24%]">Policy &amp; Layer</th>
              <th class="text-left py-2 px-2">Key Coverage</th>
              <th class="text-right py-2 px-2 w-[17%]">Annual Cost &amp; SV</th>
              <th class="text-left py-2 pl-3 w-[19%]">Renewal &amp; Expiry</th>
            </tr>
          </thead>
          <tbody>
            ${sortedLedger.map(p => {
              const expLines = formatExpiryLines(p.expiry);
              return `
              <tr class="border-b border-slate-800/70 align-top ${p.verified ? "" : "opacity-75"}">
                <td class="py-2.5 pr-3">
                  <div class="font-semibold text-slate-100">${escHtml_(p.name)}</div>
                  <div class="text-xs text-slate-400 mt-0.5">${escHtml_(p.insurer)} • ${escHtml_(p.policyNo)} (${escHtml_(p.owner)})</div>
                  <div class="mt-1 flex flex-wrap items-center gap-1">
                    ${statusBadge(escHtml_(p.layer), layerToneFor(p.layer))}
                    ${p.surrenderVal > 0 ? statusBadge(`<span class="tabular-nums">SV S$${fmtShortK_(p.surrenderVal)}</span>`, "violet") : ""}
                  </div>
                </td>
                <td class="py-2.5 px-2 text-slate-300 leading-relaxed">${escHtml_(p.coverage)}</td>
                <td class="py-2.5 px-2 text-right tabular-nums whitespace-nowrap">
                  ${p.verified && p.netCashPrem > 0
                    ? `<div class="font-semibold ${p.cashBonus > 0 ? "text-emerald-300" : "text-slate-100"}">${fmt(p.netCashPrem)}</div>
                       <div class="text-xs text-slate-400">${p.cashBonus > 0 ? `Gross ${fmt0(p.cashPrem)} − ${fmt0(p.cashBonus)}` : "Cash"}</div>`
                    : ""}
                  ${p.verified && p.medisavePrem > 0
                    ? `<div class="font-semibold text-sky-300">${fmt(p.medisavePrem)}</div>
                       <div class="text-xs text-slate-400">MediSave</div>`
                    : ""}
                  ${p.verified && p.netCashPrem === 0 && p.medisavePrem === 0 ? `<div class="text-slate-300">S$0</div><div class="text-xs text-slate-400">${escHtml_(p.funding)}</div>` : ""}
                  ${!p.verified ? `<div class="text-slate-400">—</div>` : ""}
                </td>
                <td class="py-2.5 pl-3 tabular-nums">
                  <div class="font-semibold ${p.verified ? "text-amber-300" : "text-slate-400"} whitespace-nowrap">${p.verified ? escHtml_(p.renewal) : "Pending Doc"}</div>
                  <div class="text-xs text-slate-400 mt-0.5 space-y-0.5">
                    ${expLines.map(l => `<div>${escHtml_(l)}</div>`).join("")}
                  </div>
                </td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>

      <!-- Mobile Collapsible Policy Ledger (< 768px) -->
      <details class="md:hidden space-y-2.5">
        <summary class="min-h-[44px] flex items-center justify-between gap-2 px-3 py-2 rounded-lg fc-surface-2 border border-slate-800 text-xs font-semibold text-slate-200 cursor-pointer select-none">
          <span>Show ${isPartialCouple ? `${escHtml_(loadedOwnersLabel)} &amp; shared` : "all"} ${sortedLedger.length} policies &amp; renewal dates</span>
          <span class="text-slate-400 font-normal tabular-nums">${nextRen ? `Next: ${escHtml_(nextRen.renewal)}` : ""}</span>
        </summary>
        <div class="space-y-2.5 pt-2">
          ${sortedLedger.map(p => {
            const expLines = formatExpiryLines(p.expiry);
            const costPill = !p.verified
              ? `<span class="text-slate-400">Pending Doc</span>`
              : p.netCashPrem > 0
                ? `<span class="font-semibold ${p.cashBonus > 0 ? "text-emerald-300" : "text-slate-100"}">${fmt(p.netCashPrem)}/yr net${p.cashBonus > 0 ? ` <span class="text-slate-400 font-normal">(${fmt0(p.cashPrem)} − ${fmt0(p.cashBonus)})</span>` : ""}</span>`
                : p.medisavePrem > 0
                  ? `<span class="font-semibold text-sky-300">${fmt(p.medisavePrem)}/yr MediSave</span>`
                  : `<span class="text-slate-400">S$0 (${escHtml_(p.funding)})</span>`;
            return `
            <div class="rounded-lg fc-surface-2 border border-slate-800 p-3 space-y-2 text-xs ${p.verified ? "" : "opacity-75"}">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-semibold text-slate-100">${escHtml_(p.name)}</div>
                  <div class="text-xs text-slate-400">${escHtml_(p.insurer)} • ${escHtml_(p.policyNo)} (${escHtml_(p.owner)})</div>
                </div>
                <div class="flex flex-col items-end gap-1 shrink-0">
                  ${statusBadge(escHtml_(p.layer), layerToneFor(p.layer))}
                  ${p.surrenderVal > 0 ? statusBadge(`<span class="tabular-nums">SV S$${fmtShortK_(p.surrenderVal)}</span>`, "violet") : ""}
                </div>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 tabular-nums pt-1 border-t border-slate-800/70">
                ${costPill}
                <span class="font-semibold ${p.verified ? "text-amber-300" : "text-slate-400"}">Renews: ${p.verified ? escHtml_(p.renewal) : "Pending"}</span>
              </div>
              <div class="text-xs text-slate-400">Expiry: ${expLines.map(l => escHtml_(l)).join(" • ")}</div>
              <p class="text-xs text-slate-300 leading-relaxed">${escHtml_(p.coverage)}</p>
            </div>`;
          }).join("")}
        </div>
      </details>
    </div>`;
}
