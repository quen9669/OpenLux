"""Rétention incrémentale Gold : aucune clé passée n'est supprimée, chaque clé garde sa dernière
version (collected_at_utc), les nouvelles observations s'accumulent.
"""

from __future__ import annotations

from pathlib import Path

import duckdb

from openlux.core.gold import export_gold_parquets


def _count(p: Path, where: str = "TRUE") -> int:
    with duckdb.connect() as con:
        q = f"SELECT count(*) FROM read_parquet('{p.as_posix()}') WHERE {where}"
        return con.execute(q).fetchone()[0]


def test_zero_deletion_and_latest_version_per_key(tmp_path: Path) -> None:
    db, gold = tmp_path / "t.duckdb", tmp_path / "gold"
    gold.mkdir()
    pq = gold / "gold_mobility_parkings.parquet"
    ddl = (
        "CREATE OR REPLACE TABLE gold_mobility_parkings (parking_id VARCHAR, "
        "observed_at_utc TIMESTAMP, available_spaces INTEGER, collected_at_utc TIMESTAMP)"
    )
    with duckdb.connect(str(db)) as con:
        con.execute(ddl)
        con.execute(
            "INSERT INTO gold_mobility_parkings VALUES "
            "('20', '2026-11-24 10:00', 50, '2026-11-24 10:01'),"
            "('14', '2026-11-24 10:00', 0, '2026-11-24 10:01')"
        )
    export_gold_parquets(db, gold)
    assert _count(pq) == 2

    # Run suivant : la table DuckDB ne contient plus que le nouveau relevé + une correction
    with duckdb.connect(str(db)) as con:
        con.execute(ddl)
        con.execute(
            "INSERT INTO gold_mobility_parkings VALUES "
            "('20', '2026-11-24 11:00', 42, '2026-11-24 11:01'),"
            "('14', '2026-11-24 10:00', 7, '2026-11-24 11:02')"
        )
    export_gold_parquets(db, gold)
    assert _count(pq) == 3  # 2 anciennes clés conservées + 1 nouvelle
    assert _count(pq, "parking_id = '14' AND available_spaces = 7") == 1  # dernière version
    assert _count(pq, "parking_id = '14' AND available_spaces = 0") == 0  # pas de doublon

    # Run à vide : rien n'est perdu
    with duckdb.connect(str(db)) as con:
        con.execute(ddl)
    export_gold_parquets(db, gold)
    assert _count(pq) == 3


def test_recomputed_row_wins_tie_and_weather_key_is_the_requested_point(tmp_path: Path) -> None:
    db, gold = tmp_path / "t.duckdb", tmp_path / "gold"
    gold.mkdir()
    pq = gold / "gold_weather_observations.parquet"
    # Historique : Luxembourg (0) et Capellen (2) partagent une maille, Capellen a été écrasé
    with duckdb.connect(str(db)) as con:
        con.execute(
            "CREATE TABLE gold_weather_observations AS SELECT * FROM (VALUES "
            "('OM_49.596_6.062', 0, TIMESTAMP '2024-01-01 00:00', TIMESTAMP '2026-12-03 20:00')"
            ") t(station_id, location_index, observed_at_utc, collected_at_utc)"
        )
    export_gold_parquets(db, gold)
    # Recalcul : même maille et même collecte, mais deux points demandés, avec une colonne en plus
    with duckdb.connect(str(db)) as con:
        con.execute(
            "CREATE OR REPLACE TABLE gold_weather_observations AS SELECT * FROM (VALUES "
            "('OM_49.596_6.062', 0, TIMESTAMP '2024-01-01 00:00', "
            "TIMESTAMP '2026-12-03 20:00', 's'), "
            "('OM_49.596_6.062', 2, TIMESTAMP '2024-01-01 00:00', "
            "TIMESTAMP '2026-12-03 20:00', 's')"
            ") t(station_id, location_index, observed_at_utc, collected_at_utc, source_id)"
        )
    export_gold_parquets(db, gold)
    assert _count(pq) == 2  # les deux chefs-lieux, plus un seul pour la maille
    assert _count(pq, "source_id IS NULL") == 0  # à égalité, la ligne recalculée l'emporte


def test_snapshot_table_keeps_only_current_timetable(tmp_path: Path) -> None:
    db, gold = tmp_path / "t.duckdb", tmp_path / "gold"
    gold.mkdir()
    pq = gold / "gold_transit_stop_times.parquet"
    ddl = (
        "CREATE OR REPLACE TABLE gold_transit_stop_times (feed_start_date DATE, trip_id VARCHAR, "
        "stop_sequence INTEGER, collected_at_utc TIMESTAMP)"
    )
    for feed in ("2026-11-25", "2026-12-02"):
        with duckdb.connect(str(db)) as con:
            con.execute(ddl)
            con.execute(f"INSERT INTO gold_transit_stop_times VALUES ('{feed}', 't', 1, now())")
        export_gold_parquets(db, gold)
    assert _count(pq) == 1 and _count(pq, "feed_start_date = '2026-12-02'") == 1
