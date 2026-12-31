/* TAB 3: Unified Travel Hub (Live & Past Trips | Miles & Roadmap) */
let activeTravelView = null; // null = auto ("trips" if live trip active, else "miles")
function setTravelView_(v) { activeTravelView = v; renderApp(); }

function tripStageMeta_(stageRaw, startDate, endDate) {
  const s = String(stageRaw || "Planning").trim();
  const sl = s.toLowerCase();
  const todayIso = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  const shiftIso = (iso, days) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return "";
    const d = new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  if (sl === "completed") {
    return { key: "completed", label: "Completed", cls: "bg-slate-800/90 text-slate-300 border-slate-700" };
  }
  if (sl === "booked") {
    if (startDate && endDate && todayIso >= shiftIso(startDate, -1) && todayIso <= shiftIso(endDate, 2)) {
      return { key: "live", label: "Live", cls: "bg-sky-500/20 text-sky-300 border-sky-500/40" };
    }
    if (endDate && todayIso > shiftIso(endDate, 2)) {
      return { key: "returned", label: "Returned · Awaiting Statement", cls: "bg-slate-800 text-amber-300 border-amber-500/40" };
    }
    return { key: "booked", label: "Booked", cls: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40" };
  }
  if (sl === "idea") {
    return { key: "idea", label: "Idea", cls: "bg-slate-800/80 text-slate-300 border-slate-700" };
  }
  return { key: "planning", label: "Planning", cls: "bg-amber-500/15 text-amber-300 border-amber-500/35" };
}

function renderStageChip_(meta) {
  return `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.cls}">${escHtml_(meta.label)}</span>`;
}

function renderTravelTab(wb) {
  const mileVal = Number(wb.mileVal || 0.0125);
  const rewardRows = parseRewardRows_(wb);

  const hasSheetTrips = Array.isArray(wb.trips) && wb.trips.length > 0;
  const allTrips = hasSheetTrips
    ? wb.trips.map(t => ({
        id: String(t.id || "").trim(),
        name: String(t.name || t.id || "").trim(),
        stage: String(t.stage || "Planning").trim(),
        startDate: String(t.startDate || "").trim(),
        endDate: String(t.endDate || "").trim(),
        currency: String(t.currency || "").trim().toUpperCase(),
        budgetSgd: Number(t.budgetSgd || 0),
        payment: String(t.payment || "").trim(),
        programCabin: String(t.programCabin || "").trim(),
        milesReq: Number(t.milesReq || 0),
        targetCpm: String(t.targetCpm || "").trim(),
        banks: String(t.banks || "").trim(),
        verdict: String(t.verdict || t.stage || "").trim(),
        bookings: String(t.bookings || "").trim(),
        note: String(t.note || "").trim()
      }))
    : (wb.cardRules || [])
        .filter(r => r.shortName === "__TRIPCFG__")
        .map(r => ({
          id: String(r.fullName || "").trim(),
          name: String(r.bank || r.fullName || "").trim(),
          stage: String(r.verdict || "booked").trim(),
          startDate: String(r.last4 || "").trim(),
          endDate: String(r.rewardType || "").trim(),
          currency: String(r.bonusRate || "").trim().toUpperCase(),
          budgetSgd: Number(r.minSpend || 0),
          payment: "",
          programCabin: "",
          milesReq: 0,
          targetCpm: "",
          banks: "",
          verdict: String(r.verdict || "Booked").trim(),
          bookings: "",
          note: String(r.rule || "").trim()
        }));

  const liveTripHtml = renderLiveTripCard_(wb);
  const txAllClean = (wb.transactions || []).filter(t => String(t.costType || "") !== "Excluded");
  const tripsSectionHtml = renderTravelTripsSection_(txAllClean);

  const bookedTrips = allTrips
    .filter(t => String(t.stage || "").toLowerCase() === "booked")
    .sort((a, b) => String(a.startDate || "9999").localeCompare(String(b.startDate || "9999")));
  const completedTrips = allTrips
    .filter(t => String(t.stage || "").toLowerCase() === "completed")
    .sort((a, b) => String(b.endDate || b.startDate || "").localeCompare(String(a.endDate || a.startDate || "")));

  const tripSpendTotal_ = tripName => {
    const pfx = String(tripName || "").trim().toLowerCase();
    if (!pfx) return 0;
    return txAllClean.reduce((s, t) => {
      const sh = String(t.subHabit || "").trim().toLowerCase();
      return (sh === pfx || sh.startsWith(pfx + " ") || sh.startsWith(pfx + "•")) ? s + Number(t.amount || 0) : s;
    }, 0);
  };

  const bookedOverviewHtml = bookedTrips.length ? `
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5 shadow-sm shadow-black/25">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-semibold text-slate-100">🗓️ Booked &amp; Active Trips</h2>
        <span class="text-xs text-slate-400">Managed in the Personal Finance Trips tab</span>
      </div>
      <div class="grid ${cardGridCols_(bookedTrips.length, 2)} gap-2.5">
        ${bookedTrips.map(t => {
          const meta = tripStageMeta_(t.stage, t.startDate, t.endDate);
          const tagged = tripSpendTotal_(t.name);
          return `
          <div class="rounded-xl fc-surface-2 border ${meta.key === "live" ? "border-sky-500/45" : (meta.key === "returned" ? "border-amber-500/35" : "border-emerald-500/35")} p-3.5 text-xs space-y-1.5 min-w-0">
            <div class="flex flex-wrap items-start justify-between gap-1.5">
              <div class="min-w-0">
                <div class="text-sm font-bold text-slate-100 break-words">${escHtml_(t.name)}</div>
                <div class="text-xs text-slate-400 tabular-nums">${escHtml_(t.startDate)}${t.endDate ? ` → ${escHtml_(t.endDate)}` : ""}${t.currency ? ` · ${escHtml_(t.currency)}` : ""}</div>
              </div>
              ${renderStageChip_(meta)}
            </div>
            ${t.bookings ? `<div class="text-xs text-emerald-300 font-medium break-words">Ref: ${escHtml_(t.bookings)}</div>` : ""}
            <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-400 tabular-nums">
              <span>${t.budgetSgd > 0 ? `Budget: <strong class="text-slate-200">${fmt0(t.budgetSgd)}</strong>` : "No budget cap set"}</span>
              <span>Tagged stmt: <strong class="text-slate-200">${fmt0(tagged)}</strong></span>
            </div>
            ${t.note ? `<div class="text-xs text-slate-400 leading-snug pt-1.5 border-t border-slate-800/70 break-words">${escHtml_(t.note)}</div>` : ""}
          </div>`;
        }).join("")}
      </div>
    </div>` : "";

  const pastArchiveHtml = completedTrips.length ? `
    <details class="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm shadow-black/25">
      <summary class="cursor-pointer flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slate-100 select-none">
        <span>🗂️ Past Trips Archive (${completedTrips.length})</span>
        <span class="text-xs font-normal text-slate-400">Newest first · historical tagging preserved</span>
      </summary>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3">
        ${completedTrips.map(t => {
          const tagged = tripSpendTotal_(t.name);
          return `
          <div class="rounded-lg fc-surface-2 border border-slate-800 p-3 text-xs space-y-1 min-w-0">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <span class="font-semibold text-slate-100 break-words">${escHtml_(t.name)}</span>
              ${renderStageChip_(tripStageMeta_("Completed", t.startDate, t.endDate))}
            </div>
            <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-slate-400 tabular-nums">
              <span>${escHtml_(t.startDate)}${t.endDate ? ` → ${escHtml_(t.endDate)}` : ""}${t.currency ? ` · ${escHtml_(t.currency)}` : ""}</span>
              <span class="font-semibold text-slate-200">${tagged > 0 ? fmt0(tagged) : "—"}</span>
            </div>
          </div>`;
        }).join("")}
      </div>
    </details>` : "";

  const hasTripsData = Boolean(liveTripHtml || bookedOverviewHtml || tripsSectionHtml || pastArchiveHtml);
  const currentView = activeTravelView || (liveTripHtml ? "trips" : "miles");

  const viewToggle = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      ${segmentedControl({
        ariaLabel: "Travel view",
        active: currentView,
        onClickFn: "setTravelView_",
        size: "sm",
        fullWidthMobile: true,
        options: [
          { id: "trips", label: "🧳 Live & Past Trips" },
          { id: "miles", label: "✈️ Miles & Roadmap" }
        ]
      })}
    </div>`;

  if (currentView === "trips") {
    return `
      ${viewToggle}
      ${liveTripHtml}
      ${bookedOverviewHtml}
      ${tripsSectionHtml}
      ${pastArchiveHtml}
      ${!hasTripsData ? emptyState({
        icon: "🧳",
        title: `No live or past trips in ${escHtml_(wb.title || "this scope")} yet`,
        body: "Add trips in the Personal Finance Trips tab or switch to Miles & Roadmap to plan upcoming redemptions.",
        actionHtml: `<button type="button" onclick="setTravelView_('miles')" class="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold">Open Miles &amp; Roadmap →</button>`
      }) : ""}`;
  }

  const milesPrograms = rewardRows.filter(r => r.kfMiles > 0);
  const isAirlineRow = r => String(r.bank || "").toLowerCase() === "singapore airlines" || String(r.unit || "").toLowerCase().includes("airline");
  const isHsbcRow = r => String(r.bank || "").toLowerCase() === "hsbc";
  const sqKfMiles = milesPrograms.filter(isAirlineRow).reduce((s, r) => s + r.kfMiles, 0);
  const cardMilesPrograms = milesPrograms.filter(r => !isAirlineRow(r));
  const coreCardPrograms = cardMilesPrograms.filter(r => !isHsbcRow(r));
  const coreCardKfMiles = coreCardPrograms.reduce((s, r) => s + r.kfMiles, 0);
  const coreCardKfReady = coreCardPrograms.reduce((s, r) => s + (r.kfMiles >= 10000 ? Math.floor(r.kfMiles / 10000) * 10000 : 0), 0);
  const hsbcStandbyAlt = cardMilesPrograms.filter(isHsbcRow).reduce((s, r) => s + Math.round(r.balance / 2.5), 0);
  const hsbcStandbyKf = cardMilesPrograms.filter(isHsbcRow).reduce((s, r) => s + r.kfMiles, 0);
  const coreKfMiles = sqKfMiles + coreCardKfMiles;
  const coreKfReady = sqKfMiles + coreCardKfReady;
  const totalKfMiles = coreKfMiles + hsbcStandbyKf;
  const transferableKfMiles = coreKfReady + (hsbcStandbyKf >= 10000 ? Math.floor(hsbcStandbyKf / 10000) * 10000 : 0);

  const citiHsbcAltGross = cardMilesPrograms.reduce((s, r) => {
    const b = String(r.bank || "").toLowerCase();
    if (b === "citi") return s + r.kfMiles;
    if (b === "hsbc") return s + Math.round(r.balance / 2.5);
    return s;
  }, 0);
  const citiHsbcAltReady = cardMilesPrograms.reduce((s, r) => {
    const b = String(r.bank || "").toLowerCase();
    if (b === "citi" && r.kfMiles >= 10000) return s + Math.floor(r.kfMiles / 10000) * 10000;
    if (b === "hsbc") {
      const alt = Math.round(r.balance / 2.5);
      if (alt >= 10000) return s + Math.floor(alt / 10000) * 10000;
    }
    return s;
  }, 0);

  const milestoneNote = (() => {
    const row = milesPrograms.find(r => isAirlineRow(r) && /milestone:/i.test(r.note || ""));
    if (!row) return "";
    const m = String(row.note || "").match(/milestone:\s*(.+)$/i);
    return m ? m[1].trim() : "";
  })();

  const rawRoadmap = hasSheetTrips
    ? allTrips
        .filter(t => ["idea", "planning", "booked"].includes(String(t.stage || "").toLowerCase()))
        .map(t => ({
          id: t.id,
          stage: t.stage,
          startDate: t.startDate,
          endDate: t.endDate,
          program: (t.startDate && t.endDate ? `${t.startDate} → ${t.endDate}` : t.stage) + (t.payment ? ` • ${t.payment}` : ""),
          route: t.name,
          cabin: t.programCabin,
          targetCpm: t.targetCpm,
          milesReq: t.milesReq,
          banks: t.banks,
          verdict: t.verdict,
          note: t.note
        }))
    : (wb.cardRules || []).filter(r => r.shortName === "__MILEMETA__").map(r => ({
        id: r.fullName,
        stage: String(r.verdict || "").toLowerCase().includes("booked") ? "Booked" : "Planning",
        startDate: "",
        endDate: "",
        program: String(r.bank || ""),
        route: r.last4,
        cabin: r.rewardType,
        targetCpm: r.bonusRate,
        milesReq: Number(r.minSpend || 0),
        banks: r.deadline || "",
        verdict: r.verdict || "",
        note: r.rule || ""
      }));

  const mileTargets = rawRoadmap.map(item => {
    const banks = item.banks || "";
    const progStr = String(item.program || "");
    const isFlexOnly = !banks.includes("UOB") && !banks.includes("SQ") && !/krisflyer/i.test(progStr) && (banks.includes("Citi") || banks.includes("HSBC"));
    const includesHsbc = banks.includes("HSBC");
    const eligGross = isFlexOnly ? citiHsbcAltGross : (includesHsbc ? totalKfMiles : coreKfMiles);
    const eligReady = isFlexOnly ? citiHsbcAltReady : (includesHsbc ? transferableKfMiles : coreKfReady);
    const milesReq = Number(item.milesReq || 0);
    const pct = milesReq > 0 ? Math.min(100, (eligGross / milesReq) * 100) : 0;
    const readyPct = milesReq > 0 ? Math.min(100, (eligReady / milesReq) * 100) : 0;
    const unblockedPct = Math.max(0, pct - readyPct);
    const gap = milesReq > 0 ? Math.max(0, milesReq - eligGross) : 0;
    const canBookNow = milesReq > 0 && eligReady >= milesReq;
    const verdictLow = String(item.verdict || "").toLowerCase();
    const isBooked = String(item.stage || "").toLowerCase() === "booked" || verdictLow.includes("booked");
    const isPayCash = !isBooked && milesReq === 0 && verdictLow.includes("pay cash");
    const stageMeta = tripStageMeta_(item.stage, item.startDate, item.endDate);
    return {
      ...item,
      isFlexOnly,
      eligGross,
      eligReady,
      pct,
      readyPct,
      unblockedPct,
      gap,
      canBookNow,
      isBooked,
      isPayCash,
      stageMeta
    };
  });

  if (!mileTargets.length && !milesPrograms.length) {
    return `${viewToggle}` + emptyState({
      icon: "✈️",
      title: `No travel goals or miles balances in ${escHtml_(wb.title || "this scope")} yet`,
      body: "Sync card & airline statements and travel targets for this scope to plan miles vs. cash redemptions."
    });
  }

  const bookableCount = mileTargets.filter(m => m.canBookNow).length;
  const bookedCount = mileTargets.filter(m => m.isBooked).length;
  const payCashCount = mileTargets.filter(m => m.isPayCash).length;
  const buildingCount = mileTargets.filter(m => m.milesReq > 0 && !m.canBookNow).length;
  const nextGoal = mileTargets
    .filter(m => m.milesReq > 0 && !m.canBookNow)
    .sort((a, b) => a.gap - b.gap)[0] || mileTargets.find(m => m.canBookNow) || null;

  return `
    ${viewToggle}
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
      ${kpi({
        label: "Core KrisFlyer Pool (SQ + UOB + Citi)",
        value: `${coreKfMiles.toLocaleString("en-SG")} mi`,
        valueTone: milesPrograms.length ? "warn" : "neutral",
        sub: milesPrograms.length
          ? (sqKfMiles > 0
            ? `SQ: <strong class="text-emerald-300">${sqKfMiles.toLocaleString("en-SG")}</strong> + Cards: <strong class="text-slate-200">${coreCardKfReady.toLocaleString("en-SG")}</strong> ready${hsbcStandbyAlt > 0 ? ` • HSBC: ${hsbcStandbyAlt.toLocaleString("en-SG")} standby` : ""}`
            : `Cards: <strong class="text-slate-200">${coreCardKfReady.toLocaleString("en-SG")}</strong> ready • <button type="button" onclick="activeTab='docs';renderApp()" class="text-sky-400 hover:underline">Upload SQ stmt →</button>`)
          : "No miles statements synced in this scope yet",
        tone: milesPrograms.length ? "warn" : "neutral"
      })}
      ${kpi({
        label: "Next Miles Milestone",
        value: nextGoal ? (nextGoal.canBookNow ? "✓ Ready to Book" : `${nextGoal.gap.toLocaleString("en-SG")} mi to go`) : "—",
        valueTone: nextGoal ? (nextGoal.canBookNow ? "good" : "info") : "neutral",
        sub: nextGoal ? `<strong class="text-slate-200">${nextGoal.pct.toFixed(0)}%</strong> • ${escHtml_(nextGoal.route)}` : "No active miles targets",
        tone: "info"
      })}
      ${kpi({
        label: "Active Travel Roadmap",
        value: `${mileTargets.length} Active`,
        valueTone: "good",
        sub: `${bookedCount > 0 ? `${bookedCount} booked • ` : ""}${payCashCount} pay-cash • ${buildingCount} building${bookableCount > 0 ? ` • ${bookableCount} ready` : ""}`,
        tone: "good"
      })}
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
      ${milestoneNote ? `
      <div class="bg-slate-900 border border-amber-500/35 rounded-xl p-3.5 text-xs space-y-1">
        <div class="font-semibold text-amber-300">⏰ Airline Milestone Rewards &amp; Vouchers</div>
        <div class="text-xs text-slate-300 leading-relaxed break-words">${escHtml_(milestoneNote)}</div>
      </div>` : `
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 text-xs space-y-1">
        <div class="font-semibold text-amber-300">1. Pool Core KrisFlyer Balances First</div>
        <div class="text-xs text-slate-400 leading-relaxed">Combine direct airline miles with <strong>UOB UNI$</strong> and <strong>Citi</strong> in 10k transfer blocks for your primary KrisFlyer redemptions.</div>
      </div>`}
      <div class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 text-xs space-y-1">
        <div class="font-semibold text-sky-300">🏦 Bank Silo Rule</div>
        <div class="text-xs text-slate-400 leading-relaxed">Pool <strong>SQ Direct + UOB + Citi</strong> for KrisFlyer awards. Leave <strong>HSBC</strong> points untouched (S$0 fee) to avoid the 20% 3:1 KrisFlyer haircut unless topping up a small gap.</div>
      </div>
    </div>

    <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-semibold text-slate-100">✈️ Upcoming Trip Roadmap &amp; Miles Goals</h2>
        <span class="text-xs text-slate-400">Eligible bank pools &amp; transferable 10k blocks calculated live</span>
      </div>
      ${mileTargets.length ? `
      <div class="grid ${cardGridCols_(mileTargets.length, 2)} gap-3">
        ${mileTargets.map((m, idx) => `
          <div class="${cardSpanCls_(idx, mileTargets.length, 2)} rounded-xl fc-surface-2 border ${m.canBookNow || m.isBooked ? "border-emerald-500/40" : (m.isPayCash ? "border-sky-500/35" : "border-slate-800")} p-4 text-xs space-y-2.5 min-w-0">
            <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1.5 sm:gap-2">
              <div class="min-w-0">
                <div class="text-xs text-sky-300 font-semibold break-words">${escHtml_(m.program)}</div>
                <div class="text-sm font-bold text-slate-100 leading-snug mt-0.5 break-words">${escHtml_(m.route)}</div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5 self-start max-w-full min-w-0">
                ${renderStageChip_(m.stageMeta)}
                ${statusBadge(escHtml_(m.verdict))}
              </div>
            </div>
            ${m.milesReq > 0 ? `
            <div class="space-y-1.5 pt-0.5">
              ${progressBar({
                height: "h-2",
                segments: [
                  { pct: m.readyPct, tone: m.canBookNow ? "good" : "info" },
                  { pct: m.unblockedPct, tone: "warn" }
                ],
                labelLeft: `<strong>${m.eligGross.toLocaleString("en-SG")}</strong> / ${m.milesReq.toLocaleString("en-SG")} mi`,
                labelRight: `<span class="${m.canBookNow ? "text-emerald-300 font-bold" : "text-amber-300 font-semibold"}">${m.canBookNow ? "✓ Bookable now" : `${m.pct.toFixed(0)}% · ${m.gap.toLocaleString("en-SG")} to go`}</span>`
              })}
              <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-400 tabular-nums">
                <span>${escHtml_(m.cabin)} · ${escHtml_(m.targetCpm)}</span>
                <span>10k-ready: <strong class="text-slate-200">${m.eligReady.toLocaleString("en-SG")}</strong> · ${escHtml_(m.banks)}</span>
              </div>
            </div>` : `
            <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs pt-0.5">
              <span class="${m.isBooked ? "text-emerald-300" : (m.isPayCash ? "text-sky-300" : "text-amber-300")} font-semibold">${escHtml_(m.cabin)}${m.targetCpm ? ` • ${escHtml_(m.targetCpm)}` : ""}</span>
              <span class="text-xs text-slate-400">${escHtml_(m.banks)}</span>
            </div>`}
            <p class="text-xs text-slate-400 leading-relaxed pt-2 border-t border-slate-800/70 break-words">${escHtml_(m.note)}</p>
          </div>`).join("")}
      </div>` : emptyState({
        icon: "✈️",
        title: "No travel goals synced yet",
        body: "Sync travel targets in your sheet to populate your trip roadmap."
      })}
    </div>

    ${milesPrograms.length ? `
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5 shadow-sm shadow-black/25">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-semibold text-slate-100">🏦 Miles Balances by Bank</h2>
        <button type="button" onclick="activeTab='cards';activeCardView='lab';renderApp()" class="text-xs text-sky-400 font-semibold hover:underline">Full Card Wallet →</button>
      </div>
      <div class="grid ${cardGridCols_(milesPrograms.length, 4)} gap-2.5">
        ${milesPrograms.map(r => {
          const hsbc = isHsbcRow(r);
          return `
          <div class="rounded-lg fc-surface-2 border ${hsbc ? "border-slate-800/70 opacity-85" : "border-slate-800"} p-3 text-xs space-y-1.5">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <span class="font-semibold text-slate-100 break-words">${escHtml_(r.program)}</span>
              ${formatExpiryBadge_(r)}
            </div>
            <div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 tabular-nums">
              <span class="text-base font-bold ${hsbc ? "text-sky-300" : "text-amber-300"}">${hsbc ? `${Math.round(r.balance / 2.5).toLocaleString("en-SG")} partner mi` : `${r.kfMiles.toLocaleString("en-SG")} KF mi`}</span>
              <span class="text-xs text-slate-400">${r.balance.toLocaleString("en-SG")} ${escHtml_(r.unit)}</span>
            </div>
            <div class="text-xs text-slate-400 leading-snug break-words">${hsbc ? `Standby (avoid 3:1 KF = ${r.kfMiles.toLocaleString("en-SG")} mi) • S$0 fee` : escHtml_(r.note || r.rateHint)}</div>
          </div>`;
        }).join("")}
      </div>
    </div>` : sectionCard({
      title: "🏦 Miles Balances by Bank",
      bodyHtml: emptyState({
        icon: "🏦",
        title: `No miles or points balances in ${escHtml_(wb.title || "this scope")} yet`,
        body: "Sync card and airline statements for this scope to track live transferable miles."
      })
    })}`;
}
