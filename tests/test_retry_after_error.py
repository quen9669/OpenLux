"""Rôle : vérifie qu'une source en ERREUR est rejouée sous 60 min, pas après toute sa cadence.
Entrées/Sorties : SourceConfig minimale -> booléen `_is_due`.
Hors-scope : réseau (aucun appel).
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from openlux.cli import _is_due
from openlux.config import SourceConfig


def _src(cadence: int) -> SourceConfig:
    return SourceConfig.model_validate(
        {
            "id": "x",
            "domain": "d",
            "description": "d",
            "semantic_summary": "s",
            "known_limitations": "k",
            "parser": "p",
            "cadence_minutes": cadence,
            "sla_minutes": cadence,
            "license_spdx": "CC0-1.0",
            "data_origin": "official",
            "primary": {"url": "https://example.test"},
        }
    )


def test_error_retried_within_hour() -> None:
    last = (datetime.now(UTC) - timedelta(minutes=90)).isoformat()
    assert _is_due(_src(525600), last, "ERROR")
    assert not _is_due(_src(525600), last, "GOOD")
