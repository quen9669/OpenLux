"""Rôle : Parser CAP-LU (alertes LU-Alert publiées sur data.public.lu) vers une ligne par alerte.
Entrées/Sorties : Reçoit un fichier XML CAP en octets ; produit un dict factuel (sans description).
Hors-scope : Polygones de zone et textes éditoriaux (Factual-Only) ; aucun appel réseau.
"""

from __future__ import annotations

import xml.etree.ElementTree as ET
from collections.abc import Callable

from openlux.core.parsers import _utc, _x


def lu_alert_cap(raw: bytes) -> list[dict]:
    """Parse une alerte LU-Alert (CAP-LU 1.0) : métadonnées et titre, version française."""
    root = ET.fromstring(raw)
    infos = [e for e in root if e.tag.endswith("}info")]
    info = next((i for i in infos if (_x(i, "language") or "").startswith("fr")), None)
    if info is None:
        return []
    par = {
        _x(p, "valueName").rsplit(":", 1)[-1]: _x(p, "value")
        for p in info
        if p.tag.endswith("}parameter")
    }
    return [
        {
            "alert_id": _x(root, "identifier"),
            "sent_utc": _utc(_x(root, "sent")),
            "status": _x(root, "status"),
            "msg_type": _x(root, "msgType"),
            "category": _x(info, "category"),
            "event": _x(info, "event"),
            "event_code": _x(info.find("{*}eventCode"), "value"),
            "severity": _x(info, "severity"),
            "headline": (_x(info, "headline") or "")[:140],
            "effective_utc": _utc(_x(info, "effective")),
            "expires_utc": _utc(_x(info, "expires")),
            "zone_name": par.get("zone-name"),
            "cell_broadcast_level": par.get("cb-eu-level"),
            "observed_at": _utc(_x(root, "sent")),
        }
    ]


CAP_PARSERS: dict[str, Callable[[bytes], list[dict]]] = {"lu_alert_cap": lu_alert_cap}
