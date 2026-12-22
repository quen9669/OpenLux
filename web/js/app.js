/**
 * OPENLUX HUB — V2 Spatial 3D Enterprise & EU Open Data Portal Controller
 * Zero-dependency frontend controller:
 * - Routing, Permalinks & WAI-ARIA Tabs + WCAG Modal Focus Trap
 * - EU Open Data Dictionaries (DCAT-AP Themes, HVD 2023/138, NAL Frequencies)
 * - Strict Measured KPIs, Schema.org JSON-LD & Commercial Readiness Audit
 * - Spatial 3D Engines (Antigravity Particle Field & Luxembourg 3D Digital Twin)
 * - Canton Live Inspector, Enterprise Persona Flows, Zero-PII Sandbox & ⌘K Palette
 */

"use strict";

/* ============================================================================
   1. CONFIGURATION, DICTIONARIES & PURE HELPERS
   ============================================================================ */

const VIEWS = ["accueil", "donnees", "confiance", "monitoring", "api", "decisions"];
const BASE_TITLE = document.title;
const REPO = "https://github.com/quen9669/OpenLux";

const EU_THEMES = {
  ENVI: "Environnement",
  TRAN: "Transports",
  ECON: "Économie & Finances",
  HEAL: "Santé",
  REGI: "Régions & Villes",
  ENER: "Énergie",
  SOCI: "Population & Société",
  EDUC: "Éducation, Culture & Sport",
  GOVE: "Gouvernement & Secteur public",
  JUST: "Justice, Droit & Sécurité",
};

const HVD_LABELS = {
  meteorological: "Météorologie (HVD)",
  environment: "Environnement (HVD)",
  mobility: "Mobilité (HVD)",
  statistics: "Statistiques (HVD)",
  geospatial: "Géospatial (HVD)",
};

const FREQ_LABELS = {
  UPDATE_CONT: "Temps réel / ≤ 15 min",
  HOURLY: "Horaire",
  DAILY: "Quotidienne",
  WEEKLY: "Hebdomadaire",
  MONTHLY: "Mensuelle",
};

const FREQ_ORDER = ["UPDATE_CONT", "HOURLY", "DAILY", "WEEKLY", "MONTHLY"];

const TWIN_CAPTIONS = {
  territory: "Maillage géodésique WGS84 (EPSG:4326) · 100 communes LAU & 12 chefs-lieux de canton. Glissez pour orbiter, cliquez un canton pour l'inspecter.",
  streams: "Flux télémétriques temps réel : CITA, Autobahn DE, SNCB/iRail BE, MeteoLux Findel, CAMS Air, AGE & SMARD.",
  medallion: "Architecture Médaillon éclatée : Bronze (.json.gz) → Silver (dbt SQL + Zero-PII) → Gold (Parquet ZSTD).",
  hvd: "Couverture des ensembles de données de forte valeur (Règlement d'exécution UE 2023/138) sur les 12 cantons.",
};

const PIPELINE_STEPS = [
  {
    step: 0,
    layer: "bronze",
    plate: 1,
    layerLabel: "Couche Ingestion",
    title: "Ingestion atomique par flux HTTP",
    desc: "Chaque entrée [[sources]] de config/sources.toml déclenche un flux HTTP atomique (JSON, XML DATEX II, CAP 1.2, GTFS, SDMX, XLSX, GML ou RSS), sans clé obligatoire : si un secret manque, la source bascule sur le backup ou passe en NOT_TESTED.",
  },
  {
    step: 1,
    layer: "bronze",
    plate: 1,
    layerLabel: "Couche Bronze · RGPD",
    title: "Sanitizer récursif amont Zero-PII & Factual-Only",
    desc: "Suppression récursive des adresses e-mail et numéros de téléphone avant toute écriture disque. Pour factual_only = true, blocage des champs éditoriaux (body, description, summary, content) et troncature des titres à ≤ 140 caractères.",
  },
  {
    step: 2,
    layer: "bronze",
    plate: 3,
    layerLabel: "Couche Bronze Immuable",
    title: "Archives brutes compressées (.json.gz)",
    desc: "Conservation horodatée dans data/bronze/{source}/YYYY/MM/DD/*.gz permettant un rejeu déterministe 100 % hors-ligne via uv run openlux rebuild sans solliciter le réseau.",
  },
  {
    step: 3,
    layer: "bronze",
    plate: 3,
    layerLabel: "Couche Bronze · Empreinte",
    title: "Validation cryptographique SHA-256",
    desc: "Séparation stricte de la fraîcheur de collecte (last_checked_utc) et de la mutation réelle de contenu (last_changed_utc), éliminant les fausses alertes sur les sources stables (UNCHANGED).",
  },
  {
    step: 4,
    layer: "silver",
    plate: 5,
    layerLabel: "Couche Silver · dbt SQL",
    title: "Modélisation SQL déclarative & géocodage LAU",
    desc: "Transformations dbt-duckdb : normalisation des types, projection spatiale WGS84 (EPSG:4326) et rattachement géographique aux 100 communes LAU et 12 cantons officiels.",
  },
  {
    step: 5,
    layer: "silver",
    plate: 5,
    layerLabel: "Couche Silver · Qualité",
    title: "Tests d'intégrité dbt & contrôle anti-PII bloquant",
    desc: "Assertions automatiques sur la non-nullité, l'unicité des clés métier GOLD_KEYS, les bornes géographiques du Luxembourg et le test SQL bloquant toute PII sur la couche Gold.",
  },
  {
    step: 6,
    layer: "gold",
    plate: 7,
    layerLabel: "Couche Gold · Parquet ZSTD",
    title: "Fusion incrémentale & bascule atomique os.replace()",
    desc: "Écriture en Parquet ZSTD dans data/gold/.tmp/{table}.parquet suivie d'un basculement POSIX atomique os.replace(), garantissant zéro lecture partielle ni verrou concurrent.",
  },
  {
    step: 7,
    layer: "gold",
    plate: 7,
    layerLabel: "Couche Distribution",
    title: "API REST, Streaming CSV/GeoJSON, FastMCP & DCAT-AP",
    desc: "Connexions DuckDB :memory: en lecture seule (GET/HEAD/OPTIONS), en-têtes ETag/304, moissonnage DCAT-AP 3.0 + HVD (/catalog.jsonld), Frictionless (/datapackage.json) et outils IA FastMCP.",
  },
];

const DOMAIN_ICONS = {
  Environnement: "🌿",
  Mobilité: "🚆",
  Économie: "📊",
  Logement: "🏘️",
  Territoire: "🗺️",
  "Vie civique": "🏛️",
  Culture: "🎭",
  Calendrier: "📅",
  Catalogue: "📚",
  Actualité: "📰",
  Synthèse: "⚡",
};

const LICENSE_META = {
  "CC0-1.0": { color: "#10B981", label: "Domaine public (CC0-1.0)", commercial: "Oui, sans restriction" },
  "CC-BY-4.0": { color: "#00A1DE", label: "Attribution requise (CC-BY-4.0)", commercial: "Oui, avec citation" },
  "etalab-2.0": { color: "#3B82F6", label: "Licence Ouverte Etalab 2.0", commercial: "Oui, avec mention d'origine" },
  "ODbL-1.0": { color: "#F59E0B", label: "Open Database License (ODbL)", commercial: "Oui, clause Share-Alike" },
  unspecified: { color: "#EA141D", label: "Licence non spécifiée", commercial: "À vérifier auprès du producteur" },
};

const SNIPPETS = {
  python: {
    title: "Python · DuckDB in-memory",
    code: `# Lecture in-memory DuckDB sans lock ni copie
import duckdb

con = duckdb.connect()
df = con.execute("""
    SELECT context_date, canton, avg_temperature_c, new_traffic_events
    FROM read_parquet('data/gold/gold_luxembourg_daily_context.parquet')
    ORDER BY context_date DESC
    LIMIT 10;
""").df()
print(df)`,
  },
  polars: {
    title: "Python · Polars (Arrow zero-copy)",
    code: `# Lecture ultra-rapide Polars sur Parquet ZSTD
import polars as pl

df = (
    pl.scan_parquet("data/gold/gold_weather_observations.parquet")
    .filter(pl.col("canton") == "Luxembourg")
    .sort("observed_at_utc", descending=True)
    .limit(20)
    .collect()
)
print(df)`,
  },
  curl: {
    title: "cURL · REST & Parquet ZSTD",
    code: `# Téléchargement direct Parquet ZSTD officiel
curl -O http://127.0.0.1:8000/v1/exports/gold_weather_observations.parquet

# Requête REST avec filtrage spatial WGS84 + en-têtes ETag
curl -i "http://127.0.0.1:8000/v1/data/gold_weather_observations?lat=49.61&lon=6.13&radius_km=10"`,
  },
  js: {
    title: "JavaScript · Fetch API",
    code: `// Requête sécurisée API REST OpenLux
const res = await fetch("http://127.0.0.1:8000/v1/data/gold_luxembourg_daily_context?limit=5");
const { _meta, data } = await res.json();
console.log("Trust Score:", _meta.trust_score, "| ETag:", res.headers.get("ETag"));
console.table(data);`,
  },
  mcp: {
    title: "FastMCP · Agent IA (Claude / Cursor)",
    code: `// Configuration client Claude Desktop / Antigravity / Cursor
{
  "mcpServers": {
    "openlux": {
      "command": "uv",
      "args": ["run", "openlux", "mcp"]
    }
  }
}`,
  },
};

