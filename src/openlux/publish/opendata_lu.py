"""Rôle : Catalogue factuel des tables Gold (API, site, Data Package) et écriture des métadonnées.
Entrées/Sorties : data/gold/*.parquet + config/sources.toml + config/catalog.toml -> JSON.
Hors-scope : Aucun chiffre saisi à la main : volumes, couverture, sources et fréquence sont mesurés.
"""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
from typing import Any

import duckdb

from openlux.config import load_catalog_config, load_sources_config
from openlux.core.gold import gold_source_ids
from openlux.publish.community import write_data_catalog

_TIME_COLS = (
    "observed_at_utc", "hour_utc", "context_date", "reference_month", "reference_year",
    "holiday_date", "start_time_utc", "start_utc", "filing_date", "published_at_utc",
    "collected_at_utc",
)  # fmt: skip


def _infer_type(duck_type: str) -> str:
    t = duck_type.upper()
    if "INT" in t:
        return "integer"
    if any(k in t for k in ("DOUBLE", "FLOAT", "DECIMAL", "NUMERIC")):
        return "number"
    if "BOOL" in t:
        return "boolean"
    return "datetime" if "TIMESTAMP" in t else ("date" if "DATE" in t else "string")


def _source_card(sid: str, src: Any) -> dict[str, Any]:
    return {
        "source_id": sid,
        "description": src.description,
        "url": src.primary.url.split("?")[0],
        "license_spdx": src.license_spdx,
        "data_origin": src.data_origin,
        "commercial_use_safe": src.commercial_use_safe,
        "known_limitations": src.known_limitations,
    }


def _frequency(minutes: int | None) -> str | None:
    """Fréquence de mise à jour OpenLux (code NAL UE) déduite de la cadence de collecte."""
    if minutes is None:
        return None
    steps = ((15, "UPDATE_CONT"), (60, "HOURLY"), (1440, "DAILY"), (10080, "WEEKLY"))
    return next((code for lim, code in steps if minutes <= lim), "MONTHLY")


def _describe(con: duckdb.DuckDBPyConnection, p: Path, sources: dict, cat: dict) -> dict[str, Any]:
    q = f"read_parquet('{p.as_posix()}')"
    cols = con.execute(f"DESCRIBE SELECT * FROM {q}").fetchall()
    names = [c[0] for c in cols]
    tc = next((c for c in _TIME_COLS if c in names), None)
    cov = (
        con.execute(f"SELECT MIN({tc})::VARCHAR, MAX({tc})::VARCHAR FROM {q}").fetchone()
        if tc
        else None
    )
    last = "MAX(collected_at_utc)::VARCHAR" if "collected_at_utc" in names else "NULL"
    n, last_c = con.execute(f"SELECT COUNT(*), {last} FROM {q}").fetchone()
    sids = gold_source_ids(con, p)  # POURQUOI : tables dérivées -> provenance des parentes
    info = cat["tables"].get(p.stem, {})
    words = cat["columns"] | info.get("columns", {})  # POURQUOI : le sens propre à la table prime
    srcs = [src for s in sids if (src := sources.get(s))]
    return {
        "dataset": p.stem,
        "title": info.get("title", p.stem),
        "domain": info.get("domain", "Autre"),
        "description": info.get("description", ""),
        "themes": info.get("themes", []),
        "hvd": info.get("hvd"),
        "frequency": _frequency(min((s.cadence_minutes for s in srcs), default=None)),
        # POURQUOI : répond à « usage au travail ? » sans ouvrir chaque source
        "licenses": sorted({s.license_spdx for s in srcs}),
        # POURQUOI : licence « unspecified » = droit de réutilisation non établi, jamais « permis »
        "commercial_use_safe": bool(srcs)
        and all(s.commercial_use_safe and s.license_spdx != "unspecified" for s in srcs),
        "row_count": n,
        "time_column": tc,
        "coverage": {"from": cov[0], "to": cov[1]} if cov else None,
        "last_collected_utc": last_c,
        "standards": info.get("standards", []),
        "columns": [
            {"name": c[0], "type": str(c[1])}
            | dict(zip(("description", "unit"), words.get(c[0], ("", "")), strict=True))
            for c in cols
        ],
        "sources": [_source_card(s.id, s) for s in srcs],
    }


