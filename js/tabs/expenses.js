/* TAB 2: Clean Personal / Household Expenses View */
function renderExpensesTab(wb) {
  const allActive = activeMonths(wb);
  const resolvedPeriod = resolvePeriod_(wb);
  const clean = computeCleanSpendSummary_(wb, { period: resolvedPeriod, pool: activePool });

  if (!clean.hasData) {
    return emptyState({
      icon: "🏠",
      title: `No expenses synced in ${escHtml_(wb.title || "this scope")} yet`,
      body: "Sync bank and credit card statements for this scope to populate monthly spending trends, category pacing, recurring bills, and transactions."
    });
  }

  const {
    monthsCount, txAll, txClean, waivableFeesSum, waivableFeeTx,
    annualCatMeta, annualFixedCount, fix, sub, vari, travel, one, net, recurring,
    fixPerMo, subPerMo, varPerMo, recurringPerMo, travelPerMo, onePerMo, catSpend
  } = clean;

  const isMulti = monthsCount > 1;
  const periodTag = resolvedPeriod.length === 4
    ? `${resolvedPeriod} YTD`
    : (resolvedPeriod === "ALL" ? `${monthsCount}m` : resolvedPeriod);

  const valMap = parseValMap_(wb);
  const varCats = (wb.categories || []).filter(c => c.costType === "Variable");
  const varCatCount = varCats.length || 9;
  const varBudgetMonthly = varCats.reduce((s, c) => s + c.target, 0) || 1980;
  const varBudget = varBudgetMonthly * monthsCount;
  const varRem = varBudget - vari;
  const varRemPerMo = varBudgetMonthly - varPerMo;

  const catRowsAll = (wb.categories || []).map(c => {
    const amt = catSpend[c.category] || 0;
    const isTravel = isTravelCategory_(c.category);
    const isAnnualBucket = c.costType === "One-Off" || isTravel;
    const tgt = isAnnualBucket ? c.target : c.target * monthsCount;
    const amtPerMo = amt / monthsCount;
    const vm = valMap.byCategory[c.category] || null;
    const annInfo = annualCatMeta[c.category] || null;
    let sig = "On Track";
    if (amt === 0) sig = "Idle";
    else if (isAnnualBucket && tgt > 0 && amt > tgt) sig = isTravel ? "Over Travel Budget" : "Over Annual Budget";
    else if ((c.costType === "Variable" || c.costType === "Subscription") && tgt > 0 && amt > tgt) sig = "Cut Lever (>Target)";
    const isAlert = sig === "Cut Lever (>Target)" || sig === "Over Annual Budget" || sig === "Over Travel Budget";
    return { ...c, isTravel, isAnnualBucket, amt, amtPerMo, tgt, sig, isAlert, overAmt: amt - tgt, overPerMo: amtPerMo - c.target, vm, annInfo };
  }).filter(c => c.amt > 0);

  const shortCatHint_ = cat => {
    const s = String(cat || "").trim();
    if (/^Dining/i.test(s)) return "Dining";
    if (/^Cafes/i.test(s)) return "Cafes";
    if (/^Parents/i.test(s)) return "Parents";
    if (/^Utilities/i.test(s)) return "Utilities";
    if (/^Home, Appliances/i.test(s)) return "Home & Reno";
    if (/^Grab\b/i.test(s)) return "Transport";
    if (/^Personal Care/i.test(s)) return "Health";
    if (/^Shopping/i.test(s)) return "Shopping";
    if (/^Entertainment/i.test(s)) return "Entertainment";
    if (/^Travel/i.test(s)) return "Travel";
    if (/^One-Off$/i.test(s)) return "Gifts & Medical";
    return s;
  };
  const topCatHint_ = (rows, fallback, limit = 3) => {
    const names = [];
    rows.forEach(r => {
      const h = shortCatHint_(r.category);
      if (h && !names.includes(h)) names.push(h);
    });
    return names.length ? names.slice(0, limit).join(", ") : fallback;
  };

  const recurringRows = catRowsAll.filter(c => !c.isAnnualBucket).sort((a, b) => b.amt - a.amt);
  const travelRows = catRowsAll.filter(c => c.isTravel).sort((a, b) => b.amt - a.amt);
  const oneOffRows = catRowsAll.filter(c => c.costType === "One-Off" && !c.isTravel).sort((a, b) => b.amt - a.amt);
  const fixedHint = topCatHint_(recurringRows.filter(c => c.costType === "Fixed"), "Tax, Utilities, Parents, Ins", 4);
  const varHint = topCatHint_(recurringRows.filter(c => c.costType === "Variable"), "Dining, Groceries, Transport", 3);
  const oneOffHint = topCatHint_(oneOffRows, "Home & Reno, Gifts, Medical", 3);

  const topWatch = recurringRows
    .filter(c => c.sig === "Cut Lever (>Target)")
    .sort((a, b) => {
      const aWatch = a.vm?.tier === "watch" ? 0 : (a.vm?.tier === "value" ? 2 : 1);
      const bWatch = b.vm?.tier === "watch" ? 0 : (b.vm?.tier === "value" ? 2 : 1);
      return aWatch - bWatch || b.overAmt - a.overAmt;
    })[0];

  const recTot = Math.max(1, recurring);
  const rfPct = (fix / recTot * 100).toFixed(1);
  const rsPct = (sub / recTot * 100).toFixed(1);
  const rvPct = (vari / recTot * 100).toFixed(1);

  // Build 3-to-6 month recurring spend trend from transactions (fee-excluded, annual ÷12) or fallback wb.monthly
  const trendMonths = allActive.slice(-6);
  let trendSeries = [];
  if (trendMonths.length) {
    trendSeries = trendMonths.map(m => {
      const ms = computeCleanSpendSummary_(wb, { period: m, pool: activePool });
      return { month: m, fix: ms.fix, sub: ms.sub, vari: ms.vari, recTotal: ms.recurring, travel: ms.travel, oneOff: ms.one };
    });
  } else {
    trendSeries = (wb.monthly || []).filter(m => Number(m.net || 0) > 0).slice(-6).map(m => {
      const f = Number(m.fixed || 0);
      const v = Number(m.variable || 0);
      const o = Number(m.oneOff || 0);
      const s = Math.max(0, Number(m.net || 0) - f - v - o);
      return { month: m.month, fix: f, sub: s, vari: v, recTotal: f + s + v, travel: 0, oneOff: o };
    });
  }
  const firstTrend = trendSeries[0];
  const lastTrend = trendSeries[trendSeries.length - 1];
  const varDeltaPct = (trendSeries.length >= 2 && firstTrend.vari > 0)
    ? ((lastTrend.vari - firstTrend.vari) / firstTrend.vari) * 100
    : null;

  // Top Variable & Subscription habits with __VALMAP__ value/cut pills
  const habitMap = {};
  txClean.filter(t => t.costType === "Variable" || t.costType === "Subscription").forEach(t => {
    const label = String(t.subHabit || t.category || "Other").trim();
    const key = `${label}::${t.category}`;
    if (!habitMap[key]) {
      habitMap[key] = {
        habit: label,
        category: t.category || "Uncategorized",
        costType: t.costType,
        total: 0,
        count: 0,
        vm: resolveValMapEntry_(valMap, t.category, label)
      };
    }
    habitMap[key].total += Number(t.amount || 0);
    habitMap[key].count += 1;
  });
  const topHabits = Object.values(habitMap).sort((a, b) => b.total - a.total).slice(0, 6);

  const renderCatSection = (title, subtitle, rows, { annualMode = false } = {}) => `
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm shadow-black/25">
      <div class="flex flex-wrap justify-between items-baseline gap-1 mb-3">
        <h2 class="text-sm font-semibold text-slate-100">${title}</h2>
        <span class="text-xs text-slate-400">${subtitle} • Click a category to inspect</span>
      </div>
      <!-- Mobile Stacked Cards (<640px) -->
      <div class="sm:hidden space-y-2.5">
        ${rows.map(c => {
          const rawPct = c.tgt > 0 ? (c.amt / c.tgt) * 100 : 0;
          const pct = Math.min(100, rawPct);
          const overTarget = c.tgt > 0 && rawPct > 100;
          const catAttr = escHtml_(c.category);
          const paceNote = c.tgt > 0 ? `<span class="${overTarget ? "text-rose-300 font-semibold" : "text-slate-400"}">${Math.round(rawPct)}%</span>` : "";
          const targetLabel = annualMode
            ? (isMulti && c.target > 0 ? `${fmt0(c.target / 12)}/mo (${fmt0(c.target)}/yr)` : `${fmt0(c.target)}/yr`)
            : (isMulti ? `${fmt0(c.target)}/mo` : fmt0(c.target));
          const typeLabel = c.isTravel ? "Travel" : c.costType;
          return `
            <div role="button" tabindex="0" onclick="drillCategory_(this.dataset.cat)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}" data-cat="${catAttr}" class="cursor-pointer fc-surface-2 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/40 rounded-lg p-3 space-y-2 transition">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-xs font-semibold text-slate-100 break-words">${catAttr} <span class="text-sky-400">→</span></div>
                  <div class="text-xs text-slate-400 tabular-nums">${typeLabel} • ${annualMode ? "Budget" : "Target"} ${targetLabel} ${paceNote ? `• ${paceNote}` : ""}</div>
                  ${c.annInfo ? `<div class="text-xs text-sky-300 tabular-nums">Annual ÷12 (${fmt0(c.annInfo.rawTotal)}/yr billed)</div>` : ""}
                  <div class="flex flex-wrap items-center gap-1 mt-1">
                    ${c.vm ? valTierBadge_(c.vm.tier, c.vm.note) : ""}
                  </div>
                </div>
                <div class="text-right shrink-0">
                  ${isMulti
                    ? `<div class="text-xs font-bold tabular-nums text-slate-100">${fmt0(c.amtPerMo)}<span class="font-normal text-slate-400">/mo</span></div>
                       <div class="text-xs tabular-nums text-slate-400">${fmt0(c.amt)} ${escHtml_(periodTag)}</div>`
                    : `<div class="text-xs font-bold tabular-nums text-slate-100">${fmt(c.amt)}</div>`}
                  <div class="mt-0.5">${statusBadge(c.sig)}</div>
                </div>
              </div>
              ${progressBar({ pct, tone: c.isAlert ? "bad" : (annualMode ? "warn" : "info"), height: "h-1.5" })}
            </div>`;
        }).join("") || `<div class="py-4 text-center text-xs text-slate-400">No expenses recorded in this period.</div>`}
      </div>
      <!-- Desktop Table (>=640px) -->
      <div class="hidden sm:block overflow-x-auto">
        <table class="w-full text-xs border-collapse">
          <thead>
            <tr class="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
              <th class="text-left py-2 pr-2">Type</th>
              <th class="text-left py-2 pr-2">Category</th>
              <th class="text-right py-2 px-2">${isMulti ? "Spend / Mo" : "Spend"}</th>
              <th class="text-right py-2 px-2">${annualMode ? "Annual Budget" : (isMulti ? "Target / Mo" : "Target")}</th>
              <th class="text-left py-2 px-3 w-40">${annualMode ? (isMulti ? "YTD Used" : "Used") : "Pace"}</th>
              <th class="text-left py-2 pl-2">Signal</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(c => {
              const rawPct = c.tgt > 0 ? (c.amt / c.tgt) * 100 : 0;
              const pct = Math.min(100, rawPct);
              const overTarget = c.tgt > 0 && rawPct > 100;
              const catAttr = escHtml_(c.category);
              const typeLabel = c.isTravel ? "Travel" : c.costType;
              return `
                <tr role="button" tabindex="0" onclick="drillCategory_(this.dataset.cat)" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}" data-cat="${catAttr}" title="Click to view transactions sorted by largest" class="cursor-pointer border-b border-slate-800/70 hover:bg-slate-800/50 transition">
                  <td class="py-2.5 pr-2 text-slate-300 font-medium whitespace-nowrap">${typeLabel}</td>
                  <td class="py-2.5 pr-2">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <span class="font-medium text-slate-100">${catAttr} <span class="text-sky-400">→</span></span>
                      ${c.vm ? valTierBadge_(c.vm.tier, c.vm.note) : ""}
                    </div>
                    ${c.annInfo ? `<div class="text-xs text-sky-300 tabular-nums">Annualized ÷12 (billed ${fmt0(c.annInfo.rawTotal)}/yr)</div>` : ""}
                  </td>
                  <td class="py-2.5 px-2 text-right tabular-nums whitespace-nowrap">
                    ${isMulti
                      ? `<div class="font-semibold text-slate-100">${fmt0(c.amtPerMo)}<span class="font-normal text-slate-400">/mo</span></div>
                         <div class="text-xs text-slate-400">${fmt0(c.amt)} ${escHtml_(periodTag)}</div>`
                      : `<div class="font-semibold text-slate-100">${fmt(c.amt)}</div>`}
                  </td>
                  <td class="py-2.5 px-2 text-right text-slate-400 tabular-nums whitespace-nowrap">
                    ${annualMode
                      ? (isMulti && c.target > 0
                          ? `<div>${fmt0(c.target / 12)}/mo</div><div class="text-xs text-slate-500">${fmt0(c.target)}/yr</div>`
                          : `${fmt0(c.target)}/yr`)
                      : (isMulti ? `${fmt0(c.target)}/mo` : fmt0(c.target))}
                  </td>
                  <td class="py-2.5 px-3">
                    ${progressBar({
                      pct,
                      tone: c.isAlert ? "bad" : (annualMode ? "warn" : "info"),
                      height: "h-2",
                      labelRight: c.tgt > 0 ? `<span class="${overTarget ? "text-rose-300 font-semibold" : "text-slate-400"}">${Math.round(rawPct)}%</span>` : ""
                    })}
                  </td>
                  <td class="py-2.5 pl-2 whitespace-nowrap">${statusBadge(c.sig)}</td>
                </tr>`;
            }).join("") || `<tr><td colspan="6" class="py-6 text-center text-slate-400">No expenses recorded in this period.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>`;

  return `
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      ${kpi({
        label: "Recurring Spend",
        value: isMulti
          ? `${fmt0(recurringPerMo)}<span class="text-xs font-normal text-slate-400">/mo</span>`
          : fmt0(recurring),
        sub: isMulti
          ? `${fmt0(recurring)} ${escHtml_(periodTag)} • Fixed + Subs + Variable${annualFixedCount > 0 ? " (annual ÷12)" : ""}`
          : `Fixed ${fmt0(fix)} + Sub ${fmt0(sub)} + Var ${fmt0(vari)}${annualFixedCount > 0 ? " (annual ÷12)" : ""}`,
        tone: "good"
      })}
      ${kpi({
        label: "Fixed Spend",
        value: isMulti
          ? `${fmt0(fixPerMo)}<span class="text-xs font-normal text-slate-400">/mo</span>`
          : fmt0(fix),
        sub: isMulti
          ? `${fmt0(fix)} ${escHtml_(periodTag)} • ${escHtml_(fixedHint)}`
          : escHtml_(fixedHint),
        tone: "info"
      })}
      ${kpi({
        label: "Variable Spend",
        value: isMulti
          ? `${fmt0(varPerMo)}<span class="text-xs font-normal text-slate-400">/mo</span>`
          : fmt0(vari),
        sub: isMulti
          ? `<span class="${varRemPerMo >= 0 ? "text-emerald-300" : "text-rose-300"}">${varRemPerMo >= 0 ? `${fmt0(varRemPerMo)}/mo under` : `${fmt0(Math.abs(varRemPerMo))}/mo over`} ${fmt0(varBudgetMonthly)} target</span><div class="text-slate-400 mt-0.5">${fmt0(vari)} ${escHtml_(periodTag)} • ${escHtml_(varHint)}</div>`
          : `<span class="${varRem >= 0 ? "text-emerald-300" : "text-rose-300"}">${varRem >= 0 ? `${fmt0(varRem)} under` : `${fmt0(Math.abs(varRem))} over`} ${fmt0(varBudgetMonthly)} target</span><div class="text-slate-400 mt-0.5">${escHtml_(varHint)}</div>`,
        tone: "violet"
      })}
      ${kpi({
        label: "Travel",
        value: isMulti
          ? `${fmt0(travelPerMo)}<span class="text-xs font-normal text-slate-400">/mo</span>`
          : fmt0(travel),
        sub: isMulti
          ? `${fmt0(travel)} ${escHtml_(periodTag)} • Flights, Hotels, Trips`
          : `${escHtml_(periodTag)} • Flights, Hotels, Trips`,
        tone: "info"
      })}
      ${kpi({
        label: "One-Off",
        value: isMulti
          ? `${fmt0(onePerMo)}<span class="text-xs font-normal text-slate-400">/mo</span>`
          : fmt0(one),
        sub: isMulti
          ? `${fmt0(one)} ${escHtml_(periodTag)} • ${escHtml_(oneOffHint)}${waivableFeesSum > 0 ? ` (excl. ${fmt0(waivableFeesSum)} fees)` : ""}`
          : `${escHtml_(oneOffHint)}${waivableFeesSum > 0 ? ` • Excl. ${fmt0(waivableFeesSum)} fees` : ""}`,
        tone: "warn"
      })}
    </div>

    ${waivableFeesSum > 0 ? alertBanner({
      tone: "info",
      title: `Card Annual Fees Excluded From Spend (<span class="tabular-nums">${fmt(waivableFeesSum)}</span> across ${waivableFeeTx.length} posting${waivableFeeTx.length > 1 ? "s" : ""})`,
      body: "Annual fee &amp; GST postings are stripped from One-Off and category budgets so annual budgets stay accurate.",
      actionHtml: `<button type="button" onclick="goToNextAction_('cards','lab')" class="min-h-[36px] px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-white font-semibold whitespace-nowrap transition">Waive in Card Lab →</button>`
    }) : ""}

    ${topWatch ? alertBanner({
      tone: "bad",
      title: `Watch First: ${escHtml_(topWatch.category)}`,
      body: `<span class="tabular-nums">${isMulti
        ? `${fmt0(topWatch.overPerMo)}/mo above target (${fmt0(topWatch.amtPerMo)}/mo vs ${fmt0(topWatch.target)}/mo target • ${fmt0(topWatch.overAmt)} over ${monthsCount}m).`
        : `${fmt0(topWatch.overAmt)} above target (${fmt0(topWatch.amt)} vs ${fmt0(topWatch.target)} target).`}</span>${topWatch.vm?.note ? ` ${escHtml_(topWatch.vm.note)}` : ""}`,
      actionHtml: `<button type="button" onclick="drillCategory_(this.dataset.cat)" data-cat="${escHtml_(topWatch.category)}" class="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 text-white font-semibold whitespace-nowrap transition">Inspect Largest →</button>`
    }) : alertBanner({
      tone: "good",
      title: "Pacing on track",
      body: `All active Variable &amp; Subscription categories are pacing within target for ${escHtml_(periodTag)}.`
    })}

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="${trendSeries.length ? "lg:col-span-7" : "lg:col-span-12"} bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
        <div class="flex flex-wrap justify-between items-center gap-2">
          <h2 class="text-sm font-semibold text-slate-100">Recurring Spend Mix${isMulti ? " (/mo)" : ""}: Fixed, Subs &amp; Variable</h2>
          <span class="text-xs text-slate-400 tabular-nums">Travel (${isMulti ? `${fmt0(travelPerMo)}/mo` : fmt0(travel)}) &amp; One-Off (${isMulti ? `${fmt0(onePerMo)}/mo` : fmt0(one)}) below</span>
        </div>
        ${progressBar({
          height: "h-3",
          segments: [
            { pct: Number(rfPct), color: "#38bdf8" },
            { pct: Number(rsPct), color: "#2dd4bf" },
            { pct: Number(rvPct), color: "#8b5cf6" }
          ]
        })}
        <div class="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400 tabular-nums">
          <span><span class="inline-block w-2.5 h-2.5 rounded-full bg-sky-400 mr-1.5"></span>Fixed: <strong class="text-slate-100">${isMulti ? `${fmt0(fixPerMo)}/mo` : fmt(fix)} (${rfPct}%)</strong></span>
          <span><span class="inline-block w-2.5 h-2.5 rounded-full bg-teal-400 mr-1.5"></span>Subs: <strong class="text-slate-100">${isMulti ? `${fmt0(subPerMo)}/mo` : fmt(sub)} (${rsPct}%)</strong></span>
          <span><span class="inline-block w-2.5 h-2.5 rounded-full bg-violet-400 mr-1.5"></span>Variable: <strong class="text-slate-100">${isMulti ? `${fmt0(varPerMo)}/mo` : fmt(vari)} (${rvPct}%)</strong></span>
        </div>
        ${topHabits.length ? `
        <div class="pt-2 border-t border-slate-800/80 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Top Habits &amp; Value Alignment</span>
            <span class="text-xs text-slate-400">${valMap.hasAny ? "From value map" : "By sub-habit"}</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${topHabits.map(h => `
              <div class="fc-surface-2 border border-slate-800 rounded-lg p-2.5 flex items-start justify-between gap-2 text-xs">
                <div class="min-w-0 space-y-1">
                  <div class="font-semibold text-slate-100 break-words">${escHtml_(h.habit)}</div>
                  <div class="text-xs text-slate-400">${escHtml_(h.category)} • ${h.count}×</div>
                  ${h.vm ? `<div>${valTierBadge_(h.vm.tier, h.vm.note)}</div>` : ""}
                </div>
                <div class="text-right shrink-0 tabular-nums">
                  ${isMulti
                    ? `<div class="font-bold text-slate-100">${fmt0(h.total / monthsCount)}<span class="text-xs font-normal text-slate-400">/mo</span></div>
                       <div class="text-xs text-slate-400">${fmt0(h.total)} ${escHtml_(periodTag)}</div>`
                    : `<div class="font-bold text-slate-100">${fmt0(h.total)}</div>`}
                </div>
              </div>`).join("")}
          </div>
        </div>` : ""}
      </div>

      ${trendSeries.length ? `
      <div class="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5 shadow-sm shadow-black/25">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <h2 class="text-sm font-semibold text-slate-100">${trendSeries.length}-Month Recurring Trend</h2>
          ${varDeltaPct !== null ? statusBadge(`Var ${varDeltaPct >= 0 ? "+" : ""}${varDeltaPct.toFixed(0)}% (${firstTrend.month.slice(5)}→${lastTrend.month.slice(5)})`, varDeltaPct <= 0 ? "good" : "warn") : ""}
        </div>
        ${renderSpendTrendSvg_(trendSeries, resolvedPeriod)}
        <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400 tabular-nums">
          <span><span class="inline-block w-2.5 h-2.5 rounded-sm bg-sky-400 mr-1"></span>Fixed</span>
          <span><span class="inline-block w-2.5 h-2.5 rounded-sm bg-teal-400 mr-1"></span>Sub</span>
          <span><span class="inline-block w-2.5 h-2.5 rounded-sm bg-violet-400 mr-1"></span>Variable</span>
          <span class="text-slate-400">• Fee-excluded, annual ÷12</span>
        </div>
      </div>` : ""}
    </div>

    ${renderCatSection("Recurring Spend (Fixed, Subs &amp; Variable)", `All ${varCatCount} Variable targets sum to ${fmt0(varBudgetMonthly)}/mo`, recurringRows)}
    ${(() => {
      const { bills: recBillsAll, totalSyncedMonths: recSyncedMonths } = extractRecurringBills_(wb, activePool);
      if (!recBillsAll.length) return "";
      const subCount = recBillsAll.filter(b => b.isSubscription).length;
      const ccCount = recBillsAll.filter(b => b.isCard).length;
      const nonCcCount = recBillsAll.length - ccCount;
      const recFiltered = recBillsAll.filter(b =>
        recurringChannelFilter === "ALL" ||
        (recurringChannelFilter === "SUB" ? b.isSubscription : recurringChannelFilter === "CC" ? b.isCard : !b.isCard)
      );
      const ccMonthlyEst = recBillsAll.filter(b => b.isCard).reduce((s, b) => s + b.monthlyEquiv, 0);
      const renderSrcPill = b => statusBadge(`${b.isCard ? "💳" : "🏦"} ${escHtml_(b.activeSource)}`, b.isCard ? "info" : "neutral");
      const renderTypePill = b => statusBadge(b.isSubscription ? "Subscription" : "Fixed", "info");
      const renderAmtCell = b => b.cadenceType === "monthly"
        ? `<div class="font-semibold tabular-nums text-slate-100">${fmt(b.monthlyEquiv)}<span class="text-xs font-normal text-slate-400">/mo</span></div>`
        : `<div class="font-semibold tabular-nums text-slate-100">${fmt(b.lastAmount)}</div><div class="text-xs text-slate-400 tabular-nums">${b.cadenceType === "annual" ? `≈${fmt0(b.monthlyEquiv)}/mo • ` : ""}${escHtml_(b.lastMonth)}</div>`;
      return `
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-semibold text-slate-100">Recurring Bills &amp; Subscriptions (${recBillsAll.length})</h2>
            <div class="text-xs text-slate-400 mt-0.5 tabular-nums">From Fixed obligations &amp; Subscriptions across ${recSyncedMonths} synced month${recSyncedMonths > 1 ? "s" : ""} • ~${fmt0(ccMonthlyEst)}/mo on cards • <button type="button" onclick="activeTab='cards';activeCardView='lab';renderApp()" class="text-sky-400 hover:underline">View by card in Card Lab →</button></div>
          </div>
          ${segmentedControl({
            ariaLabel: "Filter recurring bills",
            onClickFn: "setRecFilter_",
            active: recurringChannelFilter,
            size: "sm",
            options: [
              { id: "ALL",   label: `All (${recBillsAll.length})` },
              { id: "SUB",   label: `🔁 Subs (${subCount})` },
              { id: "CC",    label: `💳 Cards (${ccCount})` },
              { id: "NONCC", label: `🏦 GIRO/Bank (${nonCcCount})` }
            ]
          })}
        </div>
        <!-- Mobile Stacked Cards (<640px) -->
        <div class="sm:hidden space-y-2">
          ${recFiltered.map(b => `
            <div class="fc-surface-2 border border-slate-800 rounded-lg p-3 space-y-1.5">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span class="text-xs font-semibold text-slate-100 break-words">${escHtml_(b.merchant)}</span>
                    ${renderTypePill(b)}
                  </div>
                  <div class="text-xs text-slate-400">${escHtml_(b.category)} • ${escHtml_(b.cadenceLabel)}</div>
                  ${b.railBreakdown ? `<div class="text-xs text-slate-400 mt-0.5">Rails: ${escHtml_(b.railBreakdown)}</div>` : ""}
                </div>
                <div class="text-right shrink-0 text-xs">${renderAmtCell(b)}</div>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-slate-800/70">
                ${renderSrcPill(b)}
                ${b.priorSources.length ? `<span class="text-xs text-amber-300">Prior: ${escHtml_(b.priorSources.join(", "))}</span>` : `<span class="text-xs text-slate-400 tabular-nums">Last ${escHtml_(b.lastMonth)}</span>`}
              </div>
            </div>`).join("") || `<div class="py-4 text-center text-xs text-slate-400">No recurring bills match this filter.</div>`}
        </div>
        <!-- Desktop Table (>=640px) -->
        <div class="hidden sm:block overflow-x-auto max-h-80 overflow-y-auto">
          <table class="w-full text-xs border-collapse">
            <thead class="sticky top-0 bg-slate-900">
              <tr class="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
                <th class="text-left py-2 pr-2">Bill / Subscription</th>
                <th class="text-left py-2 pr-2">Category</th>
                <th class="text-left py-2 px-2">Cadence</th>
                <th class="text-left py-2 px-2">Payment Source</th>
                <th class="text-right py-2 pl-2">Avg / Billed</th>
              </tr>
            </thead>
            <tbody>
              ${recFiltered.map(b => `
                <tr class="border-b border-slate-800/70">
                  <td class="py-2 pr-2">
                    <div class="flex items-center gap-1.5">
                      <span class="font-medium text-slate-100">${escHtml_(b.merchant)}</span>
                      ${renderTypePill(b)}
                    </div>
                    ${b.railBreakdown ? `<div class="text-xs text-slate-400">Rails (${escHtml_(b.lastMonth)}): ${escHtml_(b.railBreakdown)}</div>` : ""}
                    ${b.priorSources.length ? `<div class="text-xs text-amber-300">Prior rail: ${escHtml_(b.priorSources.join(", "))}</div>` : ""}
                  </td>
                  <td class="py-2 pr-2 text-slate-300 whitespace-nowrap">${escHtml_(b.category)}</td>
                  <td class="py-2 px-2 text-slate-400 whitespace-nowrap tabular-nums">${escHtml_(b.cadenceLabel)}</td>
                  <td class="py-2 px-2">${renderSrcPill(b)}</td>
                  <td class="py-2 pl-2 text-right whitespace-nowrap">${renderAmtCell(b)}</td>
                </tr>`).join("") || `<tr><td colspan="5" class="py-5 text-center text-slate-400">No recurring bills match this filter.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
    })()}
    ${travelRows.length ? renderCatSection("✈️ Travel", isMulti ? `${periodTag} avg vs annual travel budget` : `${periodTag} vs annual travel budget`, travelRows, { annualMode: true }) : ""}
    <div class="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
      <span class="text-slate-400">🧳 Live trip charges &amp; per-trip spend breakdowns live in the <strong class="text-slate-200">Travel</strong> tab.</span>
      <button type="button" onclick="setTravelView_('trips');setTab_('travel')" class="text-sky-400 font-semibold hover:underline whitespace-nowrap">Open Travel →</button>
    </div>
    ${oneOffRows.length ? renderCatSection("One-Off", isMulti ? `${periodTag} avg vs annual budget (excl. Travel)` : `${periodTag} vs annual budget (excl. Travel)`, oneOffRows, { annualMode: true }) : ""}

    ${(() => {
      const isUnk = t => t.subHabit === "General Spend" || t.subHabit === "Large Uncategorized" || t.subHabit === "High-Spend Review";
      const unkList = txClean.filter(isUnk);
      const unkSum = unkList.reduce((s, t) => s + Number(t.amount || 0), 0);
      const catOptions = Array.from(new Set(txAll.map(t => String(t.category || "")).filter(Boolean))).sort();
      const unkBadge = statusBadge("Needs Review", "warn");
      const feeBadge = statusBadge("Fee Excluded", "bad");
      return `
      ${unkList.length ? alertBanner({
        tone: "warn",
        title: `🔍 ${unkList.length} Transaction${unkList.length > 1 ? "s" : ""} Need Review (<span class="tabular-nums">${fmt0(unkSum)}</span>)`,
        body: `Uncategorized or ≥S$100 marketplace/PayNow spend — check for reno, travel, reimbursed, or new subscriptions.`,
        actionHtml: `<button type="button" onclick="showUnknownTxns_()" class="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-semibold whitespace-nowrap transition">Review in Transactions →</button>`
      }) : ""}

      <div id="txSection" class="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm shadow-black/25">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 mb-3">
          <h2 id="txCountHdr" class="text-sm font-semibold text-slate-100 shrink-0">Transactions (${txAll.length})</h2>
          <div class="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
            <input id="txSearch" aria-label="Search transactions" oninput="filterTxTable()" type="text" placeholder="Search merchant, trip, card…" class="min-h-[40px] bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 w-full sm:w-56" />
            <div class="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
              <select id="txCatSel" aria-label="Filter transactions by category" onchange="filterTxTable()" class="col-span-2 sm:col-span-1 min-w-0 min-h-[40px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 w-full sm:w-auto sm:max-w-[180px]">
                <option value="ALL">All Categories</option>
                ${catOptions.map(cat => `<option value="${escHtml_(cat)}">${escHtml_(cat)}</option>`).join("")}
              </select>
              <select id="txTypeSel" aria-label="Filter transactions by type" onchange="filterTxTable()" class="min-w-0 min-h-[40px] bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 w-full sm:w-auto">
                <option value="ALL">All Types</option>
                <option value="Fixed">Fixed</option>
                <option value="Subscription">Subscription</option>
                <option value="Variable">Variable</option>
                <option value="One-Off">One-Off</option>
                <option value="UNKNOWN">Review (${unkList.length})</option>
              </select>
              <select id="txSortSel" aria-label="Sort transactions" onchange="filterTxTable()" class="min-w-0 min-h-[40px] bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-slate-200 w-full sm:w-auto">
                <option value="DEFAULT">Latest</option>
                <option value="AMOUNT_DESC">Largest</option>
              </select>
            </div>
          </div>
        </div>
        <!-- Mobile Stacked Transaction Cards (<640px) -->
        <div id="txCardsMobile" class="sm:hidden space-y-2 max-h-[32rem] overflow-y-auto pr-1">
          ${txAll.map((t, i) => {
            const isFee = isAnnualFeePosting_(t);
            const u = !isFee && isUnk(t);
            const hideInit = i >= 60 ? ' style="display:none"' : "";
            return `
            <div class="tx-item tx-card fc-surface-2 border border-slate-800 rounded-lg p-3 flex items-start justify-between gap-2" data-idx="${i}" data-amount="${Number(t.amount || 0)}" data-type="${t.costType}" data-cat="${escHtml_(t.category)}" data-unknown="${u ? "1" : "0"}"${hideInit}>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="text-xs font-medium text-slate-100 break-words">${escHtml_(t.desc)}</span>
                  ${isFee ? feeBadge : (u ? unkBadge : "")}
                </div>
                <div class="text-xs text-slate-400 mt-0.5 tabular-nums">${escHtml_(t.date)} • ${escHtml_(t.source)} • ${escHtml_(t.category)}${t.subHabit ? ` • ${escHtml_(t.subHabit)}` : ""}</div>
              </div>
              <div class="text-xs font-bold tabular-nums ${isFee ? "text-slate-400 line-through" : "text-slate-100"} shrink-0">${fmt(t.amount)}</div>
            </div>`;
          }).join("")}
        </div>
        <!-- Desktop Table (>=640px) -->
        <div class="hidden sm:block overflow-x-auto max-h-96 overflow-y-auto pr-1">
          <table class="w-full text-xs border-collapse">
            <thead class="sticky top-0 bg-slate-900">
              <tr class="border-b border-slate-800 text-slate-400 uppercase tracking-wider">
                <th class="text-left py-2 pr-2 whitespace-nowrap">Month</th>
                <th class="text-left py-2 pr-2 whitespace-nowrap">Date</th>
                <th class="text-left py-2 pr-2 whitespace-nowrap">Source</th>
                <th class="text-left py-2 pr-2">Description</th>
                <th class="text-left py-2 pr-2">Category</th>
                <th class="text-right py-2 pl-2 whitespace-nowrap">Amount</th>
              </tr>
            </thead>
            <tbody id="txBody">
              ${txAll.map((t, i) => {
                const isFee = isAnnualFeePosting_(t);
                const u = !isFee && isUnk(t);
                return `
                <tr class="tx-item tx-row border-b border-slate-800/70" data-idx="${i}" data-amount="${Number(t.amount || 0)}" data-type="${t.costType}" data-cat="${escHtml_(t.category)}" data-unknown="${u ? "1" : "0"}">
                  <td class="py-1.5 pr-2 text-slate-400 tabular-nums whitespace-nowrap">${escHtml_(t.month)}</td>
                  <td class="py-1.5 pr-2 whitespace-nowrap tabular-nums">${escHtml_(t.date)}</td>
                  <td class="py-1.5 pr-2 whitespace-nowrap font-medium">${escHtml_(t.source)}</td>
                  <td class="py-1.5 pr-2">
                    <span>${escHtml_(t.desc)}</span>${isFee ? ` ${feeBadge}` : (u ? ` ${unkBadge}` : "")}
                    ${t.subHabit ? `<div class="text-xs text-slate-400">${escHtml_(t.subHabit)}</div>` : ""}
                  </td>
                  <td class="py-1.5 pr-2 text-slate-300">${escHtml_(t.category)}</td>
                  <td class="py-1.5 pl-2 text-right font-semibold tabular-nums whitespace-nowrap ${isFee ? "text-slate-400 line-through" : ""}">${fmt(t.amount)}</td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>`;
    })()}`;
}

const TRIP_SPLIT_STYLE_ = {
  "Flights & Lodging":          { icon: "✈️", color: "#38bdf8" },
  "Dining & Drinks":            { icon: "🍽️", color: "#f59e0b" },
  "Transport & Rides":          { icon: "🚕", color: "#8b5cf6" },
  "Personal Care & Health":     { icon: "🧴", color: "#2dd4bf" },
  "Shopping & Retail":          { icon: "🛍️", color: "#ec4899" },
  "Entertainment & Activities": { icon: "🎟️", color: "#a855f7" },
  "Groceries":                  { icon: "🛒", color: "#10b981" },
  "Gear & Insurance":           { icon: "🎒", color: "#94a3b8" }
};

function tripSplitMeta_(label) {
  return TRIP_SPLIT_STYLE_[label] || { icon: "🧳", color: "#60a5fa" };
}

function resolveTripTxnIso_(monthStr, dateStr) {
  const s = String(dateStr || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\s+([A-Za-z]{3})\b/);
  const ym = String(monthStr || "").trim();
  if (!m || !/^\d{4}-\d{2}$/.test(ym)) return ym ? `${ym}-01` : "";
  const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const tMon = months[m[2].toLowerCase()];
  if (!tMon) return `${ym}-01`;
  const sYear = Number(ym.slice(0, 4));
  const sMon = Number(ym.slice(5, 7));
  let yr = sYear;
  if (tMon > sMon + 2) yr = sYear - 1;
  else if (sMon === 12 && tMon === 1) yr = sYear + 1;
  return `${yr}-${String(tMon).padStart(2, "0")}-${String(Number(m[1])).padStart(2, "0")}`;
}

function formatShortIsoDay_(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const day = Number(iso.slice(8, 10));
  const mon = names[Number(iso.slice(5, 7)) - 1] || "";
  return `${day} ${mon}`;
}

function extractTravelTrips_(txClean) {
  const travelTx = (txClean || []).filter(t => t.category === "Travel & Holidays" && Number(t.amount || 0) > 0);
  if (!travelTx.length) return { totalTravel: 0, trips: [] };
  const byTrip = {};
  let totalTravel = 0;

  travelTx.forEach(t => {
    const amt = Number(t.amount || 0);
    totalTravel += amt;
    const rawSub = String(t.subHabit || "").trim();
    let tripName = "General Travel";
    let splitLabel = rawSub || "Flights & Lodging";
    if (rawSub.includes("•")) {
      const parts = rawSub.split("•");
      tripName = parts[0].trim() || "General Travel";
      splitLabel = parts.slice(1).join("•").trim() || "Flights & Lodging";
    }
    if (!byTrip[tripName]) {
      byTrip[tripName] = {
        name: tripName,
        total: 0,
        count: 0,
        minIso: "",
        maxIso: "",
        splitsMap: {},
        txns: []
      };
    }
    const tr = byTrip[tripName];
    tr.total += amt;
    tr.count += 1;
    const iso = resolveTripTxnIso_(t.month, t.date);
    if (iso) {
      if (!tr.minIso || iso < tr.minIso) tr.minIso = iso;
      if (!tr.maxIso || iso > tr.maxIso) tr.maxIso = iso;
    }
    if (!tr.splitsMap[splitLabel]) {
      tr.splitsMap[splitLabel] = { label: splitLabel, total: 0, count: 0 };
    }
    tr.splitsMap[splitLabel].total += amt;
    tr.splitsMap[splitLabel].count += 1;
    tr.txns.push({ ...t, splitLabel, iso });
  });

  const trips = Object.values(byTrip)
    .map(tr => {
      const splits = Object.values(tr.splitsMap)
        .map(s => ({
          ...s,
          pct: tr.total > 0 ? (s.total / tr.total) * 100 : 0,
          meta: tripSplitMeta_(s.label)
        }))
        .sort((a, b) => b.total - a.total);
      const txns = tr.txns.slice().sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0));
      const d1 = formatShortIsoDay_(tr.minIso);
      const d2 = formatShortIsoDay_(tr.maxIso);
      const dateSpan = d1 && d2 ? (d1 === d2 ? d1 : `${d1} – ${d2}`) : "";
      return {
        name: tr.name,
        total: tr.total,
        count: tr.count,
        pctOfTravel: totalTravel > 0 ? (tr.total / totalTravel) * 100 : 0,
        sortIso: tr.maxIso || "0000-00-00",
        dateSpan,
        splits,
        txns
      };
    })
    .sort((a, b) => b.sortIso.localeCompare(a.sortIso) || (b.total - a.total));

  return { totalTravel, trips };
}

