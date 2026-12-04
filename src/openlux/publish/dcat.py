"""Rôle : Catalogue DCAT-AP 3.0 (+ HVD) en JSON-LD, moissonnable (data.europa.eu).
Entrées/Sorties : build_catalog() + config/catalog.toml -> dict JSON-LD.
Hors-scope : Aucune valeur inventée : sans licence unique, la distribution porte une dct:rights.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from openlux.config import load_catalog_config
from openlux.publish.opendata_lu import build_catalog

_EU = "http://publications.europa.eu/resource/authority/"
_RAW = "https://raw.githubusercontent.com/quen9669/OpenLux/main/data/gold"
_HVD_LAW = {"@id": "http://data.europa.eu/eli/reg_impl/2023/138/oj"}
_IANA = "https://www.iana.org/assignments/media-types/"
_CONTEXT = {
    "dcat": "http://www.w3.org/ns/dcat#", "dct": "http://purl.org/dc/terms/",
    "foaf": "http://xmlns.com/foaf/0.1/", "vcard": "http://www.w3.org/2006/vcard/ns#",
    "dcatap": "http://data.europa.eu/r5r/", "rdfs": "http://www.w3.org/2000/01/rdf-schema#",
    "xsd": "http://www.w3.org/2001/XMLSchema#", "@language": "fr",
}  # fmt: skip
# POURQUOI : seules ces deux licences ont un code NAL UE vérifié ; les autres pointent vers SPDX
_LICENCE_NAL = {"CC-BY-4.0": "CC_BY_4_0", "CC0-1.0": "CC0"}
# (extension d'export API, format NAL, type IANA)
_FORMATS = (("csv", "CSV", "text/csv"), ("geojson", "GEOJSON", "application/geo+json"))


def _licence(spdx: str) -> dict[str, str]:
    code = _LICENCE_NAL.get(spdx)
    return {"@id": f"{_EU}licence/{code}" if code else f"https://spdx.org/licenses/{spdx}"}


def _rights(d: dict[str, Any]) -> dict[str, Any]:
    """dct:license si une licence couvre toutes les lignes, sinon dct:rights explicite."""
    lic = sorted({s["license_spdx"] for s in d["sources"]})
    if len(lic) == 1 and lic[0] != "unspecified":
        return {"dct:license": _licence(lic[0])}
    label = "Licence propre à chaque ligne, voir source_id : " + (", ".join(lic) or "inconnue")
    rights = {"dct:rights": {"@type": "dct:RightsStatement", "rdfs:label": label}}
    # POURQUOI : DCAT-AP HVD exige dct:license ; un mélange CC0 + CC-BY se rediffuse sous CC-BY 4.0
    # (CC0 n'impose rien). Tout autre mélange (ODbL, etalab, unspecified) reste sans licence unique.
    if set(lic) == {"CC0-1.0", "CC-BY-4.0"}:
        return {"dct:license": _licence("CC-BY-4.0")} | rights
    return rights


def _distributions(d: dict[str, Any], base: str | None, gold: Path) -> list[dict[str, Any]]:
    name, hvd = d["dataset"], {"dcatap:applicableLegislation": _HVD_LAW} if d["hvd"] else {}
    common = _rights(d) | hvd | {"@type": "dcat:Distribution"}
    out = [
        common
        | {
            "dct:title": f"{d['title']} (Parquet)",
            "dcat:accessURL": {"@id": f"{_RAW}/{name}.parquet"},
            "dcat:downloadURL": {"@id": f"{_RAW}/{name}.parquet"},
            "dct:format": {"@id": f"{_EU}file-type/PARQUET"},
            "dcat:mediaType": {"@id": f"{_IANA}application/vnd.apache.parquet"},
            "dcat:byteSize": {
                "@value": str((gold / f"{name}.parquet").stat().st_size),
                "@type": "xsd:nonNegativeInteger",
            },
        }  # fmt: skip
    ]
    geo = {"lat", "lon"} <= {c["name"] for c in d["columns"]}
    for ext, fmt, mt in _FORMATS if base else ():
        if ext == "geojson" and not geo:
            continue  # POURQUOI : pas de GeoJSON pour une table sans coordonnées
        url = {"@id": f"{base}v1/exports/{name}.{ext}"}
        out.append(common | {"dct:title": f"{d['title']} ({fmt})", "dcat:accessURL": url,
                             "dcat:downloadURL": url,
                             "dct:format": {"@id": f"{_EU}file-type/{fmt}"},
                             "dcat:mediaType": {"@id": _IANA + mt},
                             "dcat:accessService": {"@id": f"{base}v1"}})  # fmt: skip
    return out


def _dataset(d: dict[str, Any], cat: dict, uri: str, base: str | None, gold: Path) -> dict:
    meta, cov = cat["catalog"], d["coverage"] or {}
    ds: dict[str, Any] = {
        "@id": f"{uri}/dataset/{d['dataset']}", "@type": "dcat:Dataset",
        "dct:identifier": d["dataset"], "dct:title": d["title"],
        "dct:description": d["description"] or d["title"],
        "dcat:theme": [{"@id": f"{_EU}data-theme/{t}"} for t in d["themes"]],
        "dcat:keyword": [d["domain"], *d["standards"]],
        "dct:publisher": {"@id": f"{uri}/publisher"},
        "dct:spatial": {"@id": f"{_EU}country/{meta['spatial']}"},
        "dct:language": {"@id": f"{_EU}language/{meta['language']}"},
        "dct:provenance": {"@type": "dct:ProvenanceStatement", "rdfs:label": "Sources : "
                           + ", ".join(f"{s['source_id']} ({s['url']})" for s in d["sources"])},
        "dcat:distribution": _distributions(d, base, gold),
    }  # fmt: skip
    if d["frequency"]:
        ds["dct:accrualPeriodicity"] = {"@id": f"{_EU}frequency/{d['frequency']}"}
    if d["last_collected_utc"]:
        ds["dct:modified"] = {"@value": d["last_collected_utc"][:10], "@type": "xsd:date"}
    if cov.get("from"):
        ds["dct:temporal"] = {"@type": "dct:PeriodOfTime", "dcat:startDate": cov["from"][:10],
                              "dcat:endDate": cov["to"][:10]}  # fmt: skip
    if d["hvd"]:
        ds["dcatap:applicableLegislation"] = _HVD_LAW
        ds["dcatap:hvdCategory"] = {"@id": cat["hvd"][d["hvd"]]}
    if meta["contact_email"]:
        mail = {"@id": f"mailto:{meta['contact_email']}"}
        ds["dcat:contactPoint"] = {"@type": "vcard:Kind", "vcard:fn": meta["publisher"],
                                   "vcard:hasEmail": mail}  # fmt: skip
    return ds


def generate_dcat(gold_dir: Path = Path("data/gold"), base: str | None = None) -> dict[str, Any]:
    """dcat:Catalog complet. base = URL publique du site (défaut : OPENLUX_PUBLIC_URL)."""
    base = base or os.getenv("OPENLUX_PUBLIC_URL") or None
    base = base and base.rstrip("/") + "/"
    cat, data = load_catalog_config(), build_catalog(gold_dir)
    meta = cat["catalog"]
    uri = (base or meta["homepage"]).rstrip("/")
    out: dict[str, Any] = {
        "@context": _CONTEXT, "@id": f"{uri}/catalog", "@type": "dcat:Catalog",
        "dct:title": meta["title"], "dct:description": meta["description"],
        "dct:publisher": {"@id": f"{uri}/publisher", "@type": "foaf:Agent",
                          "foaf:name": meta["publisher"]},
        "foaf:homepage": {"@id": meta["homepage"]},
        "dct:language": {"@id": f"{_EU}language/{meta['language']}"},
        "dct:spatial": {"@id": f"{_EU}country/{meta['spatial']}"},
        "dcat:keyword": meta["keywords"],
        "dcat:themeTaxonomy": {"@id": f"{_EU}data-theme"},
        "dcat:dataset": [_dataset(d, cat, uri, base, gold_dir) for d in data],
    }  # fmt: skip
    if base:
        out["dcat:service"] = {
            "@id": f"{base}v1", "@type": "dcat:DataService", "dct:title": "API REST OpenLux Hub",
            "dcat:endpointURL": {"@id": f"{base}v1"},
            "dcat:endpointDescription": {"@id": f"{base}openapi.json"},
            "dcat:servesDataset": [{"@id": f"{uri}/dataset/{d['dataset']}"} for d in data],
            "dcatap:applicableLegislation": _HVD_LAW,
        }  # fmt: skip
    return out
