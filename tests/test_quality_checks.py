"""Contrôles qualité P1 : validité dbt par source, chute de volume, champs requis (offline)."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path

import duckdb
import pytest

from openlux.config import EndpointConfig, QualityConfig, SourceConfig
from openlux.core.checks import (
    data_age_days,
    dbt_validity_by_source,
    missing_required,
    run_checks,
    volume_drop,
)
from openlux.core.quality import calculate_trust_score


def test_volume_drop_needs_history_and_flags_halving() -> None:
    assert volume_drop(10, [100, 100]) is None  # moins de 3 runs : pas de référence
    assert volume_drop(40, [0, 100, 100, 100]) == 100.0  # les runs vides sont ignorés
    assert volume_drop(60, [100, 100, 100]) is None
    # changement de périmètre voulu : la médiane suit après 3 runs au nouveau niveau
    assert volume_drop(10, [100, 100, 10, 10, 10]) is None


def test_missing_required_lists_empty_fields() -> None:
    payload = json.dumps([{"id": "a", "t": "x"}, {"id": "", "t": "y"}]).encode()
    assert missing_required(["id", "t"], payload) == ["id"]
    assert missing_required(["id"], b"[]") == []
    assert missing_required([], payload) == []


def test_dbt_validity_maps_failed_tests_to_sources(tmp_path: Path) -> None:
    con = duckdb.connect()
    con.execute("CREATE TABLE gold_x AS SELECT * FROM (VALUES ('s1'), ('s2')) t(source_id)")
    con.execute("CREATE TABLE gold_y AS SELECT 's3' AS source_id")
    model = "model.p.gold_{}"
    nodes = {
        "test.p.t_ok": {"name": "t_ok", "depends_on": {"nodes": [model.format("x")]}},
        "test.p.t_ko": {"name": "t_ko", "depends_on": {"nodes": [model.format("x")]}},
        "test.p.t_y": {"name": "t_y", "depends_on": {"nodes": [model.format("y")]}},
    }
    results = [
        {"unique_id": "test.p.t_ok", "status": "pass"},
        {"unique_id": "test.p.t_ko", "status": "warn"},
        {"unique_id": "test.p.t_y", "status": "pass"},
    ]
    (tmp_path / "manifest.json").write_text(json.dumps({"nodes": nodes}), encoding="utf-8")
    (tmp_path / "run_results.json").write_text(json.dumps({"results": results}), encoding="utf-8")
    v = dbt_validity_by_source(con, tmp_path)
    assert v == {"s1": (50.0, ["t_ko"]), "s2": (50.0, ["t_ko"]), "s3": (100.0, [])}
    assert dbt_validity_by_source(con, tmp_path / "absent") == {}


def test_failed_dbt_or_required_field_forbids_good() -> None:
    src = SourceConfig(
        id="s", domain="d", description="", parser="p", cadence_minutes=10, sla_minutes=30,
        primary=EndpointConfig(url="https://x.lu"), quality=QualityConfig(min_rows=1),
    )  # fmt: skip
    now = datetime.now(UTC).isoformat()
    assert calculate_trust_score(src, "SUCCESS", "primary", 5, now).status == "GOOD"
    assert calculate_trust_score(src, "SUCCESS", "primary", 5, now, 50.0).status == "ATTENTION"
    m = calculate_trust_score(src, "SUCCESS", "primary", 5, now, 100.0, False)
    assert m.status == "ATTENTION" and m.trust_score <= 84.0


def test_run_checks_downgrades_volume_drop_and_reports() -> None:
    from openlux.core.collector import CollectorResult

    res = CollectorResult("s", "SUCCESS", "primary", "h", 1, b'[{"id": null}]', None, "t", "t")
    q = QualityConfig(min_rows=1, required_fields=["id"])
    v, req_ok, notes = run_checks(res, q, [100, 100, 100], {"s": (50.0, ["t_ko"])})
    assert (res.status, v, req_ok) == ("ATTENTION", 50.0, False)
    assert notes == [
        "Volume en chute : 1 lignes (médiane 100)",
        "Champs requis vides : id",
        "Tests dbt en échec : t_ko",
    ]


def test_event_sources_skip_volume_check() -> None:
    from openlux.core.collector import CollectorResult

    res = CollectorResult("s", "SUCCESS", "primary", "h", 2, b"[]", None, "t", "t")
    run_checks(res, QualityConfig(min_rows=0), [6, 6, 6], {})
    assert res.status == "SUCCESS"  # alertes ou bouchons : volume variable par nature


def test_full_page_flags_truncation() -> None:
    from openlux.core.collector import CollectorResult

    res = CollectorResult("s", "SUCCESS", "primary", "h", 1000, b"[]", None, "t", "t")
    _, _, notes = run_checks(res, QualityConfig(max_rows=999), [], {})
    assert res.status == "ATTENTION"
    assert notes == ["Plafond atteint : 1000 lignes, collecte probablement tronquée"]
    ok = CollectorResult("s", "SUCCESS", "primary", "h", 999, b"[]", None, "t", "t")
    run_checks(ok, QualityConfig(max_rows=999), [], {})
    assert ok.status == "SUCCESS"


def test_data_age_days_handles_periods_and_ignores_future() -> None:
    con = duckdb.connect()
    con.execute(
        "CREATE TABLE gold_t AS SELECT * FROM (VALUES "
        "('a', current_timestamp::TIMESTAMP - INTERVAL 2 DAY), "
        "('a', current_timestamp::TIMESTAMP + INTERVAL 3 DAY), ('b', NULL)) t(source_id, ts)"
    )
    con.execute("CREATE TABLE gold_m AS SELECT 'a' AS source_id, '2020-03' AS ref, 2020 AS yr")
    assert 1.9 < data_age_days(con, "gold_t.ts", "a") < 2.1  # la ligne future est ignorée
    assert data_age_days(con, "gold_t.ts", "b") is None
    assert data_age_days(con, "gold_m.ref", "a") > 365 * 5
    assert data_age_days(con, "gold_m.yr", "a") > 365 * 5
    assert data_age_days(con, "gold_absente.ts", "a") is None
    with pytest.raises(ValueError):
        data_age_days(con, "gold_t.ts; DROP TABLE x", "a")


def test_run_checks_flags_stale_data_and_silent_feeds() -> None:
    from openlux.core.collector import CollectorResult

    con = duckdb.connect()
    con.execute(
        "CREATE TABLE gold_t AS SELECT 's' AS source_id, "
        "current_timestamp::TIMESTAMP - INTERVAL 40 DAY AS ts"
    )
    q = QualityConfig(max_data_age_days=10, freshness_column="gold_t.ts")

    def mk(st: str, rows: int = 1) -> CollectorResult:
        return CollectorResult("s", st, "primary", "h", rows, b"[]", None, "t", "t")

    stale = mk("UNCHANGED")
    assert "figées" in run_checks(stale, q, [], {}, con)[2][0] and stale.status == "ATTENTION"
    silent = mk("SUCCESS", rows=0)
    assert "Flux muet" in run_checks(silent, q, [], {}, con)[2][0]
    ok_q = QualityConfig(max_data_age_days=60, freshness_column="gold_t.ts")
    quiet = mk("SUCCESS", rows=0)  # 0 ligne mais flux actif récemment : légitime
    assert run_checks(quiet, ok_q, [], {}, con)[2] == [] and quiet.status == "SUCCESS"
    unk_q = QualityConfig(max_data_age_days=10, freshness_column="gold_t.nope")
    assert "inconnu" in run_checks(mk("SUCCESS"), unk_q, [], {}, con)[2][0]
    failed = mk("ERROR")
    assert run_checks(failed, q, [], {}, con)[2] == [] and failed.status == "ERROR"
