/**
 * OPENLUX HUB — Institutional Controller & Observability Engine
 * Version 2.0 (Charte Luxembourg, Gouvernance, Traçabilité & Transparence A à Z)
 * Anonymat garanti à 100% : aucune donnée personnelle.
 */

// Catalogue : aucune donnée codée en dur. Source = API /v1/datasets, sinon instantané
// data/catalog.json généré par le pipeline (mêmes chiffres mesurés).
async function loadCatalog() {
  for (const url of ["/v1/datasets", "data/catalog.json"]) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) continue;
      const json = await res.json();
      const list = Array.isArray(json) ? json : json.datasets;
      if (list && list.length) return { list, live: url.startsWith("/v1") };
    } catch {
      // essai suivant
    }
  }
  return { list: [], live: false };
}

function escapeHtml(v) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(v ?? "").replace(/[&<>"']/g, c => map[c]);
}

function sourceLabel(d) {
  return (d.sources || []).map(s => s.source_id).join(", ") || "—";
}

// État Global
const state = {
  datasets: [],
  selectedDomain: "all",
  searchQuery: "",
  monitoring: {
    sources: [],
    kpis: {},
    searchQuery: "",
    statusFilter: "all"
  },
  theme: localStorage.getItem("openlux_theme") || "dark"
};

document.addEventListener("DOMContentLoaded", async () => {
  initTheme();
  setupTabs();
  setupDrawer();
  setupDevSnippets();
  window.addEventListener("hashchange", route);
  route();
  await refreshFromApi();
  await refreshMonitoring();
  renderDomainFilters();
  renderCatalog();
  renderSchemaOrg();
  route(); // le catalogue est chargé : un permalien #dataset/<id> peut maintenant ouvrir sa fiche
});

// Thème Dark / Light
function initTheme() {
  document.documentElement.setAttribute("data-theme", state.theme);
  const btn = document.getElementById("themeToggleBtn");
  if (btn) {
    btn.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", state.theme);
      localStorage.setItem("openlux_theme", state.theme);
      const dark = state.theme === "dark";
      showToast(t(dark ? "Thème Sombre Institutionnel activé" : "Thème Clair Statutaire activé"));
    });
  }
}

// Navigation par Onglets (motif WAI-ARIA Tabs) et permaliens : #<vue> ou #dataset/<id_table>
const VIEWS = ["accueil", "monitoring", "donnees", "api", "decisions", "charte"];
const BASE_TITLE = document.title;

function datasetPermalink(d) {
  return location.origin + location.pathname + "#dataset/" + d.dataset;
}

function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith("dataset/")) {
    showView("donnees");
    openDrawer(h.slice(8));
    return;
  }
  if (isDrawerOpen()) closeDrawer();
  if (VIEWS.includes(h)) showView(h);
}

