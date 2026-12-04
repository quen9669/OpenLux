"""Rôle : Vues publiques dérivées du catalogue mesuré : docs/DATA_CATALOG.md et flux Atom.
Entrées/Sorties : Catalogue (build_catalog) + registre des sources -> Markdown et XML Atom.
Hors-scope : Aucune valeur saisie à la main ; aucune écriture hors du fichier demandé.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from openlux.config import load_sources_config

_HEAD = """# Catalogue des données OpenLux

> Fichier **généré** par `openlux run` et `openlux publish` à partir de `data/gold/*.parquet`
> et `config/sources.toml` : ne pas l'éditer à la main. Dernière collecte mesurée : {stamp} UTC.
> Version vivante : `GET /v1/datasets` et le site `/`. Domaines écartés faute de source fiable :
> [BACKLOG.md](BACKLOG.md#domaines-sans-source-fiable-retirés).

## {n} tables Gold

| Table | Titre | Domaine | Lignes | Couverture | Sources | Licences |
| :--- | :--- | :--- | ---: | :--- | :--- | :--- |
"""
_SRC_HEAD = """
## Registre des {n} sources

| Source | Domaine | Nature | Licence | URL primaire | Backup | Limites connues |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
"""


def _cell(*vals: Any) -> str:
    v = ", ".join(str(x) for x in vals if x not in (None, ""))
    return (v or "—").replace("|", "\\|").replace("\n", " ")


def _row(cells: list[str]) -> str:
    return "| " + " | ".join(cells) + " |\n"


def data_catalog_md(catalog: list[dict[str, Any]], sources: dict[str, Any]) -> str:
    stamp = max((d["last_collected_utc"] or "" for d in catalog), default="")[:16] or "—"
    tables = [
        [f"`{d['dataset']}`", _cell(d["title"]), d["domain"], f"{d['row_count']:,}"]
        + [f"{d['coverage']['from']} → {d['coverage']['to']}" if d["coverage"] else "—"]
        + [_cell(*(f"`{s['source_id']}`" for s in d["sources"]))]
        + [_cell(*sorted({s["license_spdx"] for s in d["sources"]}))]
        for d in catalog
    ]
    srcs = [
        [f"`{s.id}`", s.domain, s.data_origin, s.license_spdx, s.primary.url.split("?")[0]]
        + [s.backup.url.split("?")[0] if s.backup else "—", _cell(s.known_limitations)]
        for s in sources.values()
    ]
    return (
        _HEAD.format(stamp=stamp, n=len(catalog))
        + "".join(map(_row, tables))
        + _SRC_HEAD.format(n=len(sources))
        + "".join(map(_row, srcs))
    )


def write_data_catalog(catalog: list[dict[str, Any]], out: Path) -> Path | None:
    # POURQUOI : dans l'image du collecteur, docs/DATA_CATALOG.md est un lien vers le volume data/
    if not out.parent.exists():
        return None
    out.write_text(data_catalog_md(catalog, load_sources_config()), encoding="utf-8")
    return out


def _iso(ts: str) -> str:
    return ts[:19].replace(" ", "T") + "Z"  # POURQUOI : collected_at_utc est déjà en UTC


def _entry(d: dict[str, Any], base: str) -> str:
    url, srcs = f"{base}#dataset/{d['dataset']}", ", ".join(s["source_id"] for s in d["sources"])
    return (
        f'<entry><id>{url}</id><title>{escape(d["title"])}</title><link href="{url}"/>'
        f"<updated>{_iso(d['last_collected_utc'])}</updated>"
        f"<summary>{d['row_count']} lignes ; sources : {escape(srcs or '—')}</summary></entry>"
    )


def atom_feed(catalog: list[dict[str, Any]], base: str) -> str | None:
    """Une entrée par table : date = dernière collecte mesurée (jamais l'horloge locale)."""
    items = sorted(
        (d for d in catalog if d["last_collected_utc"]), key=lambda d: d["last_collected_utc"]
    )
    if not items:
        return None  # POURQUOI : pas de date inventée pour un flux vide
    base = escape(base)
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">'
        f"<id>{base}</id><title>OpenLux : nouveautés des jeux de données</title>"
        f'<link rel="self" href="{base}feed.xml"/><link href="{base}"/>'
        f"<updated>{_iso(items[-1]['last_collected_utc'])}</updated>"
        "<author><name>OpenLux Hub</name></author>"
        + "".join(_entry(d, base) for d in reversed(items))
        + "</feed>"
    )