function escapeHtml(v) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(v ?? "").replace(/[&<>"']/g, c => map[c]);
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function sourceLabel(d) {
  return (d?.sources || []).map(s => s.source_id).join(", ") || "—";
}

function isCommercialReady(d) {
  const srcs = d?.sources || [];
  return srcs.length > 0 && srcs.every(s => s.commercial_use_safe === true && s.license_spdx && s.license_spdx !== "unspecified");
}

function pluralRows(n) {
  const num = Number(n) || 0;
  return t(num > 1 ? "{n} lignes" : "{n} ligne", { n: num.toLocaleString(LOCALE) });
}

function formatCompact(n) {
  const num = Number(n) || 0;
  if (num >= 1e6) {
    return `${(num / 1e6).toLocaleString(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: 2 })} M`;
  }
  if (num >= 1e3) {
    return `${(num / 1e3).toLocaleString(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: 1 })} k`;
  }
  return num.toLocaleString(LOCALE);
}

function issueUrl(title, body) {
  return `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`;
}

function datasetPermalink(d) {
  return `${location.origin}${location.pathname}#dataset/${d.dataset}`;
}

function coverage(d) {
  if (!d?.coverage?.from || !d?.coverage?.to) return "—";
  return `${String(d.coverage.from).slice(0, 10)} → ${String(d.coverage.to).slice(0, 10)}`;
}

function freshness(d) {
  const to = d?.coverage?.to ? String(d.coverage.to) : "";
  const ts = Date.parse(to.length > 10 ? `${to.replace(" ", "T").slice(0, 19)}Z` : to);
  if (Number.isNaN(ts)) return d?.time_column ? t("colonne {c}", { c: d.time_column }) : "";
  const h = (Date.now() - ts) / 36e5;
  const age = h < 0 ? t("dans le futur") : h < 48 ? t("il y a {n} h", { n: Math.round(h) }) : t("il y a {n} j", { n: Math.round(h / 24) });
  return t("Donnée la plus récente : {to} UTC ({age}) — colonne {c}", { to: to.slice(0, 16), age, c: d.time_column });
}

function formatRelativeTime(iso) {
  if (!iso) return "–";
  try {
    const ts = new Date(iso).getTime();
    if (Number.isNaN(ts)) return iso;
    const diffSec = Math.round((Date.now() - ts) / 1000);
    if (diffSec < 60) return t("À l'instant");
    if (diffSec < 3600) return t("Il y a {n} min", { n: Math.floor(diffSec / 60) });
    if (diffSec < 86400) return t("Il y a {n} h", { n: Math.floor(diffSec / 3600) });
    return t("Il y a {n} j", { n: Math.floor(diffSec / 86400) });
  } catch {
    return iso;
  }
}

/* ============================================================================
   2. GLOBAL STATE
   ============================================================================ */

const state = {
  datasets: [],
  apiLive: false,
  selectedDomain: "all",
  searchQuery: "",
  hvdOnly: false,
  commercialOnly: false,
  themeFilter: "all",
  freqFilter: "all",
  originFilter: "all",
  sortBy: "rows_desc",
  selectedCanton: "Luxembourg",
  cantonCache: new Map(),
  activeTwinMode: "territory",
  activePipelineStep: 0,
  currentDrawerDataset: null,
  drawerPreviewMode: "table",
  drawerColQuery: "",
  motionPaused: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  monitoring: {
    sources: [],
    kpis: {},
    measuredCount: 0,
    apiAvailable: false,
    searchQuery: "",
    statusFilter: "all",
  },
  theme: localStorage.getItem("openlux_theme") || document.documentElement.getAttribute("data-theme") || "light",
  antigravity: null,
  twinEngine: null,
  cmdPaletteOpen: false,
  cmdActiveIdx: 0,
  cmdMatches: [],
};

/* ============================================================================
   3. BOOTSTRAP
   ============================================================================ */

document.addEventListener("DOMContentLoaded", async () => {
  initTheme();
  setupTabs();
  setupArchSubtabs();
  setupDrawer();
  setupDevSnippets();
  initThreeEngines();
  initCantonInspector();
  initPipelineExplorer();
  initSanitizerSandbox();
  initCatalogControls();
  initPlayground();
  initCommandPalette();
  initVisualEffects();

  window.addEventListener("hashchange", route);
  route();

  await refreshFromApi();
  await refreshMonitoring();

  populateCatalogFilters();
  populatePlaygroundDatasets();
  renderDomainFilters();
  renderDomainBento();
  renderCatalog();
  renderTrustCenter();
  renderSchemaOrg();

  route(); // re-run after catalog hydration so #dataset/<id> permalinks open immediately
});

/* ============================================================================
   4. THEME, MOTION, ROUTING, PERMALINKS & WAI-ARIA TABS
   ============================================================================ */

function initTheme() {
  document.documentElement.setAttribute("data-theme", state.theme);
  const btn = document.getElementById("themeToggleBtn");
  if (btn) {
    btn.setAttribute("aria-pressed", String(state.theme === "dark"));
    btn.addEventListener("click", toggleTheme);
  }
}

function toggleTheme() {
  state.theme = state.theme === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", state.theme);
  localStorage.setItem("openlux_theme", state.theme);
  const btn = document.getElementById("themeToggleBtn");
  if (btn) btn.setAttribute("aria-pressed", String(state.theme === "dark"));
  state.antigravity?.setTheme?.(state.theme);
  showToast(`Thème ${state.theme === "dark" ? "Sombre Spatial" : "Clair Institutionnel"} activé`);
}

function selectTab(tabs, tab) {
  tabs.forEach(t => {
    const on = t === tab;
    t.classList.toggle("active", on);
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
  });
}

function arrowKeys(tabs) {
  tabs.forEach((t, i) => {
    t.addEventListener("keydown", e => {
      const n = tabs.length;
      if (!n) return;
      const j = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
      if (j === undefined) return;
      e.preventDefault();
      tabs[j].focus();
      tabs[j].click();
    });
  });
}

function getMainNavTabs() {
  return [...document.querySelectorAll(".nav-pill, .nav-tab")];
}

function switchArchSubtab(subId) {
  const tabs = [...document.querySelectorAll("[data-arch-sub]")];
  if (!tabs.length) return;
  const target = tabs.find(t => t.dataset.archSub === subId) || tabs[0];
  selectTab(tabs, target);

  const adrPanel = document.getElementById("archSubAdr");
  const tokensPanel = document.getElementById("archSubTokens");
  const showTokens = (target?.dataset.archSub || subId) === "tokens";
  if (adrPanel) adrPanel.hidden = showTokens;
  if (tokensPanel) tokensPanel.hidden = !showTokens;
}

function setupArchSubtabs() {
  const tabs = [...document.querySelectorAll("[data-arch-sub]")];
  if (!tabs.length) return;
  tabs.forEach(tab => {
    tab.addEventListener("click", () => switchArchSubtab(tab.dataset.archSub));
  });
  arrowKeys(tabs);
}

function navigateTo(view, opts = {}) {
  let targetView = view;
  let subTab = null;
  if (targetView === "charte") {
    targetView = "decisions";
    subTab = "tokens";
  }
  if (!VIEWS.includes(targetView)) return;

  if (!opts.skipHash) {
    const nextHash = view === "charte" ? "#charte" : `#${targetView}`;
    if (location.hash !== nextHash) {
      history.replaceState(null, "", `${location.pathname}${location.search}${nextHash}`);
    }
  }

  const tabs = getMainNavTabs();
  const activeTab = document.getElementById(`tab-${targetView}`) || tabs.find(t => t.dataset.view === targetView);
  if (activeTab) selectTab(tabs, activeTab);

  document.querySelectorAll(".view-panel").forEach(p => {
    p.classList.toggle("active", p.id === `view-${targetView}`);
  });

  if (subTab) switchArchSubtab(subTab);
  window.scrollTo({ top: 0, behavior: "smooth" });

  if (targetView === "accueil") {
    requestAnimationFrame(() => {
      state.twinEngine?.handleResize?.();
      state.antigravity?.handleResize?.();
    });
  }
}

function setupTabs() {
  const tabs = getMainNavTabs();
  tabs.forEach(tab => {
    tab.addEventListener("click", () => {
      const view = tab.dataset.view;
      if (view) navigateTo(view);
    });
  });
  arrowKeys(tabs);
}

function route() {
  const raw = location.hash.slice(1);
  let h = "";
  try {
    h = decodeURIComponent(raw);
  } catch {
    h = raw;
  }

  if (h.startsWith("dataset/")) {
    navigateTo("donnees", { skipHash: true });
    openDrawer(h.slice(8));
    return;
  }

  if (isDrawerOpen()) closeDrawer({ skipHash: true });

  if (h === "charte") {
    navigateTo("charte", { skipHash: true });
    return;
  }
  if (VIEWS.includes(h)) {
    navigateTo(h, { skipHash: true });
  }
}

/* ============================================================================
   5. DATA HYDRATION, KPIs & SCHEMA.ORG JSON-LD
   ============================================================================ */

async function loadCatalog() {
  for (const url of ["/v1/datasets", "data/catalog.json"]) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) continue;
      const json = await res.json();
      const list = Array.isArray(json) ? json : json.datasets;
      if (Array.isArray(list) && list.length) {
        return { list, live: url.startsWith("/v1") };
      }
    } catch {
      // try next source
    }
  }
  return { list: [], live: false };
}

async function refreshFromApi() {
  const { list, live } = await loadCatalog();
  state.datasets = list;
  state.apiLive = live;

  const rows = list.reduce((acc, d) => acc + (Number(d.row_count) || 0), 0);
  const srcs = new Set(list.flatMap(d => (d.sources || []).map(s => s.source_id)));
  const hvdCount = list.filter(d => Boolean(d.hvd)).length;
  const commercialCount = list.filter(isCommercialReady).length;

  setText("statTables", list.length || "–");
  setText("navDatasetCount", list.length || "–");
  setText("statRows", list.length ? `${formatCompact(rows)} · ${t("{n} en Parquet ZSTD", { n: pluralRows(rows) })}` : "Catalogue indisponible");
  setText("statHvd", list.length ? hvdCount : "–");
  setText("statCommercial", list.length ? commercialCount : "–");
  setText("statSources", srcs.size || "–");

  const badge = document.getElementById("headerStatusBadge");
  if (badge) {
    const color = live ? "var(--gov-green)" : "var(--text-muted)";
    const label = live ? "API CONNECTÉE" : list.length ? "INSTANTANÉ HORS LIGNE" : "AUCUNE DONNÉE";
    badge.innerHTML = `<span class="status-dot" style="background:${color};" aria-hidden="true"></span><span style="color:${color};font-weight:700;">${label}</span>`;
  }
}

function renderSchemaOrg() {
  const el = document.getElementById("schemaOrg");
  if (!el || !state.datasets.length) return;
  const api = `${location.origin}/v1/exports/`;
  el.textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "DataCatalog",
    name: "OpenLux Hub",
    description: "Tables Gold issues de sources publiques du Luxembourg, avec provenance, thèmes UE et licence par jeu.",
    url: `${location.origin}${location.pathname}`,
    inLanguage: "fr",
    dataset: state.datasets.map(d => {
      const srcs = d.sources || [];
      const lic = [...new Set(srcs.map(s => s.license_spdx))].filter(l => l && l !== "unspecified");
      const cols = d.columns || [];
      const hasGeo = cols.some(c => c.name === "lat") && cols.some(c => c.name === "lon");
      const formats = [
        ["parquet", "application/vnd.apache.parquet"],
        ["csv", "text/csv"],
        ...(hasGeo ? [["geojson", "application/geo+json"]] : []),
      ];
      const themeNames = (d.themes || []).map(t => EU_THEMES[t] || t);
      return {
        "@type": "Dataset",
        name: d.title,
        identifier: d.dataset,
        url: datasetPermalink(d),
        description: d.description || `${d.title} (${d.domain}). Table ${d.dataset} : ${pluralRows(d.row_count)}, sources ${sourceLabel(d)}.`,
        keywords: [d.domain, "Luxembourg", ...(d.themes || []), ...themeNames, ...(d.standards || []), ...(d.hvd ? [HVD_LABELS[d.hvd] || d.hvd] : [])],
        about: (d.themes || []).map(t => ({ "@type": "DefinedTerm", termCode: t, name: EU_THEMES[t] || t })),
        spatialCoverage: { "@type": "Place", name: "Luxembourg" },
        temporalCoverage: d.coverage?.from && d.coverage?.to ? `${String(d.coverage.from).slice(0, 10)}/${String(d.coverage.to).slice(0, 10)}` : undefined,
        isAccessibleForFree: true,
        license: lic.length ? lic.map(l => `https://spdx.org/licenses/${l}.html`) : undefined,
        isBasedOn: srcs.map(s => s.url).filter(Boolean),
        variableMeasured: cols.map(c => ({
          "@type": "PropertyValue",
          name: c.name,
          description: c.description || undefined,
          unitText: c.unit || undefined,
        })),
        distribution: formats.map(([ext, mime]) => ({
          "@type": "DataDownload",
          encodingFormat: mime,
          contentUrl: `${api}${d.dataset}.${ext}`,
        })),
      };
    }),
  });
}

function populateCatalogFilters() {
  const themeEl = document.getElementById("themeFilter");
  if (themeEl) {
    const codes = [...new Set(state.datasets.flatMap(d => d.themes || []))].sort();
    themeEl.innerHTML = `<option value="all">Tous les thèmes UE</option>` +
      codes.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(EU_THEMES[c] ? `${c} — ${t(EU_THEMES[c])}` : c)}</option>`).join("");
    themeEl.value = state.themeFilter;
  }

  const freqEl = document.getElementById("freqFilter");
  if (freqEl) {
    const freqs = [...new Set(state.datasets.map(d => d.frequency).filter(Boolean))].sort((a, b) => {
      const ia = FREQ_ORDER.indexOf(a);
      const ib = FREQ_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    freqEl.innerHTML = `<option value="all">Toutes les fréquences</option>` +
      freqs.map(f => `<option value="${escapeHtml(f)}">${escapeHtml(FREQ_LABELS[f] || f)}</option>`).join("");
    freqEl.value = state.freqFilter;
  }
}

/* ============================================================================
   6. 3D ENGINES, CANTON INSPECTOR & ENTERPRISE PERSONA FLOWS
   ============================================================================ */

function initThreeEngines() {
  const agCanvas = document.getElementById("antigravityCanvas");
  if (agCanvas && typeof window.OpenLuxAntigravityField === "function") {
    try {
      state.antigravity = new window.OpenLuxAntigravityField(agCanvas);
    } catch {
      state.antigravity = null;
    }
  }

  const twinCanvas = document.getElementById("lux3dCanvas");
  if (twinCanvas && typeof window.OpenLuxLuxembourg3D === "function") {
    try {
      state.twinEngine = new window.OpenLuxLuxembourg3D(twinCanvas, {
        onSelectCanton: canton => selectCanton(canton),
        onHoverEntity: entity => updateTwinTooltip(entity),
      });
    } catch {
      state.twinEngine = null;
    }
  }

  const motionBtn = document.getElementById("motionToggleBtn");
  if (motionBtn) {
    motionBtn.setAttribute("aria-pressed", String(state.motionPaused));
    motionBtn.addEventListener("click", () => {
      state.motionPaused = !state.motionPaused;
      state.antigravity?.setPaused?.(state.motionPaused);
      state.twinEngine?.setPaused?.(state.motionPaused);
      motionBtn.setAttribute("aria-pressed", String(state.motionPaused));
      motionBtn.classList.toggle("active", state.motionPaused);
      showToast(state.motionPaused ? "Animations 3D mises en pause" : "Animations 3D réactivées");
    });
  }

  document.querySelectorAll("[data-twin-mode]").forEach(btn => {
    btn.addEventListener("click", () => setTwinMode(btn.dataset.twinMode));
  });
  setTwinMode("territory");

  document.getElementById("twinZoomIn")?.addEventListener("click", () => state.twinEngine?.zoomBy?.(0.18));
  document.getElementById("twinZoomOut")?.addEventListener("click", () => state.twinEngine?.zoomBy?.(-0.18));
  document.getElementById("twinReset")?.addEventListener("click", () => {
    state.twinEngine?.resetCamera?.();
    setTwinMode("territory");
  });
}

function setTwinMode(mode) {
  if (!TWIN_CAPTIONS[mode]) return;
  state.activeTwinMode = mode;
  document.querySelectorAll("[data-twin-mode]").forEach(btn => {
    const on = btn.dataset.twinMode === mode;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", String(on));
  });
  setText("twinModeCaption", TWIN_CAPTIONS[mode]);
  state.twinEngine?.setMode?.(mode);
}

function updateTwinTooltip(entity) {
  const tip = document.getElementById("twinTooltip");
  if (!tip) return;
  if (!entity) {
    tip.classList.remove("visible");
    tip.hidden = true;
    return;
  }
  const canvas = document.getElementById("lux3dCanvas");
  const maxW = canvas?.clientWidth || 500;
  const maxH = canvas?.clientHeight || 400;
  const x = Math.max(12, Math.min(maxW - 220, (entity.x || 0) + 14));
  const y = Math.max(12, Math.min(maxH - 76, (entity.y || 0) - 18));

  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
  tip.hidden = false;
  tip.classList.add("visible");

  if (entity.type === "canton") {
    const cached = state.cantonCache.get(entity.canton);
    const extra = cached?.avg_temperature_c != null ? ` · ${Number(cached.avg_temperature_c).toFixed(1)} °C` : "";
    tip.innerHTML =
      `<div style="font-weight:700;">${t("Canton {c}", { c: escapeHtml(entity.canton) })}</div>` +
      `<div style="font-size:0.75rem;opacity:0.88;">${t("{n} communes · Chef-lieu {c}", { n: escapeHtml(String(entity.count || "")), c: escapeHtml(entity.chef?.name || "") })}${escapeHtml(extra)}</div>`;
  } else {
    tip.innerHTML =
      `<div style="font-weight:700;">${escapeHtml(entity.name)}</div>` +
      `<div style="font-size:0.75rem;opacity:0.88;">${t("Canton {c}", { c: escapeHtml(entity.canton) })} · ${escapeHtml(entity.lau || "")}</div>`;
  }
}

function initCantonInspector() {
  const geo = window.OPENLUX_GEO;
  if (!geo?.communes?.length) return;
  const cantons = [...new Set(geo.communes.map(c => c.canton))].sort((a, b) => a.localeCompare(b, "fr"));

  const pillsBox = document.getElementById("cantonPillsGrid");
  if (pillsBox) {
    pillsBox.style.display = "flex";
    pillsBox.style.flexWrap = "wrap";
    pillsBox.style.gap = "0.35rem";
    pillsBox.innerHTML = cantons.map(c => {
      const on = c === state.selectedCanton;
      return `<button type="button" class="inspector-pill${on ? " active" : ""}" data-canton="${escapeHtml(c)}" aria-pressed="${on}" style="cursor:pointer;${on ? "background:var(--lux-blue);border-color:var(--lux-blue);color:#fff;" : ""}">${escapeHtml(c)}</button>`;
    }).join("");
    pillsBox.querySelectorAll("[data-canton]").forEach(btn => {
      btn.addEventListener("click", () => selectCanton(btn.dataset.canton));
    });
  }

  selectCanton(state.selectedCanton);
}

