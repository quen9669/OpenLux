"""Contrats de l'API FastAPI et des outils FastMCP, sur un répertoire Gold isolé (offline)."""

from __future__ import annotations

import json
from pathlib import Path

import duckdb
import pytest
from fastapi.testclient import TestClient

from openlux.api.main import app
from openlux.mcp.server import get_platform_health, query_dataset


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    """Gold isolé : une table réelle minimale, servie depuis un cwd temporaire."""
    root = Path.cwd()
    (tmp_path / "data" / "gold").mkdir(parents=True)
    (tmp_path / "config").mkdir()
    for name in ("sources.toml", "catalog.toml"):
        (tmp_path / "config" / name).write_text(
            (root / "config" / name).read_text(encoding="utf-8"), encoding="utf-8"
        )
    pq = (tmp_path / "data" / "gold" / "gold_mobility_parkings.parquet").as_posix()
    with duckdb.connect() as con:
        con.execute(
            "COPY (SELECT * FROM (VALUES ('20', 'Adenauer', 406, 49.630363, 6.157175, "
            "'Luxembourg', TIMESTAMP '2026-11-24 20:55:00', 'parkings_vdl'), "
            "('14', 'Auchan', 0, 49.633296, 6.159885, 'Luxembourg', "
            "TIMESTAMP '2026-11-24 20:55:00', 'parkings_vdl')) "
            "t(parking_id, parking_name, available_spaces, lat, lon, canton, observed_at_utc, "
            f"source_id)) TO '{pq}' (FORMAT PARQUET)"
        )
    monkeypatch.chdir(tmp_path)
    return TestClient(app)


def test_root_serves_site(client: TestClient) -> None:
    res = client.get("/")
    assert res.status_code == 200 and "OpenLux" in res.text
    assert client.get("/3d/").text != res.text  # site 3D servi à part, sans remplacer /


def test_datasets_catalog_is_measured(client: TestClient) -> None:
    (d,) = client.get("/v1/datasets").json()["datasets"]
    assert d["dataset"] == "gold_mobility_parkings" and d["row_count"] == 2
    assert d["sources"][0]["source_id"] == "parkings_vdl"
    assert d["coverage"]["from"].startswith("2026-11-24")


def test_dataset_card_and_dcat_routes(client: TestClient) -> None:
    card = client.get("/v1/datasets/mobility_parkings").json()
    assert card["dataset"] == "gold_mobility_parkings"
    assert {"name": "available_spaces", "unit": "place"}.items() <= card["columns"][2].items()
    assert client.get("/v1/datasets/inconnu").status_code == 404
    res = client.get("/catalog.jsonld")
    assert res.headers["content-type"].startswith("application/ld+json")
    (ds,) = res.json()["dcat:dataset"]
    assert {d["dct:format"]["@id"][-7:] for d in ds["dcat:distribution"]} == {
        "PARQUET", "ype/CSV", "GEOJSON"
    }  # fmt: skip
    assert (
        client.get("/datapackage.json").json()["resources"][0]["name"] == "gold_mobility_parkings"
    )


def test_data_endpoint_filters_and_meta(client: TestClient) -> None:
    body = client.get("/v1/data/mobility_parkings?commune=luxemb&limit=1").json()
    assert body["_meta"]["total_matched"] == 2 and len(body["data"]) == 1
    # aucune collecte mesurée => aucun score inventé
    assert body["_meta"]["status"] == "NOT_TESTED"
    near = client.get("/v1/data/gold_mobility_parkings?lat=49.6303&lon=6.1572&radius_km=0.1")
    assert [r["parking_id"] for r in near.json()["data"]] == ["20"]


def test_injection_and_traversal_rejected(client: TestClient) -> None:
    for bad in ("'; DROP TABLE x;--", "..%2F..%2Fetc", "gold_inconnue"):
        assert client.get(f"/v1/data/{bad}").status_code == 404
    assert query_dataset("'; DROP TABLE test;--")["data"] == []


def test_exports_stream(client: TestClient) -> None:
    csv_txt = client.get("/v1/exports/gold_mobility_parkings.csv").text
    assert csv_txt.splitlines()[0].startswith("parking_id,parking_name")
    geo = json.loads(client.get("/v1/exports/gold_mobility_parkings.geojson").text)
    assert geo["features"][0]["geometry"]["coordinates"] == [6.157175, 49.630363]
    assert client.get("/v1/exports/gold_mobility_parkings.parquet").status_code == 200


def test_status_and_health_never_default_to_good(client: TestClient) -> None:
    data = client.get("/v1/status").json()
    assert data["kpis"]["total_sources"] == len(data["sources"]) >= 40
    health = get_platform_health(domain="weather")["sources"]
    assert health and all(s["status"] == "NOT_TESTED" and s["trust_score"] == 0 for s in health)
    assert client.get("/openapi.json").status_code == 200


def test_health_is_stopped_without_any_run(client: TestClient) -> None:
    # POURQUOI : aucun run enregistré -> jamais d'état sain inventé
    res = client.get("/health")
    assert res.status_code == 503 and res.json()["etat"] == "arrete"
    assert client.get("/vitrine.json").json()["code"] == "openlux"


def test_metrics_omit_unmeasured_sources(client: TestClient) -> None:
    # POURQUOI : pas de trust_score=100 par défaut pour une source jamais mesurée
    assert "openlux_flow_trust_score{" not in client.get("/metrics").text


def test_health_states_from_payload() -> None:
    from datetime import UTC, datetime

    from openlux.core.health import build_health

    now = datetime.now(UTC).isoformat()
    src = {"source_id": "a", "status": "GOOD", "error_message": "", "last_checked_utc": now}
    ok = {"sources": [src]}
    ko = {"sources": [src | {"status": "ERROR", "error_message": "HTTP 500"}]}
    assert build_health(ok, "1")["etat"] == "en_service"
    h = build_health(ko, "1")
    assert h["etat"] == "degrade" and h["controles"][0]["detail"] == "HTTP 500"


def test_cors_read_only_and_http_cache(client: TestClient) -> None:
    url = "/v1/exports/gold_mobility_parkings.csv"
    res = client.get(url, headers={"Origin": "https://example.org"})
    assert res.headers["access-control-allow-origin"] == "*"
    assert res.headers["cache-control"] == "public, max-age=300" and res.headers["last-modified"]
    etag = res.headers["etag"]
    assert client.get(url, headers={"If-None-Match": etag}).status_code == 304
    assert client.head("/v1/exports/gold_mobility_parkings.parquet").status_code == 200
    pre = client.options(
        url, headers={"Origin": "https://x.org", "Access-Control-Request-Method": "POST"}
    )
    assert pre.status_code == 400  # écriture refusée : lecture seule
    assert client.get("/health").headers["cache-control"] == "no-cache"


def test_discovery_files(client: TestClient) -> None:
    sm = client.get("/sitemap.xml").text
    assert "http://testserver/#dataset/gold_mobility_parkings" in sm
    assert "Sitemap: http://testserver/sitemap.xml" in client.get("/robots.txt").text
    assert client.get("/favicon.svg").status_code == 200
    page = client.get("/").text
    assert "fonts.googleapis" not in page and 'class="skip-link"' in page


def test_feed_never_invents_dates(client: TestClient) -> None:
    # POURQUOI : la table de test n'a pas de collected_at_utc : aucune date de mise à jour à publier
    assert client.get("/feed.xml").status_code == 404
