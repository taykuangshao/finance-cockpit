/* TAB 6: Unified Missing Statements & Annual Refresh Playbook */
function renderMissingDocsTab(wb) {
  const stmts = (wb.cardRules || [])
    .filter(r => r.shortName === "__STMT__")
    .map(r => {
      const have = String(r.bonusRate || "").split(",").map(s => s.trim()).filter(Boolean);
      const missing = String(r.rule || "").split(",").map(s => s.trim()).filter(Boolean);
      const na = String(r.deadline || "").split(",").map(s => s.trim()).filter(s => /^\d{4}-\d{2}$/.test(s));
      return {
        label: r.fullName,
        bank: r.bank,
        last4: r.last4 || "",
        kind: r.rewardType || "Credit Card",
        have,
        missing,
        na,
        haveCount: Number(r.minSpend || have.length),
        expectedCount: Number(r.cap || (have.length + missing.length)),
        missingCount: Number(r.annualFee || missing.length),
        verdict: r.verdict || ""
      };
    });

  const allInsDocs = filterInsDocsForScope_(wb, selectedScope);
  if (!stmts.length && !allInsDocs.length) {
    return emptyState({
      icon: "📋",
      title: `No missing docs or statements in ${escHtml_(wb.title || "this scope")} yet`,
      body: "Sync statements or add onboarding checklists for this scope to track pending documents here."
    });
  }

  const pendingInsDocs = allInsDocs.filter(d => d.badge > 0);
  const verifiedInsDocs = allInsDocs.filter(d => d.badge === 0);
  const verifiedPolicyCount = (wb.cardRules || [])
    .filter(r => r.shortName === "__INS__" && String(r.rewardType || "").endsWith("|yes")).length;

  const allMonths = Array.from(new Set(stmts.flatMap(s => [...s.have, ...s.missing, ...s.na]))).sort();
  const totalPorted = stmts.reduce((a, s) => a + s.haveCount, 0);
  const totalExpected = stmts.reduce((a, s) => a + s.expectedCount, 0);
  const missingStmts = stmts.reduce((a, s) => a + s.missingCount, 0);
  const pendingDocsCount = pendingInsDocs.reduce((a, d) => a + d.badge, 0);
  const pct = totalExpected > 0 ? (totalPorted / totalExpected) * 100 : 100;

  const missingByMonth = {};
  allMonths.forEach(m => { missingByMonth[m] = []; });
  stmts.forEach(s => {
    s.missing.forEach(m => {
      if (!missingByMonth[m]) missingByMonth[m] = [];
      missingByMonth[m].push(s);
    });
  });
  const pendingMonths = allMonths.filter(m => (missingByMonth[m] || []).length > 0);
  const scopeFolderBase = `Finance/${selectedScope === "household" ? "Household" : "Personal"}/Statements/`;

  function extractPortalHref(portalStr) {
    const m = String(portalStr || "").match(/\b([a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:gov\.sg|com\.sg|com))\b/i);
    return m ? { label: m[1], href: `https://${m[1]}` } : null;
  }

  function formatDocStepsHtml(stepsStr) {
    const raw = String(stepsStr || "").trim();
    if (!raw) return `<div class="text-slate-400">Follow portal download steps and upload PDF to target Drive folder.</div>`;
    // Step markers are short ("1) ", "12) ") and preceded by whitespace; this avoids splitting inline phone numbers like "(1800 123 4567)".
    const parts = raw.split(/\s+(?=\d{1,2}\)\s)/).map(s => s.trim()).filter(Boolean);
    if (parts.length > 1) {
      return `<ol class="space-y-1 text-slate-200 list-none">${parts.map(step => {
        const cleaned = step.replace(/^\d+\)\s*/, "");
        const idx = step.match(/^(\d+)\)/)?.[1] || "•";
        return `<li class="flex items-start gap-2"><span class="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 font-bold text-xs shrink-0 tabular-nums">${escHtml_(idx)}</span><span class="leading-relaxed">${escHtml_(cleaned)}</span></li>`;
      }).join("")}</ol>`;
    }
    const splitSemi = raw.split(/\s*;\s*/).map(s => s.trim()).filter(Boolean);
    if (splitSemi.length > 1) {
      return `<ul class="space-y-1 text-slate-200 list-disc list-inside">${splitSemi.map(s => `<li class="leading-relaxed">${escHtml_(s)}</li>`).join("")}</ul>`;
    }
    return `<div class="text-slate-200 leading-relaxed">${escHtml_(raw)}</div>`;
  }

  function renderDocChecklistCard(d, isPending) {
    const docKey = `${selectedScope}:${d.title}`;
    const isChecked = checkedDocsSession.has(docKey);
    const portalLink = extractPortalHref(d.portal);
    const formattedFolder = escHtml_(d.folder).replace(/\//g, "/<wbr>");
    return `
      <div class="p-3.5 rounded-xl fc-surface-2 border ${isChecked ? "border-emerald-500/40 opacity-75" : "border-slate-800"} space-y-2.5 text-xs">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0 flex-1">
            <label class="inline-flex items-start gap-2.5 cursor-pointer select-none">
              <input type="checkbox" ${isChecked ? "checked" : ""} data-dockey="${escHtml_(docKey)}" onchange="toggleDocDone_(this.dataset.dockey)" class="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-950 text-emerald-500 focus:ring-sky-500 shrink-0" />
              <span class="font-bold text-slate-100 text-sm ${isChecked ? "line-through text-slate-400" : ""}">${escHtml_(d.title)}</span>
            </label>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${statusBadge(`${escHtml_(d.category)} • ${escHtml_(d.owner)}`, "neutral")}
            ${!isPending && d.lastUpdated ? statusBadge(`Verified ${escHtml_(d.lastUpdated)}`, "good") : ""}
            ${statusBadge(escHtml_(d.priority), isPending ? "warn" : "info")}
            ${isChecked ? statusBadge("Done (Session)", "good") : ""}
          </div>
        </div>

        <div class="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5">
          <div class="text-xs font-semibold text-sky-300">${isPending ? "Steps" : "Refresh steps"} • ${escHtml_(d.portal)}</div>
          ${formatDocStepsHtml(d.steps)}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5 min-w-0 w-full sm:w-auto">
            <button type="button" data-path="${escHtml_(d.folder)}" onclick="copyDocPath_(this.dataset.path)" class="max-w-full min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-left transition">
              <span class="shrink-0 whitespace-nowrap">📁 Copy folder:</span>
              <code class="text-sky-300 break-words min-w-0">${formattedFolder}</code>
            </button>
            ${portalLink ? `<a href="${escHtml_(portalLink.href)}" target="_blank" rel="noopener noreferrer" class="min-h-[36px] px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-600 text-white font-semibold inline-flex items-center gap-1 transition">↗ ${escHtml_(portalLink.label)}</a>` : ""}
          </div>
          ${d.why ? `
          <details class="text-slate-400 w-full">
            <summary class="cursor-pointer hover:text-slate-200 font-medium select-none">Why this doc matters</summary>
            <p class="mt-1.5 pl-2 border-l-2 border-slate-800 text-slate-300 leading-relaxed">${escHtml_(d.why)}</p>
          </details>` : ""}
        </div>
      </div>`;
  }

  const stmtSub = `${missingStmts} monthly ${missingStmts === 1 ? "PDF" : "PDFs"}`;
  const docSub = `${pendingDocsCount} ${selectedScope === "household" ? "household/onboarding" : "policy/onboarding"} ${pendingDocsCount === 1 ? "doc" : "docs"}`;
  const guidesSub = `${verifiedInsDocs.length} refresh ${verifiedInsDocs.length === 1 ? "guide" : "guides"} saved`;

  return `
    <!-- Top Summary KPIs -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      ${kpi({
        label: "Total Items Needed",
        value: String(missingStmts + pendingDocsCount),
        valueTone: (missingStmts + pendingDocsCount) === 0 ? "good" : "bad",
        sub: stmts.length ? `${stmtSub} + ${docSub}` : `${docSub} pending`,
        tone: (missingStmts + pendingDocsCount) === 0 ? "good" : "bad"
      })}
      ${kpi({
        label: "Monthly Statement Coverage",
        value: stmts.length ? `${pct.toFixed(1)}%` : "—",
        valueTone: stmts.length ? (pct >= 95 ? "good" : "warn") : "neutral",
        sub: stmts.length ? `${totalPorted} of ${totalExpected} active statements ported` : "No statement matrix in this scope yet",
        tone: stmts.length ? (pct >= 95 ? "good" : "warn") : "neutral",
        sparkSvg: stmts.length ? renderCompletionRingSvg_(pct, pct >= 95 ? TONES.good.hex : TONES.warn.hex) : ""
      })}
      ${kpi({
        label: selectedScope === "household" ? "Household Docs Pending" : "Insurance Docs Pending",
        value: String(pendingDocsCount),
        valueTone: pendingDocsCount === 0 ? "good" : "warn",
        sub: selectedScope === "household"
          ? guidesSub
          : `${verifiedPolicyCount} ${verifiedPolicyCount === 1 ? "policy" : "policies"} verified ✅ • ${guidesSub}`,
        tone: pendingDocsCount === 0 ? "good" : "warn"
      })}
      ${kpi({
        label: "Accounts Monitored",
        value: String(stmts.length),
        valueTone: stmts.length ? "info" : "neutral",
        sub: stmts.length ? "Cards, Bank/PayLah &amp; IBKR" : "Sync statements for this scope",
        tone: stmts.length ? "info" : "neutral"
      })}
    </div>

    <!-- Section 1A: Pending Insurance & Onboarding Docs -->
    ${pendingInsDocs.length ? `
    <div class="bg-slate-900 border border-amber-500/40 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
      <div>
        <h2 class="text-sm font-semibold text-amber-300">1. Action Needed: Pending ${selectedScope === "household" ? "Household" : "Insurance &amp; Onboarding"} Docs (${pendingInsDocs.length})</h2>
        <p class="text-xs text-slate-400">Follow the steps, copy the Drive folder path, and check off items as you upload.</p>
      </div>
      <div class="grid grid-cols-1 gap-3">
        ${pendingInsDocs.map(d => renderDocChecklistCard(d, true)).join("")}
      </div>
    </div>` : ""}

    <!-- Section 1B: Collapsible Verified Docs & Annual Refresh Playbook -->
    ${verifiedInsDocs.length ? `
    <details class="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm shadow-black/25">
      <summary class="text-sm font-semibold text-emerald-300 cursor-pointer select-none">
        ✅ Verified ${selectedScope === "household" ? "Household" : "Insurance &amp; Statutory"} Playbook (${verifiedInsDocs.length} Complete — Click for Annual Refresh Steps)
      </summary>
      <p class="text-xs text-slate-400 mt-1 mb-3">Saved step-by-step instructions whenever an annual renewal or life event requires a fresh PDF.</p>
      <div class="grid grid-cols-1 gap-3">
        ${verifiedInsDocs.map(d => renderDocChecklistCard(d, false)).join("")}
      </div>
    </details>` : ""}

    <!-- Section 2: Missing Monthly Expense & IBKR Statements -->
    ${stmts.length ? `
      ${missingStmts > 0 ? `
      <div class="bg-slate-900 border border-rose-500/40 rounded-xl p-4 space-y-3 shadow-sm shadow-black/25">
        <div>
          <h2 class="text-sm font-semibold text-rose-300">2. Monthly Statements Still Needed (${missingStmts})</h2>
          <p class="text-xs text-slate-400">Drop into <code class="text-slate-300">${escHtml_(scopeFolderBase)}YYYY-MM/</code>. <em>Tip for IBKR: Performance &amp; Reports → Statements → Activity → Monthly → Download PDF.</em></p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          ${pendingMonths.map(m => `
            <div class="fc-surface-2 border border-slate-800 rounded-lg p-3 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="text-xs font-bold text-amber-300 uppercase tracking-wider tabular-nums">${escHtml_(m)} (${missingByMonth[m].length} missing)</div>
                <button type="button" data-path="${escHtml_(`${scopeFolderBase}${m}/`)}" onclick="copyDocPath_(this.dataset.path)" class="min-h-[32px] px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-300">📁 Copy</button>
              </div>
              <ul class="space-y-1.5 text-xs">
                ${missingByMonth[m].map(s => `
                  <li class="flex items-center justify-between gap-2 text-slate-200">
                    <span>• ${escHtml_(s.label)}</span>
                    <span class="text-xs text-slate-400 shrink-0 tabular-nums">${s.last4 ? `(${escHtml_(s.last4)})` : escHtml_(s.bank)}</span>
                  </li>
                `).join("")}
              </ul>
            </div>
          `).join("")}
        </div>
      </div>` : alertBanner({
        tone: "good",
        title: "✅ 100% Complete",
        body: `Every active monthly bank, card &amp; IBKR statement is ported for ${allMonths.map(m => escHtml_(m)).join(", ")}!`
      })}

      <details class="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-sm shadow-black/25">
        <summary class="text-sm font-semibold cursor-pointer select-none tabular-nums">Full Month-by-Month Statement Matrix (${totalPorted}/${totalExpected} Ported — Click to Expand)</summary>
        <p class="text-xs text-slate-400 mt-1 mb-3">Green = PDF ported • Red = missing • Grey N/A = not open yet, closed, or $0 no-statement month.</p>

        <!-- Desktop Matrix Table -->
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-xs">
            <thead class="text-slate-400 border-b border-slate-800">
              <tr class="uppercase tracking-wider">
                <th class="text-left py-2 pr-3">Account / Credit Card</th>
                <th class="text-left py-2 px-2">Bank</th>
                <th class="text-left py-2 px-2">Type</th>
                ${allMonths.map(m => `<th class="text-center py-2 px-2">${escHtml_(m)}</th>`).join("")}
                <th class="text-right py-2 pl-2">Status</th>
              </tr>
            </thead>
            <tbody>
              ${stmts.slice().sort((a, b) => b.missingCount - a.missingCount || a.bank.localeCompare(b.bank)).map(s => `
                <tr class="border-b border-slate-800/70">
                  <td class="py-2 pr-3 font-semibold text-slate-100 whitespace-nowrap">${escHtml_(s.label)} ${s.last4 ? `<span class="text-slate-400 font-normal">(${escHtml_(s.last4)})</span>` : ""}</td>
                  <td class="py-2 px-2 text-slate-300 whitespace-nowrap">${escHtml_(s.bank)}</td>
                  <td class="py-2 px-2 text-slate-400 whitespace-nowrap">${escHtml_(s.kind)}</td>
                  ${allMonths.map(m => {
                    const ok = s.have.includes(m);
                    const isNa = s.na.includes(m);
                    const tone = ok ? "good" : (isNa ? "neutral" : "bad");
                    const txt = ok ? "✅ Ported" : (isNa ? "➖ N/A" : "❌ Missing");
                    return `<td class="py-2 px-2 text-center">${statusBadge(txt, tone)}</td>`;
                  }).join("")}
                  <td class="py-2 pl-2 text-right whitespace-nowrap tabular-nums">${s.missingCount === 0 ? '<span class="text-emerald-300 font-semibold">Complete</span>' : `<span class="text-rose-300 font-semibold">Missing ${s.missingCount}</span>`}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>

        <!-- Mobile Statement Matrix Cards (<768px) -->
        <div class="md:hidden space-y-2.5">
          ${stmts.slice().sort((a, b) => b.missingCount - a.missingCount || a.bank.localeCompare(b.bank)).map(s => `
            <div class="rounded-lg fc-surface-2 border border-slate-800 p-3 space-y-2 text-xs">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="font-semibold text-slate-100">${escHtml_(s.label)} ${s.last4 ? `<span class="text-slate-400 font-normal">(${escHtml_(s.last4)})</span>` : ""}</div>
                  <div class="text-xs text-slate-400">${escHtml_(s.bank)} • ${escHtml_(s.kind)}</div>
                </div>
                ${s.missingCount === 0 ? statusBadge("Complete", "good") : statusBadge(`Missing ${s.missingCount}`, "bad")}
              </div>
              <div class="flex flex-wrap gap-1.5 pt-1 border-t border-slate-800/70 tabular-nums">
                ${allMonths.map(m => {
                  const ok = s.have.includes(m);
                  const isNa = s.na.includes(m);
                  const tone = ok ? "good" : (isNa ? "neutral" : "bad");
                  const icon = ok ? "✅" : (isNa ? "➖" : "❌");
                  return statusBadge(`${icon} ${escHtml_(m)}`, tone);
                }).join("")}
              </div>
            </div>
          `).join("")}
        </div>
      </details>
    ` : ""}

    <!-- Section 3: Periodic Net Worth Cadence -->
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 text-xs space-y-2.5 shadow-sm shadow-black/25">
      <h2 class="text-sm font-semibold text-slate-100">3. Periodic Net Worth True-Up Cadence (Low-Toil Reference)</h2>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-slate-300">
        <div class="p-3 rounded-lg fc-surface-2 border border-slate-800">
          <div class="font-semibold text-emerald-300">Quarterly / On HDB OA Usage</div>
          <div class="text-slate-400 mt-1"><strong>CPF Statement PDF:</strong> <code class="text-slate-300">cpf.gov.sg → My Statement</code> (true-up OA + SA/MA; auto-projected in between).</div>
        </div>
        <div class="p-3 rounded-lg fc-surface-2 border border-slate-800">
          <div class="font-semibold text-amber-300">Once a Year (Feb &amp; Sep)</div>
          <div class="text-slate-400 mt-1"><strong>Feb:</strong> Hospital Shield Renewal Notice • <strong>Sep:</strong> Whole Life Bonus Statement (updates Surrender Value).</div>
        </div>
        <div class="p-3 rounded-lg fc-surface-2 border border-slate-800">
          <div class="font-semibold text-violet-300">Event-Driven Only (Zero Monthly Docs)</div>
          <div class="text-slate-400 mt-1"><strong>Company Stock (RSUs)</strong>, <strong>SRS Fund Units</strong> &amp; <strong>SSB</strong> only need updates when shares vest, you trade, or redeem.</div>
        </div>
      </div>
    </div>`;
}
