/* (Pocket Guide merged into unified renderCardsTab below) */

/* TAB 1: Wealth, Goals, Liquidity Runway & Live Holdings */
let nwLiqFilter = "ALL";

function renderNetWorthTab(wb) {
  const hist = wb.nwHistory || [];
  const accounts = wb.accounts || [];
  if (!hist.length && !accounts.length) {
    return emptyState({
      icon: "📊",
      title: `No Net Worth snapshots in ${escHtml_(wb.title || "this scope")} yet`,
      body: "Sync balances in Accounts &amp; Holdings (or Holdings &amp; Valuation) and Net Worth snapshots for this scope to populate net worth, liquidity runway, goals, and holdings."
    });
  }
  const latest = hist.length ? hist[hist.length - 1] : {
    label: "Live", total: 0, financialNw: 0, liquid: 0, netCash: 0, stInv: 0,
    stocks: 0, bonds: 0, statutory: 0, propertyVal: 0, mortgageDebt: 0, homeEquity: 0, debt: 0
  };
  const prev = hist.length >= 2 ? hist[hist.length - 2] : null;

  // If live Accounts & Holdings exist, compute live totals alongside latest monthly snapshot
  const liveTotal = accounts.length ? accounts.reduce((s, a) => s + Number(a.valueSgd || 0), 0) : latest.total;
  const liveHomeEq = accounts.length
    ? accounts.filter(a => a.liquidity === "Property" || a.liquidity === "Liability").reduce((s, a) => s + Number(a.valueSgd || 0), 0)
    : Number(latest.homeEquity || 0);
  const livePropVal = accounts.length
    ? accounts.filter(a => a.liquidity === "Property").reduce((s, a) => s + Number(a.valueSgd || 0), 0)
    : Number(latest.propertyVal || 0);
  const liveMortDebt = accounts.length
    ? Math.abs(accounts.filter(a => a.liquidity === "Liability").reduce((s, a) => s + Number(a.valueSgd || 0), 0))
    : Number(latest.mortgageDebt || 0);
  const liveFinNw = accounts.length
    ? (liveTotal - liveHomeEq)
    : (latest.financialNw !== undefined ? Number(latest.financialNw) : Number(latest.total));
  const liveLiquid = accounts.length
    ? accounts.filter(a => a.liquidity === "Liquid").reduce((s, a) => s + Number(a.valueSgd || 0), 0)
    : Number(latest.liquid || 0);
  const liveCash = accounts.length
    ? accounts.filter(a => a.bucket === "Liquid Cash").reduce((s, a) => s + Number(a.valueSgd || 0), 0)
    : Number(latest.netCash || 0);
  const liveYield = accounts.length
    ? accounts.filter(a => a.bucket === "Liquid Yield").reduce((s, a) => s + Number(a.valueSgd || 0), 0)
    : Number(latest.stInv || 0);
  const liveEquities = accounts.length
    ? accounts.filter(a => a.bucket === "Liquid Equities").reduce((s, a) => s + Number(a.valueSgd || 0), 0)
    : Number(latest.stocks || 0);
  const liveStatutory = accounts.length
    ? accounts.filter(a => a.liquidity === "Locked").reduce((s, a) => s + Number(a.valueSgd || 0), 0)
    : Number(latest.statutory !== undefined ? latest.statutory : latest.bonds || 0);

  // MoM delta compares displayed headline (liveTotal when accounts exist, else latest.total) vs prev snapshot
  const mom = prev ? liveTotal - Number(prev.total || 0) : 0;
  const momPct = prev && prev.total ? (mom / Number(prev.total)) * 100 : 0;
  const finPct = liveTotal ? (liveFinNw / liveTotal) * 100 : 0;
  const liqPct = liveTotal ? (liveLiquid / liveTotal) * 100 : 0;
  const hasProperty = livePropVal > 0 || liveHomeEq > 0;

  const mix = [
    { name: "Liquid Equities (Brokerage & Stock)", val: liveEquities, color: "#8b5cf6" },
    { name: "Statutory & Locked (CPF / SRS / Life)", val: liveStatutory, color: "#38bdf8" },
    { name: "Liquid Cash (HYSA & Banks)", val: liveCash, color: "#10b981" },
    { name: "Liquid Yield (SSB / Money Market)", val: liveYield, color: "#f59e0b" },
    ...(hasProperty ? [{ name: "Net Home Equity (Property − Mortgage)", val: liveHomeEq, color: "#ec4899" }] : [])
  ];
  const ssb = (wb.ssb || []).slice().sort((a, b) => a.curRate - b.curRate);
  const ssbTotal = ssb.reduce((s, x) => s + Number(x.amount || 0), 0);

  const liqFilters = ["ALL", "Liquid", "Locked", "Property / Liability"];
  const filteredAccounts = accounts.filter(a => {
    if (nwLiqFilter === "ALL") return true;
    if (nwLiqFilter === "Property / Liability") return a.liquidity === "Property" || a.liquidity === "Liability";
    return a.liquidity === nwLiqFilter;
  }).sort((a, b) => Math.abs(b.valueSgd) - Math.abs(a.valueSgd));

  const liqTone = liq => {
    if (liq === "Liquid") return "good";
    if (liq === "Locked") return "info";
    if (liq === "Property") return "pink";
    if (liq === "Liability") return "bad";
    return "neutral";
  };

  // Dynamic wealth signals & goals derived purely from live sheet rows (zero hardcoded personal data)
  const wProfRow = (wb.cardRules || []).find(r => r.shortName === "__WPROF__") || null;
  const wGoalRows = (wb.cardRules || []).filter(r => r.shortName === "__WGOAL__").map(r => ({
    id: r.fullName,
    name: r.bank,
    owner: r.last4,
    fundingSource: r.rewardType,
    priority: r.bonusRate || r.verdict,
    targetSgd: Number(r.minSpend || 0),
    targetDate: r.deadline || "",
    note: r.rule || ""
  }));
  const committedGoals = wGoalRows
    .filter(g => g.priority === "Committed" && g.targetSgd > 0)
    .sort((a, b) => String(a.targetDate || "9999").localeCompare(String(b.targetDate || "9999")));
  const fiGoal = wGoalRows.find(g => g.priority === "Horizon" && g.targetSgd > 0) || null;
  const committedTotal = committedGoals.reduce((s, g) => s + g.targetSgd, 0);
  const emergTarget = wProfRow ? Number(wProfRow.cap || 0) : 0;
  const fiLeanTarget = wProfRow ? Number(wProfRow.annualFee || 0) : 0;
  const singleStockCapPct = wProfRow && Number(wProfRow.bonusRate) > 0 ? Number(wProfRow.bonusRate) : 25;
  const singleStockPolicy = wProfRow ? String(wProfRow.verdict || "") : "";
  const cashAllocNote = wProfRow ? String(wProfRow.rule || "") : "";
  const targetSavingsRatePct = wProfRow && Number(wProfRow.deadline) > 0 ? Math.round(Number(wProfRow.deadline)) : 0;
  const takeHomeMonthly = wProfRow ? Number(wProfRow.minSpend || 0) : 0;
  const wProfMetaParts = wProfRow ? String(wProfRow.rewardType || "").split("|").map(s => s.trim()) : [];
  const fiSwrLabel = wProfMetaParts[1] || "";
  const fiMonthlySpend = Number(wProfMetaParts[2] || 0);

  // Clean monthly recurring burn & actual savings surplus/rate from transactions + __WPROF__ take-home
  const cleanFlow = computeCleanSpendSummary_(wb, { period: "ALL", pool: "ALL" });
  const monthlyRecBurn = cleanFlow.hasData && cleanFlow.recurringPerMo > 0 ? cleanFlow.recurringPerMo : 5500;
  const hasActualSavings = takeHomeMonthly > 0 && cleanFlow.hasData && cleanFlow.recurringPerMo > 0;
  const actualSurplus = hasActualSavings ? (takeHomeMonthly - monthlyRecBurn) : 0;
  const actualSavingsRatePct = hasActualSavings ? (actualSurplus / takeHomeMonthly) * 100 : 0;
  const completeMonthsLabel = `last ${cleanFlow.monthsCount} complete month${cleanFlow.monthsCount > 1 ? "s" : ""}`;

  // Liquidity Waterfall & Real Runway
  const cashPlusYield = liveCash + liveYield;
  const afterCommitted = cashPlusYield - committedTotal;
  const freeToInvest = afterCommitted - emergTarget;
  const realRunwayMonths = monthlyRecBurn > 0 ? Math.max(0, afterCommitted / monthlyRecBurn) : 0;
  const fiRunwayMonths = fiMonthlySpend > 0 ? Math.max(0, afterCommitted / fiMonthlySpend) : 0;

  const wfScale = Math.max(cashPlusYield, emergTarget + committedTotal, 1);
  const wfMilestonesPct = Math.min(100, (Math.min(committedTotal, cashPlusYield) / wfScale) * 100);
  const wfEmergPct = Math.min(100 - wfMilestonesPct, (Math.max(0, Math.min(emergTarget, cashPlusYield - committedTotal)) / wfScale) * 100);
  const wfFreePct = Math.min(100 - wfMilestonesPct - wfEmergPct, (Math.max(0, freeToInvest) / wfScale) * 100);
  const wfShortfallPct = freeToInvest < 0 ? Math.max(0, 100 - wfMilestonesPct - wfEmergPct) : 0;

  // Evaluate each committed __WGOAL__ chronologically after reserving Emergency Fund first
  const emergFromCash = Math.min(liveCash, emergTarget);
  const emergFromYield = Math.min(liveYield, Math.max(0, emergTarget - emergFromCash));
  let remCash = Math.max(0, liveCash - emergFromCash);
  let remYield = Math.max(0, liveYield - emergFromYield);
  let surplusUsed = 0;
  const evaluatedGoals = committedGoals.map(g => {
    const srcLower = String(g.fundingSource || "").toLowerCase();
    const isYieldOnly = (srcLower.includes("yield") || srcLower.includes("ssb")) && !srcLower.includes("cash");
    const isCashOnly = srcLower.includes("cash") && !srcLower.includes("yield") && !srcLower.includes("ssb");
    const monthsLeft = monthsRemaining_(g.targetDate);
    const horizon = monthsLeft !== null ? monthsLeft : 0;

    let poolAvail = 0;
    if (isYieldOnly) {
      poolAvail = Math.max(0, remYield);
      remYield = Math.max(0, remYield - g.targetSgd);
    } else if (isCashOnly) {
      poolAvail = Math.max(0, remCash);
      remCash = Math.max(0, remCash - g.targetSgd);
    } else {
      poolAvail = Math.max(0, remCash + remYield);
      const drawCash = Math.min(remCash, g.targetSgd);
      remCash = Math.max(0, remCash - drawCash);
      const remNeed = g.targetSgd - drawCash;
      if (remNeed > 0) remYield = Math.max(0, remYield - remNeed);
    }

    const cumSurplusByDate = hasActualSavings && actualSurplus > 0 ? actualSurplus * horizon : 0;
    const availSurplus = Math.max(0, cumSurplusByDate - surplusUsed);
    if (poolAvail < g.targetSgd && availSurplus > 0) {
      surplusUsed += Math.min(availSurplus, g.targetSgd - poolAvail);
    }
    const totalProjected = poolAvail + availSurplus;
    const fundedPct = g.targetSgd > 0 ? Math.min(100, (totalProjected / g.targetSgd) * 100) : 100;

    let statusLabel = "Funded";
    let statusTone = "good";
    if (totalProjected < g.targetSgd) {
      statusLabel = "Shortfall";
      statusTone = "bad";
    } else if (poolAvail < g.targetSgd && totalProjected < g.targetSgd * 1.15) {
      statusLabel = "Tight";
      statusTone = "warn";
    }

    const countdownText = monthsLeft === null
      ? (g.targetDate || "Upcoming")
      : (monthsLeft === 0 ? "Due now" : (monthsLeft >= 24 ? `in ~${(monthsLeft / 12).toFixed(1)}y` : `in ${monthsLeft}m`));

    return {
      ...g,
      monthsLeft,
      countdownText,
      poolAvail,
      availSurplus,
      totalProjected,
      fundedPct,
      statusLabel,
      statusTone
    };
  });

  // Next Actions strip (#13) with 1-click ✓ check-off & Pending Verification drawer
  const { active: nextActions, pending: pendingActions } = collectNextActionsWithState_(wb);
  const topNextActions = nextActions.slice(0, 5);
  const moreNextActions = nextActions.slice(5);
  const escJsStr_ = s => String(s || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const renderActionChip = a => {
    const t = getTone_(a.tone);
    const tabJs = escJsStr_(a.tab || "nw");
    const subJs = escJsStr_(a.sub || "");
    const ancJs = escJsStr_(a.anchor || "");
    const idJs = escJsStr_(a.id || "");
    const tipAttr = escHtml_(a.hint || `Open ${a.tabHint || "tab"} to handle this action`);
    return `<div class="inline-flex items-stretch rounded-lg border ${t.bg} ${t.border} overflow-hidden">
      <button type="button" onclick="goToNextAction_('${tabJs}','${subJs}','${ancJs}')" title="${tipAttr}" class="min-h-[36px] px-2.5 py-1.5 text-left text-xs inline-flex items-center gap-1.5 hover:brightness-110 transition">
        <span class="w-2 h-2 rounded-full shrink-0" style="background:${t.hex}" aria-hidden="true"></span>
        <span class="font-semibold ${t.text} shrink-0">${escHtml_(a.badge)}</span>
        <span class="text-slate-100">${escHtml_(a.label)}</span>
        <span class="text-slate-400 shrink-0">→ ${escHtml_(a.tabHint)}</span>
      </button>
      <button type="button" onclick="ackAction_('${idJs}')" title="Mark done (moves to Pending Verification; Undo anytime)" aria-label="Mark ${escHtml_(a.label)} done" class="min-h-[36px] px-2 border-l ${t.border} text-xs font-bold text-slate-300 hover:text-emerald-300 hover:bg-emerald-500/15 transition">✓</button>
    </div>`;
  };
  const renderPendingChip = a => {
    const idJs = escJsStr_(a.id || "");
    const ack = a.ack || {};
    const statusTxt = ack.status === "pending_verification" && ack.verifyAfter
      ? `Verify on ${ack.verifyAfter} stmt`
      : (ack.ackedDate ? `Done ${ack.ackedDate}` : "Done");
    return `<div class="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-xs">
      <span class="text-emerald-300 font-semibold">✓</span>
      <span class="text-slate-200">${escHtml_(a.label)}</span>
      <span class="text-slate-400 text-xs">• ${escHtml_(statusTxt)}</span>
      <button type="button" onclick="unackAction_('${idJs}')" class="ml-0.5 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium transition">Undo</button>
    </div>`;
  };

  // Wealth Signals
  const signals = [];
  const isDiversifiedEtf = a => /etf|core|index|world|vwra|fwra|webn|sp500|s&p|msci|fund/i.test(`${a.name || ""} ${a.notes || ""}`);
  const eqRows = accounts.filter(a => a.bucket === "Liquid Equities" && a.valueSgd > 0);
  const singleStockRows = eqRows.filter(a => !isDiversifiedEtf(a)).sort((a, b) => b.valueSgd - a.valueSgd);
  const topSingleStock = singleStockRows[0];
  if (topSingleStock && liveEquities > 0) {
    const share = (topSingleStock.valueSgd / liveEquities) * 100;
    if (share >= singleStockCapPct) {
      const verifiedTag = topSingleStock.verified ? ` • verified ${escHtml_(topSingleStock.verified)}` : "";
      signals.push({
        tone: "warn",
        title: `Single-Stock Concentration: ${escHtml_(topSingleStock.name)} (${share.toFixed(1)}% of Equities)`,
        body: `<span class="tabular-nums">${fmt0(topSingleStock.valueSgd)} (${(liveLiquid > 0 ? (topSingleStock.valueSgd / liveLiquid) * 100 : 0).toFixed(1)}% of Liquid NW${verifiedTag})</span> exceeds ${singleStockCapPct}% cap. ${escHtml_(singleStockPolicy || "Consider trimming gradually into diversified ETFs.")}`
      });
    }
  }
  accounts.filter(a => a.bucket === "Liquid Cash" && a.valueSgd > 0).forEach(a => {
    const capMatch = String(a.notes || "").match(/cap\s*s?\$?\s*(\d+(?:\.\d+)?)\s*k/i);
    if (capMatch) {
      const capSgd = parseFloat(capMatch[1]) * 1000;
      if (a.valueSgd > capSgd + 500) {
        signals.push({
          tone: "warn",
          title: `Over Bonus Cap: ${escHtml_(a.name)} — ${fmt0(a.valueSgd - capSgd)} excess`,
          body: `<span class="tabular-nums">${fmt0(a.valueSgd)} sits above its ${fmt0(capSgd)} bonus cap</span> (excess earns base rate only). ${cashAllocNote ? "Sweep excess per your Cash Allocation plan above." : "Sweep excess into higher-yield savings, money market, or SSB."}`
        });
      }
    }
  });
  const liabRows = accounts.filter(a => a.liquidity === "Liability" && a.valueSgd < 0);
  liabRows.forEach(l => {
    signals.push({
      tone: "info",
      title: `${escHtml_(l.name)} (<span class="tabular-nums">${fmt0(Math.abs(l.valueSgd))}</span>)`,
      body: escHtml_(l.notes || `Tracked at ${Math.abs((l.yieldRate || 0) * 100).toFixed(2)}% p.a.`)
    });
  });

  // KPI Sparklines
  const totalSeries = hist.map(h => Number(h.total || 0));
  if (accounts.length && hist.length && Math.abs(liveTotal - Number(latest.total || 0)) >= 1) {
    totalSeries.push(liveTotal);
  }
  const nwSparkColor = totalSeries.length >= 2 && totalSeries[totalSeries.length - 1] < totalSeries[0] ? "#f43f5e" : "#10b981";
  const nwSparkDesktop = renderSparklineSvg_(totalSeries, { width: 58, height: 22, color: nwSparkColor, className: "hidden sm:block" });
  const nwSparkMobile = renderSparklineSvg_(totalSeries, { width: 110, height: 20, color: nwSparkColor, className: "sm:hidden block mt-1" });
  const finSparkDesktop = renderSparklineSvg_(hist.map(h => Number(h.financialNw !== undefined ? h.financialNw : h.total || 0)), { width: 58, height: 22, color: "#8b5cf6", className: "hidden sm:block" });
  const liqSparkDesktop = renderSparklineSvg_(hist.map(h => Number(h.liquid || 0)), { width: 58, height: 22, color: "#38bdf8", className: "hidden sm:block" });

  // Weighted yields for Cash+Yield summary
  const cashYieldAccs = accounts.filter(a => (a.bucket === "Liquid Cash" || a.bucket === "Liquid Yield") && a.valueSgd > 0);
  const wtdCashYield = cashPlusYield > 0
    ? (cashYieldAccs.reduce((s, a) => s + Number(a.valueSgd || 0) * Number(a.yieldRate || 0), 0) / cashPlusYield) * 100
    : 0;

  return `
    ${(nextActions.length || pendingActions.length) ? `
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-2 shadow-sm shadow-black/25">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <h2 class="text-xs font-semibold uppercase tracking-wider text-slate-200">⚡ Next Actions (${nextActions.length})</h2>
          <span class="text-xs text-slate-400 hidden sm:inline">Tap ✓ to mark done (verified on next statement • Undo anytime)</span>
        </div>
        <span class="text-xs text-slate-400">Red = ≤30d / billed • Amber = soon</span>
      </div>
      ${nextActions.length ? `
      <div class="flex flex-wrap gap-1.5">
        ${topNextActions.map(renderActionChip).join("")}
      </div>` : `<p class="text-xs text-emerald-300 font-medium">All active actions ticked off ✓</p>`}
      ${moreNextActions.length ? `
      <details class="text-xs text-slate-400 pt-0.5">
        <summary class="cursor-pointer hover:text-slate-200 select-none font-medium">+${moreNextActions.length} more action${moreNextActions.length > 1 ? "s" : ""}</summary>
        <div class="flex flex-wrap gap-1.5 mt-2">
          ${moreNextActions.map(renderActionChip).join("")}
        </div>
      </details>` : ""}
      ${pendingActions.length ? `
      <details class="text-xs text-slate-400 pt-0.5">
        <summary class="cursor-pointer hover:text-emerald-300 select-none font-medium text-emerald-300/90">✓ Pending Verification / Done (${pendingActions.length})</summary>
        <div class="flex flex-wrap gap-1.5 mt-2">
          ${pendingActions.map(renderPendingChip).join("")}
        </div>
      </details>` : ""}
    </div>` : ""}

    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      ${kpi({
        label: `Total Net Worth (${accounts.length ? "Live" : escHtml_(latest.label)})`,
        value: fmt0(liveTotal),
        sparkSvg: nwSparkDesktop,
        sub: `${nwSparkMobile}${prev
          ? `<span class="${mom >= 0 ? "text-emerald-300" : "text-rose-300"}">${mom >= 0 ? "+" : ""}${fmt0(mom)} (${mom >= 0 ? "+" : ""}${momPct.toFixed(1)}%) vs ${escHtml_(prev.label)}</span>`
          : `Latest snapshot: ${escHtml_(latest.label)}`}`,
        tone: "good"
      })}
      ${kpi({
        label: "Financial NW (Excl. Home)",
        value: fmt0(liveFinNw),
        sparkSvg: finSparkDesktop,
        sub: `${finPct.toFixed(1)}% Investable / FIRE Corpus`,
        tone: "violet"
      })}
      ${kpi({
        label: "Liquid Accessible NW",
        value: fmt0(liveLiquid),
        sparkSvg: liqSparkDesktop,
        sub: `${liqPct.toFixed(1)}% Liquid (Excl. Statutory &amp; Home)`,
        tone: "info"
      })}
      ${hasProperty ? kpi({
        label: "Net Home Equity (50%)",
        value: fmt0(liveHomeEq),
        valueTone: "pink",
        sub: `Val ${fmt0(livePropVal)} − Loan ${fmt0(liveMortDebt)}`,
        tone: "pink"
      }) : kpi({
        label: "Short-Term Debt (BT)",
        value: fmt0(latest.debt),
        valueTone: latest.debt === 0 ? "good" : "warn",
        sub: latest.debt === 0 ? "Debt Free ✓" : "Balance transfer active",
        tone: "warn"
      })}
    </div>

    ${(wProfRow || wGoalRows.length || hasActualSavings) ? `
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3.5 shadow-sm shadow-black/25">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-semibold text-slate-100">🎯 Cashflow, Liquidity Waterfall &amp; Goals</h2>
          <p class="text-xs text-slate-400">Near-term cash ring-fences + long-term Financial Independence progress</p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          ${hasActualSavings ? statusBadge(`Savings: ${actualSavingsRatePct.toFixed(1)}% (+${fmt0(actualSurplus)}/mo)`, actualSavingsRatePct >= targetSavingsRatePct ? "good" : "warn") : ""}
          ${targetSavingsRatePct > 0 ? statusBadge(`Target: ${targetSavingsRatePct}%`, "neutral") : ""}
        </div>
      </div>

      ${hasActualSavings ? `
      <div class="fc-surface-2 border border-slate-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span class="text-slate-400">Base Take-Home <strong class="text-slate-100">${fmt0(takeHomeMonthly)}/mo</strong></span>
          <span class="text-slate-500">−</span>
          <span class="text-slate-400">Clean Burn <strong class="text-slate-100">${fmt0(monthlyRecBurn)}/mo</strong></span>
          <span class="text-slate-500">=</span>
          <span class="text-slate-400">Surplus <strong class="${actualSurplus >= 0 ? "text-emerald-300" : "text-rose-300"}">${actualSurplus >= 0 ? "+" : ""}${fmt0(actualSurplus)}/mo</strong> (${actualSavingsRatePct.toFixed(1)}%)</span>
        </div>
        <span class="text-slate-400">Based on ${escHtml_(completeMonthsLabel)}</span>
      </div>` : ""}

      <!-- Single Liquidity Waterfall Bar -->
      <div class="fc-surface-2 border border-slate-800 rounded-lg p-3.5 space-y-2.5 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-semibold text-slate-100">Liquidity Waterfall &amp; Real Emergency Runway</div>
          <div class="flex flex-wrap items-center gap-1.5 tabular-nums">
            ${statusBadge(`Real Runway: ${realRunwayMonths.toFixed(1)} mo`, afterCommitted >= emergTarget ? "good" : "bad")}
            ${fiMonthlySpend > 0 ? `<span class="text-slate-400">(${fiRunwayMonths.toFixed(1)} mo @ ${fmt0(fiMonthlySpend)}/mo FI)</span>` : ""}
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums text-slate-300">
          <span>Cash+Yield <strong class="text-slate-100">${fmt0(cashPlusYield)}</strong></span>
          <span class="text-slate-400">−</span>
          <span>Milestones <strong class="text-amber-300">${fmt0(committedTotal)}</strong></span>
          <span class="text-slate-400">−</span>
          <span>Emergency Fund <strong class="text-emerald-300">${fmt0(emergTarget)}</strong></span>
          <span class="text-slate-400">=</span>
          <span>Free to Invest <strong class="${freeToInvest >= 0 ? "text-sky-300" : "text-rose-300"}">${fmt0(freeToInvest)}</strong></span>
        </div>
        ${progressBar({
          height: "h-4",
          segments: [
            { pct: wfMilestonesPct, tone: "warn" },
            { pct: wfEmergPct, tone: "good" },
            { pct: wfFreePct, tone: "info" },
            ...(wfShortfallPct > 0 ? [{ pct: wfShortfallPct, tone: "bad" }] : [])
          ]
        })}
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-400 tabular-nums">
          <span><span class="inline-block w-2.5 h-2.5 rounded-sm bg-amber-400 mr-1"></span>Milestones: <strong class="text-slate-200">${fmt0(committedTotal)}</strong> (${wfMilestonesPct.toFixed(0)}%)</span>
          <span><span class="inline-block w-2.5 h-2.5 rounded-sm bg-emerald-400 mr-1"></span>Emergency Fund: <strong class="text-slate-200">${fmt0(emergTarget)}</strong> (${wfEmergPct.toFixed(0)}%)</span>
          <span><span class="inline-block w-2.5 h-2.5 rounded-sm bg-sky-400 mr-1"></span>Free to Invest: <strong class="${freeToInvest >= 0 ? "text-sky-300" : "text-rose-300"}">${fmt0(freeToInvest)}</strong> (${wfFreePct.toFixed(0)}%)</span>
        </div>
        ${cashAllocNote && freeToInvest > 5000 ? (() => {
          const parts = cashAllocNote.split(/\s*\|\|\s*|\n+/).map(s => s.trim()).filter(Boolean);
          return `<div class="text-slate-300 pt-2 border-t border-slate-800/70 space-y-1.5 leading-relaxed">${parts.map((line, idx) => {
            const m = line.match(/^([^:]{2,32}:)\s*(.*)$/);
            const icon = idx === 0 ? "💡" : "🗓️";
            const tone = idx === 0 ? "text-emerald-300" : "text-sky-300";
            return m
              ? `<div class="flex items-start gap-1.5"><span class="shrink-0">${icon}</span><span><strong class="${tone}">${escHtml_(m[1])}</strong> ${escHtml_(m[2])}</span></div>`
              : `<div class="flex items-start gap-1.5"><span class="shrink-0">${icon}</span><span>${escHtml_(line)}</span></div>`;
          }).join("")}</div>`;
        })() : ""}
      </div>

      ${evaluatedGoals.length ? `
      <div class="space-y-2">
        <div class="flex flex-wrap items-baseline justify-between gap-1">
          <div class="text-xs font-semibold uppercase tracking-wider text-slate-400">Near-Term Committed Milestones (${evaluatedGoals.length})</div>
          ${emergTarget > 0 ? `<span class="text-xs text-slate-400 tabular-nums">Pools shown after reserving ${fmt0(emergTarget)} Emergency Fund</span>` : ""}
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
          ${evaluatedGoals.map(g => `
            <div class="fc-surface-2 border border-slate-800 rounded-lg p-3 space-y-2">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0 flex-1">
                  <div class="font-semibold text-slate-100 break-words leading-snug">${escHtml_(g.name)}</div>
                  <div class="text-slate-400 tabular-nums mt-0.5">${escHtml_(g.targetDate || "Upcoming")} (${escHtml_(g.countdownText)}) • ${escHtml_(g.fundingSource)}</div>
                </div>
                <div class="text-right shrink-0">
                  <div class="font-bold tabular-nums text-slate-100">${fmt0(g.targetSgd)}</div>
                  <div class="mt-0.5">${statusBadge(g.statusLabel, g.statusTone)}</div>
                </div>
              </div>
              ${progressBar({
                pct: g.fundedPct,
                variant: "hurdle",
                height: "h-1.5",
                labelLeft: `Pool ${fmt0(g.poolAvail)}${g.availSurplus > 0 ? ` + ${fmt0(g.availSurplus)} surplus` : ""}`,
                labelRight: g.totalProjected >= g.targetSgd ? `${Math.round((g.totalProjected / g.targetSgd) * 100)}% covered` : `Short ${fmt0(g.targetSgd - g.totalProjected)}`
              })}
              ${g.note ? `<div class="text-slate-400 leading-relaxed break-words">${escHtml_(g.note)}</div>` : ""}
            </div>`).join("")}
        </div>
      </div>` : ""}

      ${fiGoal ? (() => {
        const fiPct = fiGoal.targetSgd > 0 ? Math.min(100, (liveLiquid / fiGoal.targetSgd) * 100) : 0;
        const leanPct = fiLeanTarget > 0 ? Math.min(100, (liveLiquid / fiLeanTarget) * 100) : 0;
        const fiHorizonYear = fiGoal.targetDate ? String(fiGoal.targetDate).slice(0, 4) : "";
        const fiMonths = monthsRemaining_(fiGoal.targetDate);
        const fiCountdown = fiMonths !== null ? `~${Math.round(fiMonths / 12)}y` : "";
        return `
        <div class="fc-surface-2 border border-slate-800 rounded-lg p-3 space-y-2 text-xs">
          <div class="flex flex-wrap justify-between items-baseline gap-1">
            <span class="font-bold text-violet-300">🏔️ ${escHtml_(fiGoal.name)}</span>
            <span class="tabular-nums text-slate-200"><strong>${fmt0(liveLiquid)}</strong> / ${fmt0(fiGoal.targetSgd)} (<strong>${fiPct.toFixed(1)}%</strong>)</span>
          </div>
          ${progressBar({ pct: fiPct, tone: "violet", height: "h-2.5", markerPct: fiLeanTarget > 0 && fiGoal.targetSgd > 0 ? Math.min(98, (fiLeanTarget / fiGoal.targetSgd) * 100) : null, markerTitle: fiLeanTarget > 0 ? `Lean FI: ${fmt0(fiLeanTarget)}` : "" })}
          <div class="flex flex-wrap justify-between items-baseline gap-1 text-slate-400 tabular-nums">
            <span>${fiLeanTarget > 0 ? `Lean Midpoint: <strong class="text-slate-200">${fmt0(fiLeanTarget)}</strong> (${leanPct.toFixed(0)}% reached)` : "Liquid NW vs. FI Target"}</span>
            <span>${[fiMonthlySpend > 0 ? `${fmt0(fiMonthlySpend)}/mo FI spend` : "", fiSwrLabel ? `${escHtml_(fiSwrLabel)} SWR` : "", fiHorizonYear ? `Target ${fiHorizonYear}${fiCountdown ? ` (${fiCountdown})` : ""}` : ""].filter(Boolean).join(" • ")}</span>
          </div>
          ${fiGoal.note ? `<div class="text-slate-400 leading-relaxed break-words">${escHtml_(fiGoal.note)}</div>` : ""}
        </div>`;
      })() : ""}
    </div>` : ""}

    ${selectedScope === "household" ? `
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-4"><div class="text-slate-400">1. Pre-Combine Personal Pool</div><div class="text-lg font-bold mt-0.5 tabular-nums">${fmt0(latest.ksPool)}</div></div>
      <div class="bg-slate-900 border border-sky-500/35 rounded-xl p-4"><div class="text-sky-300 font-semibold">2. Joint Household Pool</div><div class="text-lg font-bold mt-0.5 tabular-nums">${fmt0(latest.jointPool)}</div></div>
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-4"><div class="text-slate-400">3. Individual Statutory (CPF/SRS)</div><div class="text-lg font-bold mt-0.5 tabular-nums">${fmt0(latest.statutoryPool)}</div></div>
    </div>` : ""}

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2 shadow-sm shadow-black/25">
        <div class="flex flex-wrap justify-between items-baseline gap-1">
          <h2 class="text-sm font-semibold text-slate-100">Net Worth Trajectory (Financial + Home Equity)</h2>
          <span class="text-xs text-slate-400 tabular-nums">${hist.length} snapshots</span>
        </div>
        ${renderNwTrajectorySvg_(hist)}
        <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
          <span><span class="inline-block w-2.5 h-2.5 rounded-sm bg-violet-500 mr-1"></span>Financial NW</span>
          ${hist.some(h => Number(h.homeEquity || 0) > 0) ? `<span><span class="inline-block w-2.5 h-2.5 rounded-sm bg-pink-500 mr-1"></span>Home Equity</span>` : ""}
          <span><span class="inline-block w-3 h-0.5 bg-sky-400 align-middle mr-1"></span>Liquid NW</span>
          ${hist.some(h => Number(h.debt || 0) > 0) ? `<span><span class="inline-block w-2.5 h-2.5 rounded-sm bg-rose-500 mr-1"></span>ST Debt</span>` : ""}
        </div>
      </div>

      <div class="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
        <div class="flex flex-wrap items-baseline justify-between gap-1">
          <h2 class="text-sm font-semibold text-slate-100">5-Bucket Allocation Mix (${accounts.length ? "Live" : escHtml_(latest.label)})</h2>
          ${wtdCashYield > 0 ? `<span class="text-xs text-slate-400 tabular-nums">Weighted Yield: ${wtdCashYield.toFixed(2)}% p.a.</span>` : ""}
        </div>
        <div class="flex flex-col sm:flex-row items-center gap-4">
          ${renderAllocDonutSvg_(mix, liveTotal)}
          <div class="w-full flex-1 space-y-2">
            ${mix.map(m => {
              const pct = liveTotal > 0 ? (m.val / liveTotal) * 100 : 0;
              return `
                <div class="text-xs space-y-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-medium text-slate-200 flex items-center gap-1.5 min-w-0">
                      <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${m.color}"></span>
                      <span class="truncate">${escHtml_(m.name.split(" (")[0])}</span>
                    </span>
                    <strong class="tabular-nums shrink-0">${fmt0(m.val)} (${pct.toFixed(1)}%)</strong>
                  </div>
                  ${progressBar({ height: "h-1.5", segments: [{ pct: Math.max(0, pct), color: m.color }] })}
                </div>`;
            }).join("")}
          </div>
        </div>
      </div>
    </div>

    ${signals.length ? `
    <div id="nwSignals" class="grid grid-cols-1 md:grid-cols-2 gap-3">
      ${signals.map(sig => alertBanner({ tone: sig.tone, title: sig.title, body: sig.body, leftAccent: true })).join("")}
    </div>` : ""}

    ${accounts.length ? (() => {
      const invHoldCount = (wb.cardRules || []).filter(r => r.shortName === "__INVHOLD__").length;
      const invProfRow = (wb.cardRules || []).find(r => r.shortName === "__INVPROF__") || null;
      const invAsOf = invProfRow ? String(invProfRow.bank || "").trim() : "";
      const isEquityTrackedAcct_ = a => invHoldCount > 0 && (a.bucket === "Liquid Equities" || /\bsrs\b/i.test(String(a.name || "")));
      const invJumpBtn_ = label => `<button type="button" onclick="activeInvView='portfolio';activeInvCategory='ALL';setTab_('inv')" class="text-sky-400 hover:underline font-medium whitespace-nowrap">${label}</button>`;
      return `
    <div id="nwAccounts" class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
      <div class="flex flex-wrap justify-between items-center gap-2">
        <div>
          <h2 class="text-sm font-semibold text-slate-100">Live Accounts &amp; Holdings (${filteredAccounts.length})</h2>
          <p class="text-xs text-slate-400">Live prices update on Sync${invHoldCount > 0 ? ` · ${invJumpBtn_(`View ${invHoldCount} equity holdings in Invest${invAsOf ? ` (${escHtml_(invAsOf)} stmt)` : ""} →`)}` : ""}.</p>
        </div>
        ${segmentedControl({
          ariaLabel: "Filter accounts by liquidity tier",
          onClickFn: "setNwLiqFilter_",
          active: nwLiqFilter,
          size: "sm",
          options: liqFilters.map(f => ({ id: f, label: f }))
        })}
      </div>
      <!-- Mobile Stacked Account Cards (<640px) -->
      <div class="sm:hidden space-y-2">
        ${filteredAccounts.map(a => {
          const share = liveTotal ? (a.valueSgd / liveTotal) * 100 : 0;
          const yldDisp = a.yieldRate ? `${(a.yieldRate * 100).toFixed(2)}%` : "—";
          const unitsTxt = Number(a.units || 0) > 1 && Number(a.unitPrice || 0) > 0
            ? `${Number(a.units).toLocaleString("en-SG")} sh × ${escHtml_(a.currency || "USD")} ${Number(a.unitPrice).toFixed(2)}`
            : "";
          return `
            <div class="fc-surface-2 border border-slate-800 rounded-lg p-3 space-y-1.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-xs font-semibold text-slate-100 break-words">${escHtml_(a.name)}</div>
                  <div class="text-xs text-slate-400">${escHtml_(a.institution)} • ${escHtml_(a.bucket)}${a.owner ? ` • ${escHtml_(a.owner)}` : ""}</div>
                  ${unitsTxt ? `<div class="text-xs text-violet-300 tabular-nums">${unitsTxt}</div>` : ""}
                </div>
                <div class="text-right shrink-0">
                  <div class="text-xs font-bold tabular-nums ${a.valueSgd < 0 ? "text-rose-300" : "text-slate-100"}">${fmt0(a.valueSgd)}</div>
                  <div class="text-xs text-slate-400 tabular-nums">${share.toFixed(1)}% • ${yldDisp}</div>
                </div>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-slate-800/70">
                <div class="flex items-center gap-1.5">
                  ${statusBadge(escHtml_(a.liquidity), liqTone(a.liquidity))}
                  ${a.verified ? `<span class="text-xs text-slate-400 tabular-nums">${escHtml_(a.verified)}</span>` : ""}
                  ${isEquityTrackedAcct_(a) ? `<span class="text-xs">${invJumpBtn_("Holdings →")}</span>` : ""}
                </div>
                ${a.notes ? `<span class="text-xs text-slate-400 break-words">${escHtml_(a.notes)}</span>` : ""}
              </div>
            </div>`;
        }).join("")}
      </div>
      <!-- Desktop Table (>=640px) -->
      <div class="hidden sm:block overflow-x-auto">
        <table class="w-full text-xs border-collapse">
          <thead>
            <tr class="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
              <th class="text-left py-2 pr-3">Account / Asset</th>
              <th class="text-left py-2 px-2">Bucket</th>
              <th class="text-center py-2 px-2">Tier</th>
              <th class="text-right py-2 px-2">Value (SGD)</th>
              <th class="text-right py-2 px-2">Share</th>
              <th class="text-right py-2 px-2">Rate / Yield</th>
              <th class="text-left py-2 pl-3">Notes</th>
            </tr>
          </thead>
          <tbody>
            ${filteredAccounts.map(a => {
              const share = liveTotal ? (a.valueSgd / liveTotal) * 100 : 0;
              const yldDisp = a.yieldRate ? `${(a.yieldRate * 100).toFixed(2)}%` : "—";
              const unitsTxt = Number(a.units || 0) > 1 && Number(a.unitPrice || 0) > 0
                ? `${Number(a.units).toLocaleString("en-SG")} units × ${escHtml_(a.currency || "USD")} ${Number(a.unitPrice).toFixed(2)}`
                : "";
              return `
                <tr class="border-b border-slate-800/70">
                  <td class="py-2 pr-3 font-medium text-slate-100 whitespace-nowrap">
                    <div class="flex items-center gap-2">
                      <span>${escHtml_(a.name)} <span class="text-slate-400 font-normal">• ${escHtml_(a.institution)}</span></span>
                      ${isEquityTrackedAcct_(a) ? invJumpBtn_("Holdings →") : ""}
                    </div>
                    ${(a.owner || a.verified || unitsTxt) ? `<div class="text-xs font-normal text-slate-400 tabular-nums">${[a.owner, unitsTxt, a.verified ? `Ver ${a.verified}` : ""].filter(Boolean).map(escHtml_).join(" • ")}</div>` : ""}
                  </td>
                  <td class="py-2 px-2 text-slate-300 whitespace-nowrap">${escHtml_(a.bucket)}</td>
                  <td class="py-2 px-2 text-center">${statusBadge(escHtml_(a.liquidity), liqTone(a.liquidity))}</td>
                  <td class="py-2 px-2 text-right font-semibold tabular-nums ${a.valueSgd < 0 ? "text-rose-300" : "text-slate-100"}">${fmt0(a.valueSgd)}</td>
                  <td class="py-2 px-2 text-right tabular-nums text-slate-400">${share.toFixed(1)}%</td>
                  <td class="py-2 px-2 text-right tabular-nums text-slate-300">${yldDisp}</td>
                  <td class="py-2 pl-3 text-slate-400 min-w-[200px]">${escHtml_(a.notes || "")}</td>
                </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    </div>`;
    })() : ""}

    ${ssb.length ? `
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
      <div class="flex flex-wrap justify-between items-baseline gap-1">
        <h2 class="text-sm font-semibold text-slate-100">SSB Redemption Priority Queue (Lowest Current Yield First)</h2>
        <span class="text-xs text-slate-400 tabular-nums">Redeem #1 first • Total ${fmt0(ssbTotal)}</span>
      </div>
      <!-- Mobile Stacked SSB Cards (<640px) -->
      <div class="sm:hidden space-y-2">
        ${ssb.map((s, idx) => `
          <div class="fc-surface-2 border ${idx === 0 ? "border-amber-500/40" : "border-slate-800"} rounded-lg p-3 flex items-center justify-between gap-2 text-xs">
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <span class="font-bold ${idx === 0 ? "text-amber-300" : "text-slate-400"}">#${idx + 1}</span>
                <span class="font-semibold text-slate-100">${escHtml_(s.issue)}</span>
                ${idx === 0 ? statusBadge("Redeem First", "warn") : ""}
              </div>
              <div class="text-xs text-slate-400 tabular-nums mt-0.5">Latest ${s.curRate.toFixed(2)}% • 10Y Avg ${s.avgRate.toFixed(2)}%</div>
            </div>
            <div class="font-bold tabular-nums text-slate-100 shrink-0">${fmt0(s.amount)}</div>
          </div>`).join("")}
      </div>
      <!-- Desktop Table (>=640px) -->
      <div class="hidden sm:block overflow-x-auto">
        <table class="w-full text-xs border-collapse">
          <thead><tr class="border-b border-slate-800 text-slate-400 uppercase tracking-wider"><th class="text-left py-1.5">Priority</th><th class="text-left py-1.5">SSB Issue</th><th class="text-right py-1.5">Principal</th><th class="text-right py-1.5">Latest Yr %</th><th class="text-right py-1.5">10Y Avg %</th></tr></thead>
          <tbody>
            ${ssb.map((s, idx) => `
              <tr class="border-b border-slate-800/70">
                <td class="py-1.5 font-semibold ${idx === 0 ? "text-amber-300" : "text-slate-400"}">#${idx + 1} ${idx === 0 ? "(Redeem First)" : ""}</td>
                <td class="py-1.5 font-medium text-slate-100">${escHtml_(s.issue)}</td>
                <td class="py-1.5 text-right tabular-nums">${fmt0(s.amount)}</td>
                <td class="py-1.5 text-right tabular-nums">${s.curRate.toFixed(2)}%</td>
                <td class="py-1.5 text-right tabular-nums text-slate-400">${s.avgRate.toFixed(2)}%</td>
              </tr>`).join("")}
          </tbody>
          <tfoot>
            <tr class="border-t border-slate-700 text-slate-200 font-semibold">
              <td class="py-1.5" colspan="2">Total SSB Holdings (${ssb.length})</td>
              <td class="py-1.5 text-right tabular-nums">${fmt0(ssbTotal)}</td>
              <td class="py-1.5" colspan="2"></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>` : ""}`;
}
