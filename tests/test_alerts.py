"""Alertes sur trajet et sites : Gold synthétique, 100 % offline, instant figé."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path

import duckdb
import pytest
from fastapi.testclient import TestClient

from openlux.api.main import app
from openlux.core.alerts import alerts_atom, build_alerts, parse_points

NOW = datetime(2026, 12, 21, 10, 0)
VDL, ESCH = (49.6116, 6.1319), (49.5011, 5.9806)  # Luxembourg-ville, Esch-sur-Alzette


def _copy(con: duckdb.DuckDBPyConnection, gold: Path, name: str, select: str) -> None:
    con.execute(
        f"COPY ({select}) TO '{(gold / f'gold_{name}.parquet').as_posix()}' (FORMAT PARQUET)"
    )


@pytest.fixture
def gold(tmp_path: Path) -> Path:
    c = duckdb.connect()
    t = "TIMESTAMP"
    seg = (
        "SELECT * REPLACE (CAST(road_name AS VARCHAR) AS road_name, "
        "CAST(duplicate_of AS VARCHAR) AS duplicate_of), CAST(NULL AS VARCHAR) route_text "
        "FROM (VALUES "
        # actif près de VDL ; ses bouts A/B sont à ~1 km du milieu
        f"('s1', 'Rue VDL', NULL, 49.6116, 6.1319, 49.6200, 6.1400, 49.6030, 6.1240, "
        f"{t} '2026-12-01', {t} '2027-01-01', NULL), "
        # doublon DATEX : écarté
        f"('s2', 'Rue VDL bis', NULL, 49.6116, 6.1319, NULL, NULL, NULL, NULL, "
        f"{t} '2026-12-01', {t} '2027-01-01', 's1'), "
        # terminé
        f"('s3', 'Rue finie', NULL, 49.6116, 6.1319, NULL, NULL, NULL, NULL, "
        f"{t} '2026-01-01', {t} '2026-02-01', NULL), "
        # planifié dans 3 jours : prévenu à l'avance ; dans 30 jours : non
        f"('s4', 'Bientôt', NULL, 49.6116, 6.1319, NULL, NULL, NULL, NULL, "
        f"{t} '2026-12-24', {t} '2027-02-01', NULL), "
        f"('s5', 'Trop tard', NULL, 49.6116, 6.1319, NULL, NULL, NULL, NULL, "
        f"{t} '2027-01-20', {t} '2027-02-01', NULL), "
        # loin (Esch) ; seul le bout B est près de VDL
        f"('s6', 'Esch', NULL, 49.5011, 5.9806, NULL, NULL, 49.6118, 6.1320, "
        f"{t} '2026-12-01', {t} '2027-01-01', NULL), "
        # sans coordonnées (Esch RSS) : jamais renvoyé
        f"('s7', 'Sans GPS', NULL, NULL, NULL, NULL, NULL, NULL, NULL, "
        f"{t} '2026-12-01', {t} '2027-01-01', NULL)"
        ") v(work_id, name, road_name, lat, lon, lat_a, lon_a, lat_b, lon_b, "
        "start_time_utc, end_time_utc, duplicate_of)"
    )
    _copy(c, tmp_path, "roadwork_segments", seg)
    ev = (
        "SELECT * REPLACE (CAST(description AS VARCHAR) AS description, "
        "CAST(first_seen_utc AS TIMESTAMP) AS first_seen_utc) FROM (VALUES "
        f"('e1', 'A3', 'Accident', NULL, 49.6120, 6.1320, {t} '2026-12-21 09:00', NULL, "
        f"{t} '2026-12-21 09:55', NULL), "
        f"('e2', 'A3', 'Périmé', NULL, 49.6120, 6.1320, {t} '2026-12-10', NULL, "
        f"{t} '2026-12-10 10:00', NULL), "  # plus collecté depuis 11 jours
        f"('e3', 'A4', 'Fini', NULL, 49.6120, 6.1320, {t} '2026-12-01', {t} '2026-12-02', "
        f"{t} '2026-12-21 09:55', NULL)"
        ") v(event_id, road_name, situation_type, description, lat, lon, start_time_utc, "
        "end_time_utc, collected_at_utc, first_seen_utc)"
    )
    _copy(c, tmp_path, "traffic_events", ev)
    _copy(
        c,
        tmp_path,
        "transit_disruptions",
        f"SELECT * FROM (VALUES ('0', 'SNCB', 'Ligne 1', {t} '2026-12-20', NULL), "
        f"('0', 'SNCB', 'Ligne 1', {t} '2026-12-20', NULL), "  # doublon exact
        f"('1', 'SNCB', 'Ligne 2', {t} '2026-12-01', {t} '2026-12-02'), "  # terminée
        f"('2', 'SNCB', 'Future', {t} '2027-01-05', NULL)) "
        "v(disruption_id, operator, title, start_time_utc, end_time_utc)",
    )
    _copy(
        c,
        tmp_path,
        "strikes_news",
        f"SELECT * FROM (VALUES ('a1', 'Grève récente', {t} '2026-12-20'), "
        f"('a2', 'Grève ancienne', {t} '2026-12-01')) v(article_id, title, published_at_utc)",
    )
    _copy(
        c,
        tmp_path,
        "weather_warnings",
        f"SELECT * FROM (VALUES ('w1', 'Nord', 'Moderate', 'Neige', {t} '2026-12-21 06:00', "
        f"{t} '2026-12-22'), ('w2', 'Sud', 'Minor', 'RAS', {t} '2026-12-21 06:00', "
        f"{t} '2026-12-22'), ('w3', 'Nord', 'Severe', 'Vent', {t} '2026-12-01', "
        f"{t} '2026-12-02')) v(alert_id, area, severity, event, onset_utc, expires_utc)",
    )
    _copy(
        c,
        tmp_path,
        "lu_alerts",
        f"SELECT * FROM (VALUES ('l1', 'Actual', 'Alert', 'Rappel produit', "
        f"{t} '2026-12-20', {t} '2026-12-20', {t} '2026-12-30'), "
        f"('l2', 'Actual', 'Cancel', 'Annulée', {t} '2026-12-20', {t} '2026-12-20', "
        f"{t} '2026-12-30'), ('l3', 'Actual', 'Alert', 'Expirée', {t} '2026-12-01', "
        f"{t} '2026-12-01', {t} '2026-12-02'), ('l4', 'Test', 'Alert', 'Test', "
        f"{t} '2026-12-20', {t} '2026-12-20', {t} '2026-12-30')) "
        "v(alert_id, status, msg_type, headline, sent_at_utc, effective_at_utc, expires_at_utc)",
    )
    return tmp_path


def _ids(alerts: list[dict], kind: str) -> set[str]:
    return {a["id"] for a in alerts if a["type"] == kind}


def test_local_sources_filtered_by_period_duplicate_and_distance(gold: Path) -> None:
    out = build_alerts([VDL], 1.0, NOW, gold)
    assert _ids(out, "chantier") == {"s1", "s4", "s6"}  # s6 : son bout B est à moins de 1 km
    assert _ids(out, "trafic") == {"e1"}
    assert next(a for a in out if a["id"] == "s1")["distance_km"] == 0.0


def test_radius_and_point_list_define_the_route(gold: Path) -> None:
    assert _ids(build_alerts([ESCH], 1.0, NOW, gold), "chantier") == {"s6"}
    route = build_alerts([VDL, ESCH], 1.0, NOW, gold)
    assert _ids(route, "chantier") == {"s1", "s4", "s6"}
    far = build_alerts([(49.9, 6.5)], 1.0, NOW, gold)  # nord : rien de local
    assert _ids(far, "chantier") == set() and _ids(far, "trafic") == set()


def test_endpoint_a_or_b_counts_not_only_the_midpoint(gold: Path) -> None:
    near_a = build_alerts([(49.6200, 6.1400)], 0.3, NOW, gold)
    assert "s1" in _ids(near_a, "chantier")


def test_national_sources_apply_everywhere_and_only_when_active(gold: Path) -> None:
    out = build_alerts([(49.9, 6.5)], 1.0, NOW, gold)  # loin de tout : national seulement
    assert _ids(out, "transport") == {"SNCB:Ligne 1:2026-12-20 00:00:00"}  # dédoublonné
    assert _ids(out, "greve") == {"a1"}
    assert _ids(out, "meteo") == {"w1"}  # ni Minor, ni expirée
    assert _ids(out, "lu-alert") == {"l1"}  # ni annulée, ni expirée, ni test
    assert all(a["distance_km"] is None for a in out)


def test_missing_tables_are_ignored(tmp_path: Path) -> None:
    assert build_alerts([VDL], 1.0, NOW, tmp_path) == []


def test_sorted_newest_first(gold: Path) -> None:
    dates = [a["since_utc"] for a in build_alerts([VDL], 1.0, NOW, gold)]
    assert dates == sorted(dates, reverse=True)


@pytest.mark.parametrize("raw", ["", "abc", "49.6", "49.6,6.1,3", "91,0", "0,181", ";"])
def test_parse_points_rejects_bad_input(raw: str) -> None:
    with pytest.raises(ValueError):
        parse_points(raw)


def test_parse_points_accepts_route_and_limits_size() -> None:
    assert parse_points("49.6,6.1; 49.5,5.9") == [(49.6, 6.1), (49.5, 5.9)]
    with pytest.raises(ValueError):
        parse_points(";".join(["49.6,6.1"] * 21))


def test_sql_injection_in_points_is_inert(gold: Path) -> None:
    with pytest.raises(ValueError):
        parse_points("49.6,6.1'); DROP TABLE x; --")


def test_atom_escapes_and_has_stable_ids(gold: Path) -> None:
    out = [{"type": "greve", "id": "a&b", "title": "<b>x</b>", "since_utc": None}]
    xml = alerts_atom(out, "http://h/", NOW)
    assert "openlux:greve:a&amp;b" in xml and "&lt;b&gt;x" in xml
    assert "<updated>2026-12-21T10:00:00Z</updated>" in xml  # flux vide ou sans date : instant
    assert alerts_atom(out, "http://h/", NOW) == xml  # déterministe


@pytest.fixture
def client(gold: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    root = Path.cwd()
    (gold.parent / "data").mkdir(exist_ok=True)
    work = gold / "wd"
    (work / "data").mkdir(parents=True)
    (work / "data" / "gold").symlink_to(gold, target_is_directory=True)
    (work / "config").symlink_to(root / "config", target_is_directory=True)
    monkeypatch.chdir(work)
    return TestClient(app)


def test_api_json_and_atom(client: TestClient) -> None:
    r = client.get("/v1/alerts", params={"points": "49.6116,6.1319", "radius_km": 1})
    assert r.status_code == 200
    body = r.json()
    assert body["_meta"]["count"] == len(body["alerts"]) > 0
    a = client.get("/v1/alerts.atom", params={"points": "49.6116,6.1319"})
    assert a.status_code == 200 and a.headers["content-type"].startswith("application/atom+xml")
    assert a.text.startswith("<?xml") and "<feed" in a.text


def test_api_rejects_missing_or_bad_points(client: TestClient) -> None:
    assert client.get("/v1/alerts").status_code == 422
    assert client.get("/v1/alerts", params={"points": "x"}).status_code == 422
    assert client.get("/v1/alerts.atom", params={"points": "200,0"}).status_code == 422
    # POURQUOI : rayon borné côté serveur, pas d'erreur sur une valeur extrême
    assert (
        client.get("/v1/alerts", params={"points": "49.6,6.1", "radius_km": 1e9}).status_code == 200
    )


def test_page_alertes_is_linked_and_calls_the_api() -> None:
    web = Path(__file__).parent.parent / "web"
    assert 'href="alertes.html"' in (web / "entreprises.html").read_text(encoding="utf-8")
    page = (web / "alertes.html").read_text(encoding="utf-8")
    assert "/v1/alerts" in page and "/v1/alerts.atom" in page
