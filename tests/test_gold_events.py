"""Table Gold unifiée : une ligne par événement réel, sources citées par priorité (offline)."""

from __future__ import annotations

import re
from pathlib import Path

import duckdb

MODEL = Path(__file__).parents[1] / "dbt_project/models/gold/gold_events.sql"
COLS = "event_id, source_id, title, start_utc, end_utc, venue, category, is_free, price_min_eur, "
COLS += "commune_slug, url, lat, lon, commune_lau, commune_name, canton, collected_at_utc, "
COLS += "status, format, audience"
ROWS = [
    # même concert : Rockhal (jour seul, titre officiel) + echo.lu (heure, prix)
    (
        "rockhal-1",
        "events_rockhal",
        "BRYAN ADAMS – Roll with the Punches [TOUR]",
        "2026-12-04 00:00",
        None,
        "Rockhal Main Hall",
        "Rock",
        None,
        None,
        "esch-sur-alzette",
        "r1",
        49.5,
        5.94,
    ),
    (
        "echo-a",
        "culture_echo_lu_w3",
        "BRYAN ADAMS",
        "2026-12-04 18:00",
        None,
        "Rockhal",
        "concerts",
        False,
        81.65,
        "esch_sur_alzette",
        "e1",
        49.5,
        5.94,
    ),
    # même atelier, 2 séances le même jour + relais VdL (qui affiche echo.lu : pas indépendant)
    (
        "echo-b",
        "culture_echo_lu",
        "Labo des fêtes",
        "2026-12-05 09:00",
        None,
        "PLOMM",
        "kids",
        True,
        None,
        "luxembourg",
        "e2",
        49.61,
        6.13,
    ),
    (
        "echo-c",
        "culture_echo_lu",
        "Labo des fêtes",
        "2026-12-05 13:30",
        None,
        "PLOMM",
        "kids",
        True,
        None,
        "luxembourg",
        "e3",
        49.61,
        6.13,
    ),
    (
        "vdl-x",
        "events_vdl_agenda",
        "Labo des fêtes!",
        "2026-12-05 09:00",
        None,
        None,
        None,
        None,
        None,
        "luxembourg",
        "v1",
        None,
        None,
    ),
    # même titre, même jour, autre commune : deux événements distincts
    (
        "echo-d",
        "culture_echo_lu",
        "Marché de Noël",
        "2026-12-04 16:00",
        None,
        "Place",
        "markets",
        True,
        None,
        "wiltz",
        "e4",
        None,
        None,
    ),
    (
        "echo-e",
        "culture_echo_lu",
        "Marché de Noël",
        "2026-12-04 16:00",
        None,
        "Parc",
        "markets",
        True,
        None,
        "mondorf-les-bains",
        "e5",
        None,
        None,
    ),
]


def _run() -> list[dict]:
    con = duckdb.connect()
    con.execute("SET TimeZone = 'UTC'")
    # la séance echo du concert est annulée : l'annonce d'une seule source suffit à alerter
    vals = [(*r, None, None, None, "2026-11-26 08:00", None, None, None) for r in ROWS]
    vals[1] = (*vals[1][:-3], "cancelled", "concert", "adults")
    con.execute(f"CREATE TABLE gold_culture_events ({COLS.replace(',', ' VARCHAR,')} VARCHAR)")
    con.executemany(f"INSERT INTO gold_culture_events VALUES ({', '.join('?' * 20)})", vals)
    con.execute(
        "ALTER TABLE gold_culture_events ALTER start_utc TYPE TIMESTAMP;"
        "ALTER TABLE gold_culture_events ALTER end_utc TYPE TIMESTAMP;"
        "ALTER TABLE gold_culture_events ALTER collected_at_utc TYPE TIMESTAMP;"
        "ALTER TABLE gold_culture_events ALTER is_free TYPE BOOLEAN;"
        "ALTER TABLE gold_culture_events ALTER price_min_eur TYPE DOUBLE;"
        "CREATE TABLE ref_communes_lu AS SELECT * FROM (VALUES "
        "('LU0304', 'Luxembourg', 'Luxembourg'), ('LU0811', 'Wiltz', 'Wiltz'), "
        "('LU1004', 'Mondorf-les-Bains', 'Remich')) t(code_lau, commune_name, canton)"
    )
    sql = re.sub(r"\{\{\s*ref\('(\w+)'\)\s*\}\}", r"\1", MODEL.read_text(encoding="utf-8"))
    cur = con.execute(sql + " ORDER BY title, commune_name")
    return [dict(zip([d[0] for d in cur.description], r, strict=True)) for r in cur.fetchall()]


def test_one_row_per_real_event_with_sources_by_priority() -> None:
    rows = _run()
    assert len(rows) == 4
    bryan, labo, *markets = rows
    assert bryan["title"] == "BRYAN ADAMS – Roll with the Punches [TOUR]"  # titre de la salle
    assert str(bryan["start_utc"]) == "2026-12-04 18:00:00"  # heure précise d'echo.lu
    assert bryan["source_urls"] == "r1 e1"
    assert bryan["price_min_eur"] == 81.65
    assert bryan["sources"] == "events_rockhal,culture_echo_lu"
    assert bryan["is_confirmed"] and bryan["primary_source"] == "events_rockhal"
    assert bryan["is_cancelled"] and bryan["format"] == "concert"
    assert labo["session_count"] == 2
    assert labo["sources"] == "culture_echo_lu,events_vdl_agenda"
    assert not labo["is_confirmed"]  # VdL relaie echo.lu : pas une confirmation indépendante
    assert [m["canton"] for m in markets] == ["Remich", "Wiltz"]  # canton par la commune déclarée
