"""Rôle : santé et vitrine du collecteur (contrat /health et /vitrine.json) + ping heartbeat.
Entrées/Sorties : payload de monitoring -> dicts JSON ; HEALTHCHECKS_URL -> ping HTTP.
Hors-scope : aucune alerte envoyée (règle R-26 : seule la supervision notifie).
"""

from __future__ import annotations

import os
from datetime import UTC, datetime, timedelta
from typing import Any

import httpx

# POURQUOI : tick de 5 min ; 2 h sans aucune vérification = collecteur à l'arrêt
MAX_SILENCE = timedelta(hours=2)


def build_health(payload: dict[str, Any], version: str) -> dict[str, Any]:
    now = datetime.now(UTC)
    items = payload["sources"]
    checks = [
        {
            "nom": i["source_id"],
            "etat": {"GOOD": "en_service", "UNCHANGED": "en_service"}.get(i["status"], "degrade"),
            **({"detail": i["error_message"]} if i["error_message"] else {}),
        }
        for i in items
    ]
    stamps = [datetime.fromisoformat(i["last_checked_utc"]) for i in items if i["last_checked_utc"]]
    # POURQUOI : sans aucune vérification enregistrée, on n'invente pas un état sain
    if not stamps or now - max(stamps).astimezone(UTC) > MAX_SILENCE:
        etat = "arrete"
    elif any(c["etat"] == "degrade" for c in checks):
        etat = "degrade"
    else:
        etat = "en_service"
    return {
        "app": "OpenLux",
        "code": "openlux",
        "etat": etat,
        "version": version,
        "verifie_le": now.isoformat(),
        "controles": checks,
    }


def build_vitrine(payload: dict[str, Any]) -> dict[str, Any]:
    k = payload["kpis"]
    return {
        "app": "OpenLux",
        "code": "openlux",
        "chiffres": [
            {"libelle": "Sources suivies", "valeur": k["total_sources"]},
            {"libelle": "Sources saines", "valeur": k["healthy_count"]},
            {"libelle": "Sources en erreur", "valeur": k["error_count"]},
            {"libelle": "Lignes collectées", "valeur": k["total_rows_collected"]},
            {"libelle": "Trust Score moyen", "valeur": k["average_trust_score"]},
        ],
        "maj": payload["checked_at_utc"],
    }


def ping_heartbeat(ok: bool) -> None:
    """Healthchecks.io : ping succès, ou /fail. Absent ou en échec réseau : sans effet (R-26)."""
    if not (url := os.environ.get("HEALTHCHECKS_URL")):
        return
    try:
        httpx.get(url.rstrip("/") + ("" if ok else "/fail"), timeout=10)
    except httpx.HTTPError:
        pass
