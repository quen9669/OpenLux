"""Rôle : Parser des réglementations routières permanentes (CITA, DATEX II v3).
Entrées/Sorties : Reçoit le XML en octets, produit un dict par arrêté (tracé GeoJSON, règles JSON).
Hors-scope : Ne concerne pas les chantiers (temporaires) ; aucun appel réseau.
"""

from __future__ import annotations

import json
import xml.etree.ElementTree as ET
from collections.abc import Callable

from openlux.core.parsers import _XSI, _f, _utc, _x


def _name(el: ET.Element) -> str:
    return el.tag.split("}")[-1]


def _val(el: ET.Element, tag: str) -> str | None:
    """Premier texte `value` du sous-élément `tag` (champs multilingues DATEX v3)."""
    sub = next((e for e in el.iter() if _name(e) == tag), None)
    return _x(sub, "value") if sub is not None else None


def _line(order: ET.Element) -> str | None:
    """Premier tracé WGS84 de l'arrêté (lon lat alt…) en GeoJSON, altitude retirée."""
    pos = next((e.text for e in order.iter() if _name(e) == "posList" and e.text), None)
    v = pos.split() if pos else []
    pts = [[round(float(v[i]), 5), round(float(v[i + 1]), 5)] for i in range(0, len(v) - 2, 3)]
    return (
        json.dumps({"type": "LineString", "coordinates": pts}, separators=(",", ":"))
        if pts
        else None
    )


def _rule(reg: ET.Element) -> dict:
    kind = next((e for e in reg if _name(e) == "typeOfRegulation"), None)
    cond = next((e for e in reg if _name(e) == "condition"), None)
    leaves = (
        []
        if cond is None
        else [(_name(e), e.text.strip()) for e in cond.iter() if e.text and e.text.strip()]
    )
    return {
        "type": (kind.attrib.get(_XSI, "").split(":")[-1] if kind is not None else None),
        "value": _x(kind, "numericalValue") or _x(kind, "accessRestrictionType")
        if kind is not None
        else None,
        "conditions": [f"{k}={v}" for k, v in leaves],
    }


def cita_traffic_regulations(raw: bytes) -> list[dict]:
    """Parse les arrêtés de circulation permanents (tunnels, ponts, vitesses, dépassement)."""
    out = []
    for o in (e for e in ET.fromstring(raw).iter() if _name(e) == "trafficRegulationOrder"):
        rules = [_rule(e) for e in o.iter() if _name(e) == "trafficRegulation"]
        line = _line(o)
        c = json.loads(line)["coordinates"] if line else []
        out.append(
            {
                "order_id": o.attrib.get("id"),
                "version": o.attrib.get("version"),
                "description": _val(o, "description"),
                "authority": _val(o, "issuingAuthority"),
                "status": _x(o, "status"),
                "valid_from_utc": _utc(_x(o, "overallStartTime")),
                "road_number": _x(o, "roadNumber"),
                "road_name": _x(o, "roadName"),
                "item_type": _x(o, "type"),
                "item_name": _x(o, "name"),
                "length_m": _f(_x(o, "lengthAffected")),
                "rule_types": " ; ".join(sorted({r["type"] for r in rules if r["type"]})) or None,
                "rules": json.dumps(rules, ensure_ascii=False, separators=(",", ":")),
                "geometry": line,
                "lat": c[len(c) // 2][1] if c else None,
                "lon": c[len(c) // 2][0] if c else None,
            }
        )
    return [r for r in out if r["order_id"]]


REGULATION_PARSERS: dict[str, Callable[[bytes], list[dict]]] = {
    "cita_traffic_regulations": cita_traffic_regulations,
}