function renderTravelTripsSection_(txClean) {
  const { totalTravel, trips } = extractTravelTrips_(txClean);
  if (!trips.length) return "";
  const selectedTrip = trips.find(t => t.name === activeSelectedTrip) || null;
  const gridCls = trips.length === 1
    ? "grid-cols-1"
    : (trips.length === 2 ? "grid-cols-1 sm:grid-cols-2" : (trips.length === 3 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"));

  return `
    <div id="tripExplorerSection" class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
      <div class="flex flex-wrap items-baseline justify-between gap-1.5">
        <div>
          <h2 class="text-sm font-semibold text-slate-100">✈️ Travel Spend by Trip (${trips.length})</h2>
          <div class="text-xs text-slate-400 mt-0.5 tabular-nums">All-in flights, lodging &amp; overseas ground spend (${fmt(totalTravel)}) • Click a trip to inspect its spend split</div>
        </div>
        ${selectedTrip ? `<button type="button" onclick="toggleTripBreakdown_('')" class="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition">Collapse split ✕</button>` : ""}
      </div>

      <div class="grid ${gridCls} gap-2.5">
        ${trips.map(tr => {
          const isSel = selectedTrip && selectedTrip.name === tr.name;
          const topSplit = tr.splits[0] || null;
          const segments = tr.splits.map(s => ({ pct: Number(s.pct.toFixed(1)), color: s.meta.color }));
          return `
            <button type="button" onclick="toggleTripBreakdown_(this.dataset.trip)" data-trip="${escHtml_(tr.name)}" aria-expanded="${isSel ? "true" : "false"}" class="text-left fc-surface-2 hover:bg-slate-800/80 border ${isSel ? "border-sky-500 ring-1 ring-sky-500/40 bg-slate-800/70" : "border-slate-800 hover:border-sky-500/40"} rounded-lg p-3 space-y-2 transition">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="text-xs font-semibold text-slate-100 break-words">${escHtml_(tr.name)}</div>
                  <div class="text-xs text-slate-400 tabular-nums mt-0.5">${tr.dateSpan ? `${escHtml_(tr.dateSpan)} • ` : ""}${tr.count} txn${tr.count > 1 ? "s" : ""}</div>
                </div>
                <div class="text-right shrink-0">
                  <div class="text-xs font-bold tabular-nums text-slate-100">${fmt(tr.total)}</div>
                  <div class="text-xs font-medium text-sky-400 tabular-nums">${isSel ? "Hide split ▴" : "View split ▾"}</div>
                </div>
              </div>
              ${progressBar({ height: "h-1.5", segments })}
              ${topSplit ? `<div class="text-xs text-slate-400 truncate tabular-nums">${topSplit.meta.icon} ${escHtml_(topSplit.label)}: <span class="text-slate-200 font-medium">${Math.round(topSplit.pct)}%</span> (${fmt0(topSplit.total)})</div>` : ""}
            </button>`;
        }).join("")}
      </div>

      ${selectedTrip ? `
      <div id="tripBreakdownPanel" class="fc-surface-2 border border-sky-500/40 rounded-xl p-3.5 sm:p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
          <div>
            <div class="text-xs sm:text-sm font-semibold text-slate-100">${escHtml_(selectedTrip.name)} — Spend Split</div>
            <div class="text-xs text-slate-400 tabular-nums mt-0.5">${fmt(selectedTrip.total)} across ${selectedTrip.count} transaction${selectedTrip.count > 1 ? "s" : ""}${selectedTrip.dateSpan ? ` • ${escHtml_(selectedTrip.dateSpan)}` : ""} (${Math.round(selectedTrip.pctOfTravel)}% of period travel)</div>
          </div>
          <button type="button" onclick="drillTrip_(this.dataset.trip)" data-trip="${escHtml_(selectedTrip.name)}" class="min-h-[36px] px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-600 text-xs font-semibold text-white whitespace-nowrap transition">Filter in Transactions ↓</button>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-5 space-y-2.5">
            <div class="text-xs font-semibold uppercase tracking-wider text-slate-400">Category Split (${selectedTrip.splits.length})</div>
            ${selectedTrip.splits.map(s => `
              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span class="font-medium text-slate-100 truncate"><span class="mr-1">${s.meta.icon}</span>${escHtml_(s.label)} <span class="text-slate-400 font-normal">(${s.count}×)</span></span>
                  <span class="tabular-nums shrink-0"><strong class="text-slate-100">${fmt(s.total)}</strong> <span class="text-slate-400">• ${Math.round(s.pct)}%</span></span>
                </div>
                <div class="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div class="h-full rounded-full" style="width:${Math.max(2, Math.min(100, s.pct)).toFixed(1)}%;background:${s.meta.color}"></div>
                </div>
              </div>`).join("")}
          </div>

          <div class="lg:col-span-7 space-y-2">
            <div class="text-xs font-semibold uppercase tracking-wider text-slate-400">Trip Line Items (Largest First)</div>
            <div class="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              ${selectedTrip.txns.map(t => {
                const sm = tripSplitMeta_(t.splitLabel);
                return `
                <div class="bg-slate-900/80 border border-slate-800/90 rounded-lg px-3 py-2 flex items-start justify-between gap-2 text-xs">
                  <div class="min-w-0">
                    <div class="font-medium text-slate-100 break-words">${escHtml_(t.desc)}</div>
                    <div class="text-xs text-slate-400 tabular-nums mt-0.5">${escHtml_(t.date)} • ${escHtml_(t.source)} • <span>${sm.icon} ${escHtml_(t.splitLabel)}</span></div>
                  </div>
                  <div class="font-semibold tabular-nums text-slate-100 shrink-0">${fmt(t.amount)}</div>
                </div>`;
              }).join("")}
            </div>
          </div>
        </div>
      </div>` : ""}
    </div>`;
}