async function selectCanton(cantonName) {
  if (!cantonName) return;
  state.selectedCanton = cantonName;
  state.twinEngine?.selectCanton?.(cantonName);

  document.querySelectorAll("[data-canton]").forEach(btn => {
    const on = btn.dataset.canton === cantonName;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", String(on));
    btn.style.background = on ? "var(--lux-blue)" : "";
    btn.style.borderColor = on ? "var(--lux-blue)" : "";
    btn.style.color = on ? "#fff" : "";
  });

  const geo = window.OPENLUX_GEO || { communes: [], chefsLieux: {} };
  const communes = geo.communes.filter(c => c.canton === cantonName);
  const chef = communes.find(c => Boolean(geo.chefsLieux?.[c.lau])) || communes[0];

  setText("inspCantonName", cantonName);
  setText("inspCantonMeta", chef ? t("Chef-lieu {c} ({lau}) · Grand-Duché", { c: chef.name, lau: chef.lau }) : t("Canton de {c}", { c: cantonName }));
  setText("inspCommuneCount", String(communes.length));
  setText("inspCoords", chef ? `${chef.lat.toFixed(4)}, ${chef.lon.toFixed(4)}` : "—");

  const commBox = document.getElementById("inspCommuneList");
  if (commBox) {
    commBox.style.display = "flex";
    commBox.style.flexWrap = "wrap";
    commBox.style.gap = "0.3rem";
    commBox.innerHTML = communes.map(c =>
      `<span class="inspector-pill" title="${escapeHtml(c.lau)} · ${c.lat.toFixed(3)}°N, ${c.lon.toFixed(3)}°E">${escapeHtml(c.name)}</span>`
    ).join("");
  }

  const liveBox = document.getElementById("inspLiveBody");
  if (liveBox) {
    liveBox.innerHTML = `<div class="inspector-row"><span>Requête DuckDB</span><strong class="mono">/v1/data/…</strong></div>`;
  }

  let row = null;
  let sourceKind = "context";

  try {
    const res = await fetch(`/v1/data/gold_luxembourg_daily_context?commune=${encodeURIComponent(cantonName)}&limit=1`, {
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const json = await res.json();
      row = json.data?.[0] || null;
    }
  } catch {
    // fallback below
  }

  if (!row) {
    sourceKind = "weather";
    try {
      const res = await fetch(`/v1/data/gold_weather_observations?commune=${encodeURIComponent(cantonName)}&limit=1`, {
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const json = await res.json();
        row = json.data?.[0] || null;
      }
    } catch {
      // offline mode
    }
  }

  if (row) state.cantonCache.set(cantonName, row);

  if (!liveBox) return;
  if (!row) {
    setText("inspLiveStatus", "Instantané géo");
    liveBox.innerHTML = `
      <div class="inspector-telemetry">
        <div class="inspector-row"><span>Communes LAU</span><strong class="mono">${communes.length}</strong></div>
        <div class="inspector-row"><span>Chef-lieu</span><strong>${escapeHtml(chef?.name || "—")}</strong></div>
        <div class="inspector-row"><span>Signaux temps réel</span><strong>API locale requise</strong></div>
      </div>`;
    return;
  }

  setText("inspLiveStatus", sourceKind === "context" ? "Contexte Gold live" : "Météo Gold live");

  if (sourceKind === "context") {
    const temp = row.avg_temperature_c != null ? `${Number(row.avg_temperature_c).toFixed(1)} °C` : "–";
    const tempRange = row.min_temperature_c != null && row.max_temperature_c != null
      ? `${Number(row.min_temperature_c).toFixed(1)} / ${Number(row.max_temperature_c).toFixed(1)} °C`
      : "–";
    const aqi = row.max_european_aqi != null ? `${row.max_european_aqi} EAQI` : "–";
    const rain = row.total_precipitation_mm != null ? `${Number(row.total_precipitation_mm).toFixed(1)} mm` : "–";
    const dateCtx = row.context_date ? String(row.context_date).slice(0, 10) : "–";
    const works = row.active_roadworks != null ? String(row.active_roadworks) : "–";
    const events = row.new_traffic_events != null ? String(row.new_traffic_events) : "–";

    liveBox.innerHTML = `
      <div class="inspector-telemetry">
        <div class="inspector-row"><span>Temp. moy.</span><strong class="mono">${escapeHtml(temp)}</strong></div>
        <div class="inspector-row"><span>Min / Max</span><strong class="mono">${escapeHtml(tempRange)}</strong></div>
        <div class="inspector-row"><span>Indice EAQI max</span><strong class="mono">${escapeHtml(aqi)}</strong></div>
        <div class="inspector-row"><span>Précipitations</span><strong class="mono">${escapeHtml(rain)}</strong></div>
        <div class="inspector-row"><span>Chantiers / Trafic</span><strong class="mono">${escapeHtml(works)} / ${escapeHtml(events)}</strong></div>
        <div class="inspector-row"><span>Date contexte</span><strong class="mono">${escapeHtml(dateCtx)}</strong></div>
      </div>`;
  } else {
    const temp = row.temperature_c != null ? `${Number(row.temperature_c).toFixed(1)} °C` : "–";
    const hum = row.humidity_pct != null ? `${Math.round(Number(row.humidity_pct))} %` : "–";
    const wind = row.wind_speed_kmh != null ? `${Number(row.wind_speed_kmh).toFixed(1)} km/h` : "–";
    const obsDate = row.observed_at_utc ? String(row.observed_at_utc).slice(0, 16) : "–";

    liveBox.innerHTML = `
      <div class="inspector-telemetry">
        <div class="inspector-row"><span>Temp. mesurée</span><strong class="mono">${escapeHtml(temp)}</strong></div>
        <div class="inspector-row"><span>Humidité 2 m</span><strong class="mono">${escapeHtml(hum)}</strong></div>
        <div class="inspector-row"><span>Vent 10 m</span><strong class="mono">${escapeHtml(wind)}</strong></div>
        <div class="inspector-row"><span>Date observation</span><strong class="mono">${escapeHtml(obsDate)}</strong></div>
      </div>`;
  }
}

function openPersonaFlow(role) {
  if (role === "dpo") {
    navigateTo("confiance");
    return;
  }
  if (role === "ciso") {
    navigateTo("confiance");
    requestAnimationFrame(() => {
      document.getElementById("trustCisoSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return;
  }
  if (role === "legal") {
    navigateTo("donnees");
    state.commercialOnly = true;
    const btn = document.getElementById("toggleCommercialOnly");
    if (btn) {
      btn.classList.add("active");
      btn.setAttribute("aria-pressed", "true");
    }
    renderCatalog();
    return;
  }
  if (role === "data") {
    navigateTo("api");
  }
}

/* ============================================================================
   7. DOMAIN CONSTELLATION BENTO, PIPELINE 3D EXPLORER & ZERO-PII SANDBOX
   ============================================================================ */

function renderDomainBento() {
  const box = document.getElementById("domainBentoGrid");
  if (!box) return;
  if (!state.datasets.length) {
    box.innerHTML = "";
    return;
  }

  const byDomain = new Map();
  state.datasets.forEach(d => {
    const dm = d.domain || "Autre";
    if (!byDomain.has(dm)) byDomain.set(dm, { domain: dm, tables: [], rows: 0, hvd: 0 });
    const entry = byDomain.get(dm);
    entry.tables.push(d);
    entry.rows += Number(d.row_count) || 0;
    if (d.hvd) entry.hvd += 1;
  });

  const sorted = [...byDomain.values()].sort((a, b) => b.rows - a.rows).slice(0, 11);
  const totalRows = state.datasets.reduce((acc, d) => acc + (Number(d.row_count) || 0), 0);

  const cards = sorted.map(entry => {
    const icon = DOMAIN_ICONS[entry.domain] || "📦";
    const sample = entry.tables.slice(0, 2).map(t => t.title).join(" · ");
    return `
      <button type="button" class="domain-tile tilt-card" data-bento-domain="${escapeHtml(entry.domain)}">
        <div class="domain-tile-top">
          <span class="domain-tile-icon" aria-hidden="true">${icon}</span>
          <span class="domain-tile-count">${t(entry.tables.length > 1 ? "{n} tables" : "{n} table", { n: entry.tables.length })}${entry.hvd ? ` · ${entry.hvd} HVD` : ""}</span>
        </div>
        <div class="domain-tile-name">${escapeHtml(entry.domain)}</div>
        <div class="domain-tile-meta">
          <strong class="mono">${escapeHtml(pluralRows(entry.rows))}</strong><br>
          ${escapeHtml(sample)}
        </div>
      </button>
    `;
  });

  cards.push(`
    <button type="button" class="domain-tile domain-tile-cta tilt-card" data-bento-domain="all">
      <div class="domain-tile-top">
        <span class="domain-tile-icon" aria-hidden="true">✦</span>
        <span class="domain-tile-count">PARQUET ZSTD</span>
      </div>
      <div class="domain-tile-name">Accès intégral Gold</div>
      <div class="domain-tile-meta">
        <strong class="mono">${t("{n} tables", { n: state.datasets.length })} · ${escapeHtml(pluralRows(totalRows))}</strong><br>
        Explorer tout le catalogue certifié →
      </div>
    </button>
  `);

  box.innerHTML = cards.join("");
  box.querySelectorAll("[data-bento-domain]").forEach(btn => {
    btn.addEventListener("click", () => {
      const dm = btn.dataset.bentoDomain;
      navigateTo("donnees");
      const filterBtn = [...document.querySelectorAll("#domainFilters .filter-btn-pill")].find(b => b.dataset.domain === dm);
      setDomainFilter(dm, filterBtn || null);
    });
  });
}

function initPipelineExplorer() {
  const stepBtns = [...document.querySelectorAll("#pipelineStepsRail .pipe-step-btn, [data-step]")];
  const layers = [...document.querySelectorAll("#isoStack [data-layer], #isoStack [data-plate]")];
  const card = document.getElementById("pipelineStepCard");
  if (!stepBtns.length && !layers.length) return;

  const activateStep = idx => {
    const i = Math.max(0, Math.min(PIPELINE_STEPS.length - 1, Number(idx) || 0));
    state.activePipelineStep = i;
    const meta = PIPELINE_STEPS[i];

    stepBtns.forEach((btn, bIdx) => {
      const sIdx = Number(btn.dataset.step ?? bIdx);
      const on = sIdx === i;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-selected", String(on));
      btn.tabIndex = on ? 0 : -1;
    });

    layers.forEach(l => {
      const match = (l.dataset.layer && l.dataset.layer === meta.layer) || (l.dataset.plate && Number(l.dataset.plate) === meta.plate);
      l.classList.toggle("active", Boolean(match));
      l.style.outline = match ? "2px solid var(--lux-blue)" : "";
    });

    if (card) {
      card.innerHTML = `
        <div class="pipe-card-top">
          <span class="pipe-step-num">${t("Étape {n} / {total}", { n: meta.step + 1, total: PIPELINE_STEPS.length })}</span>
          <span class="pipe-step-layer">${escapeHtml(meta.layerLabel)}</span>
        </div>
        <h3>${escapeHtml(meta.title)}</h3>
        <p>${escapeHtml(meta.desc)}</p>
      `;
    }
  };

  stepBtns.forEach((btn, idx) => {
    btn.addEventListener("click", () => activateStep(btn.dataset.step ?? idx));
  });
  arrowKeys(stepBtns);

  layers.forEach(l => {
    l.style.cursor = "pointer";
    l.addEventListener("click", () => {
      const match = PIPELINE_STEPS.find(s =>
        (l.dataset.layer && s.layer === l.dataset.layer) ||
        (l.dataset.plate && s.plate === Number(l.dataset.plate))
      );
      if (match) activateStep(match.step);
    });
  });

  activateStep(0);
}

// Exact JS mirror of src/openlux/core/sanitizer.py
const SANITIZER_EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const SANITIZER_PHONE_RE = /(?:(?:\+|00)352[\s.-]?[2-9]\d{1,4}(?:[\s.-]?\d{2,5}){1,4})|(?!(?:\d{4}-\d{2}|\d{2}[.-]\d{2}[.-]\d{4}))(?:\b[2-9]\d{1,3}(?:[\s.-]\d{2,4}){2,3}\b)|(?:(?:\+|00)(?:33|49|32)[\s.-]?[1-9](?:[\s.-]?\d{2}){4})/g;
const SANITIZER_EDITORIAL_FIELDS = new Set(["body", "description", "summary", "content"]);

const SANITIZER_PRESETS = {
  chantier: {
    work_id: "CITA-2026-884",
    road_name: "A1 Croisement Gasperich",
    contractor: "Service Voirie · contact.chantier@exemple.lu",
    phone_raw: "Urgence +352 24 78 12 34 ou +33 6 12 34 56 78",
    status: "ACTIVE",
  },
  editorial: {
    title: "Concert symphonique d'hiver à la Philharmonie Luxembourg — Programme détaillé avec orchestre invité et solistes internationaux en tournée européenne",
    description: "Texte promotionnel et opinion éditoriale sur l'ambiance attendue par les critiques musicaux.",
    summary: "Résumé journalistique protégé par droit d'auteur.",
    body: "Article complet retiré automatiquement pour conformité Factual-Only EU AI Act.",
    venue: "Philharmonie Luxembourg",
    city: "Luxembourg",
    is_free: false,
  },
  isodate: {
    event_id: "LU-ALERT-2026-12",
    published_at: "2026-12-04",
    period: "2026-12",
    local_date: "04.12.2026",
    note: "Date ISO conservée ; téléphone réel masqué : 26 12 34 56",
  },
};

function runSanitizerEngine(rawText, factualOnly = true) {
  const stats = { emails: 0, phones: 0, editorial: 0, truncatedTitles: 0 };

  const cleanText = str => {
    let out = String(str).replace(SANITIZER_EMAIL_RE, () => {
      stats.emails += 1;
      return "[REDACTED_EMAIL]";
    });
    out = out.replace(SANITIZER_PHONE_RE, () => {
      stats.phones += 1;
      return "[REDACTED_PHONE]";
    });
    return out;
  };

  const walk = val => {
    if (typeof val === "string") return cleanText(val);
    if (Array.isArray(val)) return val.map(walk);
    if (val && typeof val === "object") {
      const res = {};
      for (const [k, v] of Object.entries(val)) {
        if (factualOnly && SANITIZER_EDITORIAL_FIELDS.has(k)) {
          stats.editorial += 1;
          continue;
        }
        if (factualOnly && k === "title" && typeof v === "string") {
          const cleaned = cleanText(v);
          if (cleaned.length > 140) stats.truncatedTitles += 1;
          res[k] = cleaned.slice(0, 140);
          continue;
        }
        res[k] = walk(v);
      }
      return res;
    }
    return val;
  };

  let outputText = "";
  try {
    const parsed = JSON.parse(rawText);
    outputText = JSON.stringify(walk(parsed), null, 2);
  } catch {
    outputText = cleanText(rawText);
  }

  return { outputText, stats };
}

function initSanitizerSandbox() {
  const input = document.getElementById("sanitizerInput");
  const output = document.getElementById("sanitizerOutput");
  if (!input || !output) return;

  const factualToggle = document.getElementById("sanFactualToggle");
  const presetBtns = [...document.querySelectorAll("[data-san-preset]")];

  const execute = () => {
    const factual = factualToggle ? factualToggle.checked : true;
    const { outputText, stats } = runSanitizerEngine(input.value, factual);
    output.textContent = outputText;

    const parts = [
      t(stats.emails > 1 ? "{n} emails masqués" : "{n} email masqué", { n: stats.emails }),
      t(stats.phones > 1 ? "{n} téléphones masqués" : "{n} téléphone masqué", { n: stats.phones }),
      t(stats.editorial > 1 ? "{n} champs éditoriaux supprimés" : "{n} champ éditorial supprimé", { n: stats.editorial }),
      t(stats.truncatedTitles > 1 ? "{n} titres tronqués" : "{n} titre tronqué", { n: stats.truncatedTitles }),
    ];
    setText("sanitizerStatsBadge", parts.join(" · "));
  };

  const applyPreset = name => {
    const data = SANITIZER_PRESETS[name];
    if (!data) return;
    input.value = JSON.stringify(data, null, 2);
    presetBtns.forEach(b => {
      const on = b.dataset.sanPreset === name;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", String(on));
    });
    execute();
  };

  presetBtns.forEach(btn => {
    btn.addEventListener("click", () => applyPreset(btn.dataset.sanPreset));
  });

  input.addEventListener("input", execute);
  factualToggle?.addEventListener("change", execute);
  execute();
}

/* ============================================================================
   8. ENTERPRISE CATALOGUE (#view-donnees)
   ============================================================================ */

function initCatalogControls() {
  const searchEl = document.getElementById("catalogSearchInput");
  searchEl?.addEventListener("input", e => handleSearch(e.target.value));

  const hvdBtn = document.getElementById("toggleHvdOnly");
  if (hvdBtn) {
    hvdBtn.setAttribute("aria-pressed", String(state.hvdOnly));
    hvdBtn.addEventListener("click", () => {
      state.hvdOnly = !state.hvdOnly;
      hvdBtn.classList.toggle("active", state.hvdOnly);
      hvdBtn.setAttribute("aria-pressed", String(state.hvdOnly));
      renderCatalog();
    });
  }

  const comBtn = document.getElementById("toggleCommercialOnly");
  if (comBtn) {
    comBtn.setAttribute("aria-pressed", String(state.commercialOnly));
    comBtn.addEventListener("click", () => {
      state.commercialOnly = !state.commercialOnly;
      comBtn.classList.toggle("active", state.commercialOnly);
      comBtn.setAttribute("aria-pressed", String(state.commercialOnly));
      renderCatalog();
    });
  }

  document.getElementById("themeFilter")?.addEventListener("change", e => {
    state.themeFilter = e.target.value;
    renderCatalog();
  });

  document.getElementById("freqFilter")?.addEventListener("change", e => {
    state.freqFilter = e.target.value;
    renderCatalog();
  });

  document.getElementById("originFilter")?.addEventListener("change", e => {
    state.originFilter = e.target.value;
    renderCatalog();
  });

  document.getElementById("sortCatalog")?.addEventListener("change", e => {
    state.sortBy = e.target.value;
    renderCatalog();
  });

  const req = document.getElementById("btnRequestDataset");
  if (req) {
    req.href = issueUrl(
      t("[Demande]") + " ",
      t("Données souhaitées :\nProducteur ou URL de la source :\nLicence connue :\nUsage prévu :\n")
    );
  }
}

function renderDomainFilters() {
  const box = document.getElementById("domainFilters");
  if (!box) return;
  const domains = [...new Set(state.datasets.map(d => d.domain).filter(Boolean))];
  box.innerHTML =
    `<button type="button" class="filter-btn-pill${state.selectedDomain === "all" ? " active" : ""}" data-domain="all" aria-pressed="${state.selectedDomain === "all"}">Tous les domaines</button>` +
    domains.map(dm => {
      const on = state.selectedDomain === dm;
      return `<button type="button" class="filter-btn-pill${on ? " active" : ""}" data-domain="${escapeHtml(dm)}" aria-pressed="${on}">${escapeHtml(dm)}</button>`;
    }).join("");

  box.querySelectorAll("[data-domain]").forEach(btn => {
    btn.addEventListener("click", () => setDomainFilter(btn.dataset.domain, btn));
  });
}

function setDomainFilter(dom, btn) {
  state.selectedDomain = dom || "all";
  document.querySelectorAll("#domainFilters .filter-btn-pill").forEach(p => {
    const on = btn ? p === btn : p.dataset.domain === state.selectedDomain;
    p.classList.toggle("active", on);
    p.setAttribute("aria-pressed", String(on));
  });
  renderCatalog();
}

function handleSearch(val) {
  state.searchQuery = String(val || "");
  renderCatalog();
}

function healthOf(d) {
  const ids = (d?.sources || []).map(s => s.source_id);
  const measured = state.monitoring.sources.filter(
    s => ids.includes(s.source_id) && s.status && s.status !== "NOT_TESTED" && s.last_checked_utc
  );
  if (!measured.length) return null;
  const st = measured.map(s => s.status);
  if (st.includes("ERROR")) return ["ERROR", "var(--gov-danger)"];
  if (st.includes("ATTENTION")) return ["ATTENTION", "var(--gov-warning)"];
  return ["GOOD", "var(--gov-green)"];
}

function renderCatalog() {
  const container = document.getElementById("datamartsGrid");
  const countEl = document.getElementById("catalogCount");
  if (!container) return;

  const q = state.searchQuery.trim().toLowerCase();
  let filtered = state.datasets.filter(d => {
    if (state.selectedDomain !== "all" && d.domain !== state.selectedDomain) return false;
    if (state.hvdOnly && !d.hvd) return false;
    if (state.commercialOnly && !isCommercialReady(d)) return false;
    if (state.themeFilter !== "all" && !(d.themes || []).includes(state.themeFilter)) return false;
    if (state.freqFilter !== "all" && d.frequency !== state.freqFilter) return false;
    if (state.originFilter !== "all" && !(d.sources || []).some(s => s.data_origin === state.originFilter)) return false;

    if (!q) return true;
    const colsText = (d.columns || []).map(c => `${c.name} ${c.description || ""} ${c.unit || ""}`).join(" ");
    const themesText = (d.themes || []).map(t => `${t} ${EU_THEMES[t] || ""}`).join(" ");
    const hvdText = d.hvd ? `${d.hvd} ${HVD_LABELS[d.hvd] || ""} hvd` : "";
    const hay = `${d.dataset} ${d.title} ${d.domain} ${d.description || ""} ${sourceLabel(d)} ${themesText} ${hvdText} ${colsText}`.toLowerCase();
    return hay.includes(q);
  });

  if (state.sortBy === "rows_desc") {
    filtered = [...filtered].sort((a, b) => (b.row_count || 0) - (a.row_count || 0));
  } else if (state.sortBy === "alpha") {
    filtered = [...filtered].sort((a, b) => String(a.title).localeCompare(String(b.title), "fr"));
  } else if (state.sortBy === "hvd_first") {
    filtered = [...filtered].sort((a, b) => Number(Boolean(b.hvd)) - Number(Boolean(a.hvd)) || (b.row_count || 0) - (a.row_count || 0));
  } else if (state.sortBy === "recent") {
    filtered = [...filtered].sort((a, b) => String(b.last_collected_utc || "").localeCompare(String(a.last_collected_utc || "")));
  }

  if (countEl) {
    countEl.textContent = t(filtered.length > 1 ? "{n} tables Gold" : "{n} table Gold", { n: filtered.length });
  }

  if (!filtered.length) {
    container.innerHTML = state.datasets.length
      ? `<p style="color:var(--text-muted);grid-column:1/-1;">Aucune table Gold ne correspond aux filtres sélectionnés.</p>`
      : `<p style="color:var(--text-muted);grid-column:1/-1;">Aucune table disponible : lancez <code>uv run openlux run</code>.</p>`;
    return;
  }

  container.innerHTML = filtered.map(d => {
    const h = healthOf(d);
    const commercial = isCommercialReady(d);
    const lic = [...new Set((d.sources || []).map(s => s.license_spdx))].filter(Boolean).join(", ") || "—";
    const freqLabel = FREQ_LABELS[d.frequency] || d.frequency || "—";
    const hvdBadge = d.hvd
      ? `<span class="badge-hvd" title="${escapeHtml(HVD_LABELS[d.hvd] || d.hvd)}">${escapeHtml(HVD_LABELS[d.hvd] || "HVD")}</span>`
      : "";
    const comBadge = commercial
      ? `<span class="badge-comm-ok">Usage commercial OK</span>`
      : `<span class="badge-comm-warn">Licence à vérifier</span>`;

    return `
      <a class="datamart-card tilt-card" href="#dataset/${encodeURIComponent(d.dataset)}">
        <div>
          <div class="dm-card-top">
            <div class="dm-badges-row">
              <span class="dm-domain-tag">${escapeHtml(d.domain)}</span>
              ${hvdBadge}
              ${comBadge}
            </div>
            ${h ? `<span class="mono" style="font-size:0.7rem;font-weight:700;color:${h[1]};">${escapeHtml(h[0])}</span>` : ""}
          </div>
          <h3 class="dm-title">${escapeHtml(d.title)}</h3>
          <div class="dm-source-origin"><span class="mono">${escapeHtml(d.dataset)}</span></div>
          <p class="dm-desc" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(d.description || `${t("Sources :")} ${sourceLabel(d)}`)}</p>
          <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;margin-top:0.55rem;">
            <span class="freq-chip">${escapeHtml(freqLabel)}</span>
            <span class="freq-chip">${escapeHtml(coverage(d))}</span>
          </div>
        </div>
        <div class="dm-bottom-meta">
          <span class="mono" style="color:var(--text-primary);font-weight:600;">${escapeHtml(pluralRows(d.row_count))}</span>
          <span class="mono" style="color:var(--lux-blue);font-weight:600;">${escapeHtml(lic)}</span>
        </div>
      </a>`;
  }).join("");
}

/* ============================================================================
   9. ENTERPRISE TRUST CENTER (#view-confiance)
   ============================================================================ */

function renderTrustCenter() {
  const total = state.datasets.length;
  if (!total) return;

  const commercialCount = state.datasets.filter(isCommercialReady).length;
  const hvdCount = state.datasets.filter(d => Boolean(d.hvd)).length;
  const allCols = state.datasets.flatMap(d => d.columns || []);
  const describedCols = allCols.filter(c => Boolean(c.description && String(c.description).trim())).length;

  setText("trustCommercialCount", `${commercialCount} / ${total}`);
  setText("trustHvdCount", `${hvdCount} / ${total}`);
  setText("trustColumnDictCount", `${describedCols} / ${allCols.length}`);

  const licStats = new Map();
  let totalSourceLinks = 0;
  state.datasets.forEach(d => {
    (d.sources || []).forEach(s => {
      const spdx = s.license_spdx || "unspecified";
      if (!licStats.has(spdx)) licStats.set(spdx, { spdx, sources: 0, datasets: new Set(), commercialSafe: true });
      const entry = licStats.get(spdx);
      entry.sources += 1;
      entry.datasets.add(d.dataset);
      if (s.commercial_use_safe !== true || spdx === "unspecified") entry.commercialSafe = false;
      totalSourceLinks += 1;
    });
  });

  const sortedLic = [...licStats.values()].sort((a, b) => b.sources - a.sources);

  const bar = document.getElementById("trustLicenseBar");
  if (bar && totalSourceLinks > 0) {
    bar.style.display = "flex";
    bar.style.height = "12px";
    bar.style.borderRadius = "999px";
    bar.style.overflow = "hidden";
    bar.innerHTML = sortedLic.map(item => {
      const pct = (item.sources / totalSourceLinks) * 100;
      const meta = LICENSE_META[item.spdx] || { color: "#64748B", label: item.spdx };
      return `<div class="license-bar-seg" style="width:${pct.toFixed(2)}%;background:${meta.color};" title="${escapeHtml(item.spdx)} : ${t("{n} source(s)", { n: item.sources })} (${pct.toFixed(1)}%)"></div>`;
    }).join("");
  }

  const legend = document.getElementById("trustLicenseLegend");
  if (legend && totalSourceLinks > 0) {
    legend.innerHTML = sortedLic.map(item => {
      const pct = ((item.sources / totalSourceLinks) * 100).toFixed(1);
      const meta = LICENSE_META[item.spdx] || { color: "#64748B", label: item.spdx };
      return `
        <span style="display:inline-flex;align-items:center;gap:0.4rem;">
          <span style="width:9px;height:9px;border-radius:50%;background:${meta.color};display:inline-block;"></span>
          <strong class="mono">${escapeHtml(item.spdx)}</strong>
          <span>${t(item.datasets.size > 1 ? "{n} jeux" : "{n} jeu", { n: item.datasets.size })} · ${t("{n} flux", { n: item.sources })} (${pct}%)</span>
        </span>`;
    }).join("");
  }

  const tbody = document.getElementById("trustLicenseTableBody");
  if (tbody) {
    tbody.innerHTML = sortedLic.map(item => {
      const meta = LICENSE_META[item.spdx] || { color: "#64748B", label: item.spdx, commercial: item.commercialSafe ? "Oui" : "À vérifier" };
      const statusBadge = item.commercialSafe
        ? `<span class="badge-comm-ok">Usage commercial OK</span>`
        : `<span class="badge-comm-warn">À vérifier</span>`;
      return `
        <tr>
          <td><span class="mono" style="font-weight:700;color:${meta.color};">${escapeHtml(item.spdx)}</span> <span style="color:var(--text-muted);font-size:0.78rem;">· ${escapeHtml(t(meta.label))}</span></td>
          <td class="mono">${item.sources}</td>
          <td class="mono">${item.datasets.size}</td>
          <td>${statusBadge} <span style="font-size:0.76rem;color:var(--text-muted);margin-left:0.3rem;">${escapeHtml(t(meta.commercial))}</span></td>
        </tr>`;
    }).join("");
  }

  const mixedBox = document.getElementById("trustMixedList");
  if (mixedBox) {
    const nonCommercial = state.datasets.filter(d => !isCommercialReady(d));
    if (!nonCommercial.length) {
      mixedBox.innerHTML = `<p style="color:var(--gov-green);font-weight:600;">100 % des tables Gold sont validées pour un usage commercial.</p>`;
    } else {
      mixedBox.innerHTML = nonCommercial.map(d => {
        const flagged = (d.sources || []).filter(s => s.commercial_use_safe !== true || !s.license_spdx || s.license_spdx === "unspecified");
        const details = (flagged.length ? flagged : d.sources || [])
          .map(s => `<code class="mono">${escapeHtml(s.source_id)}</code> (<span class="mono">${escapeHtml(s.license_spdx || "unspecified")}</span>)`)
          .join(", ");
        return `
          <div style="padding:0.55rem 0;border-bottom:1px solid var(--border-subtle);">
            <div>
              <a href="#dataset/${encodeURIComponent(d.dataset)}" style="font-weight:700;color:var(--text-primary);text-decoration:none;">${escapeHtml(d.title)}</a>
              <span class="mono" style="font-size:0.75rem;color:var(--text-muted);margin-left:0.4rem;">${escapeHtml(d.dataset)}</span>
            </div>
            <div style="font-size:0.8rem;color:var(--text-secondary);margin-top:0.2rem;">
              ${t("Sources :")} ${details || t("aucune source mesurée")}
            </div>
          </div>`;
      }).join("");
    }
  }
}

/* ============================================================================
   10. SPATIAL DRAWER (4 TABS + FULL WCAG FOCUS TRAP + APA / BIBTEX)
   ============================================================================ */

let drawerOpener = null;

function isDrawerOpen() {
  return Boolean(document.getElementById("drawerPanel")?.classList.contains("open"));
}

function switchDrawerTab(tabName) {
  const tabs = [...document.querySelectorAll(".drawer-tab")];
  const target = tabs.find(t => t.dataset.dtab === tabName) || tabs[0];
  if (target) selectTab(tabs, target);

  const activeName = target?.dataset.dtab || tabName;
  document.querySelectorAll(".drawer-tab-panel").forEach(panel => {
    const on = panel.id === `dtab-${activeName}`;
    panel.classList.toggle("active", on);
    panel.hidden = !on;
  });

  if (activeName === "preview" && state.currentDrawerDataset) {
    loadDrawerPreview(state.currentDrawerDataset);
  }
}

function renderDrawerDictionary(d, query = "") {
  const tbody = document.getElementById("drawerSchemaBody");
  if (!tbody) return;
  const q = String(query || "").trim().toLowerCase();
  const cols = (d?.columns || []).filter(c => {
    if (!q) return true;
    return `${c.name} ${c.type} ${c.description || ""} ${c.unit || ""}`.toLowerCase().includes(q);
  });

  setText("drawerColCount", t("{n} / {total} colonnes", { n: cols.length, total: (d?.columns || []).length }));

  if (!cols.length) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:1.25rem;">Aucune colonne ne correspond au filtre.</td></tr>`;
    return;
  }

  tbody.innerHTML = cols.map(c => {
    const isTime = c.name === d.time_column;
    return `
      <tr>
        <td class="mono font-heading" style="color:var(--text-primary);white-space:nowrap;">
          ${escapeHtml(c.name)}
          ${isTime ? ` <span class="theme-chip" title="Colonne temporelle de référence">UTC</span>` : ""}
        </td>
        <td class="mono" style="color:var(--lux-blue);white-space:nowrap;">${escapeHtml(c.type)}</td>
        <td>${escapeHtml(c.description || "—")}</td>
        <td class="mono" style="color:var(--text-muted);">${escapeHtml(c.unit || "—")}</td>
      </tr>`;
  }).join("");
}

function setDrawerPreviewMode(mode) {
  state.drawerPreviewMode = mode === "json" ? "json" : "table";
  document.querySelectorAll("[data-preview-mode]").forEach(btn => {
    const on = btn.dataset.previewMode === state.drawerPreviewMode;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", String(on));
  });
  if (state.currentDrawerDataset && document.getElementById("dtab-preview")?.classList.contains("active")) {
    renderDrawerPreviewPayload(state.currentDrawerDataset);
  }
}

let lastPreviewPayload = null;

function renderDrawerPreviewPayload(d) {
  const wrap = document.getElementById("drawerPreviewTableWrap");
  if (!wrap) return;
  const payload = lastPreviewPayload;
  if (!payload) return;

  if (state.drawerPreviewMode === "json") {
    wrap.innerHTML = `<pre class="drawer-json-pre mono" tabindex="0">${escapeHtml(JSON.stringify(payload, null, 2))}</pre>`;
    return;
  }

  const rows = payload.data || [];
  const cols = rows.length ? Object.keys(rows[0]) : (d.columns || []).map(c => c.name);
  const scrollHint = cols.length > 5
    ? `<div class="mono small-muted" style="padding:0.4rem 0.75rem;border-bottom:1px solid var(--border-subtle);">${t("↔ Défilement horizontal actif ({n} colonnes)", { n: cols.length })}</div>`
    : "";

  const headHtml = `<thead><tr>${cols.map(c => `<th class="mono">${escapeHtml(c)}</th>`).join("")}</tr></thead>`;
  const bodyHtml = rows.length
    ? `<tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="mono">${escapeHtml(r[c] ?? "—")}</td>`).join("")}</tr>`).join("")}</tbody>`
    : `<tbody><tr><td colspan="${Math.max(1, cols.length)}" style="text-align:center;color:var(--text-muted);padding:1.5rem;">Aucune ligne pour ce filtre.</td></tr></tbody>`;

  wrap.innerHTML = `${scrollHint}<table class="drawer-preview-table">${headHtml}${bodyHtml}</table>`;
}

async function loadDrawerPreview(d) {
  if (!d) return;
  const wrap = document.getElementById("drawerPreviewTableWrap");
  const commune = document.getElementById("drawerPreviewCommune")?.value?.trim() || "";
  const limit = Number(document.getElementById("drawerPreviewLimit")?.value) || 10;
  const params = new URLSearchParams({ limit: String(Math.max(1, Math.min(limit, 100))) });
  if (commune) params.set("commune", commune);

  const url = `/v1/data/${encodeURIComponent(d.dataset)}?${params.toString()}`;
  setText("drawerPreviewMeta", "Chargement de l'aperçu mesuré…");

  const t0 = performance.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = await res.json();
    lastPreviewPayload = payload;
    const rows = payload.data || [];
    const totalMatched = payload._meta?.total_matched ?? rows.length;

    setText("drawerPreviewMeta", t(rows.length > 1 ? "{n} lignes affichées sur {total} · {ms} ms" : "{n} ligne affichée sur {total} · {ms} ms", { n: rows.length, total: Number(totalMatched).toLocaleString(LOCALE), ms }));
    renderDrawerPreviewPayload(d);
  } catch {
    lastPreviewPayload = { offline: true, dataset: d.dataset, endpoint: url, hint: "Démarrez uv run openlux serve" };
    setText("drawerPreviewMeta", "Aperçu en direct indisponible hors-ligne (démarrez uv run openlux serve).");
    if (wrap) {
      if (state.drawerPreviewMode === "json") {
        wrap.innerHTML = `<pre class="drawer-json-pre mono" tabindex="0">${escapeHtml(JSON.stringify(lastPreviewPayload, null, 2))}</pre>`;
      } else {
        wrap.innerHTML = `<p style="padding:1.25rem;color:var(--text-muted);">API locale <code>/v1/data/</code> non joignable en mode instantané statique.</p>`;
      }
    }
  }
}

function renderCommunity(d) {
  const url = datasetPermalink(d);
  const lic = [...new Set((d.sources || []).map(s => s.license_spdx))].filter(Boolean).join(", ") || "—";
  const srcs = t("{s} ; licences : {l}", { s: sourceLabel(d), l: lic });
  const year = (d.last_collected_utc || "").slice(0, 4) || "s. d.";
  const today = new Date().toISOString().slice(0, 10);

  setText(
    "drawerCiteApa",
    t("OpenLux Hub. ({y}). {title} [Jeu de données, table {d}]. {url}. Sources : {s}. Consulté le {today}.", { y: year, title: d.title, d: d.dataset, url, s: srcs, today })
  );
  setText(
    "drawerCiteBib",
    `@misc{openlux_${d.dataset},\n  author = {{OpenLux Hub}},\n  title = {${d.title}},\n  year = {${year}},\n` +
      `  howpublished = {\\url{${url}}},\n  note = {${t("Table {d}. Sources : {s}. Consulté le {today}", { d: d.dataset, s: srcs, today })}}\n}`
  );

  const reportBtn = document.getElementById("btnReportIssue");
  if (reportBtn) {
    reportBtn.href = issueUrl(
      `${t("[Erreur]")} ${d.dataset}`,
      t("Jeu : {title} ({d})\nLien : {url}\nDernière collecte : {last}\nSources : {s}\n\nErreur constatée (ligne, colonne, valeur attendue) :\n", { title: d.title, d: d.dataset, url, last: d.last_collected_utc || "—", s: srcs })
    );
  }

  const copyBtn = document.getElementById("btnCopyLink");
  if (copyBtn) {
    copyBtn.onclick = () => navigator.clipboard?.writeText(url).then(() => showToast("Lien du jeu copié !"));
  }
}

function openDrawer(datasetName) {
  const d = state.datasets.find(item => item.dataset === datasetName);
  if (!d) return;
  state.currentDrawerDataset = d;
  lastPreviewPayload = null;

  const targetHash = `#dataset/${encodeURIComponent(d.dataset)}`;
  if (location.hash !== targetHash) {
    location.hash = `dataset/${encodeURIComponent(d.dataset)}`;
  }
  document.title = `${d.title} · ${BASE_TITLE}`;

  const cols = d.columns || [];
  const hasGeo = cols.some(c => c.name === "lat") && cols.some(c => c.name === "lon");
  const commercial = isCommercialReady(d);
  const lic = [...new Set((d.sources || []).map(s => s.license_spdx))].filter(Boolean).join(", ") || "—";

  setText("drawerTitle", d.title);
  setText("drawerDomain", d.domain);
  setText("drawerDatasetId", d.dataset);
  setText("drawerDesc", d.description || (d.sources || []).map(s => s.description).join(" • ") || "—");

  const hvdBadge = document.getElementById("drawerHvdBadge");
  if (hvdBadge) {
    hvdBadge.hidden = !d.hvd;
    if (d.hvd) hvdBadge.textContent = HVD_LABELS[d.hvd] || d.hvd;
  }

  const comBadge = document.getElementById("drawerCommercialBadge");
  if (comBadge) {
    comBadge.hidden = false;
    comBadge.textContent = commercial ? "Usage commercial OK" : "Licence à vérifier";
    comBadge.className = commercial ? "badge-comm-ok" : "badge-comm-warn";
  }

  const themesEl = document.getElementById("drawerThemes");
  if (themesEl) {
    const themes = d.themes || [];
    themesEl.innerHTML = themes.length
      ? themes.map(c => `<span class="theme-chip">${escapeHtml(EU_THEMES[c] ? `${c} · ${t(EU_THEMES[c])}` : c)}</span>`).join(" ")
      : "—";
  }

  setText(
    "drawerHvdDetail",
    d.hvd
      ? `HVD UE 2023/138 · ${t(HVD_LABELS[d.hvd] || d.hvd)}`
      : "Jeu ouvert général (hors HVD)"
  );
  setText("drawerFreq", FREQ_LABELS[d.frequency] || d.frequency || "—");

  setText("drawerCadence", coverage(d));
  setText("drawerSla", freshness(d) || "—");
  setText("drawerLastRefresh", d.last_collected_utc || "—");

  const h = healthOf(d);
  setText("drawerStatus", h ? t("Statut des sources : {s}", { s: h[0] }) : "Statut : EN ATTENTE / hors-ligne");

  const ids = (d.sources || []).map(s => s.source_id);
  const measuredScores = state.monitoring.sources
    .filter(s => ids.includes(s.source_id) && s.status !== "NOT_TESTED" && s.last_checked_utc)
    .map(s => Number(s.trust_score))
    .filter(n => !Number.isNaN(n));
  setText("drawerTrust", measuredScores.length ? t("{n} % (min)", { n: Math.min(...measuredScores).toFixed(1) }) : "–");
  setText("drawerRows", pluralRows(d.row_count));
  setText("drawerLicense", lic);

  const srcs = d.sources || [];
  setText("drawerSourceCount", t(srcs.length > 1 ? "{n} sources" : "{n} source", { n: srcs.length }));
  const srcBox = document.getElementById("drawerSources");
  if (srcBox) {
    srcBox.innerHTML = srcs.map(s => `
      <div style="margin-bottom:0.65rem;">
        <strong class="mono">${escapeHtml(s.source_id)}</strong> — <span class="mono">${escapeHtml(s.license_spdx)}</span> — ${escapeHtml(s.data_origin)}${t(s.commercial_use_safe ? " — usage commercial autorisé" : " — usage commercial non garanti")}<br>
        <a href="${escapeHtml(s.url)}" target="_blank" rel="noopener" class="mono" style="word-break:break-all;">${escapeHtml(s.url)}</a><br>
        <span style="color:var(--text-muted);">${t("Limites :")} ${escapeHtml(s.known_limitations || t("Aucune signalée"))}</span>
      </div>`).join("");
  }

  const colSearch = document.getElementById("drawerColSearch");
  if (colSearch) colSearch.value = "";
  state.drawerColQuery = "";
  renderDrawerDictionary(d, "");

  const btnParquet = document.getElementById("btnDlParquet");
  if (btnParquet) btnParquet.href = `/v1/exports/${encodeURIComponent(d.dataset)}.parquet`;
  const btnCsv = document.getElementById("btnDlCsv");
  if (btnCsv) btnCsv.href = `/v1/exports/${encodeURIComponent(d.dataset)}.csv`;
  const btnExcel = document.getElementById("btnDlExcel");
  if (btnExcel) btnExcel.href = `/v1/exports/${encodeURIComponent(d.dataset)}.csv?excel=true`;
  const btnGeo = document.getElementById("btnDlGeojson");
  if (btnGeo) {
    btnGeo.href = `/v1/exports/${encodeURIComponent(d.dataset)}.geojson`;
    btnGeo.hidden = !hasGeo;
  }
  const btnMeta = document.getElementById("btnDlMetaJson");
  if (btnMeta) btnMeta.href = `/v1/datasets/${encodeURIComponent(d.dataset)}`;

  const origin = location.origin;
  setText("drawerSqlCode", `SELECT *\nFROM read_parquet('data/gold/${d.dataset}.parquet')\nLIMIT 50;`);
  setText(
    "drawerHttpPyCode",
    `import duckdb\n\n# Lecture distante ou locale Parquet ZSTD\ncon = duckdb.connect()\ndf = con.execute("SELECT * FROM read_parquet('${origin}/v1/exports/${d.dataset}.parquet') LIMIT 50").df()\nprint(df.head())`
  );
  setText(
    "drawerCurlEtagCode",
    `# Requête JSON avec en-têtes ETag / Last-Modified\ncurl -i "${origin}/v1/data/${d.dataset}?limit=10"\n\n# Vérification cache conditionnel Parquet\ncurl -I "${origin}/v1/exports/${d.dataset}.parquet"`
  );
  setText(
    "drawerMcpCode",
    `call_mcp_tool(server='openlux', tool='query_dataset', arguments={'dataset': '${d.dataset}', 'limit': 20})`
  );

  renderCommunity(d);
  switchDrawerTab("overview");

  if (isDrawerOpen()) return;
  drawerOpener = document.activeElement;
  for (const id of ["drawerBackdrop", "drawerPanel"]) {
    const el = document.getElementById(id);
    if (el) {
      el.classList.add("open");
      el.inert = false;
    }
  }
  document.querySelectorAll("body > header, body > main, body > footer, .skip-link").forEach(el => {
    el.inert = true;
  });
  document.getElementById("drawerCloseBtn")?.focus();
}

function closeDrawer(opts = {}) {
  if (!isDrawerOpen()) return;
  for (const id of ["drawerBackdrop", "drawerPanel"]) {
    const el = document.getElementById(id);
    if (el) {
      el.classList.remove("open");
      el.inert = true;
    }
  }
  document.querySelectorAll("body > header, body > main, body > footer, .skip-link").forEach(el => {
    el.inert = false;
  });
  document.title = BASE_TITLE;

  if (!opts.skipHash && location.hash.startsWith("#dataset/")) {
    history.replaceState(null, "", `${location.pathname}${location.search}#donnees`);
  }

  const openerHref = drawerOpener?.getAttribute?.("href");
  const back = drawerOpener?.isConnected
    ? drawerOpener
    : (openerHref ? document.querySelector(`.datamart-card[href="${CSS.escape ? CSS.escape(openerHref) : openerHref}"]`) : null);
  back?.focus?.();
  drawerOpener = null;
}

function setupDrawer() {
  document.getElementById("drawerBackdrop")?.addEventListener("click", () => closeDrawer());
  document.getElementById("drawerCloseBtn")?.addEventListener("click", () => closeDrawer());

  const drawerTabs = [...document.querySelectorAll(".drawer-tab")];
  drawerTabs.forEach(tab => {
    tab.addEventListener("click", () => {
      switchDrawerTab(tab.dataset.dtab || "overview");
    });
  });
  arrowKeys(drawerTabs);

  document.getElementById("drawerColSearch")?.addEventListener("input", e => {
    state.drawerColQuery = e.target.value;
    if (state.currentDrawerDataset) {
      renderDrawerDictionary(state.currentDrawerDataset, state.drawerColQuery);
    }
  });

  document.querySelectorAll("[data-preview-mode]").forEach(btn => {
    btn.addEventListener("click", () => setDrawerPreviewMode(btn.dataset.previewMode));
  });
  setDrawerPreviewMode("table");

  const reloadPreview = () => {
    if (state.currentDrawerDataset) loadDrawerPreview(state.currentDrawerDataset);
  };
  document.getElementById("drawerPreviewLimit")?.addEventListener("change", reloadPreview);
  document.getElementById("drawerPreviewCommune")?.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      reloadPreview();
    }
  });

  window.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (state.cmdPaletteOpen) closeCommandPalette();
      else if (isDrawerOpen()) closeDrawer();
    }
  });

  document.getElementById("drawerPanel")?.addEventListener("keydown", e => {
    if (e.key !== "Tab") return;
    const focusables = [...e.currentTarget.querySelectorAll(
      "a[href]:not([disabled]), button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), pre[tabindex], [tabindex='0']"
    )].filter(el => el.offsetParent !== null && !el.closest("[hidden]"));
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
}

/* ============================================================================
   11. SUPERVISION MLOPS (#view-monitoring)
   ============================================================================ */

async function refreshMonitoring() {
  const btn = document.getElementById("btnRefreshMonitoring");
  if (btn) btn.classList.add("loading");

  try {
    const res = await fetch("/v1/status", { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const data = await res.json();
      const sources = data.sources || [];
      const measured = sources.filter(s => s.status && s.status !== "NOT_TESTED" && s.last_checked_utc);
      state.monitoring.sources = sources;
      state.monitoring.kpis = data.kpis || {};
      state.monitoring.measuredCount = measured.length;
      state.monitoring.apiAvailable = true;
      renderMonitoringKPIs(data, measured);
      renderMonitoring();
      if (measured.length > 0) showToast("Supervision des flux actualisée en direct");
    } else {
      renderMonitoringPending("API de supervision indisponible");
    }
  } catch {
    state.monitoring.apiAvailable = false;
    state.monitoring.measuredCount = 0;
    renderMonitoringPending("API de supervision non joignable (mode hors-ligne)");
  } finally {
    if (btn) btn.classList.remove("loading");
  }
}

function renderMonitoringPending(detailMsg) {
  const globalEl = document.getElementById("monKpiGlobalStatus");
  if (globalEl) {
    globalEl.textContent = "EN ATTENTE";
    globalEl.style.color = "var(--text-muted)";
  }
  setText("monKpiGlobalDetail", detailMsg || "Aucune collecte mesurée en base");
  setText("monKpiTotalRows", "–");
  setText("monKpiAvgScore", "–");
  setText("monKpiActiveFlows", "–");
  setText("monKpiAttentionErrors", "–");

  const dot = document.getElementById("navHealthDot");
  if (dot) dot.style.background = "var(--text-muted)";

  renderMonitoringHealthBar([]);
  renderMonitoring();
}

function renderMonitoringHealthBar(sources) {
  const track = document.getElementById("monHealthTrack");
  const legend = document.getElementById("monHealthLegend");
  if (!track && !legend) return;

  if (!sources.length) {
    if (track) {
      track.style.display = "flex";
      track.style.height = "10px";
      track.style.borderRadius = "999px";
      track.style.overflow = "hidden";
      track.innerHTML = `<div style="width:100%;height:100%;background:var(--border-subtle);"></div>`;
    }
    if (legend) legend.innerHTML = `<span class="small-muted">En attente de mesures /v1/status</span>`;
    return;
  }

  const counts = { GOOD: 0, ATTENTION: 0, ERROR: 0, PENDING: 0 };
  sources.forEach(s => {
    const isMeasured = s.status && s.status !== "NOT_TESTED" && s.last_checked_utc;
    if (!isMeasured) counts.PENDING += 1;
    else if (s.status === "GOOD" || s.status === "UNCHANGED") counts.GOOD += 1;
    else if (s.status === "ATTENTION") counts.ATTENTION += 1;
    else if (s.status === "ERROR") counts.ERROR += 1;
    else counts.PENDING += 1;
  });

  const total = sources.length;
  const segs = [
    ["GOOD", counts.GOOD, "var(--gov-green)", "Nominaux"],
    ["ATTENTION", counts.ATTENTION, "var(--gov-warning)", "Dégradés"],
    ["ERROR", counts.ERROR, "var(--gov-danger)", "Erreurs"],
    ["PENDING", counts.PENDING, "var(--text-muted)", "En attente"],
  ].filter(([, c]) => c > 0);

  if (track) {
    track.style.display = "flex";
    track.style.height = "10px";
    track.style.borderRadius = "999px";
    track.style.overflow = "hidden";
    track.innerHTML = segs.map(([, c, color, lbl]) => {
      const pct = ((c / total) * 100).toFixed(2);
      return `<div style="width:${pct}%;background:${color};height:100%;" title="${t(lbl)} : ${c} / ${total} (${pct}%)"></div>`;
    }).join("");
  }

  if (legend) {
    legend.style.display = "flex";
    legend.style.flexWrap = "wrap";
    legend.style.gap = "0.75rem 1.25rem";
    legend.style.marginTop = "0.6rem";
    legend.style.fontSize = "0.78rem";
    legend.innerHTML = segs.map(([, c, color, lbl]) => {
      const pct = ((c / total) * 100).toFixed(1);
      return `<span style="display:inline-flex;align-items:center;gap:0.35rem;"><span style="width:8px;height:8px;border-radius:50%;background:${color};display:inline-block;"></span><strong>${escapeHtml(lbl)}</strong> <span class="mono">${c} / ${total} (${pct}%)</span></span>`;
    }).join("");
  }
}

function renderMonitoringKPIs(data, measured) {
  if (!measured.length) {
    renderMonitoringPending(t("{n} sources configurées · en attente de première collecte", { n: (data.sources || []).length }));
    renderMonitoringHealthBar(data.sources || []);
    return;
  }

  const kpis = data.kpis || {};
  const globalEl = document.getElementById("monKpiGlobalStatus");
  const st = data.status || "HEALTHY";
  const stColor = st === "HEALTHY" ? "var(--gov-green)" : st === "ATTENTION" ? "var(--gov-warning)" : "var(--gov-danger)";

  if (globalEl) {
    globalEl.textContent = st === "HEALTHY" ? "NOMINAL" : st === "ATTENTION" ? "ATTENTION" : "DÉGRADÉ";
    globalEl.style.color = stColor;
  }

  const dot = document.getElementById("navHealthDot");
  if (dot) dot.style.background = stColor;

  const avgMeasured = measured.reduce((acc, s) => acc + (Number(s.trust_score) || 0), 0) / measured.length;
  setText("monKpiGlobalDetail", t("{n} / {total} flux mesurés sous SLA", { n: measured.length, total: kpis.total_sources || measured.length }));
  setText("monKpiTotalRows", (kpis.total_rows_collected ?? 0).toLocaleString(LOCALE));
  setText("monKpiAvgScore", `${avgMeasured.toFixed(1)}%`);
  setText("monKpiActiveFlows", `${kpis.healthy_count || 0} / ${kpis.total_sources || measured.length}`);
  setText("monKpiAttentionErrors", t("{a} en dégradation • {b} en erreur", { a: kpis.attention_count || 0, b: kpis.error_count || 0 }));

  renderMonitoringHealthBar(data.sources || []);
}

function handleMonitoringSearch(q) {
  state.monitoring.searchQuery = String(q || "").trim().toLowerCase();
  renderMonitoring();
}

function handleMonitoringStatusFilter(st) {
  state.monitoring.statusFilter = st;
  document.querySelectorAll("#monStatusFilters .filter-btn-pill").forEach(btn => {
    const on = btn.dataset.status === st;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-pressed", String(on));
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

  if (!filtered.length) {
    const msg = state.monitoring.apiAvailable
      ? "Aucun flux ne correspond aux filtres sélectionnés."
      : "Supervision temps réel indisponible hors-ligne : démarrez <code>uv run openlux serve</code>.";
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:2.5rem;color:var(--text-muted);">${msg}</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(s => {
    const isMeasured = s.status && s.status !== "NOT_TESTED" && Boolean(s.last_checked_utc);
    const pillClass = String(s.status || "not_tested").toLowerCase();
    const displayStatus = isMeasured ? s.status : "EN ATTENTE";
    const scoreText = isMeasured ? `${Number(s.trust_score).toFixed(1)}%` : "–";
    const scoreColor = !isMeasured
      ? "var(--text-muted)"
      : s.trust_score >= 85 ? "var(--gov-green)" : s.trust_score >= 60 ? "var(--gov-warning)" : "var(--gov-danger)";
    const barWidth = isMeasured ? Math.min(100, Math.max(5, s.trust_score)) : 0;

    const rowsStatus = !isMeasured
      ? `<span style="color:var(--text-muted);font-size:0.75rem;">${t("En attente de mesure (min {n})", { n: s.min_rows })}</span>`
      : s.min_rows_passed
        ? `<span style="color:var(--gov-green);font-size:0.75rem;">${t("✓ Seuil lignes atteint (min {n})", { n: s.min_rows })}</span>`
        : `<span style="color:var(--gov-danger);font-size:0.75rem;">${t("✗ Lignes insuffisantes ({r} / min {n})", { r: s.row_count, n: s.min_rows })}</span>`;

    const mutBadge = !isMeasured
      ? `<span style="color:var(--text-muted);font-size:0.75rem;">Aucune collecte</span>`
      : (s.last_changed_utc && s.last_changed_utc === s.last_checked_utc)
        ? `<span style="color:var(--gov-green);font-size:0.75rem;font-weight:600;">⚡ Nouvelle mutation</span>`
        : `<span style="color:var(--text-muted);font-size:0.75rem;">Empreinte stable (SHA-256)</span>`;

    const dueBadge = s.is_due
      ? `<span class="mon-due-badge due">⏳ Échu (Exécution due)</span>`
      : `<span class="mon-due-badge waiting">${t("Dans ~{n} min", { n: Math.max(1, Math.ceil(s.seconds_until_due / 60)) })}</span>`;

    const historyDots = (s.history || []).slice(-7).map(h => {
      const col = h.status === "GOOD" || h.status === "UNCHANGED" ? "var(--gov-green)" : h.status === "ATTENTION" ? "var(--gov-warning)" : "var(--gov-danger)";
      return `<span class="mon-history-dot" style="background:${col};" title="${escapeHtml(h.status)} (${escapeHtml(h.checked_at)})"></span>`;
    }).join("");

    return `
      <tr class="mon-row">
        <td>
          <div style="font-weight:700;color:var(--text-primary);font-size:0.95rem;">${escapeHtml(s.source_id)}</div>
          <div style="margin-top:0.25rem;">
            <span class="dm-domain-tag">${escapeHtml(s.domain)}</span>
            <span class="mono" style="font-size:0.7rem;color:var(--text-muted);">${escapeHtml(s.license_spdx || "Open")}</span>
          </div>
          <div style="font-size:0.78rem;color:var(--text-secondary);margin-top:0.35rem;line-height:1.4;">${escapeHtml(s.description || "")}</div>
          ${s.error_message ? `<div class="mon-err-box">⚠️ <strong>${t("Anomalie :")}</strong> ${escapeHtml(s.error_message)}</div>` : ""}
        </td>
        <td>
          <span class="mon-status-pill ${escapeHtml(pillClass)}">
            <span style="width:6px;height:6px;border-radius:50%;background:currentColor;display:inline-block;"></span>
            ${escapeHtml(displayStatus)}
          </span>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:0.35rem;">
            ${t("Contrôle :")} <strong>${escapeHtml(formatRelativeTime(s.last_checked_utc))}</strong>
          </div>
          ${historyDots ? `<div class="mon-mini-history" title="Historique récent des runs">${historyDots}</div>` : ""}
        </td>
        <td>
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:0.75rem;color:var(--text-muted);text-transform:uppercase;font-weight:600;">Trust Score</span>
            <span class="mono" style="font-weight:800;color:${scoreColor};font-size:0.95rem;">${escapeHtml(scoreText)}</span>
          </div>
          <div class="mon-quality-bar">
            <div class="mon-quality-bar-fill" style="width:${barWidth}%;background:${scoreColor};"></div>
          </div>
          <div style="margin-top:0.4rem;">${rowsStatus}</div>
          <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.15rem;">
            ${(s.error_message || "").includes("Champs requis vides") ? t("✗ champs requis vides") : t("✓ {n} champs requis configurés", { n: (s.required_fields || []).length })}
          </div>
        </td>
        <td>
          <div style="display:flex;align-items:center;gap:0.4rem;flex-wrap:wrap;">
            <span class="mon-source-badge ${escapeHtml(s.source_used)}">${escapeHtml(s.source_used)}</span>
            <code class="mono" style="font-size:0.72rem;padding:0.15rem 0.42rem;background:var(--bg-surface-elevated);color:var(--text-primary);border:1px solid var(--border-subtle);border-radius:4px;">${escapeHtml(s.adapter)}</code>
          </div>
          <a href="${escapeHtml(s.endpoint_url)}" target="_blank" rel="noopener" class="mono" style="font-size:0.72rem;color:var(--text-muted);margin-top:0.4rem;display:inline-block;word-break:break-all;max-width:240px;text-decoration:none;" title="${escapeHtml(s.endpoint_url)}">
            🔗 ${escapeHtml(s.endpoint_url)}
          </a>
        </td>
        <td>
          <div class="mono" style="font-size:1.05rem;font-weight:800;color:var(--text-primary);">${isMeasured ? escapeHtml(pluralRows(s.row_count)) : "–"}</div>
          <div style="margin-top:0.25rem;">${mutBadge}</div>
          <div class="mono" style="font-size:0.68rem;color:var(--text-muted);margin-top:0.25rem;" title="${escapeHtml(s.sha256 || "")}">
            SHA: ${s.sha256 ? `${escapeHtml(s.sha256.substring(0, 10))}...` : "–"}
          </div>
        </td>
        <td>
          <div style="font-size:0.8rem;color:var(--text-secondary);">
            Cadence : <strong>${escapeHtml(String(s.cadence_minutes))} min</strong> (SLA ${escapeHtml(String(s.sla_minutes))}m)
          </div>
          <div style="margin-top:0.25rem;">${dueBadge}</div>
          <div style="font-size:0.72rem;color:var(--text-muted);margin-top:0.35rem;">
            ${t("Mutation :")} ${escapeHtml(formatRelativeTime(s.last_changed_utc))}
          </div>
        </td>
      </tr>`;
  }).join("");
}

/* ============================================================================
   12. API PLAYGROUND, SNIPPETS & ON-DEMAND SWAGGER UI
   ============================================================================ */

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

function renderSnippet(lang) {
  const entry = SNIPPETS[lang];
  if (!entry) return;
  const pre = document.getElementById("devSnippetCode");
  if (pre) pre.textContent = entry.code;
  setText("devSnippetTitle", entry.title);
}

function populatePlaygroundDatasets() {
  const sel = document.getElementById("pgDataset");
  if (!sel || !state.datasets.length) return;
  sel.innerHTML = state.datasets.map(d =>
    `<option value="${escapeHtml(d.dataset)}">${escapeHtml(d.dataset)} — ${escapeHtml(d.title)}</option>`
  ).join("");
  if (state.datasets.some(d => d.dataset === "gold_weather_observations")) {
    sel.value = "gold_weather_observations";
  }
  updatePlaygroundUrlPreview();
}

function buildPlaygroundPath() {
  const dataset = document.getElementById("pgDataset")?.value || "gold_weather_observations";
  const commune = document.getElementById("pgCommune")?.value?.trim() || "";
  const lat = document.getElementById("pgLat")?.value?.trim() || "";
  const lon = document.getElementById("pgLon")?.value?.trim() || "";
  const radius = document.getElementById("pgRadius")?.value?.trim() || "";
  const limit = document.getElementById("pgLimit")?.value?.trim() || "5";

  const params = new URLSearchParams();
  if (commune) params.set("commune", commune);
  if (lat) params.set("lat", lat);
  if (lon) params.set("lon", lon);
  if (radius) params.set("radius_km", radius);
  if (limit) params.set("limit", limit);

  const qs = params.toString();
  return `/v1/data/${encodeURIComponent(dataset)}${qs ? `?${qs}` : ""}`;
}

function updatePlaygroundUrlPreview() {
  setText("pgUrlPreview", buildPlaygroundPath());
}

async function runPlayground() {
  const path = buildPlaygroundPath();
  updatePlaygroundUrlPreview();

  const outEl = document.getElementById("pgOutputCode");
  const headersBox = document.getElementById("pgHeadersBox");
  setText("pgLatencyBadge", "Exécution…");

  const t0 = performance.now();
  try {
    const res = await fetch(path, { signal: AbortSignal.timeout(8000) });
    const ms = Math.round(performance.now() - t0);
    setText("pgLatencyBadge", `HTTP ${res.status} · ${ms} ms`);

    if (headersBox) {
      const headerNames = ["ETag", "Last-Modified", "Cache-Control", "Access-Control-Allow-Origin"];
      headersBox.innerHTML = headerNames.map(name => {
        const val = res.headers.get(name);
        const displayVal =
          val || (name === "Access-Control-Allow-Origin" ? "* (renvoyé sur requête cross-origin)" : "absent");
        return `<div class="pg-header-pill"><span class="pg-header-key">${escapeHtml(name)}</span><span class="pg-header-val">${escapeHtml(displayVal)}</span></div>`;
      }).join("");
    }

    const text = await res.text();
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }

    if (parsed?._meta) {
      setText(
        "pgResultSummary",
        t("Statut {s} · Trust Score {score} · {n} ligne(s) retournée(s) sur {total}", { s: parsed._meta.status, score: parsed._meta.trust_score, n: parsed._meta.row_count, total: parsed._meta.total_matched ?? parsed._meta.row_count })
      );
    } else {
      setText("pgResultSummary", t("Réponse HTTP {s} reçue en {ms} ms.", { s: res.status, ms }));
    }

    if (outEl) {
      outEl.textContent = parsed ? JSON.stringify(parsed, null, 2) : text;
    }
  } catch {
    setText("pgLatencyBadge", "Hors-ligne");
    setText("pgResultSummary", "Serveur FastAPI local non joignable : lancez uv run openlux serve pour exécuter la requête DuckDB en direct.");
    if (headersBox) {
      headersBox.innerHTML = `<span class="pg-header-pill"><span class="pg-header-key">Mode</span><span>Instantané hors-ligne</span></span>`;
    }
    if (outEl) {
      outEl.textContent = JSON.stringify({
        offline: true,
        hint: "Démarrez le serveur local avec : uv run openlux serve",
        endpoint: path,
      }, null, 2);
    }
  }
}

function toggleSwaggerFrame() {
  const container = document.getElementById("swaggerContainer");
  const btn = document.getElementById("toggleSwaggerBtn");
  if (!container) return;

  const nextVisible = container.hidden;
  if (nextVisible && !container.querySelector("iframe")) {
    const iframe = document.createElement("iframe");
    iframe.id = "swaggerFrame";
    iframe.src = "/docs";
    iframe.title = "Console Interactive Swagger UI (OpenAPI 3.1)";
    iframe.style.width = "100%";
    iframe.style.height = "700px";
    iframe.style.border = "none";
    iframe.style.borderRadius = "var(--radius-md)";
    container.appendChild(iframe);
  }
  container.hidden = !nextVisible;

  if (btn) {
    btn.setAttribute("aria-expanded", String(nextVisible));
    btn.textContent = nextVisible ? "Masquer Swagger UI" : "Charger Swagger UI (/docs)";
  }
}

function initPlayground() {
  ["pgDataset", "pgCommune", "pgLat", "pgLon", "pgRadius", "pgLimit"].forEach(id => {
    document.getElementById(id)?.addEventListener("input", updatePlaygroundUrlPreview);
    document.getElementById(id)?.addEventListener("change", updatePlaygroundUrlPreview);
  });

  document.getElementById("pgRunBtn")?.addEventListener("click", runPlayground);
  document.getElementById("toggleSwaggerBtn")?.addEventListener("click", toggleSwaggerFrame);
}

/* ============================================================================
   13. COMMAND PALETTE (⌘K / Ctrl+K)
   ============================================================================ */

function buildCommandItems(query) {
  const q = String(query || "").trim().toLowerCase();
  const items = [];

  const navItems = [
    { group: "Navigation", title: "Aperçu & Jumeau 3D", sub: "Hero, 12 cantons, Bento & Pipeline", action: () => navigateTo("accueil") },
    { group: "Navigation", title: "Catalogue des tables Gold", sub: "Filtres HVD, thèmes UE & licences", action: () => navigateTo("donnees") },
    { group: "Navigation", title: "Centre de Confiance Entreprise", sub: "DPO RGPD, CISO AppSec, SPDX & Sandbox", action: () => navigateTo("confiance") },
    { group: "Navigation", title: "Supervision MLOps & Qualité", sub: "Trust Score, SHA-256 & SLA des flux", action: () => navigateTo("monitoring") },
    { group: "Navigation", title: "API REST, Playground & FastMCP", sub: "DuckDB, Polars, cURL & Swagger UI", action: () => navigateTo("api") },
    { group: "Navigation", title: "Architecture & Décisions (ADR)", sub: "ADR-001 à ADR-008", action: () => navigateTo("decisions") },
    { group: "Navigation", title: "Charte Graphique & Design Tokens", sub: "Couleurs nationales & accessibilité", action: () => navigateTo("charte") },
  ];

  const docItems = [
    { group: "Conformité & Standards UE", title: "Mentions légales, RGPD & Retrait 48h", sub: "legal.html", action: () => { window.location.href = "legal.html"; } },
    { group: "Conformité & Standards UE", title: "Catalogue DCAT-AP 3.0 + HVD (JSON-LD)", sub: "catalog.jsonld", action: () => window.open("catalog.jsonld", "_blank", "noopener") },
    { group: "Conformité & Standards UE", title: "Frictionless Data Package", sub: "datapackage.json", action: () => window.open("datapackage.json", "_blank", "noopener") },
    { group: "Conformité & Standards UE", title: "Flux Atom des nouveautés", sub: "feed.xml", action: () => window.open("feed.xml", "_blank", "noopener") },
  ];

  const actionItems = [
    { group: "Actions & 3D", title: "Basculer le thème (Clair / Sombre)", sub: "Synchronisé avec le champ 3D", action: toggleTheme },
    { group: "Actions & 3D", title: "Jumeau 3D · Territoire (100 communes)", sub: "Maillage géodésique WGS84", action: () => { navigateTo("accueil"); setTwinMode("territory"); } },
    { group: "Actions & 3D", title: "Jumeau 3D · Flux Temps Réel 3D", sub: "Arcs télémétriques transfrontaliers", action: () => { navigateTo("accueil"); setTwinMode("streams"); } },
    { group: "Actions & 3D", title: "Jumeau 3D · Couches Medallion 3D", sub: "Bronze → Silver → Gold", action: () => { navigateTo("accueil"); setTwinMode("medallion"); } },
    { group: "Actions & 3D", title: "Jumeau 3D · HVD UE 2023/138", sub: "Ensembles de données de forte valeur", action: () => { navigateTo("accueil"); setTwinMode("hvd"); } },
  ];

  items.push(...navItems, ...docItems, ...actionItems);

  state.datasets.forEach(d => {
    const colHay = (d.columns || []).map(c => `${c.name} ${c.description || ""}`).join(" ");
    const hvdText = d.hvd ? `${d.hvd} ${HVD_LABELS[d.hvd] || ""}` : "";
    items.push({
      group: "Tables Gold",
      title: d.title,
      sub: `${d.dataset} · ${pluralRows(d.row_count)}`,
      search: `${d.dataset} ${d.title} ${d.domain} ${d.description || ""} ${hvdText} ${colHay}`,
      action: () => openDrawer(d.dataset),
    });
  });

  const geo = window.OPENLUX_GEO;
  if (geo?.communes?.length) {
    const cantons = [...new Set(geo.communes.map(c => c.canton))].sort((a, b) => a.localeCompare(b, "fr"));
    cantons.forEach(c => {
      const count = geo.communes.filter(m => m.canton === c).length;
      items.push({
        group: "12 Cantons du Luxembourg",
        title: t("Canton de {c}", { c }),
        sub: t("{n} communes · Jumeau 3D", { n: count }),
        search: `canton ${c} ${geo.communes.filter(m => m.canton === c).map(m => m.name).join(" ")}`,
        action: () => {
          navigateTo("accueil");
          selectCanton(c);
        },
      });
    });
  }

  if (!q) return items.slice(0, 18);
  return items
    .filter(it => `${it.group} ${it.title} ${it.sub} ${it.search || ""}`.toLowerCase().includes(q))
    .slice(0, 24);
}

function renderCommandResults() {
  const box = document.getElementById("cmdResults");
  if (!box) return;
  const q = document.getElementById("cmdInput")?.value || "";
  const matches = buildCommandItems(q);
  state.cmdMatches = matches;
  if (state.cmdActiveIdx >= matches.length) state.cmdActiveIdx = 0;

  if (!matches.length) {
    box.innerHTML = `<div style="padding:1.5rem;text-align:center;color:var(--text-muted);">${t("Aucun résultat pour « {q} ».", { q: escapeHtml(q) })}</div>`;
    return;
  }

  let currentGroup = "";
  box.innerHTML = matches.map((it, idx) => {
    const hdr = it.group !== currentGroup
      ? `<div class="cmd-group-label">${escapeHtml(it.group)}</div>`
      : "";
    currentGroup = it.group;
    const on = idx === state.cmdActiveIdx;
    return `${hdr}<button type="button" class="cmd-item${on ? " selected" : ""}" data-cmd-idx="${idx}" role="option" aria-selected="${on}">
      <span>${escapeHtml(it.title)}</span>
      <span class="cmd-item-meta">${escapeHtml(it.sub)}</span>
    </button>`;
  }).join("");

  box.querySelectorAll("[data-cmd-idx]").forEach(btn => {
    btn.addEventListener("click", () => {
      const item = state.cmdMatches[Number(btn.dataset.cmdIdx)];
      closeCommandPalette();
      item?.action?.();
    });
  });
}

function openCommandPalette() {
  const backdrop = document.getElementById("cmdBackdrop");
  const input = document.getElementById("cmdInput");
  if (!backdrop) return;
  state.cmdPaletteOpen = true;
  state.cmdActiveIdx = 0;
  backdrop.hidden = false;
  requestAnimationFrame(() => backdrop.classList.add("open"));
  if (input) {
    input.value = "";
    renderCommandResults();
    requestAnimationFrame(() => input.focus());
  }
}

function closeCommandPalette() {
  const backdrop = document.getElementById("cmdBackdrop");
  if (!backdrop || !state.cmdPaletteOpen) return;
  state.cmdPaletteOpen = false;
  backdrop.classList.remove("open");
  backdrop.hidden = true;
  document.getElementById("cmdPaletteBtn")?.focus();
}

function initCommandPalette() {
  document.getElementById("cmdPaletteBtn")?.addEventListener("click", openCommandPalette);
  document.getElementById("cmdCloseBtn")?.addEventListener("click", closeCommandPalette);

  const backdrop = document.getElementById("cmdBackdrop");
  backdrop?.addEventListener("click", e => {
    if (e.target === backdrop) closeCommandPalette();
  });

  const input = document.getElementById("cmdInput");
  input?.addEventListener("input", () => {
    state.cmdActiveIdx = 0;
    renderCommandResults();
  });

  input?.addEventListener("keydown", e => {
    const n = state.cmdMatches.length;
    if (!n) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      state.cmdActiveIdx = (state.cmdActiveIdx + 1) % n;
      renderCommandResults();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      state.cmdActiveIdx = (state.cmdActiveIdx - 1 + n) % n;
      renderCommandResults();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = state.cmdMatches[state.cmdActiveIdx];
      closeCommandPalette();
      item?.action?.();
    }
  });

  window.addEventListener("keydown", e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (state.cmdPaletteOpen) closeCommandPalette();
      else openCommandPalette();
    }
  });
}