function showView(view) {
  const tab = document.getElementById(`tab-${view}`);
  if (!tab || tab.getAttribute("aria-selected") === "true") return;
  selectTab(document.querySelectorAll(".nav-tab"), tab);
  document.querySelectorAll(".view-panel").forEach(p => p.classList.toggle("active", p.id === `view-${view}`));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// Un seul onglet sélectionné et atteignable au clavier (tabindex « itinérant »)
function selectTab(tabs, tab) {
  tabs.forEach(t => {
    const on = t === tab;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", on);
    t.tabIndex = on ? 0 : -1;
  });
}

// Flèches gauche/droite, Début/Fin : déplacent le focus et activent l'onglet
function arrowKeys(tabs) {
  tabs.forEach((t, i) => t.addEventListener("keydown", e => {
    const n = tabs.length;
    const j = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (j === undefined) return;
    e.preventDefault();
    tabs[j].focus();
    tabs[j].click();
  }));
}

function setupTabs() {
  const tabs = [...document.querySelectorAll(".nav-tab")];
  tabs.forEach(tab => tab.addEventListener("click", () => {
    location.hash = tab.dataset.view;
    showView(tab.dataset.view);
  }));
  arrowKeys(tabs);
}

// Balisage schema.org (DataCatalog + Dataset) pour Google Dataset Search : chiffres mesurés
function renderSchemaOrg() {
  const el = document.getElementById("schemaOrg");
  if (!el || !state.datasets.length) return;
  const api = location.origin + "/v1/exports/";
  el.textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "DataCatalog",
    name: "OpenLux Hub",
    description: "Tables Gold issues de sources publiques du Luxembourg, avec provenance et licence par jeu.",
    url: location.origin + location.pathname,
    inLanguage: "fr",
    dataset: state.datasets.map(d => {
      const srcs = d.sources || [];
      const lic = [...new Set(srcs.map(s => s.license_spdx))].filter(l => l && l !== "unspecified");
      return {
        "@type": "Dataset",
        name: d.title,
        identifier: d.dataset,
        url: datasetPermalink(d),
        description: `${d.title} (${d.domain}). Table ${d.dataset} : ${(d.row_count || 0).toLocaleString(LOCALE)} lignes, sources ${sourceLabel(d)}.`,
        keywords: [d.domain, "Luxembourg", ...(d.standards || [])],
        spatialCoverage: { "@type": "Place", name: "Luxembourg" },
        temporalCoverage: d.coverage ? `${String(d.coverage.from).slice(0, 10)}/${String(d.coverage.to).slice(0, 10)}` : undefined,
        isAccessibleForFree: true,
        license: lic.length ? lic.map(l => `https://spdx.org/licenses/${l}.html`) : undefined,
        isBasedOn: srcs.map(s => s.url),
        variableMeasured: (d.columns || []).map(c => c.name),
        distribution: [["parquet", "application/vnd.apache.parquet"], ["csv", "text/csv"]].map(([ext, mime]) => (
          { "@type": "DataDownload", encodingFormat: mime, contentUrl: `${api}${d.dataset}.${ext}` }
        )),
      };
    }),
  });
}

// Chargement du catalogue réel et chiffres clés
async function refreshFromApi() {
  const { list, live } = await loadCatalog();
  state.datasets = list;
  const rows = list.reduce((acc, d) => acc + (d.row_count || 0), 0);
  const srcs = new Set(list.flatMap(d => (d.sources || []).map(s => s.source_id)));
  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setText("statTables", list.length || "–");
  setText("statRows", list.length ? t("{n} lignes en Parquet ZSTD", { n: rows.toLocaleString(LOCALE) }) : t("Catalogue indisponible"));
  setText("statSources", srcs.size || "–");
  const badge = document.getElementById("headerStatusBadge");
  if (badge) {
    const color = live ? "var(--gov-green)" : "var(--text-muted)";
    const label = t(live ? "API CONNECTÉE" : (list.length ? "INSTANTANÉ HORS LIGNE" : "AUCUNE DONNÉE"));
    badge.innerHTML = `<span style="width:8px;height:8px;border-radius:50%;background:${color};display:inline-block;"></span><span style="color:${color};font-weight:700;">${label}</span>`;
  }
}

function renderDomainFilters() {
  const box = document.getElementById("domainFilters");
  if (!box) return;
  const domains = [...new Set(state.datasets.map(d => d.domain))];
  box.innerHTML = `<button class="filter-btn-pill active" aria-pressed="true" onclick="setDomainFilter('all', this)">Tous les domaines</button>` +
    domains.map(dm => `<button class="filter-btn-pill" aria-pressed="false" onclick="setDomainFilter('${escapeHtml(dm)}', this)">${escapeHtml(dm)}</button>`).join("");
}

// Formatage du temps relatif
function formatRelativeTime(iso) {
  if (!iso) return "-";
  try {
    const diffSec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (diffSec < 60) return t("À l'instant");
    if (diffSec < 3600) return t("Il y a {n} min", { n: Math.floor(diffSec / 60) });
    if (diffSec < 86400) return t("Il y a {n} h", { n: Math.floor(diffSec / 3600) });
    return t("Il y a {n} j", { n: Math.floor(diffSec / 86400) });
  } catch {
    return iso;
  }
}

