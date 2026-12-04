"""Métriques par run : colonnes de volumétrie, migration de obs_runs, exposition /metrics."""

from __future__ import annotations

import json

import duckdb

from openlux.config import load_sources_config
from openlux.core.collector import CollectorResult, _duplicates
from openlux.core.quality import QualityMetrics, init_obs_runs_table, record_run
from openlux.core.run_metrics import format_run_metrics, gold_stats


def _res(status: str, path: object, rows: int = 3) -> CollectorResult:
    return CollectorResult("s", status, "primary", "h", rows, b"[]", path, "t", "t")  # type: ignore[arg-type]


def test_duplicates_counts_identical_records() -> None:
    assert _duplicates(json.dumps([{"a": 1}, {"a": 1}, {"a": 2}]).encode()) == 1
    assert _duplicates(b"") == 0


def test_unchanged_ingests_zero_rows() -> None:
    assert _res("SUCCESS", "bronze.json.gz").run_stats()[:2] == ("SUCCESS", 3)
    assert _res("UNCHANGED", None).run_stats()[:2] == ("UNCHANGED", 0)


def test_obs_runs_migrates_old_table() -> None:
    con = duckdb.connect(":memory:")
    con.execute("CREATE TABLE obs_runs (run_id VARCHAR, source_id VARCHAR)")
    init_obs_runs_table(con)
    cols = {r[0] for r in con.execute("DESCRIBE obs_runs").fetchall()}
    assert {"collector_status", "rows_ingested", "duplicate_rows", "duration_ms"} <= cols


def test_metrics_expose_totals_cause_and_gold(tmp_path) -> None:
    con = duckdb.connect(":memory:")
    init_obs_runs_table(con)
    m = QualityMetrics(100.0, "GOOD", 100, 100, 100, 100)
    bad = QualityMetrics(0.0, "ERROR", 0, 0, 0, 0)
    record_run(
        con,
        "r1",
        "src_a",
        "g",
        m,
        10,
        "2026-12-02T10:00:00+00:00",
        "x",
        "h",
        None,
        ("SUCCESS", 10, 2, 1500),
    )
    record_run(
        con,
        "r2",
        "src_a",
        "g",
        m,
        10,
        "2026-12-02T10:05:00+00:00",
        "x",
        "h",
        None,
        ("UNCHANGED", 0, 2, 900),
    )
    record_run(
        con,
        "r3",
        "src_a",
        "g",
        bad,
        0,
        "2026-12-02T10:10:00+00:00",
        "x",
        "",
        'HTTP "503"',
        ("ERROR", 0, 0, 80),
    )
    con.execute(
        "COPY (SELECT 'k' AS station_id, NULL::INT AS location_index, 1 AS observed_at_utc "
        "UNION ALL SELECT 'k', NULL, 1) "
        f"TO '{tmp_path / 'gold_weather_observations.parquet'}' (FORMAT PARQUET)"
    )
    src = {"src_a": next(iter(load_sources_config().values()))}
    out = format_run_metrics(con, {"src_a": src["src_a"]}, tmp_path)
    assert 'openlux_flow_rows_ingested_total{source_id="src_a"} 10' in out
    assert 'openlux_flow_runs_total{source_id="src_a",outcome="UNCHANGED"} 1' in out
    assert 'cause="HTTP \\"503\\""' in out
    assert 'openlux_flow_last_success_timestamp_seconds{source_id="src_a"}' in out
    assert 'openlux_gold_duplicate_keys{table="gold_weather_observations"} 1' in out
    assert gold_stats(tmp_path)["gold_weather_observations"] == (2, 1)