/* ============================================================================
   14. SCROLL REVEALS, MAGNETIC BUTTONS, 3D TILT & UTILITIES
   ============================================================================ */

function initVisualEffects() {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  const revealEls = document.querySelectorAll(".reveal, [data-reveal]");
  if (revealEls.length) {
    if (reduced || typeof IntersectionObserver === "undefined") {
      revealEls.forEach(el => el.classList.add("is-visible", "revealed"));
    } else {
      const io = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible", "revealed");
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08 });
      revealEls.forEach(el => io.observe(el));
    }
  }

  if (reduced || !canHover) return;

  document.querySelectorAll(".btn-magnetic").forEach(btn => {
    btn.addEventListener("pointermove", e => {
      const r = btn.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * 0.16;
      const dy = (e.clientY - (r.top + r.height / 2)) * 0.16;
      btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    });
    btn.addEventListener("pointerleave", () => {
      btn.style.transform = "";
    });
  });

  document.addEventListener("pointermove", e => {
    const card = e.target?.closest?.(".tilt-card");
    if (!card) return;
    const r = card.getBoundingClientRect();
    const px = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
    const py = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
    card.style.transform = `perspective(900px) rotateX(${(-py * 4).toFixed(2)}deg) rotateY(${(px * 4).toFixed(2)}deg) translateY(-2px)`;
  });

  document.addEventListener("pointerout", e => {
    const card = e.target?.closest?.(".tilt-card");
    if (card && !card.contains(e.relatedTarget)) {
      card.style.transform = "";
    }
  });
}

function copyText(id, label) {
  const el = document.getElementById(id);
  if (!el) return;
  navigator.clipboard?.writeText(el.textContent).then(() => {
    showToast(t("{l} copié dans le presse-papier !", { l: label }));
  });
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  if (!toast) return;
  const msgEl = toast.querySelector(".toast-msg");
  if (msgEl) msgEl.textContent = msg;
  else toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => toast.classList.remove("show"), 2400);
}

// Expose handlers globally for inline HTML bindings & external triggers
window.navigateTo = navigateTo;
window.openPersonaFlow = openPersonaFlow;
window.selectCanton = selectCanton;
window.setDomainFilter = setDomainFilter;
window.handleSearch = handleSearch;
window.refreshMonitoring = refreshMonitoring;
window.handleMonitoringSearch = handleMonitoringSearch;
window.handleMonitoringStatusFilter = handleMonitoringStatusFilter;
window.openDrawer = openDrawer;
window.closeDrawer = closeDrawer;
window.runPlayground = runPlayground;
window.toggleSwaggerFrame = toggleSwaggerFrame;
window.copyText = copyText;
window.showToast = showToast;
