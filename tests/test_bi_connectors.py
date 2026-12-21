"""Non-régression du branchement Excel / Power BI : exports CSV et page tutoriel (offline)."""

from __future__ import annotations

import csv
import io
from pathlib import Path

import duckdb
import pytest
from fastapi.testclient import TestClient

from openlux.api.main import app

# POURQUOI : virgule, guillemet, `;` et saut de ligne cassent un CSV mal échappé
NAME = 'Café "Étoile", rue; 1\nbis'


@pytest.fixture
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> TestClient:
    root = Path.cwd()
    (tmp_path / "data" / "gold").mkdir(parents=True)
    (tmp_path / "config").mkdir()
    for n in ("sources.toml", "catalog.toml"):
        (tmp_path / "config" / n).write_text((root / "config" / n).read_text(encoding="utf-8"))
    (tmp_path / "web").symlink_to(root / "web")
    pq = (tmp_path / "data" / "gold" / "gold_mobility_parkings.parquet").as_posix()
    with duckdb.connect() as con:
        con.execute(
            f"COPY (SELECT * FROM (VALUES (1, ?, 3.5, 49.6, 6.1, TIMESTAMP '2026-11-24 20:55:00'), "
            "(2, NULL, NULL, NULL, NULL, NULL), (3, 'Plain', 0.25, 49.7, 6.2, "
            "TIMESTAMP '2026-11-25 08:00:00')) t(parking_id, parking_name, ratio, lat, lon, "
            f"observed_at_utc)) TO '{pq}' (FORMAT PARQUET)",
            [NAME],
        )
    monkeypatch.chdir(tmp_path)
    return TestClient(app)


URL = "/v1/exports/gold_mobility_parkings.csv"


def test_csv_roundtrips_tricky_values(client: TestClient) -> None:
    rows = list(csv.reader(io.StringIO(client.get(URL).content.decode("utf-8"), newline="")))
    assert rows[0] == ["parking_id", "parking_name", "ratio", "lat", "lon", "observed_at_utc"]
    assert rows[1][:3] == ["1", NAME, "3.5"]  # point décimal : attendu par Power BI (Csv.Document)
    assert rows[2][1:] == ["", "", "", "", ""]  # NULL = cellule vide, jamais "None" ni 0
    assert len(rows) == 4


def test_excel_csv_roundtrips_with_semicolon(client: TestClient) -> None:
    text = client.get(URL + "?excel=true").content.decode("utf-8-sig")
    rows = list(csv.reader(io.StringIO(text, newline=""), delimiter=";"))
    assert rows[1][1] == NAME and rows[1][2] == "3,5" and rows[3][2] == "0,25"
    assert rows[2][1:] == ["", "", "", "", ""] and len(rows) == 4


def test_csv_row_count_matches_api(client: TestClient) -> None:
    total = client.get("/v1/data/gold_mobility_parkings").json()["_meta"]["total_matched"]
    body = client.get(URL).content.decode("utf-8")
    assert len(list(csv.reader(io.StringIO(body, newline="")))) - 1 == total == 3


def test_all_export_formats_serve_same_dataset(client: TestClient) -> None:
    for ext, mime in (("csv", "text/csv"), ("geojson", "application/geo+json")):
        res = client.get(f"/v1/exports/gold_mobility_parkings.{ext}")
        assert res.status_code == 200 and res.headers["content-type"].startswith(mime)
        assert 'filename="gold_mobility_parkings.' in res.headers["content-disposition"]
    assert client.get("/v1/exports/gold_mobility_parkings.parquet").content[:4] == b"PAR1"


@pytest.mark.parametrize("bad", ["inconnu", "..%2Fsecret", "a'b", "gold_mobility_parkings%27--"])
def test_csv_rejects_unknown_or_hostile_dataset_names(client: TestClient, bad: str) -> None:
    for q in ("", "?excel=true"):
        assert client.get(f"/v1/exports/{bad}.csv{q}").status_code in (404, 400)


def test_excel_flag_is_boolean_and_default_is_plain_csv(client: TestClient) -> None:
    assert client.get(URL + "?excel=false").content == client.get(URL).content
    assert client.get(URL + "?excel=banane").status_code == 422
    assert not client.get(URL).content.startswith(b"\xef\xbb\xbf")


def test_export_is_stable_between_refreshes(client: TestClient) -> None:
    # POURQUOI : une actualisation Excel/Power BI ne doit pas changer de colonnes ni d'ordre
    assert client.get(URL).content == client.get(URL).content
    etag = client.get(URL).headers["etag"]
    assert client.get(URL, headers={"If-None-Match": etag}).status_code == 304


def test_connector_page_and_links(client: TestClient) -> None:
    page = client.get("/connecteurs.html")
    assert page.status_code == 200 and "Csv.Document(Web.Contents(" in page.text
    assert "Encoding=65001" in page.text and "?excel=true" in page.text
    assert "fonts.googleapis" not in page.text  # autonome, aucune ressource externe
    ent = client.get("/entreprises.html").text
    assert 'href="connecteurs.html"' in ent and "connecteurs.html?dataset=" in ent