// Appel direct FastAPI pour la Supervision des Flux
async function refreshMonitoring() {
  const btn = document.getElementById("btnRefreshMonitoring");
  if (btn) btn.classList.add("loading");
  try {
    const res = await fetch("/v1/status", { signal: AbortSignal.timeout(2500) });
    if (res.ok) {
      const data = await res.json();
      state.monitoring.sources = data.sources || [];
      state.monitoring.kpis = data.kpis || {};
      renderMonitoringKPIs(data);
      renderMonitoring();
      showToast(t("Supervision des flux actualisée en direct"));
    }
  } catch (e) {
    console.warn("Mode monitoring hors-ligne ou API indisponible", e);
  } finally {
    if (btn) btn.classList.remove("loading");
  }
}

function renderMonitoringKPIs(data) {
  const kpis = data.kpis || {};
  const globalEl = document.getElementById("monKpiGlobalStatus");
  const detailEl = document.getElementById("monKpiGlobalDetail");
  const rowsEl = document.getElementById("monKpiTotalRows");
  const scoreEl = document.getElementById("monKpiAvgScore");
  const activeEl = document.getElementById("monKpiActiveFlows");
  const errEl = document.getElementById("monKpiAttentionErrors");

  if (globalEl) {
    const st = data.status || "HEALTHY";
    globalEl.textContent = t(st === "HEALTHY" ? "100% NOMINAL" : (st === "ATTENTION" ? "ATTENTION" : "DÉGRADÉ"));
    globalEl.style.color = st === "HEALTHY" ? "var(--gov-green)" : (st === "ATTENTION" ? "var(--gov-warning)" : "var(--gov-danger)");
  }
  if (detailEl && kpis.total_sources) {
    detailEl.textContent = t("{n} flux sous contrôle SLA", { n: kpis.total_sources });
  }
  if (rowsEl && kpis.total_rows_collected !== undefined) {
    rowsEl.textContent = kpis.total_rows_collected.toLocaleString();
  }
  if (scoreEl && kpis.average_trust_score !== undefined) {
    scoreEl.textContent = `${kpis.average_trust_score.toFixed(1)}%`;
  }
  if (activeEl && kpis.total_sources) {
    activeEl.textContent = `${kpis.healthy_count || 0} / ${kpis.total_sources}`;
  }
  if (errEl) {
    errEl.textContent = t("{a} en dégradation • {b} en erreur", { a: kpis.attention_count || 0, b: kpis.error_count || 0 });
  }
}

function handleMonitoringSearch(q) {
  state.monitoring.searchQuery = q.trim().toLowerCase();
  renderMonitoring();
}

function handleMonitoringStatusFilter(st) {
  state.monitoring.statusFilter = st;
  document.querySelectorAll("#monStatusFilters .filter-btn-pill").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.status === st);
  });
  renderMonitoring();
}

