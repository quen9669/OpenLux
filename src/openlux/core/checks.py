"""Rôle : Contrôles qualité transverses (validité dbt, chute de volume, champs requis, âge réel).
Entrées/Sorties : Lit dbt_project/target/*.json, les tables Gold DuckDB et les payloads Bronze.
Hors-scope : Ne calcule pas le Trust Score (core/quality.py) et n'écrit rien.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from statistics import median

import duckdb

from openlux.config import QualityConfig
from openlux.core.collector import CollectorResult

TARGET = Path("dbt_project/target")


def _gold_sources(
    con: duckdb.DuckDBPyConnection, model: str, cache: dict[str, list[str]]
) -> list[str]:
    if model not in cache:
        try:
            # POURQUOI : `model` vient du manifest dbt (gold_*), jamais d'une entrée utilisateur
            sql = f'SELECT DISTINCT source_id FROM "{model}"'
            cache[model] = [r[0] for r in con.execute(sql).fetchall()]
        except duckdb.Error:
            cache[model] = []  # table sans source_id (ex. contexte quotidien dérivé)
    return cache[model]


def dbt_validity_by_source(
    con: duckdb.DuckDBPyConnection, target: Path = TARGET
) -> dict[str, tuple[float, list[str]]]:
    """% de nœuds dbt réussis touchant chaque source (via ses tables gold_*), et ceux en échec."""
    try:
        results = json.loads((target / "run_results.json").read_text(encoding="utf-8"))["results"]
        nodes = json.loads((target / "manifest.json").read_text(encoding="utf-8"))["nodes"]
    except (OSError, ValueError, KeyError):
        return {}
    tally: dict[str, tuple[int, int, list[str]]] = {}
    cache: dict[str, list[str]] = {}
    for r in results:
        uid, node = r["unique_id"], nodes.get(r["unique_id"], {})
        deps = [uid] if uid.startswith("model.") else node.get("depends_on", {}).get("nodes", [])
        models = {d.rsplit(".", 1)[-1] for d in deps if d.startswith("model.")}
        ok = r["status"] in ("success", "pass")
        for sid in {
            s for m in models if m.startswith("gold_") for s in _gold_sources(con, m, cache)
        }:
            n_ok, n, bad = tally.get(sid, (0, 0, []))
            tally[sid] = (n_ok + ok, n + 1, bad if ok else [*bad, node.get("name", uid)])
    return {sid: (round(100.0 * k / n, 1), bad) for sid, (k, n, bad) in tally.items()}


def volume_drop(rows: int, past_rows: list[int], ratio: float = 0.5) -> float | None:
    """Médiane des 5 derniers runs non vides si `rows` en vaut moins de `ratio`, sinon None."""
    hist = [r for r in past_rows if r > 0][-5:]
    # POURQUOI : sous 3 runs pas de référence ; la médiane absorbe un pic isolé et suit un
    # changement de périmètre voulu (ex. past_days 92 -> 7) en 3 runs au lieu de 9 pour une moyenne
    if len(hist) < 3:
        return None
    ref = median(hist)
    return ref if rows < ratio * ref else None


def missing_required(fields: list[str], payload: bytes) -> list[str]:
    """Champs requis absents ou vides dans au moins un enregistrement du payload Bronze."""
    if not fields or not payload:
        return []
    recs = json.loads(payload)
    return [f for f in fields if any(r.get(f) in (None, "") for r in recs if isinstance(r, dict))]


def data_age_days(
    con: duckdb.DuckDBPyConnection, freshness_column: str, source_id: str
) -> float | None:
    """Âge (jours) de la donnée la plus récente d'une source dans Gold ; None si aucune date."""
    # POURQUOI : `table.colonne` vient de config/sources.toml ; la regex bloque tout autre contenu
    if not re.fullmatch(r"gold_\w+\.\w+", freshness_column):
        raise ValueError(f"freshness_column invalide : {freshness_column!r}")
    table, col = freshness_column.split(".")
    # POURQUOI : 'YYYY' et 'YYYY-MM' (périodes STATEC/ADEM) sont ramenés au 1er de la période ;
    # les dates futures (prévisions, day-ahead) sont ignorées pour ne pas masquer une source figée
    v = f'CAST("{col}" AS VARCHAR)'
    now = "CAST(current_timestamp AT TIME ZONE 'UTC' AS TIMESTAMP)"
    sql = f"""
        SELECT date_diff('second', MAX(d), {now}) FROM (
            SELECT TRY_CAST(CASE LENGTH({v}) WHEN 4 THEN {v} || '-01-01'
                WHEN 7 THEN {v} || '-01' ELSE {v} END AS TIMESTAMP) AS d
            FROM "{table}" WHERE source_id = ?
        ) WHERE d <= {now}
    """  # noqa: S608
    try:
        secs = con.execute(sql, [source_id]).fetchone()
    except duckdb.Error:
        return None
    return None if not secs or secs[0] is None else secs[0] / 86400.0


def _stale_note(
    res: CollectorResult, quality: QualityConfig, con: duckdb.DuckDBPyConnection | None
) -> str | None:
    """Constat « données figées » ou « flux muet » si la donnée Gold dépasse max_data_age_days."""
    max_age = quality.max_data_age_days
    if max_age is None or con is None or res.status not in ("SUCCESS", "UNCHANGED"):
        return None
    age = data_age_days(con, quality.freshness_column or "", res.source_id)
    if age is not None and age <= max_age:
        return None
    res.status = "ATTENTION"
    # POURQUOI : 0 ligne est légitime pour un flux d'événements tant qu'il a produit récemment ;
    # au-delà du seuil, on ne sait plus distinguer « rien à signaler » d'un flux cassé
    if res.row_count == 0:
        since = "jamais" if age is None else f"depuis {age:.0f} j"
        return f"Flux muet : aucune ligne {since} (max {max_age:g} j)"
    if age is None:
        return "Âge des données inconnu : aucune ligne datée dans Gold"
    return f"Données figées : plus récente il y a {age:.0f} j (max {max_age:g} j)"


def run_checks(
    res: CollectorResult,
    quality: QualityConfig,
    past_rows: list[int],
    validity: dict[str, tuple[float, list[str]]],
    con: duckdb.DuckDBPyConnection | None = None,
) -> tuple[float, bool, list[str]]:
    """Contrôles d'une collecte -> (note de validité, champs requis OK, constats lisibles).
    Une chute de volume ou des données figées font passer `res.status` à ATTENTION."""
    v_score, v_bad = validity.get(res.source_id, (100.0, []))
    notes = [res.error_message] if res.error_message else []
    # POURQUOI : sans min_rows, le flux est une liste d'événements (alertes, bouchons) dont le
    # volume varie légitimement : pas de contrôle de chute
    stable = quality.min_rows > 0 and res.status == "SUCCESS"
    if stable and (ref := volume_drop(res.row_count, past_rows)):
        res.status = "ATTENTION"
        notes.append(f"Volume en chute : {res.row_count} lignes (médiane {ref:.0f})")
    if quality.max_rows is not None and res.row_count > quality.max_rows:
        res.status = "ATTENTION" if res.status == "SUCCESS" else res.status
        notes.append(f"Plafond atteint : {res.row_count} lignes, collecte probablement tronquée")
    if stale := _stale_note(res, quality, con):
        notes.append(stale)
    if miss := missing_required(quality.required_fields, res.raw_bytes):
        notes.append(f"Champs requis vides : {', '.join(miss)}")
    if v_bad:
        notes.append(f"Tests dbt en échec : {', '.join(v_bad)}")
    return v_score, not miss, notes
