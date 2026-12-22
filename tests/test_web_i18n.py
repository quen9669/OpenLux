"""Rôle : garde-fou i18n du site (FR/EN/DE) sans réseau ni navigateur.
Entrées/Sorties : lit web/*.html, web/js/*.js ; échoue si un texte français n'a pas de traduction.
Hors-scope : rendu réel (vérifié à la main avec un navigateur).
"""

from __future__ import annotations

import json
import re
from html.parser import HTMLParser
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web"
# legal.html reste en français : texte juridique, à faire valider avant traduction
PAGES = [
    "index.html",
    "entreprises.html",
    "statut.html",
    "secteurs.html",
    "alertes.html",
    "connecteurs.html",
]
LETTERS = re.compile("[A-Za-zÀ-ÿ]{2}")
PLACEHOLDER = re.compile(r"\{\w+\}")


def load_dict() -> dict[str, list[str]]:
    src = (WEB / "js/i18n-dict.js").read_text(encoding="utf-8")
    return json.loads(src[src.index("{", src.index("window.I18N")) : src.rindex("}") + 1])


class Texts(HTMLParser):
    """Textes visibles et attributs lus par js/i18n.js (hors script/style/code/pre)."""

    def __init__(self) -> None:
        super().__init__()
        self.skip: list[str] = []
        self.found: set[str] = set()

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "code", "pre", "textarea"):
            self.skip.append(tag)
        for k, v in attrs:
            meta = k == "content" and ("name", "description") in attrs
            if v and (meta or k in ("placeholder", "aria-label", "title", "alt")):
                self.found.add(" ".join(v.split()))

    def handle_endtag(self, tag):
        if self.skip and self.skip[-1] == tag:
            self.skip.pop()

    def handle_data(self, data):
        text = " ".join(data.split())
        if text and not self.skip and LETTERS.search(text):
            self.found.add(text)


def test_dictionary_entries_are_complete():
    d = load_dict()
    assert len(d) > 300
    for fr, (en, de) in d.items():
        assert fr == fr.strip(), fr
        assert en, f"EN manquant : {fr}"
        assert de or fr == "de", f"DE manquant : {fr}"  # "de" seul : vide voulu (syntaxe allemande)
        for tr in (en, de):
            same = set(PLACEHOLDER.findall(tr)) == set(PLACEHOLDER.findall(fr))
            assert same, f"variables différentes : {fr}"


def test_every_static_french_text_is_translated():
    d = load_dict()
    missing = []
    for page in PAGES:
        p = Texts()
        p.feed((WEB / page).read_text(encoding="utf-8"))
        missing += [f"{page}: {t}" for t in sorted(p.found) if t not in d]
    assert not missing, "textes sans traduction :\n" + "\n".join(missing)


def test_every_dynamic_t_call_is_translated():
    d = load_dict()
    missing = []
    for f in ["js/app.js", "js/luxembourg-3d.js", *PAGES]:
        src = (WEB / f).read_text(encoding="utf-8")
        # t("clé", …) et t(cond ? "a" : "b", …) ; les clés peuvent contenir \n
        call_re = r"(?<![\w.])t\(((?:[^()\"]|\"(?:[^\"\\]|\\.)*\")*?)(?:,\s*\{|\))"
        for call in re.finditer(call_re, src):
            for lit in re.findall(r'"((?:[^"\\]|\\.)*)"', call.group(1)):
                key = json.loads(f'"{lit}"').strip()
                if LETTERS.search(key) and key not in d:
                    missing.append(f"{f}: {key}")
    assert not missing, "t() sans traduction :\n" + "\n".join(missing)


def test_pages_load_dictionary_before_script():
    for page in PAGES:
        html = (WEB / page).read_text(encoding="utf-8")
        order = [html.index(s) for s in ("js/i18n-dict.js", "js/i18n.js")]
        assert order == sorted(order), page
        later = "js/lux-geo.js" if page == "index.html" else "<script>\n"
        assert html.index("js/i18n.js") < html.index(later), page


def test_app_uses_locale_not_hardcoded_fr():
    assert '"fr-FR"' not in (WEB / "js/app.js").read_text(encoding="utf-8")
