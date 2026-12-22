function renderSparklineSvg_(values, { width = 60, height = 22, color = "#10b981", className = "" } = {}) {
  const pts = (values || []).map(Number).filter(Number.isFinite);
  if (pts.length < 2) return "";
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(1, max - min);
  const coords = pts.map((v, i) => {
    const x = 2 + (i / (pts.length - 1)) * (width - 4);
    const y = height - 3 - ((v - min) / span) * (height - 6);
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  });
  const linePts = coords.map(([x, y]) => `${x},${y}`).join(" ");
  const areaPts = `${coords[0][0]},${height - 1} ${linePts} ${coords[coords.length - 1][0]},${height - 1}`;
  const [lx, ly] = coords[coords.length - 1];
  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true" class="overflow-visible ${className}">
    <polygon points="${areaPts}" fill="${color}" fill-opacity="0.16" />
    <polyline points="${linePts}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    <circle cx="${lx}" cy="${ly}" r="2.2" fill="${color}" />
  </svg>`;
}

function renderNwTrajectorySvg_(hist) {
  if (!hist || !hist.length) return "";
  const rawMaxDebt = Math.max(0, ...hist.map(h => Number(h.debt || 0)));
  const showDebt = rawMaxDebt > 0;
  const maxDebtScale = Math.max(rawMaxDebt, 1);
  const baseY = showDebt ? 136 : 160;
  const topY = 24;
  const availH = baseY - topY;
  const maxTotal = Math.max(
    100000,
    ...hist.map(h => Math.max(
      Number(h.total || 0),
      Number(h.financialNw !== undefined ? h.financialNw : Number(h.total || 0) - Number(h.homeEquity || 0)) + Math.max(0, Number(h.homeEquity || 0))
    ))
  );
  const scaleMax = maxTotal * 1.12;
  const midY = Math.round(topY + availH / 2);
  const step = Math.min(58, Math.floor(446 / Math.max(1, hist.length)));
  const bw = Math.min(32, Math.max(14, step - 12));
  const liqCoords = [];

  const barsSvg = hist.map((h, i) => {
    const x = 56 + i * step;
    const cx = x + bw / 2;
    const total = Number(h.total || 0);
    const homeEq = Math.max(0, Number(h.homeEquity || 0));
    const finNw = Math.max(0, h.financialNw !== undefined ? Number(h.financialNw) : (total - homeEq));
    const liq = Math.max(0, Number(h.liquid || 0));
    const debt = Math.max(0, Number(h.debt || 0));

    const hFin = finNw > 0 ? Math.max(2, Math.round((finNw / scaleMax) * availH)) : 0;
    const hHome = homeEq > 0 ? Math.max(2, Math.round((homeEq / scaleMax) * availH)) : 0;
    const dBar = showDebt && debt > 0 ? Math.max(3, Math.round((debt / maxDebtScale) * 26)) : 0;
    const topBarY = baseY - hFin - hHome;

    if (liq > 0) {
      const ly = Math.round(baseY - (liq / scaleMax) * availH);
      liqCoords.push(`${cx.toFixed(1)},${ly}`);
    }

    const parts = String(h.label || "").split("-");
    const xLbl = parts.length >= 2 ? `${parts[0]} ${parts[1]}` : String(h.label || "").slice(0, 6);
    const tip = `${h.label}: Total ${fmt0(total)} (Financial ${fmt0(finNw)}${homeEq > 0 ? `, Home Eq ${fmt0(homeEq)}` : ""}${liq > 0 ? `, Liquid ${fmt0(liq)}` : ""}${debt > 0 ? `, Debt -${fmt0(debt)}` : ""})`;

    return `<g>
      <title>${escHtml_(tip)}</title>
      ${hFin > 0 ? `<rect x="${x}" y="${baseY - hFin}" width="${bw}" height="${hFin}" fill="#8b5cf6" opacity="0.88" rx="${hHome > 0 ? 0 : 3}" />` : ""}
      ${hHome > 0 ? `<rect x="${x}" y="${topBarY}" width="${bw}" height="${hHome}" fill="#ec4899" opacity="0.9" rx="3" />` : ""}
      ${dBar > 0 ? `<rect x="${x}" y="${baseY}" width="${bw}" height="${dBar}" fill="#f43f5e" opacity="0.85" rx="2" />` : ""}
      <text x="${cx}" y="${Math.max(12, topBarY - 5)}" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="600">${fmtShortK_(total)}</text>
      <text x="${cx}" y="${showDebt ? 182 : 178}" text-anchor="middle" fill="#94a3b8" font-size="11">${escHtml_(xLbl)}</text>
    </g>`;
  }).join("");

  const liqLineSvg = liqCoords.length >= 2
    ? `<polyline points="${liqCoords.join(" ")}" fill="none" stroke="#38bdf8" stroke-width="2" stroke-dasharray="4 2" stroke-linecap="round" stroke-linejoin="round" />`
    : "";

  return `
    <svg viewBox="0 0 520 192" class="w-full h-48" role="img" aria-label="Net worth trajectory chart">
      <line x1="46" y1="${topY}" x2="508" y2="${topY}" stroke="#1e293b" stroke-dasharray="3 3" />
      <line x1="46" y1="${midY}" x2="508" y2="${midY}" stroke="#1e293b" stroke-dasharray="3 3" />
      <line x1="46" y1="${baseY}" x2="508" y2="${baseY}" stroke="#475569" />
      <text x="4" y="${topY + 4}" fill="#94a3b8" font-size="11">${fmtShortK_(scaleMax)}</text>
      <text x="4" y="${midY + 4}" fill="#94a3b8" font-size="11">${fmtShortK_(scaleMax / 2)}</text>
      <text x="24" y="${baseY + 4}" fill="#94a3b8" font-size="11">0</text>
      ${showDebt ? `<text x="4" y="${baseY + 26}" fill="#f43f5e" font-size="11">-Debt</text>` : ""}
      ${barsSvg}
      ${liqLineSvg}
    </svg>`;
}

function renderAllocDonutSvg_(mix, totalVal) {
  const pos = (mix || []).filter(m => Number(m.val || 0) > 0);
  const sum = pos.reduce((s, m) => s + Number(m.val || 0), 0);
  if (sum <= 0) return "";
  const r = 44;
  const cx = 60;
  const cy = 60;
  const circ = 2 * Math.PI * r;
  let offset = 0;
  const arcs = pos.map(m => {
    const val = Number(m.val || 0);
    const pct = (val / sum) * 100;
    const len = (val / sum) * circ;
    const curOff = offset;
    offset += len;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${m.color}" stroke-width="15" stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-curOff).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"><title>${escHtml_(m.name)}: ${fmt0(val)} (${pct.toFixed(1)}%)</title></circle>`;
  }).join("");

  return `
    <svg width="120" height="120" viewBox="0 0 120 120" class="shrink-0" role="img" aria-label="Asset allocation donut chart">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#1e293b" stroke-width="15" />
      ${arcs}
      <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="#94a3b8" font-size="10">Total</text>
      <text x="${cx}" y="${cy + 12}" text-anchor="middle" fill="#f1f5f9" font-size="12" font-weight="700">${fmtShortK_(totalVal)}</text>
    </svg>`;
}