function showUnknownTxns_() {
  const sel = document.getElementById("txTypeSel");
  const catSel = document.getElementById("txCatSel");
  const sortSel = document.getElementById("txSortSel");
  const search = document.getElementById("txSearch");
  if (search) search.value = "";
  if (catSel) catSel.value = "ALL";
  if (sel) sel.value = "UNKNOWN";
  if (sortSel) sortSel.value = "AMOUNT_DESC";
  filterTxTable();
  const sec = document.getElementById("txSection");
  if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
}

function drillCategory_(cat) {
  const sel = document.getElementById("txTypeSel");
  const catSel = document.getElementById("txCatSel");
  const sortSel = document.getElementById("txSortSel");
  const search = document.getElementById("txSearch");
  if (search) search.value = "";
  if (sel) sel.value = "ALL";
  if (catSel) catSel.value = cat || "ALL";
  if (sortSel) sortSel.value = "AMOUNT_DESC";
  filterTxTable();
  if (cat === "Travel & Holidays") {
    const tripSec = document.getElementById("tripExplorerSection");
    if (tripSec) {
      tripSec.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
  }
  const sec = document.getElementById("txSection");
  if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
}

function drillTrip_(tripName) {
  const sel = document.getElementById("txTypeSel");
  const catSel = document.getElementById("txCatSel");
  const sortSel = document.getElementById("txSortSel");
  const search = document.getElementById("txSearch");
  if (sel) sel.value = "ALL";
  if (catSel) catSel.value = "Travel & Holidays";
  if (search) search.value = String(tripName || "");
  if (sortSel) sortSel.value = "AMOUNT_DESC";
  filterTxTable();
  const sec = document.getElementById("txSection");
  if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
}

function filterTxTable() {
  const q = (document.getElementById("txSearch")?.value || "").toLowerCase();
  const tp = document.getElementById("txTypeSel")?.value || "ALL";
  const cat = document.getElementById("txCatSel")?.value || "ALL";
  const sortBy = document.getElementById("txSortSel")?.value || "DEFAULT";
  const isFiltered = Boolean(q || tp !== "ALL" || cat !== "ALL" || sortBy !== "DEFAULT");

  const sortContainer = (containerId, selector, mobileCap) => {
    const box = document.getElementById(containerId);
    if (!box) return { shown: 0, total: 0 };
    const items = Array.from(box.querySelectorAll(selector));
    items.sort((a, b) => sortBy === "AMOUNT_DESC"
      ? (Number(b.dataset.amount || 0) - Number(a.dataset.amount || 0))
      : (Number(a.dataset.idx || 0) - Number(b.dataset.idx || 0))
    );
    let shown = 0;
    const frag = document.createDocumentFragment();
    items.forEach(el => {
      const matchType = tp === "ALL" || (tp === "UNKNOWN" ? el.getAttribute("data-unknown") === "1" : el.getAttribute("data-type") === tp);
      const matchCat = cat === "ALL" || el.getAttribute("data-cat") === cat;
      const matchQ = !q || el.textContent.toLowerCase().includes(q);
      const match = matchType && matchCat && matchQ;
      const show = match && (!mobileCap || isFiltered || shown < mobileCap);
      if (match) shown++;
      el.style.display = show ? "" : "none";
      frag.appendChild(el);
    });
    box.appendChild(frag);
    return { shown, total: items.length };
  };

  sortContainer("txCardsMobile", ".tx-card", 60);
  const desk = sortContainer("txBody", ".tx-row", 0);
  const hdr = document.getElementById("txCountHdr");
  if (hdr) {
    hdr.textContent = isFiltered
      ? `Transactions (${desk.shown} of ${desk.total})`
      : `Transactions (${desk.total})`;
  }
}
