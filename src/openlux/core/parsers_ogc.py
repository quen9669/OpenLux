"""Rôle : Parser générique OGC API Features (features.geoportail.lu) vers des lignes plates.
Entrées/Sorties : Reçoit une page GeoJSON en octets et produit un dict par feature (WGS84).
Hors-scope : Pagination (le serveur plafonne à 2000 par page) et reprojection ; aucun appel réseau.
"""

from __future__ import annotations

import json
import re
from collections.abc import Callable

from openlux.core.parsers import _j

_NAME_KEYS = ("name", "nom", "NOM_GARE", "title_fr", "dénominat", "LOCALITE", "commune")


def _pts(c) -> list[tuple[float, float]]:
    """Aplatit récursivement des coordonnées GeoJSON en points (lon, lat)."""
    if not isinstance(c, list) or not c:
        return []
    return [(c[0], c[1])] if isinstance(c[0], int | float) else [q for s in c for q in _pts(s)]


def ogc_features(raw: bytes) -> list[dict]:
    """Parse une page OGC API Features en lignes génériques (id, nom, position, propriétés JSON)."""
    d = _j(raw)
    href = next((ln["href"] for ln in d.get("links", []) if ln.get("rel") == "self"), "")
    cid = (re.search(r"/collections/(.+?)/items", href) or [None, ""])[1]
    out = []
    for f in d.get("features", []):
        g, p = f.get("geometry") or {}, dict(f.get("properties") or {})
        pts = _pts(g.get("coordinates"))
        if not pts:
            continue  # POURQUOI : sans géométrie, pas de position : on ne l'invente pas
        p.pop("pygeoapi_id", None)
        xs, ys = [x for x, _ in pts], [y for _, y in pts]
        out.append(
            {
                "collection_id": cid,
                "feature_id": str(f.get("id")),
                "name": next((str(p[k]) for k in _NAME_KEYS if p.get(k)), None),
                "geometry_type": g.get("type"),
                # POURQUOI : centre de l'emprise pour lignes et polygones (position indicative)
                "lat": (min(ys) + max(ys)) / 2,
                "lon": (min(xs) + max(xs)) / 2,
                "properties": json.dumps(p, ensure_ascii=False, default=str),
            }
        )
    return out


OGC_PARSERS: dict[str, Callable[[bytes], list[dict]]] = {"ogc_features": ogc_features}
