function rasterizeAppleTouchIcon_() {
  try {
    const link = document.getElementById("appleTouchIcon");
    if (!link) return;
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = 180;
        c.height = 180;
        const ctx = c.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 180, 180);
        link.href = c.toDataURL("image/png");
      } catch (_) {}
    };
    img.src = "icon.svg";
  } catch (_) {}
}

let _lastRenderedTab = null;

function renderApp() {
  const wb = curWB();
  if (!wb) return;
  const sameTab = _lastRenderedTab === activeTab;
  const savedY = sameTab ? window.scrollY : 0;
  _lastRenderedTab = activeTab;
  renderHeaderControls(wb);
  const el = document.getElementById("appView");
  if (activeTab === "exp") el.innerHTML = renderExpensesTab(wb);
  else if (activeTab === "inv") el.innerHTML = renderInvestmentsTab(wb);
  else if (activeTab === "travel") el.innerHTML = renderTravelTab(wb);
  else if (activeTab === "nw") el.innerHTML = renderNetWorthTab(wb);
  else if (activeTab === "ins") el.innerHTML = renderInsuranceTab(wb);
  else if (activeTab === "docs") el.innerHTML = renderMissingDocsTab(wb);
  else el.innerHTML = renderCardsTab(wb);
  if (sameTab && savedY > 0) {
    requestAnimationFrame(() => window.scrollTo(0, savedY));
  }
}

/* Boot: consume magic link -> render cached instantly if present -> sync live */
(function init() {
  rasterizeAppleTouchIcon_();
  consumeMagicHash();
  try {
    const cached = localStorage.getItem(LS_CACHE);
    if (cached) {
      PAYLOAD = JSON.parse(cached);
      setSyncPill_("Cached (Syncing…)", "info");
      renderApp();
    }
  } catch (_) {}
  syncLive(false);
})();
