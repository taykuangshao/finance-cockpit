function setInvView_(v) { activeInvView = v; renderApp(); }
function setInvCategory_(cat) { activeInvCategory = cat; renderApp(); }
function setInvWrapper_(w) { activeInvWrapper = w; renderApp(); }

/* 7. Investments Tab (2-View: Portfolio 100% | Strategy & Theses) */
function renderInvestmentsTab(wb) {
  const rules = (wb && wb.cardRules) || [];
  const profRow = rules.find(r => r.shortName === "__INVPROF__") || null;

  const [empCapRaw = "25", coreTgtRaw = "70"] = String((profRow && profRow.deadline) || "25|70").split("|");
  const prof = {
    benchmark: profRow ? String(profRow.fullName || "VALL") : "VALL",
    positionsAsOf: profRow ? String(profRow.bank || "") : "",
    lastReviewed: profRow ? String(profRow.last4 || "") : "",
    exemptTickers: profRow ? String(profRow.rewardType || "").split("|").map(s => s.trim().toUpperCase()).filter(Boolean) : [],
    pickHardCapPct: profRow ? (Number(profRow.minSpend) || 15) : 15,
    pickStartPct: profRow ? (Number(profRow.cap) || 5) : 5,
    usEstateThresholdUsd: profRow ? (Number(profRow.annualFee) || 60000) : 60000,
    employerCapPct: parseFloat(empCapRaw) || 25,
    coreTargetPct: parseFloat(coreTgtRaw) || 70,
    employerPolicy: profRow ? String(profRow.verdict || "") : ""
  };

  const thesesMap = {};
  const thesesList = rules.filter(r => r.shortName === "__INVTHESIS__").map(r => {
    const [domicile = "", currency = "USD"] = String(r.rewardType || "").split("|");
    const [whyOwn = "", kpisRaw = "", sellTrigger = "", lastReviewed = ""] = String(r.rule || "").split("||");
    const item = {
      ticker: String(r.fullName || "").trim(),
      name: String(r.bank || "").trim(),
      category: String(r.last4 || "pick").trim().toLowerCase(),
      domicile: domicile.trim(),
      currency: currency.trim() || "USD",
      status: String(r.bonusRate || "Watch").trim(),
      deadline: String(r.deadline || "").trim(),
      horizon: String(r.verdict || "").trim(),
      whyOwn: whyOwn.trim(),
      kpis: kpisRaw ? kpisRaw.split(";").map(s => s.trim()).filter(Boolean) : [],
      sellTrigger: sellTrigger.trim(),
      lastReviewed: lastReviewed.trim()
    };
    if (item.ticker) thesesMap[item.ticker.toUpperCase()] = item;
    return item;
  });

  const holdings = rules.filter(r => r.shortName === "__INVHOLD__").map(r => {
    const [category = "pick", domicile = "", currency = "USD"] = String(r.rewardType || "").split("|");
    const [qtyStr = "0", costStr = "0", closeStr = "0", fxStr = "1"] = String(r.bonusRate || "").split("|");
    const [wtStr = "0", pnlPctStr = "0"] = String(r.deadline || "").split("|");
    const [divStr = "0", realStr = "0", totPnlStr = "0"] = String(r.verdict || "").split("|");
    const ticker = String(r.fullName || "").trim();
    const thesis = thesesMap[ticker.toUpperCase()] || null;
    const fx = Number(fxStr) || 1;
    const valueSgd = Number(r.minSpend) || 0;
    return {
      ticker,
      name: String(r.bank || "").trim(),
      account: String(r.last4 || "").trim(),
      category: (category || (thesis && thesis.category) || "pick").trim().toLowerCase(),
      domicile: (domicile || (thesis && thesis.domicile) || "").trim().toUpperCase(),
      currency: (currency || (thesis && thesis.currency) || "USD").trim().toUpperCase(),
      qty: Number(qtyStr) || 0,
      costPrice: Number(costStr) || 0,
      closePrice: Number(closeStr) || 0,
      fx,
      valueSgd,
      costBasisSgd: Number(r.cap) || 0,
      unrealizedPnlSgd: Number(r.annualFee) || 0,
      weightPct: Number(wtStr) || 0,
      unrealizedPnlPct: Number(pnlPctStr) || 0,
      netDivSgd: Number(divStr) || 0,
      realizedPnlSgd: Number(realStr) || 0,
      totalPnlSgd: Number(totPnlStr) || 0,
      valueUsdApprox: currency.trim().toUpperCase() === "USD" && fx > 0 ? (valueSgd / fx) : 0,
      thesis
    };
  }).sort((a, b) => b.valueSgd - a.valueSgd);

  const indexOptions = rules.filter(r => r.shortName === "__INVINDEX__").map(r => {
    const [domicile = "", currency = ""] = String(r.rewardType || "").split("|");
    return {
      ticker: String(r.fullName || "").trim(),
      name: String(r.bank || "").trim(),
      wrapper: String(r.last4 || "").trim(),
      domicile: domicile.trim(),
      currency: currency.trim(),
      status: String(r.bonusRate || "").trim(),
      terPct: Number(r.minSpend) || 0,
      platformFeePct: Number(r.cap) || 0,
      dwtDragPct: Number(r.annualFee) || 0,
      allInDragPct: parseFloat(String(r.deadline || "0")) || 0,
      coverage: String(r.verdict || "").trim(),
      verdict: String(r.rule || "").trim()
    };
  });

  const rulebook = rules.filter(r => r.shortName === "__INVRULE__").map(r => ({
    id: String(r.fullName || "").trim(),
    origin: String(r.bank || "").trim(),
    rule: String(r.verdict || "").trim(),
    why: String(r.rule || "").trim()
  }));

  const scorecard = rules.filter(r => r.shortName === "__INVSCORE__").map(r => {
    const [ccyPart = "USD", benchPart = ""] = String(r.rewardType || "USD").split("|");
    return {
      ticker: String(r.fullName || "").trim(),
      verdict: String(r.bank || "").trim(),
      confidence: String(r.last4 || "").trim(),
      currency: ccyPart.trim() || "USD",
      benchTicker: (benchPart || "").trim() || prof.benchmark,
      date: String(r.bonusRate || r.deadline || "").trim(),
      priceAtVerdict: Number(r.minSpend) || 0,
      benchAtVerdict: Number(r.cap) || 0,
      reason: String(r.verdict || "").trim(),
      flipCondition: String(r.rule || "").trim()
    };
  });

  if (!holdings.length && !indexOptions.length && !thesesList.length) {
    return sectionCard({
      title: "📈 Equities",
      subtitle: "No investment holdings synced for this workbook scope yet.",
      bodyHtml: `
        <div class="rounded-xl bg-slate-950/60 border border-slate-800 p-5 text-center space-y-3">
          <p class="text-xs text-slate-300 leading-relaxed max-w-md mx-auto">
            Investment positions, written theses, and index fund comparisons are tracked on the Personal scope.
          </p>
          ${selectedScope !== "personal" ? `
          <button type="button" onclick="setScope_('personal')" class="min-h-[44px] px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-xs font-semibold transition">
            Switch to Personal Scope
          </button>` : `
          <p class="text-xs text-slate-400">Run your monthly investment sync to populate Holdings and Theses.</p>`}
        </div>`
    });
  }

  // Portfolio totals & category splits
  const totalVal = holdings.reduce((s, h) => s + h.valueSgd, 0);
  const totalCost = holdings.reduce((s, h) => s + h.costBasisSgd, 0);
  const totalUnreal = holdings.reduce((s, h) => s + h.unrealizedPnlSgd, 0);
  const totalUnrealPct = totalCost > 0 ? (totalUnreal / totalCost) * 100 : 0;

  const coreHoldings = holdings.filter(h => h.category === "core");
  const coreIbkrVal = coreHoldings.filter(h => !h.account.toUpperCase().includes("SRS")).reduce((s, h) => s + h.valueSgd, 0);
  const coreSrsVal = coreHoldings.filter(h => h.account.toUpperCase().includes("SRS")).reduce((s, h) => s + h.valueSgd, 0);
  const coreTotalVal = coreIbkrVal + coreSrsVal;
  const coreCost = coreHoldings.reduce((s, h) => s + h.costBasisSgd, 0);
  const coreUnreal = coreHoldings.reduce((s, h) => s + h.unrealizedPnlSgd, 0);
  const coreUnrealPct = coreCost > 0 ? (coreUnreal / coreCost) * 100 : 0;

  const employerHoldings = holdings.filter(h => h.category === "employer");
  const employerVal = employerHoldings.reduce((s, h) => s + h.valueSgd, 0);
  const pickHoldings = holdings.filter(h => h.category === "pick");
  const pickVal = pickHoldings.reduce((s, h) => s + h.valueSgd, 0);
  const pickCost = pickHoldings.reduce((s, h) => s + h.costBasisSgd, 0);
  const pickUnreal = pickHoldings.reduce((s, h) => s + h.unrealizedPnlSgd, 0);
  const pickUnrealPct = pickCost > 0 ? (pickUnreal / pickCost) * 100 : 0;

  const corePct = totalVal > 0 ? (coreTotalVal / totalVal) * 100 : 0;
  const employerPct = totalVal > 0 ? (employerVal / totalVal) * 100 : 0;
  const pickPct = totalVal > 0 ? (pickVal / totalVal) * 100 : 0;

  // Liquid Equities (excluding locked SRS) for employer cap comparison
  const liquidEquitiesVal = Math.max(0, totalVal - coreSrsVal);
  const employerLiquidPct = liquidEquitiesVal > 0 ? (employerVal / liquidEquitiesVal) * 100 : 0;
  const employerOverCapSgd = Math.max(0, employerVal - liquidEquitiesVal * (prof.employerCapPct / 100));

  // Largest non-employer pick
  const largestPick = pickHoldings.length ? pickHoldings[0] : null;
  const largestPickPct = largestPick && totalVal > 0 ? (largestPick.valueSgd / totalVal) * 100 : 0;

  // US-Situs estate-tax exposure (strictly domicile === "US")
  const usSitusHoldings = holdings.filter(h => h.domicile === "US");
  const usSitusUsd = usSitusHoldings.reduce((s, h) => s + h.valueUsdApprox, 0);
  const usSitusSgd = usSitusHoldings.reduce((s, h) => s + h.valueSgd, 0);
  const usEstateOver = usSitusUsd > prof.usEstateThresholdUsd;
  const usEstateOverUsd = Math.max(0, usSitusUsd - prof.usEstateThresholdUsd);

  // Weighted all-in drag across held Core Index funds
  const idxByTicker = {};
  indexOptions.forEach(o => { idxByTicker[o.ticker.toUpperCase()] = o; });
  let coreWeightedDragNum = 0;
  let coreWeightedTerNum = 0;
  let coreMatchedVal = 0;
  coreHoldings.forEach(h => {
    const m = idxByTicker[h.ticker.toUpperCase()];
    if (m && h.valueSgd > 0) {
      coreWeightedDragNum += h.valueSgd * m.allInDragPct;
      coreWeightedTerNum += h.valueSgd * m.terPct;
      coreMatchedVal += h.valueSgd;
    }
  });
  const weightedCoreDrag = coreMatchedVal > 0 ? (coreWeightedDragNum / coreMatchedVal) : 0;
  const weightedCoreTer = coreMatchedVal > 0 ? (coreWeightedTerNum / coreMatchedVal) : 0;

  // Actionable alerts (rendered as a compact 1-line expandable strip on Portfolio view)
  const alerts = [];
  const exitHoldings = holdings.filter(h => h.thesis && h.thesis.status.toLowerCase() === "exit");
  exitHoldings.forEach(h => {
    alerts.push({
      tone: "bad",
      short: `Exit ${h.ticker} (${fmtShortK_(h.valueSgd)})`,
      title: `Exit Triggered: ${h.ticker} (${fmt0(h.valueSgd)})`,
      detail: h.thesis.sellTrigger || h.thesis.whyOwn || `Marked for exit into ${prof.benchmark}.`
    });
  });
  if (employerVal > 0 && employerLiquidPct > prof.employerCapPct) {
    alerts.push({
      tone: "warn",
      short: `Employer ${employerLiquidPct.toFixed(0)}% vs ${prof.employerCapPct.toFixed(0)}% cap`,
      title: `Employer Concentration: ${employerLiquidPct.toFixed(1)}% of Liquid Equities (~${fmtShortK_(employerOverCapSgd)} over ${prof.employerCapPct.toFixed(0)}% cap)`,
      detail: `Liquid Equities = ${fmtShortK_(liquidEquitiesVal)} (excl. locked SRS). ${prof.employerPolicy || `Trim systematically into ${prof.benchmark}.`}`
    });
  }
  if (usEstateOver) {
    alerts.push({
      tone: "warn",
      short: `US Estate US$${Math.round(usSitusUsd / 1000).toLocaleString("en-US")}k > US$${(prof.usEstateThresholdUsd / 1000).toFixed(0)}k`,
      title: `US Estate-Tax Exposure: US$${Math.round(usSitusUsd / 1000).toLocaleString("en-US")}k (US$${Math.round(usEstateOverUsd / 1000).toLocaleString("en-US")}k over US$${(prof.usEstateThresholdUsd / 1000).toFixed(0)}k cap)`,
      detail: `US-domiciled holdings (${usSitusHoldings.map(h => h.ticker).join(", ")}, ${fmt0(usSitusSgd)}) face up to 40% US estate tax above US$${(prof.usEstateThresholdUsd / 1000).toFixed(0)}k for non-resident aliens. Irish UCITS ETFs carry 0% US estate tax.`
    });
  }
  if (largestPick && largestPickPct > prof.pickHardCapPct) {
    alerts.push({
      tone: "bad",
      short: `${largestPick.ticker} ${largestPickPct.toFixed(0)}% > ${prof.pickHardCapPct}% cap`,
      title: `Pick Cap Breach: ${largestPick.ticker} at ${largestPickPct.toFixed(1)}% (Hard Cap: ${prof.pickHardCapPct}%)`,
      detail: "Exceeds single-pick sizing guardrail."
    });
  }

  // Sub-view toggle bar (mirrors Cards Tap Guide | Card Lab) + Scope/Freshness header
  const headerBarHtml = `
    <div class="bg-slate-900/80 border border-slate-800 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div class="space-y-1 min-w-0">
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <span class="font-semibold text-slate-100">📈 Equities</span>
          ${prof.positionsAsOf ? statusBadge(`Statement ${prof.positionsAsOf}`, "info") : ""}
          ${prof.lastReviewed ? statusBadge(`Reviewed ${prof.lastReviewed}`, "neutral") : ""}
        </div>
        <div class="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span>IBKR + SRS · New cash → <strong class="text-slate-200">${escHtml_(prof.benchmark)}</strong> · 0% SG Cap Gains Tax</span>
          <span>·</span>
          <span>Cash, SSB, CPF &amp; live prices in <button type="button" onclick="setTab_('nw')" class="text-sky-400 hover:underline font-medium">Wealth →</button></span>
        </div>
      </div>
      ${segmentedControl({
        ariaLabel: "Investments view",
        onClickFn: "setInvView_",
        active: activeInvView,
        className: "w-full sm:w-auto shrink-0",
        options: [
          { id: "portfolio", label: "💼 Portfolio" },
          {
            id: "strategy",
            label: "🎯 Strategy & Theses",
            badgeHtml: exitHoldings.length
              ? `<span class="ml-1 px-1.5 py-0.5 rounded-full text-xs font-bold leading-none bg-rose-500/25 text-rose-200">${exitHoldings.length}</span>`
              : ""
          }
        ]
      })}
    </div>`;

  // Shared status helpers
  const thesisStatusTone_ = st => {
    const lo = String(st || "").toLowerCase();
    if (lo === "exit") return "bad";
    if (lo === "trim" || lo === "watch") return "warn";
    if (lo === "core" || lo === "hold") return "good";
    return "neutral";
  };

  const thesisStatusMeta_ = st => {
    const lo = String(st || "").toLowerCase();
    if (lo === "exit") return { label: "Exit", longLabel: "Thesis Broken · Exit", tone: "bad", priority: 0, cardCls: "border-rose-500/45 border-l-4 border-l-rose-500 bg-rose-500/[0.04]" };
    if (lo === "trim") return { label: "Trim", longLabel: "Trim", tone: "warn", priority: 1, cardCls: "border-amber-500/35 border-l-4 border-l-amber-500 bg-slate-950/60" };
    if (lo === "watch") return { label: "Watch", longLabel: "Watch", tone: "warn", priority: 2, cardCls: "border-slate-800 border-l-4 border-l-amber-400/70 bg-slate-950/60" };
    if (lo === "hold") return { label: "Hold", longLabel: "Intact · Hold", tone: "good", priority: 3, cardCls: "border-slate-800 border-l-4 border-l-emerald-500/80 bg-slate-950/60" };
    if (lo === "core") return { label: "Core", longLabel: "Core Index", tone: "good", priority: 4, cardCls: "border-slate-800 bg-slate-950/60" };
    return { label: "Unreviewed", longLabel: "Unreviewed", tone: "neutral", priority: 3, cardCls: "border-slate-800 border-l-4 border-l-slate-600 bg-slate-950/60" };
  };

  const catLabel_ = c => c === "core" ? "Core" : (c === "employer" ? "Employer" : "Pick");
  const catBadgeCls_ = c => c === "core"
    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
    : (c === "employer"
      ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
      : "bg-violet-500/15 text-violet-300 border-violet-500/30");

  // =========================================================================
  // VIEW 1: PORTFOLIO (100% Unified Holdings + Top Mix & Guardrails)
  // =========================================================================
  if (activeInvView !== "strategy") {
    const hasBadAlert = alerts.some(a => a.tone === "bad");
    const stripTone = hasBadAlert ? getTone_("bad") : getTone_("warn");
    const actionStripHtml = alerts.length ? `
      <details class="group bg-slate-900 border ${stripTone.border} border-l-4 ${stripTone.left} rounded-xl overflow-hidden shadow-sm">
        <summary class="summary-no-caret cursor-pointer list-none px-3.5 py-2.5 hover:bg-slate-800/40 transition flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
            <span class="font-semibold ${stripTone.text} shrink-0">${hasBadAlert ? "🚨" : "⚠️"} ${alerts.length} Action${alerts.length > 1 ? "s" : ""}:</span>
            <span class="text-slate-200 truncate">${alerts.map(a => escHtml_(a.short)).join(" · ")}</span>
          </div>
          <span class="text-xs text-slate-400 shrink-0 inline-flex items-center gap-1">
            <span>Details</span>
            <span class="text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true">▾</span>
          </span>
        </summary>
        <div class="p-3 pt-2 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-2.5">
          ${alerts.map(a => {
            const t = getTone_(a.tone);
            return `
              <div class="bg-slate-950/70 border ${t.border} border-l-4 ${t.left} rounded-lg p-3 space-y-1">
                <div class="text-xs font-semibold ${t.text}">${escHtml_(a.title)}</div>
                <p class="text-xs text-slate-300 leading-relaxed">${escHtml_(a.detail)}</p>
              </div>`;
          }).join("")}
        </div>
      </details>` : "";

    const kpisHtml = `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        ${kpi({
          label: "Total Equities",
          value: fmt0(totalVal),
          sub: `${corePct.toFixed(0)}% Core · ${employerPct.toFixed(0)}% Emp · ${pickPct.toFixed(0)}% Pick`,
          tone: "info"
        })}
        ${kpi({
          label: "Open Unrealized P&L",
          value: `${totalUnreal >= 0 ? "+" : ""}${fmt0(totalUnreal)}`,
          sub: pickCost > 0
            ? `${totalUnrealPct >= 0 ? "+" : ""}${totalUnrealPct.toFixed(1)}% · Core ${coreUnrealPct >= 0 ? "+" : ""}${coreUnrealPct.toFixed(1)}% vs Picks ${pickUnrealPct >= 0 ? "+" : ""}${pickUnrealPct.toFixed(1)}%`
            : `${totalUnrealPct >= 0 ? "+" : ""}${totalUnrealPct.toFixed(1)}% vs ${fmtShortK_(totalCost)} cost`,
          tone: totalUnreal >= 0 ? "good" : "bad",
          valueTone: totalUnreal >= 0 ? "good" : "bad"
        })}
        ${kpi({
          label: "Core Index",
          value: `${corePct.toFixed(1)}%`,
          sub: coreMatchedVal > 0
            ? `${fmtShortK_(coreTotalVal)} · ${weightedCoreTer.toFixed(2)}% avg TER (${weightedCoreDrag.toFixed(2)}% all-in)`
            : `${fmtShortK_(coreTotalVal)} across ${coreHoldings.length} funds`,
          tone: corePct >= prof.coreTargetPct ? "good" : "warn"
        })}
        ${kpi({
          label: "US Estate Situs",
          value: `US$${Math.round(usSitusUsd / 1000).toLocaleString("en-US")}k`,
          sub: usEstateOver
            ? `Over US$${(prof.usEstateThresholdUsd / 1000).toFixed(0)}k cap (${usSitusHoldings.map(h => h.ticker).join(", ")})`
            : `Under US$${(prof.usEstateThresholdUsd / 1000).toFixed(0)}k threshold`,
          tone: usEstateOver ? "warn" : "good",
          valueTone: usEstateOver ? "warn" : "good"
        })}
      </div>`;

    const mixSlices = [
      { name: "Core Index (IBKR)", val: coreIbkrVal, color: "#10b981" },
      { name: "Core Index (SRS)",  val: coreSrsVal,  color: "#38bdf8" },
      { name: "Employer Stock",    val: employerVal, color: "#f59e0b" },
      { name: "Individual Picks",  val: pickVal,     color: "#8b5cf6" }
    ].filter(s => s.val > 0);

    const mixGuardrailsHtml = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${sectionCard({
          title: "Portfolio Mix",
          subtitle: "Core global index vs. employer stock & satellite picks",
          bodyHtml: `
            <div class="flex flex-col sm:flex-row items-center gap-4">
              ${renderAllocDonutSvg_(mixSlices, totalVal)}
              <div class="flex-1 w-full space-y-2">
                ${mixSlices.map(s => {
                  const p = totalVal > 0 ? (s.val / totalVal) * 100 : 0;
                  return `
                    <div class="flex items-center justify-between gap-2 text-xs">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${s.color}"></span>
                        <span class="text-slate-200 truncate">${escHtml_(s.name)}</span>
                      </div>
                      <div class="tabular-nums text-right shrink-0">
                        <span class="font-semibold text-slate-100">${fmt0(s.val)}</span>
                        <span class="text-slate-400 ml-1">(${p.toFixed(1)}%)</span>
                      </div>
                    </div>`;
                }).join("")}
              </div>
            </div>`
        })}
        ${sectionCard({
          title: "Risk & Sizing Guardrails",
          subtitle: `Liquid Equities = ${fmtShortK_(liquidEquitiesVal)} (excl. locked SRS) • Total = ${fmtShortK_(totalVal)}`,
          bodyHtml: `
            <div class="space-y-3">
              ${progressBar({
                pct: Math.min(100, (employerLiquidPct / Math.max(1, prof.employerCapPct * 1.5)) * 100),
                markerPct: (prof.employerCapPct / (prof.employerCapPct * 1.5)) * 100,
                tone: employerLiquidPct > prof.employerCapPct ? "warn" : "good",
                labelLeft: `Employer (% of Liquid Equities)`,
                labelRight: `${employerLiquidPct.toFixed(1)}% / ${prof.employerCapPct.toFixed(0)}% cap`
              })}
              ${progressBar({
                pct: Math.min(100, (largestPickPct / Math.max(1, prof.pickHardCapPct)) * 100),
                tone: largestPickPct > prof.pickHardCapPct ? "bad" : (largestPickPct > prof.pickStartPct ? "info" : "good"),
                labelLeft: `Largest Pick (${largestPick ? escHtml_(largestPick.ticker) : "None"}, % of Total)`,
                labelRight: `${largestPickPct.toFixed(1)}% / ${prof.pickHardCapPct.toFixed(0)}% cap`
              })}
              ${progressBar({
                pct: Math.min(100, (usSitusUsd / Math.max(1, prof.usEstateThresholdUsd * 3)) * 100),
                markerPct: (1 / 3) * 100,
                tone: usEstateOver ? "warn" : "good",
                labelLeft: `US Estate-Tax Situs`,
                labelRight: `US$${Math.round(usSitusUsd / 1000).toLocaleString("en-US")}k / US$${(prof.usEstateThresholdUsd / 1000).toFixed(0)}k`
              })}
              ${progressBar({
                pct: corePct,
                variant: "hurdle",
                targetPct: prof.coreTargetPct,
                labelLeft: `Core Index (% of Total Equities)`,
                labelRight: `${corePct.toFixed(1)}% (target >=${prof.coreTargetPct.toFixed(0)}%)`
              })}
            </div>`
        })}
      </div>`;

    const actionHoldingsCount = holdings.filter(h => {
      const st = (h.thesis && h.thesis.status || "").toLowerCase();
      return st === "exit" || st === "trim" || st === "watch";
    }).length;

    const filteredHoldings = holdings.filter(h => {
      if (activeInvCategory === "ALL") return true;
      if (activeInvCategory === "action") {
        const st = (h.thesis && h.thesis.status || "").toLowerCase();
        return st === "exit" || st === "trim" || st === "watch";
      }
      return h.category === activeInvCategory;
    }); // Already sorted largest -> smallest by valueSgd

    const shownVal = filteredHoldings.reduce((s, h) => s + h.valueSgd, 0);
    const shownCost = filteredHoldings.reduce((s, h) => s + h.costBasisSgd, 0);
    const shownUnreal = filteredHoldings.reduce((s, h) => s + h.unrealizedPnlSgd, 0);
    const shownUnrealPct = shownCost > 0 ? (shownUnreal / shownCost) * 100 : 0;
    const shownWeightPct = totalVal > 0 ? (shownVal / totalVal) * 100 : 0;

    const renderUnifiedHoldingRow_ = h => {
      const th = h.thesis;
      const st = th ? th.status : (h.category === "core" ? "Core" : "Unreviewed");
      const stLo = st.toLowerCase();
      const meta = thesisStatusMeta_(st);
      const isExit = stLo === "exit";
      const isTrim = stLo === "trim";
      const pnlTone = h.unrealizedPnlSgd >= 0 ? "text-emerald-300" : "text-rose-300";
      const wt = totalVal > 0 ? (h.valueSgd / totalVal) * 100 : h.weightPct;
      const rowBorderCls = isExit
        ? "border-rose-500/45 border-l-4 border-l-rose-500 bg-rose-500/[0.04]"
        : (isTrim
          ? "border-amber-500/35 border-l-4 border-l-amber-500 bg-slate-950/60"
          : "border-slate-800 bg-slate-950/60");
      const showStatusBadge = h.category !== "core";

      return `
        <details class="group rounded-xl border ${rowBorderCls} overflow-hidden">
          <summary class="summary-no-caret cursor-pointer list-none px-3.5 py-2.5 hover:bg-slate-800/40 transition flex items-center justify-between gap-2.5">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-xs sm:text-sm font-bold text-slate-100">${escHtml_(h.ticker)}</span>
                <span class="text-xs px-1.5 py-0.5 rounded border font-medium ${catBadgeCls_(h.category)}">${escHtml_(catLabel_(h.category))}</span>
                ${showStatusBadge ? statusBadge(meta.label, meta.tone) : ""}
                ${h.account ? `<span class="hidden sm:inline text-xs px-1.5 py-0.5 rounded bg-slate-800/90 text-slate-400 border border-slate-700/80">${escHtml_(h.account)}</span>` : ""}
              </div>
              <div class="text-xs text-slate-400 truncate mt-0.5">
                ${escHtml_(h.name)}
                <span class="text-slate-500"> · ${escHtml_(h.domicile || "—")} · ${escHtml_(h.currency)}</span>
              </div>
            </div>
            <div class="flex items-center gap-2.5 shrink-0 tabular-nums text-right">
              <div>
                <div class="flex items-baseline justify-end gap-1.5">
                  <span class="text-xs sm:text-sm font-bold text-slate-100">${fmt0(h.valueSgd)}</span>
                  <span class="text-xs font-semibold text-sky-300 w-11 text-right">${wt.toFixed(1)}%</span>
                </div>
                <div class="text-xs font-semibold ${pnlTone}">${h.unrealizedPnlSgd >= 0 ? "+" : ""}${fmt0(h.unrealizedPnlSgd)} (${h.unrealizedPnlPct >= 0 ? "+" : ""}${h.unrealizedPnlPct.toFixed(1)}%)</div>
              </div>
              <span class="text-slate-500 text-xs transition-transform group-open:rotate-180" aria-hidden="true">▾</span>
            </div>
          </summary>
          <div class="px-3.5 pb-3 pt-2.5 border-t border-slate-800/80 space-y-2 text-xs">
            <div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400 tabular-nums">
              <span>Qty: <strong class="text-slate-200">${h.qty.toLocaleString("en-SG", {maximumFractionDigits: 3})}</strong></span>
              <span>Avg Cost: <strong class="text-slate-200">${escHtml_(h.currency)} ${h.costPrice.toFixed(2)}</strong></span>
              <span>Close: <strong class="text-slate-200">${escHtml_(h.currency)} ${h.closePrice.toFixed(2)}</strong></span>
              <span>Cost Basis: <strong class="text-slate-200">${fmt0(h.costBasisSgd)}</strong></span>
              ${h.account ? `<span class="sm:hidden">Acct: <strong class="text-slate-200">${escHtml_(h.account)}</strong></span>` : ""}
              ${h.netDivSgd > 0 ? `<span>Net Div: <strong class="text-emerald-300">${fmt0(h.netDivSgd)}</strong></span>` : ""}
            </div>
            ${th && th.whyOwn ? `
              <div class="text-slate-300 leading-relaxed">
                <span class="text-slate-400 font-semibold">${h.category === "core" ? "Role:" : "Thesis:"}</span> ${escHtml_(th.whyOwn)}
              </div>` : ""}
            ${th && isExit ? `
              <div class="rounded-lg bg-rose-500/10 border border-rose-500/35 px-2.5 py-1.5">
                <span class="text-rose-300 font-semibold">Thesis Broken:</span> <span class="text-rose-100">${escHtml_(th.sellTrigger || `Marked for exit into ${prof.benchmark}.`)}</span>
              </div>` : (th && th.sellTrigger ? `
              <div class="rounded-lg bg-slate-900/80 border border-slate-800/90 px-2.5 py-1.5">
                <span class="text-amber-300/90 font-semibold">Break Trigger:</span> <span class="text-slate-300">${escHtml_(th.sellTrigger)}</span>
              </div>` : "")}
            ${th && th.kpis.length ? `
              <div>
                <span class="text-xs text-slate-400 font-semibold">Tracked KPIs:</span>
                <ul class="list-disc list-inside text-xs text-slate-300 mt-0.5 space-y-0.5">
                  ${th.kpis.map(k => `<li>${escHtml_(k)}</li>`).join("")}
                </ul>
              </div>` : ""}
            ${th && (th.deadline || th.horizon) ? `
              <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                ${th.deadline ? `<span class="${isExit ? "text-rose-300 font-semibold" : ""}">Review Due: <strong class="${isExit ? "text-rose-200" : "text-slate-300"}">${escHtml_(th.deadline)}</strong></span>` : ""}
                ${th.horizon ? `<span>Horizon: <strong class="text-slate-300">${escHtml_(th.horizon)}</strong></span>` : ""}
              </div>` : ""}
          </div>
        </details>`;
    };

    const holdingsTotalFooterHtml = filteredHoldings.length ? `
      <div class="rounded-xl bg-slate-900/90 border border-slate-700/80 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs tabular-nums">
        <div class="font-semibold text-slate-200">
          ${activeInvCategory === "ALL" ? "Total" : "Filtered Subtotal"}
          <span class="text-slate-400 font-normal">(${filteredHoldings.length} holding${filteredHoldings.length === 1 ? "" : "s"})</span>
        </div>
        <div class="text-right pr-5">
          <div class="flex items-baseline justify-end gap-1.5">
            <span class="font-bold text-slate-100">${fmt0(shownVal)}</span>
            <span class="text-xs font-bold text-sky-300 w-11 text-right">${shownWeightPct.toFixed(1)}%</span>
          </div>
          <div class="text-xs font-semibold ${shownUnreal >= 0 ? "text-emerald-300" : "text-rose-300"}">${shownUnreal >= 0 ? "+" : ""}${fmt0(shownUnreal)} (${shownUnrealPct >= 0 ? "+" : ""}${shownUnrealPct.toFixed(1)}%)</div>
        </div>
      </div>` : "";

    const holdingsHtml = sectionCard({
      title: `All Holdings (${activeInvCategory === "ALL" ? "100%" : `${shownWeightPct.toFixed(1)}%`})`,
      subtitle: "Sorted largest to smallest · Tap any holding for thesis, break trigger & cost basis",
      rightHtml: segmentedControl({
        ariaLabel: "Filter holdings",
        onClickFn: "setInvCategory_",
        active: activeInvCategory,
        size: "sm",
        className: "w-full sm:w-auto",
        options: [
          { id: "ALL",      label: `All (${holdings.length})` },
          { id: "core",     label: `Core (${coreHoldings.length})` },
          { id: "employer", label: `Emp (${employerHoldings.length})` },
          { id: "pick",     label: `Picks (${pickHoldings.length})` },
          { id: "action",   label: `Watch/Exit (${actionHoldingsCount})` }
        ]
      }),
      bodyHtml: filteredHoldings.length
        ? `<div class="space-y-1.5">${filteredHoldings.map(renderUnifiedHoldingRow_).join("")}${holdingsTotalFooterHtml}</div>`
        : `<div class="text-xs text-slate-400 text-center py-4">No holdings match this filter.</div>`
    });

    return `
      <div class="space-y-4">
        ${headerBarHtml}
        ${actionStripHtml}
        ${kpisHtml}
        ${mixGuardrailsHtml}
        ${holdingsHtml}
      </div>`;
  }

  // =========================================================================
  // VIEW 2: STRATEGY & THESES (New Money Routing, Active Theses, Scorecard & Rulebook)
  // =========================================================================
  const filteredIdx = indexOptions.filter(o => {
    if (activeInvWrapper === "IBKR") return o.wrapper.toUpperCase().includes("IBKR");
    if (activeInvWrapper === "SRS") return o.wrapper.toUpperCase().includes("SRS");
    return true;
  }).sort((a, b) => a.allInDragPct - b.allInDragPct);

  const isPrimaryIdx_ = o => {
    const lo = String(o.status || "").toLowerCase();
    return lo.includes("held") || lo.includes("best") || lo.includes("better") || lo.includes("default");
  };
  const primaryIdx = filteredIdx.filter(isPrimaryIdx_);
  const altIdx = filteredIdx.filter(o => !isPrimaryIdx_(o));

  const idxStatusTone_ = s => {
    const lo = String(s || "").toLowerCase();
    if (lo.includes("better") || lo.includes("best") || lo.includes("default")) return "good";
    if (lo.includes("held")) return "info";
    if (lo.includes("pricier")) return "bad";
    return "neutral";
  };

  const ibkrAll = indexOptions.filter(o => o.wrapper.toUpperCase().includes("IBKR")).sort((a, b) => a.allInDragPct - b.allInDragPct);
  const srsAll = indexOptions.filter(o => o.wrapper.toUpperCase().includes("SRS") && !o.status.toLowerCase().includes("bolt-on")).sort((a, b) => a.allInDragPct - b.allInDragPct);
  const bestIbkrOpt = ibkrAll.find(o => o.status.toLowerCase().includes("best") || o.status.toLowerCase().includes("default")) || ibkrAll[0] || null;
  const legacyIbkrOpt = ibkrAll.find(o => o.status.toLowerCase().includes("legacy")) || ibkrAll[ibkrAll.length - 1] || null;
  const bestSrsOpt = srsAll.find(o => o.status.toLowerCase().includes("best")) || srsAll[0] || null;
  const pricierSrsOpt = srsAll.find(o => o.status.toLowerCase().includes("pricier")) || srsAll[srsAll.length - 1] || null;

  const costPer100k_ = pct => `~S$${Math.round(pct * 1000).toLocaleString("en-SG")}/yr per S$100k`;

  const renderIdxCards_ = list => `
    <div class="md:hidden space-y-2.5">
      ${list.map(o => {
        const heldMatch = holdings.find(h => h.ticker.toUpperCase() === o.ticker.toUpperCase());
        const isLeader = o.status.toLowerCase().includes("better") || o.status.toLowerCase().includes("best") || o.status.toLowerCase().includes("default");
        const dragCls = o.allInDragPct <= 0.25 ? "text-emerald-300" : (o.allInDragPct >= 0.50 ? "text-rose-300" : "text-slate-100");
        return `
          <div class="rounded-xl p-3 space-y-2 border ${isLeader ? "bg-emerald-500/5 border-emerald-500/35" : "bg-slate-950/60 border-slate-800"}">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-sm font-bold text-slate-100">${escHtml_(o.ticker)}</span>
                  <span class="text-xs text-slate-400">${escHtml_(o.wrapper)}</span>
                  ${heldMatch ? `<span class="text-xs px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 tabular-nums">${fmtShortK_(heldMatch.valueSgd)}</span>` : ""}
                </div>
                <div class="text-xs text-slate-300 mt-0.5">${escHtml_(o.name)}</div>
                <div class="text-xs text-slate-400">${escHtml_(o.domicile)} · ${escHtml_(o.currency)} · ${escHtml_(o.coverage)}</div>
              </div>
              <div class="text-right shrink-0 tabular-nums">
                <div class="text-sm font-bold ${dragCls}">~${o.allInDragPct.toFixed(2)}%/yr</div>
                <div class="text-xs text-slate-400">${costPer100k_(o.allInDragPct)}</div>
              </div>
            </div>
            <div class="grid grid-cols-3 gap-1.5 bg-slate-900/80 border border-slate-800/80 rounded-lg p-2 text-center tabular-nums">
              <div>
                <div class="text-xs text-slate-400 uppercase">Fund Fee</div>
                <div class="text-xs font-semibold text-slate-200">${o.terPct.toFixed(2)}%</div>
              </div>
              <div>
                <div class="text-xs text-slate-400 uppercase">Platform</div>
                <div class="text-xs font-semibold ${o.platformFeePct > 0 ? "text-rose-300" : "text-emerald-300"}">${o.platformFeePct.toFixed(2)}%</div>
              </div>
              <div>
                <div class="text-xs text-slate-400 uppercase">Foreign Tax</div>
                <div class="text-xs font-semibold ${o.dwtDragPct > 0.20 ? "text-amber-300" : "text-slate-300"}">~${o.dwtDragPct.toFixed(2)}%</div>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              ${statusBadge(o.status, idxStatusTone_(o.status))}
            </div>
            <p class="text-xs text-slate-300 leading-relaxed">${escHtml_(o.verdict)}</p>
          </div>`;
      }).join("")}
    </div>`;

  const renderIdxTable_ = list => `
    <div class="hidden md:block overflow-x-auto -mx-4 px-4">
      <table class="w-full text-left border-collapse text-xs">
        <thead>
          <tr class="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
            <th class="py-2 pr-3">Fund &amp; Account</th>
            <th class="py-2 px-2">Dom / Ccy</th>
            <th class="py-2 px-2 text-right">Fund Fee</th>
            <th class="py-2 px-2 text-right">Platform</th>
            <th class="py-2 px-2 text-right">Foreign Tax</th>
            <th class="py-2 px-2 text-right">Total Cost / yr</th>
            <th class="py-2 pl-3">Status &amp; Verdict</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-800/70">
          ${list.map(o => {
            const heldMatch = holdings.find(h => h.ticker.toUpperCase() === o.ticker.toUpperCase());
            const isLeader = o.status.toLowerCase().includes("better") || o.status.toLowerCase().includes("best") || o.status.toLowerCase().includes("default");
            return `
              <tr class="${isLeader ? "bg-emerald-500/5" : ""} hover:bg-slate-800/40 transition">
                <td class="py-2.5 pr-3 align-top">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-bold text-slate-100">${escHtml_(o.ticker)}</span>
                    <span class="text-xs text-slate-400">${escHtml_(o.wrapper)}</span>
                    ${heldMatch ? `<span class="text-xs px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 tabular-nums">${fmt0(heldMatch.valueSgd)}</span>` : ""}
                  </div>
                  <div class="text-xs text-slate-300 mt-0.5">${escHtml_(o.name)}</div>
                  <div class="text-xs text-slate-400">${escHtml_(o.coverage)}</div>
                </td>
                <td class="py-2.5 px-2 align-top whitespace-nowrap text-slate-300">${escHtml_(o.domicile)} · ${escHtml_(o.currency)}</td>
                <td class="py-2.5 px-2 align-top text-right tabular-nums text-slate-200">${o.terPct.toFixed(2)}%</td>
                <td class="py-2.5 px-2 align-top text-right tabular-nums ${o.platformFeePct > 0 ? "text-rose-300 font-semibold" : "text-emerald-300"}">${o.platformFeePct.toFixed(2)}%</td>
                <td class="py-2.5 px-2 align-top text-right tabular-nums ${o.dwtDragPct > 0.20 ? "text-amber-300" : "text-slate-300"}">~${o.dwtDragPct.toFixed(2)}%</td>
                <td class="py-2.5 px-2 align-top text-right tabular-nums">
                  <div class="font-bold ${o.allInDragPct <= 0.25 ? "text-emerald-300" : (o.allInDragPct >= 0.50 ? "text-rose-300" : "text-slate-100")}">~${o.allInDragPct.toFixed(2)}%</div>
                  <div class="text-xs text-slate-400 whitespace-nowrap">${costPer100k_(o.allInDragPct)}</div>
                </td>
                <td class="py-2.5 pl-3 align-top max-w-sm">
                  <div class="mb-1">${statusBadge(o.status, idxStatusTone_(o.status))}</div>
                  <div class="text-xs text-slate-300 leading-relaxed">${escHtml_(o.verdict)}</div>
                </td>
              </tr>`;
          }).join("")}
        </tbody>
      </table>
    </div>`;

  const indexSectionHtml = indexOptions.length ? sectionCard({
    title: "Where to Put New Index Money",
    subtitle: "Total annual cost = Fund Fee (TER) + Platform Fee + Est. Foreign Dividend Tax (US: IE 15% vs LU 30%)",
    rightHtml: segmentedControl({
      ariaLabel: "Filter index account",
      onClickFn: "setInvWrapper_",
      active: activeInvWrapper,
      size: "sm",
      className: "max-w-full overflow-x-auto",
      options: [
        { id: "ALL",  label: "All" },
        { id: "IBKR", label: "IBKR (Cash)" },
        { id: "SRS",  label: "SRS" }
      ]
    }),
    bodyHtml: `
      <div class="space-y-3">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          ${bestIbkrOpt ? `
          <div class="rounded-lg bg-slate-950/70 border border-emerald-500/30 p-3 text-xs space-y-1">
            <div class="font-semibold text-emerald-300">IBKR Cash &amp; RSU Proceeds → ${escHtml_(bestIbkrOpt.ticker)}</div>
            <p class="text-slate-300 leading-relaxed">Costs <strong>~${bestIbkrOpt.allInDragPct.toFixed(2)}%/yr (${costPer100k_(bestIbkrOpt.allInDragPct)})</strong>${legacyIbkrOpt && legacyIbkrOpt.ticker !== bestIbkrOpt.ticker ? ` vs ${escHtml_(legacyIbkrOpt.ticker)} at ~${legacyIbkrOpt.allInDragPct.toFixed(2)}%/yr` : ""}. Keep existing held ETFs — route new USD inflows to ${escHtml_(bestIbkrOpt.ticker)}.</p>
          </div>` : ""}
          ${bestSrsOpt ? `
          <div class="rounded-lg bg-slate-950/70 border border-sky-500/30 p-3 text-xs space-y-1">
            <div class="font-semibold text-sky-300">SRS Account → ${escHtml_(bestSrsOpt.ticker)} (${escHtml_(bestSrsOpt.wrapper)})</div>
            <p class="text-slate-300 leading-relaxed">Costs <strong>~${bestSrsOpt.allInDragPct.toFixed(2)}%/yr (${costPer100k_(bestSrsOpt.allInDragPct)})</strong>${pricierSrsOpt && pricierSrsOpt.ticker !== bestSrsOpt.ticker ? ` vs ${escHtml_(pricierSrsOpt.ticker)} at ~${pricierSrsOpt.allInDragPct.toFixed(2)}%/yr` : ""}. Keep for annual SRS contributions.</p>
          </div>` : ""}
        </div>
        ${primaryIdx.length ? `${renderIdxCards_(primaryIdx)}${renderIdxTable_(primaryIdx)}` : ""}
        ${altIdx.length ? `
        <details class="rounded-xl bg-slate-950/50 border border-slate-800 overflow-hidden">
          <summary class="cursor-pointer list-none px-3.5 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-800/40 flex items-center justify-between gap-2">
            <span>Compare ${altIdx.length} other unheld funds (${altIdx.map(o => escHtml_(o.ticker)).join(", ")})</span>
            <span class="text-slate-500">▾</span>
          </summary>
          <div class="p-3 pt-2 border-t border-slate-800/80">
            ${renderIdxCards_(altIdx)}
            ${renderIdxTable_(altIdx)}
          </div>
        </details>` : ""}
      </div>`
  }) : "";

  const sortActionFirst_ = list => [...list].sort((a, b) => {
    const stA = a.thesis ? a.thesis.status : "Unreviewed";
    const stB = b.thesis ? b.thesis.status : "Unreviewed";
    const pDiff = thesisStatusMeta_(stA).priority - thesisStatusMeta_(stB).priority;
    if (pDiff !== 0) return pDiff;
    return b.valueSgd - a.valueSgd;
  });

  const activeHoldings = sortActionFirst_(holdings.filter(h => h.category !== "core"));
  const renderActiveThesisCard_ = h => {
    const th = h.thesis;
    const st = th ? th.status : "Unreviewed";
    const meta = thesisStatusMeta_(st);
    const isExit = st.toLowerCase() === "exit";
    const pnlTone = h.unrealizedPnlSgd >= 0 ? "text-emerald-300" : "text-rose-300";
    const wt = totalVal > 0 ? (h.valueSgd / totalVal) * 100 : h.weightPct;
    return `
      <div class="rounded-xl border ${meta.cardCls} p-3.5 space-y-2.5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 space-y-0.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-sm font-bold text-slate-100">${escHtml_(h.ticker)}</span>
              ${statusBadge(meta.longLabel, meta.tone)}
              <span class="text-xs px-1.5 py-0.5 rounded border font-medium ${catBadgeCls_(h.category)}">${escHtml_(catLabel_(h.category))}</span>
            </div>
            <div class="text-xs text-slate-300 truncate">${escHtml_(h.name)}</div>
            <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
              <span>${wt.toFixed(1)}% wt · ${escHtml_(h.domicile || "—")} · ${escHtml_(h.currency)}</span>
              ${th && th.deadline ? `<span class="${isExit ? "text-rose-300 font-semibold" : "text-slate-400"}">· Due: ${escHtml_(th.deadline)}</span>` : ""}
            </div>
          </div>
          <div class="text-right shrink-0 tabular-nums">
            <div class="text-sm font-bold text-slate-100">${fmt0(h.valueSgd)}</div>
            <div class="text-xs font-semibold ${pnlTone}">${h.unrealizedPnlSgd >= 0 ? "+" : ""}${fmt0(h.unrealizedPnlSgd)} (${h.unrealizedPnlPct >= 0 ? "+" : ""}${h.unrealizedPnlPct.toFixed(1)}%)</div>
          </div>
        </div>
        ${th ? `
          <div class="space-y-1.5 text-xs leading-relaxed">
            <div><span class="text-slate-400 font-semibold">Thesis:</span> <span class="text-slate-200">${escHtml_(th.whyOwn)}</span></div>
            ${isExit ? `
              <div class="rounded-lg bg-rose-500/10 border border-rose-500/35 px-2.5 py-1.5">
                <span class="text-rose-300 font-semibold">Thesis Broken:</span> <span class="text-rose-100">${escHtml_(th.sellTrigger || `Marked for exit into ${prof.benchmark}.`)}</span>
              </div>
            ` : (th.sellTrigger ? `
              <div class="rounded-lg bg-slate-900/80 border border-slate-800/90 px-2.5 py-1.5">
                <span class="text-amber-300/90 font-semibold">Break Trigger:</span> <span class="text-slate-300">${escHtml_(th.sellTrigger)}</span>
              </div>
            ` : "")}
          </div>
        ` : `<div class="text-xs text-slate-400 italic">No written thesis recorded yet.</div>`}
        <details class="group pt-1 border-t border-slate-800/70">
          <summary class="summary-no-caret cursor-pointer list-none flex items-center justify-between gap-2 text-xs text-slate-400 hover:text-slate-200 transition py-0.5">
            <span>KPIs &amp; Position Details${th && th.kpis.length ? ` (${th.kpis.length} KPI${th.kpis.length === 1 ? "" : "s"})` : ""}</span>
            <span class="text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true">▾</span>
          </summary>
          <div class="pt-2 space-y-2 text-xs">
            <div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400 tabular-nums">
              <span>Qty: <strong class="text-slate-200">${h.qty.toLocaleString("en-SG", {maximumFractionDigits: 3})}</strong></span>
              <span>Avg Cost: <strong class="text-slate-200">${escHtml_(h.currency)} ${h.costPrice.toFixed(2)}</strong></span>
              <span>Close: <strong class="text-slate-200">${escHtml_(h.currency)} ${h.closePrice.toFixed(2)}</strong></span>
              <span>Cost Basis: <strong class="text-slate-200">${fmt0(h.costBasisSgd)}</strong></span>
              ${h.netDivSgd > 0 ? `<span>Net Div: <strong class="text-emerald-300">${fmt0(h.netDivSgd)}</strong></span>` : ""}
            </div>
            ${th && th.kpis.length ? `
              <div>
                <span class="text-xs text-slate-400 font-semibold">Tracked KPIs:</span>
                <ul class="list-disc list-inside text-xs text-slate-300 mt-0.5 space-y-0.5">
                  ${th.kpis.map(k => `<li>${escHtml_(k)}</li>`).join("")}
                </ul>
              </div>` : ""}
            ${th && (th.horizon || th.lastReviewed) ? `
              <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                ${th.horizon ? `<span>Horizon: <strong class="text-slate-300">${escHtml_(th.horizon)}</strong></span>` : ""}
                ${th.lastReviewed ? `<span>Last Reviewed: <strong class="text-slate-300">${escHtml_(th.lastReviewed)}</strong></span>` : ""}
              </div>` : ""}
          </div>
        </details>
      </div>`;
  };

  const activeThesesHtml = activeHoldings.length ? sectionCard({
    title: `Active Theses & Deadlines (${activeHoldings.length})`,
    subtitle: "Non-index holdings sorted by urgency · Broken theses pinned first",
    bodyHtml: `<div class="space-y-2.5">${activeHoldings.map(renderActiveThesisCard_).join("")}</div>`
  }) : "";

  const bottomGridHtml = (scorecard.length || rulebook.length) ? `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      ${scorecard.length ? sectionCard({
        title: "Advisor Verdict Scorecard",
        subtitle: "Falsifiable verdicts logged at decision time vs. benchmark",
        bodyHtml: `
          <div class="space-y-2.5">
            ${scorecard.map(sc => `
              <div class="rounded-lg bg-slate-950/60 border border-slate-800 p-3 space-y-1.5 text-xs">
                <div class="flex flex-wrap items-center justify-between gap-1.5">
                  <div class="flex items-center gap-1.5">
                    <span class="font-bold text-slate-100">${escHtml_(sc.ticker)}</span>
                    ${statusBadge(`${sc.verdict} · ${sc.confidence} conviction`, thesisStatusTone_(sc.verdict))}
                  </div>
                  <span class="text-xs text-slate-400 tabular-nums">Logged ${escHtml_(sc.date)} · ${escHtml_(sc.currency)} ${sc.priceAtVerdict.toFixed(2)} vs ${escHtml_(sc.benchTicker)} ${sc.benchAtVerdict.toFixed(2)}</span>
                </div>
                <p class="text-slate-300 leading-relaxed">${escHtml_(sc.reason)}</p>
                ${sc.flipCondition ? `<div class="text-xs text-slate-400"><strong class="text-sky-300">Flip condition:</strong> ${escHtml_(sc.flipCondition)}</div>` : ""}
              </div>`).join("")}
          </div>`
      }) : ""}
      ${rulebook.length ? sectionCard({
        title: "Personal Investing Rulebook",
        subtitle: "Hard-won rules from closed-trade post-mortems",
        bodyHtml: `
          <div class="space-y-2">
            ${rulebook.map((rb, idx) => `
              <div class="rounded-lg bg-slate-950/60 border border-slate-800 p-2.5 text-xs space-y-1">
                <div class="flex flex-wrap items-start justify-between gap-1.5">
                  <span class="font-semibold text-slate-100">${idx + 1}. ${escHtml_(rb.rule)}</span>
                  ${rb.origin ? `<span class="text-xs px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 shrink-0">${escHtml_(rb.origin)}</span>` : ""}
                </div>
                <p class="text-xs text-slate-400 leading-relaxed">${escHtml_(rb.why)}</p>
              </div>`).join("")}
          </div>`
      }) : ""}
    </div>` : "";

  return `
    <div class="space-y-4">
      ${headerBarHtml}
      ${indexSectionHtml}
      ${activeThesesHtml}
      ${bottomGridHtml}
    </div>`;
}
