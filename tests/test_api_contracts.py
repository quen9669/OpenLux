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
    assert "lux3dCanvas" in res.text  # le site 3D est le site
    assert client.get("/3d/").status_code == 404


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


def test_excel_export_is_openable_in_fr_excel(client: TestClient) -> None:
    # POURQUOI : Excel fr exige BOM UTF-8, séparateur `;` et virgule décimale
    res = client.get("/v1/exports/gold_mobility_parkings.csv?excel=true")
    assert res.status_code == 200 and "charset=utf-8" in res.headers["content-type"]
    lines = res.content.decode("utf-8").splitlines()
    assert (
        lines[0]
        == "\ufeffparking_id;parking_name;available_spaces;lat;lon;canton;observed_at_utc;source_id"
    )
    assert lines[1].startswith("20;Adenauer;406;49,630363;6,157175;Luxembourg;")
    assert len(lines) == 3
    plain = client.get("/v1/exports/gold_mobility_parkings.csv").content
    assert not plain.startswith(b"\xef\xbb\xbf") and b"49.630363" in plain  # CSV standard intact
    assert client.head("/v1/exports/gold_mobility_parkings.csv?excel=true").status_code == 200
    assert client.get("/v1/exports/inconnu.csv?excel=true").status_code == 404


def test_catalog_exposes_license_and_commercial_use(client: TestClient) -> None:
    (d,) = client.get("/v1/datasets").json()["datasets"]
    assert d["licenses"] == sorted(set(d["licenses"])) and d["licenses"]
    assert d["licenses"] == sorted({s["license_spdx"] for s in d["sources"]})
    assert d["commercial_use_safe"] is all(s["commercial_use_safe"] for s in d["sources"])
    assert client.get("/v1/datasets/mobility_parkings").json()["licenses"] == d["licenses"]


def test_business_pages_served_and_links_resolve(client: TestClient) -> None:
    import re

    for page in ("statut.html", "entreprises.html", "secteurs.html"):
        res = client.get(f"/{page}")
        assert res.status_code == 200 and "<title>" in res.text
        for href in re.findall(r'(?:href|src)="([^"#]+)', res.text):
            if not href.startswith(("http", "mailto")):
                ok = {200, 503} if href == "/health" else {200}  # 503 = collecteur arrêté, normal
                assert client.get("/" + href.split("?")[0].lstrip("/")).status_code in ok, href
    home = client.get("/").text
    assert 'href="entreprises.html"' in home and 'href="statut.html"' in home
    assert 'href="secteurs.html"' in home


def test_status_page_contract(client: TestClient) -> None:
    # POURQUOI : statut.html lit ces champs ; un renommage côté API casserait la page publique
    st = client.get("/v1/status").json()
    assert {"total_sources", "healthy_count", "attention_count", "error_count"} <= st["kpis"].keys()
    assert {"source_id", "domain", "status", "last_checked_utc", "last_changed_utc"} <= st[
        "sources"
    ][0].keys()
    assert client.get("/health").json()["etat"] in {"arrete", "degrade", "en_service"}


def test_unspecified_license_is_never_commercial_safe() -> None:
    # POURQUOI : sur les vraies tables Gold, « non précisée » ne peut pas annoncer « permis »
    from openlux.publish.opendata_lu import build_catalog

    cat = build_catalog()
    assert len(cat) > 20
    for d in cat:
        assert d["licenses"], d["dataset"]
        if "unspecified" in d["licenses"]:
            assert d["commercial_use_safe"] is False, d["dataset"]
    assert any(d["commercial_use_safe"] for d in cat)  # et les jeux CC0/CC-BY restent permis


def test_api_key_quota_and_usage(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("OPENLUX_API_KEYS", "acme:k-acme:2,beta:k-beta:5,mal:formé")
    url, h = "/v1/data/gold_mobility_parkings", {"X-API-Key": "k-acme"}
    assert client.get(url).status_code == 200  # sans clé : libre, non compté
    r = client.get(url, headers=h)
    assert r.status_code == 200 and r.headers["X-RateLimit-Remaining"] == "1"
    assert client.get("/v1/exports/gold_mobility_parkings.csv", headers=h).status_code == 200
    r = client.get(url, headers=h)
    assert r.status_code == 429 and int(r.headers["Retry-After"]) > 0
    assert r.headers["X-RateLimit-Remaining"] == "0" and "Quota" in r.json()["detail"]
    assert client.get(url, headers={"X-API-Key": "k-beta"}).status_code == 200  # quotas isolés
    assert client.get("/v1/datasets", headers=h).status_code == 200  # catalogue non compté
    u = client.get("/v1/usage", headers={"X-API-Key": "k-beta"}).json()
    assert (u["client"], u["used"], u["quota"]) == ("beta", 1, 5)  # /v1/usage ne consomme rien


def test_api_key_rejections_and_cors(client: TestClient, monkeypatch: pytest.MonkeyPatch) -> None:
    url = "/v1/data/gold_mobility_parkings"
    assert client.get(url, headers={"X-API-Key": "x"}).status_code == 401  # aucune clé configurée
    monkeypatch.setenv("OPENLUX_API_KEYS", "acme:k-acme:1")
    assert client.get(url, headers={"X-API-Key": "x"}).status_code == 401
    assert client.get("/v1/usage", headers={"X-API-Key": ""}).status_code == 401
    assert client.get("/v1/usage").status_code in (404, 405)  # sans clé : pas de compteur
    pre = client.options(
        url,
        headers={
            "Origin": "https://a.b",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "x-api-key",
        },
    )
    assert (
        pre.status_code == 200
        and "x-api-key" in pre.headers["access-control-allow-headers"].lower()
    )
    assert client.get(url, headers={"X-API-Key": "k-acme"}).status_code == 200
    r = client.get(url, headers={"X-API-Key": "k-acme", "Origin": "https://a.b"})
    assert r.status_code == 429 and r.headers["access-control-allow-origin"] == "*"


def _sector_ids() -> dict[str, list[str]]:
    import re

    html = Path("web/secteurs.html").read_text(encoding="utf-8")
    block = html.split("const SECTORS = {")[1].split("};")[0]
    return {
        m[1]: re.findall(r'"(gold_\w+)"', m[2])
        for m in re.finditer(r'(\w+): \["[^"]+", \[([^\]]*)\]', block)
    }


def test_sector_views_only_reference_real_gold_tables() -> None:
    # POURQUOI : secteurs.html liste des tables à la main ; un jeu renommé casserait la vue
    from openlux.core.gold import list_gold_datasets

    sectors = _sector_ids()
    assert set(sectors) == {"immobilier", "mobilite", "tourisme"}
    known = set(list_gold_datasets())
    for name, ids in sectors.items():
        assert len(ids) >= 3, name
        assert set(ids) <= known, (name, set(ids) - known)


def test_sector_views_commune_filter_contract(client: TestClient) -> None:
    # POURQUOI : la page appelle /v1/data/{id}?limit=5&commune=... ; le filtre ne casse rien
    ok = client.get("/v1/data/mobility_parkings?limit=5&commune=Luxembourg")
    assert ok.status_code == 200 and ok.json()["_meta"]["total_matched"] == 2
    none = client.get("/v1/data/mobility_parkings?limit=5&commune=Inconnue")
    assert none.status_code == 200 and none.json()["data"] == []
    assert client.get("/v1/data/mobility_parkings?limit=5&commune=").json()["data"]
    assert client.get("/v1/data/nope?limit=5&commune=x").status_code == 404