def build_catalog(gold_dir: Path = Path("data/gold")) -> list[dict[str, Any]]:
    """Catalogue mesuré de chaque table Gold (ordre de config/catalog.toml)."""
    sources, cat = load_sources_config(), load_catalog_config()
    order = list(cat["tables"])
    paths = sorted(
        gold_dir.glob("gold_*.parquet"),
        key=lambda p: (p.stem not in order, order.index(p.stem) if p.stem in order else 0, p.stem),
    )
    with duckdb.connect() as con:
        return [_describe(con, p, sources, cat) for p in paths]


def generate_datapackage(gold_dir: Path = Path("data/gold")) -> dict[str, Any]:
    resources = [
        {
            "name": d["dataset"],
            "title": d["title"],
            "description": d["description"],
            "path": f"{d['dataset']}.parquet",
            "format": "parquet",
            "mediatype": "application/vnd.apache.parquet",
            "compression": "zstd",
            "row_count": d["row_count"],
            "sha256": hashlib.sha256(
                (gold_dir / f"{d['dataset']}.parquet").read_bytes()
            ).hexdigest(),
            "licenses": sorted({s["license_spdx"] for s in d["sources"]}),
            "sources": [{"title": s["source_id"], "path": s["url"]} for s in d["sources"]],
            "schema": {
                "fields": [
                    {
                        "name": c["name"],
                        "type": _infer_type(c["type"]),
                        "description": c["description"],
                        "unit": c["unit"],  # POURQUOI : extension (Table Schema n'a pas d'unité)
                    }
                    for c in d["columns"]
                ]
            },
        }
        for d in build_catalog(gold_dir)
    ]
    meta = load_catalog_config()["catalog"]
    return {
        "profile": "tabular-data-package",
        "name": "openlux-hub-gold",
        "title": meta["title"],
        "description": meta["description"],
        "homepage": meta["homepage"],
        "spatial": {"country": "LU"},
        "resources": resources,
    }


def write_site_catalog(
    gold_dir: Path = Path("data/gold"),
    site_dir: Path = Path("web"),
    doc: Path = Path("docs/DATA_CATALOG.md"),
) -> Path:
    """Instantané du catalogue pour le site statique et docs/DATA_CATALOG.md (mêmes chiffres)."""
    out, cat = site_dir / "data" / "catalog.json", build_catalog(gold_dir)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(cat, ensure_ascii=False, indent=1), encoding="utf-8")
    write_data_catalog(cat, doc)
    return out


def publish_to_data_public_lu(
    dry_run: bool = True, gold_dir: Path = Path("data/gold")
) -> dict[str, Any]:
    """Écrit datapackage.json et catalog.jsonld ; la publication distante n'est pas implémentée."""
    from openlux.publish.dcat import generate_dcat

    dp, dcat = generate_datapackage(gold_dir), generate_dcat(gold_dir)
    dp_path, dcat_path = gold_dir / "datapackage.json", gold_dir / "catalog.jsonld"
    dp_path.write_text(json.dumps(dp, indent=2, ensure_ascii=False), encoding="utf-8")
    dcat_path.write_text(json.dumps(dcat, indent=2, ensure_ascii=False), encoding="utf-8")
    has_key = bool(os.getenv("DATA_PUBLIC_LU_API_KEY"))
    return {
        "status": "METADATA_WRITTEN" if dry_run or not has_key else "NOT_IMPLEMENTED",
        "dry_run": dry_run,
        "resources_count": len(dp["resources"]),
        "datapackage_path": str(dp_path),
        "dcat_path": str(dcat_path),
    }
