"""Rôle : Métriques Prometheus de volumétrie et de qualité par source (historique obs_runs + Gold).
Entrées/Sorties : Lit obs_runs, sources.toml et data/gold/*.parquet ; produit du texte /metrics.
Hors-scope : Ne calcule pas le Trust Score ni le statut courant (core/monitoring.py).
"""

from __future__ import annotations

from datetime import datetime
from pathlib import Path

import duckdb

from openlux.config import SourceConfig
from openlux.core.gold import GOLD_KEYS

OK_OUTCOMES = ("GOOD", "UNCHANGED")
_gold_cache: dict[str, tuple[float, int, int]] = {}


def _esc(v: object) -> str:
    return str(v).replace("\\", "\\\\").replace('"', '\\"').replace("\n", " ")[:160]


def _gauge(name: str, helptext: str, kind: str = "gauge") -> list[str]:
    return [f"# HELP {name} {helptext}", f"# TYPE {name} {kind}"]


def _epoch(iso: str | None) -> float | None:
    try:
        return datetime.fromisoformat(iso or "").timestamp()
    except ValueError:
        return None


def gold_stats(gold_dir: Path | str = "data/gold") -> dict[str, tuple[int, int]]:
    """Lignes et doublons de clé métier par table Gold (recalculé si le Parquet a changé)."""
    out: dict[str, tuple[int, int]] = {}
    for path in sorted(Path(gold_dir).glob("gold_*.parquet")):
        mtime, tbl = path.stat().st_mtime, path.stem
        if _gold_cache.get(tbl, (0.0,))[0] != mtime:
            key = GOLD_KEYS.get(tbl)
            # POURQUOI : table et clé viennent du disque et de GOLD_KEYS, jamais d'un utilisateur
            dup = f", count(*) - count(DISTINCT ({key}))" if key else ", 0"
            q = f"SELECT count(*){dup} FROM read_parquet('{path.as_posix()}')"
            try:
                rows, dups = duckdb.sql(q).fetchone() or (0, 0)
            except duckdb.Error:
                continue
            _gold_cache[tbl] = (mtime, rows, dups)
        out[tbl] = _gold_cache[tbl][1:]
    return out


def format_run_metrics(
    con: duckdb.DuckDBPyConnection | None,
    sources: dict[str, SourceConfig],
    gold_dir: Path | str = "data/gold",
) -> str:
    L = _gauge("openlux_flow_cadence_seconds", "Cadence de rechargement configurée")
    L += _gauge("openlux_flow_sla_seconds", "Fraîcheur maximale tolérée (SLA)")
    for sid, s in sources.items():
        lbl = f'source_id="{sid}"'
        L += [f"openlux_flow_cadence_seconds{{{lbl}}} {s.cadence_minutes * 60}"]
        L += [f"openlux_flow_sla_seconds{{{lbl}}} {s.sla_minutes * 60}"]
    if con:
        L += _run_lines(con)
    L += _gauge("openlux_gold_rows", "Lignes dans la table Gold")
    L += _gauge(
        "openlux_gold_duplicate_keys", "Clés métier en double dans la table Gold (doit être 0)"
    )
    stats = gold_stats(gold_dir)
    L += [f'openlux_gold_rows{{table="{t}"}} {r}' for t, (r, _) in stats.items()]
    L += [f'openlux_gold_duplicate_keys{{table="{t}"}} {d}' for t, (_, d) in stats.items()]
    return "\n".join(L) + "\n"


def _run_lines(con: duckdb.DuckDBPyConnection) -> list[str]:
    L = _gauge("openlux_flow_runs_total", "Passages par source et statut du collecteur", "counter")
    L += _gauge("openlux_flow_rows_ingested_total", "Lignes écrites en Bronze", "counter")
    L += _gauge(
        "openlux_flow_duplicate_rows_total", "Doublons exacts vus dans les collectes", "counter"
    )
    try:
        agg = con.execute(
            "SELECT source_id, COALESCE(collector_status, run_outcome), count(*), "
            "COALESCE(sum(rows_ingested), 0), COALESCE(sum(duplicate_rows), 0) "
            "FROM obs_runs GROUP BY ALL"
        ).fetchall()
        last = con.execute(
            "SELECT source_id, run_outcome, COALESCE(rows_ingested, 0), "
            "COALESCE(duplicate_rows, 0), COALESCE(duration_ms, 0), error_message "
            "FROM obs_runs "
            "QUALIFY ROW_NUMBER() OVER (PARTITION BY source_id ORDER BY recorded_at_utc DESC) = 1"
        ).fetchall()
        ok = con.execute(
            f"SELECT source_id, max(last_checked_utc) FROM obs_runs WHERE run_outcome IN "
            f"{OK_OUTCOMES} GROUP BY ALL"
        ).fetchall()
    except duckdb.Error:
        return []  # POURQUOI : base encore sans les colonnes (1er passage) : pas de série inventée
    tot: dict[str, list[int]] = {}
    for sid, st, n, rows, dups in agg:
        L.append(f'openlux_flow_runs_total{{source_id="{sid}",outcome="{st}"}} {n}')
        t = tot.setdefault(sid, [0, 0])
        t[0], t[1] = t[0] + rows, t[1] + dups
    L += [f'openlux_flow_rows_ingested_total{{source_id="{s}"}} {t[0]}' for s, t in tot.items()]
    L += [f'openlux_flow_duplicate_rows_total{{source_id="{s}"}} {t[1]}' for s, t in tot.items()]
    L += _gauge("openlux_flow_last_rows_ingested", "Lignes écrites en Bronze au dernier passage")
    L += _gauge("openlux_flow_last_duplicate_rows", "Doublons exacts au dernier passage")
    L += _gauge("openlux_flow_last_duration_seconds", "Durée de la dernière collecte")
    L += _gauge("openlux_flow_last_error_info", "Cause du dernier échec ou avertissement (1)")
    for sid, out, ing, dup, ms, err in last:
        L += [f'openlux_flow_last_rows_ingested{{source_id="{sid}"}} {ing}']
        L += [f'openlux_flow_last_duplicate_rows{{source_id="{sid}"}} {dup}']
        L += [f'openlux_flow_last_duration_seconds{{source_id="{sid}"}} {ms / 1000:.2f}']
        if err and out != "GOOD":
            L += [f'openlux_flow_last_error_info{{source_id="{sid}",cause="{_esc(err)}"}} 1']
    L += _gauge("openlux_flow_last_success_timestamp_seconds", "Dernier passage sans erreur")
    for sid, chk in ok:
        if (ts := _epoch(chk)) is not None:
            L.append(f'openlux_flow_last_success_timestamp_seconds{{source_id="{sid}"}} {ts}')
    return L