function renderSpendTrendSvg_(series, highlightMonth = "ALL") {
  if (!series || !series.length) return "";
  const maxRec = Math.max(1000, ...series.map(m => Number(m.recTotal || 0))) * 1.18;
  const baseY = 122;
  const topY = 20;
  const availH = baseY - topY;
  const n = series.length;
  const plotW = 300;
  const step = Math.floor(plotW / Math.max(1, n));
  const bw = Math.min(46, Math.max(22, step - 18));

  const bars = series.map((m, i) => {
    const x = 58 + i * step + (step - bw) / 2;
    const cx = x + bw / 2;
    const hFix = m.fix > 0 ? Math.max(2, Math.round((m.fix / maxRec) * availH)) : 0;
    const hSub = m.sub > 0 ? Math.max(2, Math.round((m.sub / maxRec) * availH)) : 0;
    const hVar = m.vari > 0 ? Math.max(2, Math.round((m.vari / maxRec) * availH)) : 0;
    const yFix = baseY - hFix;
    const ySub = yFix - hSub;
    const yVar = ySub - hVar;
    const isHl = highlightMonth === "ALL" || String(m.month).startsWith(highlightMonth);
    const op = isHl ? "0.92" : "0.4";
    const tip = `${m.month}: Recurring ${fmt0(m.recTotal)} (Fixed ${fmt0(m.fix)}, Sub ${fmt0(m.sub)}, Var ${fmt0(m.vari)})${m.travel > 0 ? ` • Travel ${fmt0(m.travel)}` : ""}${m.oneOff > 0 ? ` • One-Off ${fmt0(m.oneOff)}` : ""}`;
    return `<g>
      <title>${escHtml_(tip)}</title>
      ${hFix > 0 ? `<rect x="${x}" y="${yFix}" width="${bw}" height="${hFix}" fill="#38bdf8" opacity="${op}" rx="${(hSub + hVar) > 0 ? 0 : 3}" />` : ""}
      ${hSub > 0 ? `<rect x="${x}" y="${ySub}" width="${bw}" height="${hSub}" fill="#2dd4bf" opacity="${op}" />` : ""}
      ${hVar > 0 ? `<rect x="${x}" y="${yVar}" width="${bw}" height="${hVar}" fill="#8b5cf6" opacity="${op}" rx="3" />` : ""}
      <text x="${cx}" y="${Math.max(11, yVar - 4)}" text-anchor="middle" fill="#e2e8f0" font-size="11" font-weight="600">${fmtShortK_(m.recTotal)}</text>
      <text x="${cx}" y="139" text-anchor="middle" fill="${isHl ? "#e2e8f0" : "#94a3b8"}" font-size="11">${escHtml_(m.month)}</text>
    </g>`;
  }).join("");

  return `
    <svg viewBox="0 0 380 146" class="w-full h-36" role="img" aria-label="Monthly recurring spend trend">
      <line x1="44" y1="${topY}" x2="368" y2="${topY}" stroke="#1e293b" stroke-dasharray="3 3" />
      <line x1="44" y1="${Math.round(topY + availH / 2)}" x2="368" y2="${Math.round(topY + availH / 2)}" stroke="#1e293b" stroke-dasharray="3 3" />
      <line x1="44" y1="${baseY}" x2="368" y2="${baseY}" stroke="#475569" />
      <text x="4" y="${topY + 4}" fill="#94a3b8" font-size="11">${fmtShortK_(maxRec)}</text>
      <text x="4" y="${Math.round(topY + availH / 2) + 4}" fill="#94a3b8" font-size="11">${fmtShortK_(maxRec / 2)}</text>
      <text x="24" y="${baseY + 4}" fill="#94a3b8" font-size="11">0</text>
      ${bars}
    </svg>`;
}