function renderMonitoring() {
  const tbody = document.getElementById("monitoringTableBody");
  const countEl = document.getElementById("monFilterCount");
  if (!tbody) return;

  const q = state.monitoring.searchQuery;
  const fSt = state.monitoring.statusFilter;

  const filtered = state.monitoring.sources.filter(s => {
    const matchQ = !q ||
      s.source_id.toLowerCase().includes(q) ||
      (s.domain && s.domain.toLowerCase().includes(q)) ||
      (s.description && s.description.toLowerCase().includes(q)) ||
      (s.adapter && s.adapter.toLowerCase().includes(q)) ||
      (s.endpoint_url && s.endpoint_url.toLowerCase().includes(q));

    let matchSt = true;
    if (fSt === "GOOD") matchSt = s.status === "GOOD" || s.status === "UNCHANGED";
    else if (fSt === "ATTENTION") matchSt = s.status === "ATTENTION";
    else if (fSt === "ERROR") matchSt = s.status === "ERROR";
    else if (fSt === "DUE") matchSt = s.is_due === true;

    return matchQ && matchSt;
  });

  if (countEl) countEl.textContent = t(filtered.length > 1 ? "{n} flux affichés" : "{n} flux affiché", { n: filtered.length });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align:center;padding:2.5rem;color:var(--text-muted);">
          Aucun flux ne correspond aux filtres sélectionnés.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(s => {
    const pillClass = s.status.toLowerCase();
    const scoreColor = s.trust_score >= 85 ? "var(--gov-green)" : (s.trust_score >= 60 ? "var(--gov-warning)" : "var(--gov-danger)");
    const rowsStatus = s.min_rows_passed
      ? `<span style="color:var(--gov-green);font-size:0.75rem;">${t("✓ Seuil lignes atteint (min {n})", { n: s.min_rows })}</span>`
      : `<span style="color:var(--gov-danger);font-size:0.75rem;">${t("✗ Lignes insuffisantes ({r} / min {n})", { r: s.row_count, n: s.min_rows })}</span>`;

    const mutBadge = (s.last_changed_utc && s.last_changed_utc === s.last_checked_utc)
      ? `<span style="color:var(--gov-green);font-size:0.75rem;font-weight:600;">${t("⚡ Nouvelle mutation")}</span>`
      : `<span style="color:var(--text-muted);font-size:0.75rem;">${t("Empreinte stable (SHA-256)")}</span>`;

    const dueBadge = s.is_due
      ? `<span class="mon-due-badge due">${t("⏳ Échu (Exécution due)")}</span>`
      : `<span class="mon-due-badge waiting">${t("Dans ~{n} min", { n: Math.max(1, Math.ceil(s.seconds_until_due / 60)) })}</span>`;

    const historyDots = (s.history || []).slice(-7).map(h => {
      const col = h.status === "GOOD" || h.status === "UNCHANGED" ? "var(--gov-green)" : (h.status === "ATTENTION" ? "var(--gov-warning)" : "var(--gov-danger)");
      return `<span class="mon-history-dot" style="background:${col};" title="${h.status} (${h.checked_at})"></span>`;
    }).join("");

    return `
      <tr class="mon-row">
        <td>
          <div style="font-weight:700;color:var(--text-primary);font-size:0.95rem;">${s.source_id}</div>
          <div style="margin-top:0.25rem;">
            <span class="dm-domain-tag">${s.domain}</span>
            <span class="mono" style="font-size:0.7rem;color:var(--text-muted);">${s.license_spdx || 'Open'}</span>
          </div>
          <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:0.35rem;line-height:1.4;">${s.description || ''}</div>
          ${s.error_message ? `<div class="mon-err-box">⚠️ <strong>${t("Anomalie :")}</strong> ${s.error_message}</div>` : ''}
        </td>
        <td>
          <span class="mon-status-pill ${pillClass}">
            <span style="width:6px;height:6px;border-radius:50%;background:currentColor;display:inline-block;"></span>
            ${s.status}
          </span>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:0.35rem;">
            Contrôle : <strong>${formatRelativeTime(s.last_checked_utc)}</strong>
          </div>
          ${historyDots ? `<div class="mon-mini-history" title="Historique récent des runs">${historyDots}</div>` : ''}
        </td>
        <td>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:0.75rem;color:var(--text-muted);text-transform:uppercase;font-weight:600;">Trust Score</span>
            <span class="mono" style="font-weight:800;color:${scoreColor};font-size:0.95rem;">${s.trust_score.toFixed(1)}%</span>
          </div>
          <div class="mon-quality-bar">
            <div class="mon-quality-bar-fill" style="width:${Math.min(100, Math.max(5, s.trust_score))}%;background:${scoreColor};"></div>
          </div>
          <div style="margin-top:0.4rem;">
            ${rowsStatus}
          </div>
          <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.15rem;">
            ${(s.error_message || "").includes("Champs requis vides") ? t("✗ champs requis vides") : t("✓ {n} champs requis remplis", { n: (s.required_fields || []).length })}
          </div>
        </td>
        <td>
          <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
            <span class="mon-source-badge ${s.source_used}">${s.source_used}</span>
            <code class="mono" style="font-size:0.72rem;padding:0.15rem 0.35rem;background:var(--bg-code);border-radius:3px;">${s.adapter}</code>
          </div>
          <a href="${s.endpoint_url}" target="_blank" rel="noopener" class="mono" style="font-size:0.72rem;color:var(--text-muted);margin-top:0.4rem;display:inline-block;word-break:break-all;max-width:240px;text-decoration:none;" title="${s.endpoint_url}">
            🔗 ${s.endpoint_url}
          </a>
        </td>
        <td>
          <div class="mono" style="font-size:1.05rem;font-weight:800;color:var(--text-primary);">${s.row_count.toLocaleString()} <span style="font-size:0.75rem;font-weight:500;color:var(--text-muted);">lignes</span></div>
          <div style="margin-top:0.25rem;">
            ${mutBadge}
          </div>
          <div class="mono" style="font-size:0.68rem;color:var(--text-muted);margin-top:0.25rem;" title="${s.sha256}">
            SHA: ${s.sha256 ? s.sha256.substring(0, 10) + '...' : '-'}
          </div>
        </td>
        <td>
          <div style="font-size:0.8rem;color:var(--text-secondary);">
            Cadence : <strong>${s.cadence_minutes} min</strong> (SLA ${s.sla_minutes}m)
          </div>
          <div style="margin-top:0.25rem;">
            ${dueBadge}
          </div>
          <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.35rem;">
            ${t("Mutation :")} ${formatRelativeTime(s.last_changed_utc)}
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

// Rendu du Catalogue
function healthOf(d) {
  const ids = (d.sources || []).map(s => s.source_id);
  const st = state.monitoring.sources.filter(s => ids.includes(s.source_id)).map(s => s.status);
  if (!st.length) return null;
  if (st.includes("ERROR")) return ["ERROR", "var(--gov-danger)"];
  if (st.includes("ATTENTION")) return ["ATTENTION", "var(--gov-warning)"];
  return ["GOOD", "var(--gov-green)"];
}

// Fraîcheur de la DONNÉE (max de la colonne temporelle), distincte de la date de collecte
function freshness(d) {
  const to = d.coverage && d.coverage.to ? String(d.coverage.to) : "";
  const ts = Date.parse(to.length > 10 ? to.replace(" ", "T").slice(0, 19) + "Z" : to);
  if (isNaN(ts)) return d.time_column ? t("colonne {c}", { c: d.time_column }) : "";
  const h = (Date.now() - ts) / 36e5;
  const age = h < 0 ? t("dans le futur") : h < 48 ? t("il y a {n} h", { n: Math.round(h) }) : t("il y a {n} j", { n: Math.round(h / 24) });
  return t("Donnée la plus récente : {to} UTC ({age}) — colonne {c}", { to: to.slice(0, 16), age, c: d.time_column });
}

function coverage(d) {
  return d.coverage ? `${String(d.coverage.from).slice(0, 10)} → ${String(d.coverage.to).slice(0, 10)}` : "—";
}

function renderCatalog() {
  const container = document.getElementById("datamartsGrid");
  const countEl = document.getElementById("catalogCount");
  if (!container) return;
  const q = state.searchQuery.toLowerCase();
  const filtered = state.datasets.filter(d => {
    const matchDomain = state.selectedDomain === "all" || d.domain === state.selectedDomain;
    const hay = `${d.dataset} ${d.title} ${sourceLabel(d)}`.toLowerCase();
    return matchDomain && (!q || hay.includes(q));
  });
  if (countEl) countEl.textContent = t(filtered.length > 1 ? "{n} tables Gold" : "{n} table Gold", { n: filtered.length });
  if (!filtered.length) {
    container.innerHTML = `<p style="color:var(--text-muted);">${t("Aucune table disponible : lancez")} <code>uv run openlux run</code>.</p>`;
    return;
  }
  container.innerHTML = filtered.map(d => {
    const h = healthOf(d);
    const origins = [...new Set((d.sources || []).map(s => s.data_origin))].join(" / ");
    const lic = [...new Set((d.sources || []).map(s => s.license_spdx))].join(", ");
    return `
    <a class="datamart-card" href="#dataset/${encodeURIComponent(d.dataset)}">
      <div>
        <div class="dm-card-top">
          <span class="dm-domain-tag">${escapeHtml(d.domain)}</span>
          ${h ? `<span class="mono" style="font-size:0.7rem;font-weight:700;color:${h[1]};">${h[0]}</span>` : ""}
        </div>
        <h3 class="dm-title">${escapeHtml(d.title)}</h3>
        <div class="dm-source-origin"><span class="mono">${escapeHtml(d.dataset)}</span></div>
        <p class="dm-desc">${t("Sources :")} ${escapeHtml(sourceLabel(d))}<br>${t("Nature :")} ${escapeHtml(origins || "—")}<br>${t("Couverture :")} ${escapeHtml(coverage(d))}</p>
      </div>
      <div class="dm-bottom-meta">
        <span class="mono" style="color:var(--text-primary);font-weight:600;">${(d.row_count || 0).toLocaleString(LOCALE)} ${t("lignes")}</span>
        <span class="mono" style="color:var(--lux-blue);font-weight:600;">${escapeHtml(lic)}</span>
      </div>
    </a>`;
  }).join("");
}

// Filtres du Catalogue
function setDomainFilter(dom, btn) {
  state.selectedDomain = dom;
  document.querySelectorAll("#domainFilters .filter-btn-pill").forEach(p => {
    p.classList.toggle("active", p === btn);
    p.setAttribute("aria-pressed", p === btn);
  });
  renderCatalog();
}

function handleSearch(val) {
  state.searchQuery = val;
  renderCatalog();
}

// Tiroir d'Inspection (Drawer) : boîte de dialogue modale, focus piégé puis restauré
let drawerOpener = null;

function isDrawerOpen() {
  return document.getElementById("drawerPanel")?.classList.contains("open");
}

function openDrawer(datasetName) {
  const d = state.datasets.find(item => item.dataset === datasetName);
  if (!d) return;
  if (location.hash !== `#dataset/${encodeURIComponent(d.dataset)}`) location.hash = `dataset/${encodeURIComponent(d.dataset)}`;
  document.title = `${d.title} · ${BASE_TITLE}`;
  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const first = (d.sources || [])[0] || {};
  setText("drawerTitle", d.title);
  setText("drawerDomain", d.domain);
  setText("drawerDesc", d.description || (d.sources || []).map(s => s.description).join(" • "));
  setText("drawerSourceOrg", sourceLabel(d));
  const linkEl = document.getElementById("drawerSourceUrl");
  linkEl.href = first.url || "#";
  linkEl.textContent = first.url || "—";
  setText("drawerCadence", coverage(d));
  setText("drawerSla", freshness(d));
  setText("drawerLastRefresh", d.last_collected_utc || "—");
  const h = healthOf(d);
  setText("drawerStatus", h ? t("Statut des sources : {s}", { s: h[0] }) : t("Statut : API de supervision non joignable"));
  const ids = (d.sources || []).map(s => s.source_id);
  const scores = state.monitoring.sources.filter(s => ids.includes(s.source_id)).map(s => s.trust_score);
  setText("drawerTrust", scores.length ? t("{n} (min)", { n: Math.min(...scores).toFixed(1) }) : "–");
  setText("drawerRows", (d.row_count || 0).toLocaleString(LOCALE));
  setText("drawerLicense", `${(d.licenses || (d.sources || []).map(s => s.license_spdx)).map(l => l === "unspecified" ? t("licence non précisée") : l).join(", ")}${t(d.commercial_use_safe ? " · usage commercial permis" : " · usage commercial à vérifier")}`);
  const srcBox = document.getElementById("drawerSources");
  if (srcBox) {
    srcBox.innerHTML = (d.sources || []).map(s => `
      <div style="margin-bottom:0.5rem;">
        <strong class="mono">${escapeHtml(s.source_id)}</strong> — ${escapeHtml(s.license_spdx)} — ${escapeHtml(s.data_origin)}${s.commercial_use_safe ? "" : t(" — usage commercial non garanti")}<br>
        <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener" class="mono" style="word-break:break-all;">${escapeHtml(s.url)}</a><br>
        <span style="color:var(--text-muted);">${t("Limites :")} ${escapeHtml(s.known_limitations)}</span>
      </div>`).join("");
  }
  const tbody = document.getElementById("drawerSchemaBody");
  tbody.innerHTML = (d.columns || []).map(c => `
    <tr>
      <td class="mono font-heading" style="color:var(--text-primary)">${escapeHtml(c.name)}</td>
      <td class="mono" style="color:var(--lux-blue)">${escapeHtml(c.type)}</td>
      <td>${escapeHtml(c.description || "")}${c.unit ? ` <span class="mono" style="color:var(--text-muted)">[${escapeHtml(c.unit)}]</span>` : ""}${c.name === d.time_column ? t(" · colonne temporelle") : ""}</td>
    </tr>`).join("");
  setText("drawerSqlCode", `SELECT * FROM read_parquet('data/gold/${d.dataset}.parquet') LIMIT 50;`);
  setText("drawerMcpCode", `call_mcp_tool(server='openlux', tool='query_dataset', arguments={'dataset': '${d.dataset}', 'limit': 20})`);
  document.getElementById("btnDlParquet").href = `/v1/exports/${d.dataset}.parquet`;
  document.getElementById("btnDlCsv").href = `/v1/exports/${d.dataset}.csv`;
  document.getElementById("btnDlExcel").href = `/v1/exports/${d.dataset}.csv?excel=true`;
  renderCommunity(d);
  if (isDrawerOpen()) return;
  drawerOpener = document.activeElement;
  for (const id of ["drawerBackdrop", "drawerPanel"]) {
    const el = document.getElementById(id);
    el.classList.add("open");
    el.inert = false;
  }
  // POURQUOI : le reste de la page devient inerte (ni focus ni lecteur d'écran) tant que la fiche est ouverte
  for (const el of document.querySelectorAll("body > header, body > main, .skip-link")) el.inert = true;
  document.getElementById("drawerCloseBtn")?.focus();
}

// Partager, citer, signaler : liens GitHub pré-remplis, aucun backend.
const REPO = "https://github.com/quen9669/OpenLux";
const issueUrl = (title, body) => `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;

function renderCommunity(d) {
  const url = datasetPermalink(d);
  const lic = [...new Set((d.sources || []).map(s => s.license_spdx))].join(", ") || "—";
  const srcs = t("{s} ; licences : {l}", { s: sourceLabel(d), l: lic });
  const year = (d.last_collected_utc || "").slice(0, 4) || "s. d.";
  const today = new Date().toISOString().slice(0, 10);
  document.getElementById("drawerCiteApa").textContent =
    t("OpenLux Hub. ({y}). {title} [Jeu de données, table {d}]. {url}. Sources : {s}. Consulté le {today}.", { y: year, title: d.title, d: d.dataset, url, s: srcs, today });
  document.getElementById("drawerCiteBib").textContent =
    `@misc{openlux_${d.dataset},\n  author = {{OpenLux Hub}},\n  title = {${d.title}},\n  year = {${year}},\n` +
    `  howpublished = {\\url{${url}}},\n  note = {${t("Table {d}. Sources : {s}. Consulté le {today}", { d: d.dataset, s: srcs, today })}}\n}`;
  document.getElementById("btnReportIssue").href = issueUrl(`${t("[Erreur]")} ${d.dataset}`,
    t("Jeu : {title} ({d})\nLien : {url}\nDernière collecte : {last}\nSources : {s}\n\nErreur constatée (ligne, colonne, valeur attendue) :\n", { title: d.title, d: d.dataset, url, last: d.last_collected_utc || "—", s: srcs }));
  document.getElementById("btnCopyLink").onclick = () =>
    navigator.clipboard.writeText(url).then(() => showToast(t("Lien du jeu copié !")));
}

function closeDrawer() {
  if (!isDrawerOpen()) return;
  for (const id of ["drawerBackdrop", "drawerPanel"]) {
    const el = document.getElementById(id);
    el.classList.remove("open");
    el.inert = true;
  }
  for (const el of document.querySelectorAll("body > header, body > main, .skip-link")) el.inert = false;
  document.title = BASE_TITLE;
  if (location.hash.startsWith("#dataset/")) history.replaceState(null, "", location.pathname + location.search + "#donnees");
  // Retour au déclencheur ; s'il a été re-rendu entre-temps, à la carte du même jeu
  const back = drawerOpener?.isConnected ? drawerOpener : document.querySelector(`.datamart-card[href="${drawerOpener?.getAttribute?.("href")}"]`);
  back?.focus();
  drawerOpener = null;
}

function setupDrawer() {
  const req = document.getElementById("btnRequestDataset");
  if (req) req.href = issueUrl(t("[Demande]") + " ", t("Données souhaitées :\nProducteur ou URL de la source :\nLicence connue :\nUsage prévu :\n"));
  document.getElementById("drawerBackdrop")?.addEventListener("click", closeDrawer);
  document.getElementById("drawerCloseBtn")?.addEventListener("click", closeDrawer);
  window.addEventListener("keydown", e => {
    if (e.key === "Escape") closeDrawer();
  });
  // Piège à focus : Tab et Maj+Tab bouclent à l'intérieur de la fiche
  document.getElementById("drawerPanel")?.addEventListener("keydown", e => {
    if (e.key !== "Tab") return;
    const f = [...e.currentTarget.querySelectorAll("a[href], button, pre[tabindex], [tabindex='0']")].filter(el => el.offsetParent !== null);
    if (!f.length) return;
    const [first, last] = [f[0], f[f.length - 1]];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
}

// Onglets Code Snippet
function setupDevSnippets() {
  const tabs = [...document.querySelectorAll(".dev-tab")];
  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      selectTab(tabs, tab);
      renderSnippet(tab.dataset.lang);
    });
  });
  arrowKeys(tabs);
}

const SNIPPETS = {
  python: `# Lecture in-memory DuckDB sans lock ni copie
import duckdb

con = duckdb.connect()
df = con.execute("""
    SELECT date, temp_mean_c, active_traffic_events
    FROM read_parquet('data/gold/gold_luxembourg_daily_context.parquet')
    ORDER BY date DESC
    LIMIT 10;
""").df()
print(df)`,
  curl: `# Téléchargement direct Parquet ZSTD officiel
curl -O http://127.0.0.1:8000/v1/exports/gold_weather_observations.parquet

# Requête REST avec filtrage WGS84
curl "http://127.0.0.1:8000/v1/data/gold_weather_observations?lat=49.61&lon=6.13&radius_km=10"`,
  js: `// Requête sécurisée API REST OpenLux
const res = await fetch("http://127.0.0.1:8000/v1/data/gold_luxembourg_daily_context?limit=5");
const { _meta, data } = await res.json();
console.log("Trust Score:", _meta.trust_score);
console.table(data);`,
  mcp: `// Configuration client Claude Desktop / Antigravity / Cursor
{
  "mcpServers": {
    "openlux": {
      "command": "uv",
      "args": ["run", "openlux", "mcp"]
    }
  }
}`
};

function renderSnippet(lang) {
  const pre = document.getElementById("devSnippetCode");
  if (pre && SNIPPETS[lang]) pre.textContent = SNIPPETS[lang];
}

function copyText(id, label) {
  const el = document.getElementById(id);
  if (!el) return;
  navigator.clipboard.writeText(el.textContent).then(() => {
    showToast(t("{label} copié dans le presse-papier !", { label: t(label) }));
  });
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  toast.querySelector(".toast-msg").textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2400);
}
