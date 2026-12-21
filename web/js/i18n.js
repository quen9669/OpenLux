/* i18n minimal : le français reste dans le HTML ; pour EN/DE, js/i18n-dict.js donne {texte FR: [EN, DE]}.
   Les textes sont remplacés au chargement, puis à chaque ajout dans le DOM. Exposé : t(texte, vars), LOCALE. */
(() => {
  const LANGS = { fr: "Français", en: "English", de: "Deutsch" };
  const LOCALES = { fr: "fr-FR", en: "en-GB", de: "de-DE" };
  const asked = new URLSearchParams(location.search).get("lang");
  if (LANGS[asked]) localStorage.setItem("openlux_lang", asked);
  const stored = localStorage.getItem("openlux_lang") || navigator.language.slice(0, 2);
  const lang = LANGS[stored] ? stored : "fr";
  const idx = { en: 0, de: 1 }[lang];
  const norm = s => s.replace(/\s+/g, " ").trim();
  // POURQUOI : clés sans espaces de bord (HTML : espaces/retours repliés ; t() : texte exact) ; les espaces de bord de l'appelant sont conservés
  const tr = fr => {
    const d = window.I18N || {}, v = (d[fr.trim()] || d[norm(fr)] || [])[idx];
    return v != null ? fr.replace(/\S(?:[\s\S]*\S)?/, () => v) : fr;
  };
  window.LOCALE = LOCALES[lang];
  window.t = (fr, vars = {}) => Object.entries(vars).reduce((s, [k, v]) => s.split(`{${k}}`).join(v), tr(fr));
  document.documentElement.lang = lang;

  const SKIP = "script,style,code,pre,textarea";
  const text = n => {
    const v = tr(n.nodeValue);
    if (v !== n.nodeValue && !n.parentElement?.closest(SKIP)) n.nodeValue = v;
  };
  const attrs = el => ["placeholder", "aria-label", "title", "alt"].forEach(a => el.hasAttribute?.(a) && el.setAttribute(a, tr(el.getAttribute(a))));
  const apply = node => {
    if (node.nodeType === 3) return text(node);
    if (node.nodeType !== 1) return;
    [node, ...node.querySelectorAll("[placeholder],[aria-label],[title],[alt]")].forEach(attrs);
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) text(n);
  };

  if (idx !== undefined) {
    document.title = tr(document.title);
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.content = tr(meta.content);
    apply(document.body);
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(apply))).observe(document.body, { childList: true, subtree: true });
  }

  const sel = document.createElement("select");
  sel.className = "lang-sel";
  sel.setAttribute("aria-label", "Langue · Language · Sprache");
  sel.innerHTML = Object.entries(LANGS).map(([c, n]) => `<option value="${c}" lang="${c}"${c === lang ? " selected" : ""}>${n}</option>`).join("");
  sel.onchange = () => { localStorage.setItem("openlux_lang", sel.value); location.href = location.pathname + location.hash; };
  const bar = document.querySelector(".header-actions");
  if (bar) bar.prepend(sel);
  else { sel.classList.add("lang-fixed"); document.body.prepend(sel); }
})();
