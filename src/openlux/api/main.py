"""Rôle : API REST FastAPI exposant les Data Marts Gold en lecture seule et monitoring.
Entrées/Sorties : Requêtes HTTP GET -> JSON standardisé (_meta), streaming CSV/GeoJSON, Parquet.
Hors-scope : N'effectue aucune écriture en base ni modification de données.
"""

from __future__ import annotations

import asyncio
import contextlib
import os
import time
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import duckdb
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import (
    FileResponse,
    JSONResponse,
    PlainTextResponse,
    Response,
    StreamingResponse,
)
from starlette.staticfiles import StaticFiles

from openlux.api.web import API_INFO, discovery, install_http_policies
from openlux.config import load_sources_config
from openlux.core.alerts import (
    MAX_RADIUS_KM,
    alerts_atom,
    build_alerts,
    parse_points,
)
from openlux.core.gold import get_gold_table_path
from openlux.core.gold_query import (
    get_gold_metadata,
    query_gold_table,
    stream_gold_export,
)
from openlux.core.health import build_health, build_vitrine
from openlux.core.monitoring import build_monitoring_payload, format_prometheus_metrics
from openlux.core.quality import get_latest_source_health, get_source_run_history
from openlux.core.run_metrics import format_run_metrics
from openlux.publish.dcat import generate_dcat
from openlux.publish.opendata_lu import build_catalog, generate_datapackage

_cached_health: dict[str, Any] = {}
_cached_history: dict[str, Any] = {}


def _get_health_and_history() -> tuple[dict[str, Any], dict[str, Any]]:
    global _cached_health, _cached_history
    if (db := Path("data/openlux.duckdb")).exists():
        for _ in range(3):
            try:
                with duckdb.connect(str(db), read_only=True) as con:
                    _cached_health = get_latest_source_health(con)
                    _cached_history = get_source_run_history(con)
                break
            except Exception:
                time.sleep(0.05)
    return _cached_health, _cached_history


async def _bg_scheduler_loop() -> None:
    from openlux.cli import run_pipeline

    while True:  # POURQUOI : CancelledError (BaseException) n'est pas avalée : l'arrêt reste net
        with contextlib.suppress(Exception):
            await asyncio.to_thread(run_pipeline, due_only=True)
        await asyncio.sleep(60)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    sync = os.environ.get("OPENLUX_AUTO_SYNC") == "1"
    task = asyncio.create_task(_bg_scheduler_loop()) if sync else None
    yield
    if task:
        task.cancel()


app = FastAPI(**API_INFO, docs_url="/docs", lifespan=lifespan)
install_http_policies(app)


def _get_path_or_404(dataset: str) -> Path:
    if not (path := get_gold_table_path(dataset)):
        raise HTTPException(status_code=404, detail=f"Dataset '{dataset}' inconnu.")
    return path


@app.get("/v1/status")
def get_status() -> dict[str, Any]:
    sources = load_sources_config()
    health, history = _get_health_and_history()
    return build_monitoring_payload(sources, health, history)


@app.get("/health")
def get_health() -> JSONResponse:
    h = build_health(get_status(), app.version)
    return JSONResponse(h, status_code=503 if h["etat"] == "arrete" else 200)


@app.get("/vitrine.json")
def get_vitrine() -> dict[str, Any]:
    return build_vitrine(get_status())


@app.get("/metrics")
def get_prometheus_metrics() -> PlainTextResponse:
    sources = load_sources_config()
    health, _ = _get_health_and_history()
    text, db = format_prometheus_metrics(sources, health), Path("data/openlux.duckdb")
    for _ in range(3):  # POURQUOI : le collecteur écrit la base : verrou court, on réessaie
        try:
            with duckdb.connect(str(db), read_only=True) as con:
                return PlainTextResponse(text + format_run_metrics(con, sources))
        except duckdb.Error:
            time.sleep(0.05)
    return PlainTextResponse(text + format_run_metrics(None, sources))


def _alerts(points: str, radius_km: float) -> tuple[list[dict[str, Any]], datetime]:
    try:
        pts = parse_points(points)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
    now = datetime.now(UTC).replace(tzinfo=None)  # POURQUOI : Gold en UTC naïf, comme les parquets
    return build_alerts(pts, max(0.1, min(radius_km, MAX_RADIUS_KM)), now), now


@app.get("/v1/alerts")
def get_alerts(points: str, radius_km: float = 1.0) -> dict[str, Any]:
    """Alertes actives sur un trajet ou des sites : `points=lat,lon;lat,lon`."""
    alerts, now = _alerts(points, radius_km)
    return {
        "_meta": {"generated_utc": f"{now:%Y-%m-%dT%H:%M:%SZ}", "count": len(alerts)},
        "alerts": alerts,
    }


@app.get("/v1/alerts.atom")
def get_alerts_atom(request: Request, points: str, radius_km: float = 1.0) -> Response:
    """Même contenu en flux Atom : à brancher sur un lecteur RSS, Teams, Slack, Zapier."""
    alerts, now = _alerts(points, radius_km)
    base = os.environ.get("OPENLUX_PUBLIC_URL") or str(request.base_url)
    return Response(alerts_atom(alerts, base, now), media_type="application/atom+xml")


@app.get("/v1/datasets")
def list_datasets() -> dict[str, Any]:
    return {"datasets": build_catalog()}


@app.get("/v1/datasets/{dataset}")
def get_dataset(dataset: str) -> dict[str, Any]:
    stem = _get_path_or_404(dataset).stem  # POURQUOI : whitelist du registre Gold d'abord
    return next(d for d in build_catalog() if d["dataset"] == stem)


@app.get("/catalog.jsonld")
def get_dcat_catalog(request: Request) -> JSONResponse:
    # POURQUOI : derrière un proxy (Tailscale serve), l'URL publique déclarée prime sur l'hôte vu
    base = os.environ.get("OPENLUX_PUBLIC_URL") or str(request.base_url)
    return JSONResponse(generate_dcat(base=base), media_type="application/ld+json")


@app.get("/datapackage.json")
def get_datapackage() -> dict[str, Any]:
    return generate_datapackage()


@app.get("/v1/data/{dataset}")
def get_data(
    dataset: str,
    commune: str | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    lat: float | None = None,
    lon: float | None = None,
    radius_km: float | None = None,
    limit: int = 100,
    offset: int = 0,
) -> dict[str, Any]:
    path = _get_path_or_404(dataset)
    con, _, rows, total = query_gold_table(
        path,
        commune,
        date_from,
        date_to,
        lat,
        lon,
        radius_km,
        max(1, min(limit, 1000)),
        max(0, offset),
    )
    con.close()
    return {
        "_meta": get_gold_metadata(path, row_count=len(rows)) | {"total_matched": total},
        "data": rows,
    }


@app.api_route("/v1/exports/{dataset}.parquet", methods=["GET", "HEAD"])
def export_parquet(dataset: str) -> FileResponse:
    p = _get_path_or_404(dataset)
    return FileResponse(p, media_type="application/vnd.apache.parquet", filename=p.name)


@app.api_route("/v1/exports/{dataset}.csv", methods=["GET", "HEAD"])
def export_csv(dataset: str, excel: bool = False) -> StreamingResponse:
    p = _get_path_or_404(dataset)
    return StreamingResponse(
        stream_gold_export(p, False, excel),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{p.stem}.csv"'},
    )


@app.api_route("/v1/exports/{dataset}.geojson", methods=["GET", "HEAD"])
def export_geojson(dataset: str) -> StreamingResponse:
    p = _get_path_or_404(dataset)
    return StreamingResponse(
        stream_gold_export(p, True),
        media_type="application/geo+json",
        headers={"Content-Disposition": f'attachment; filename="{p.stem}.geojson"'},
    )


app.include_router(discovery)

# POURQUOI : monté en dernier, il ne masque ainsi aucune route /v1, /health ni /metrics
_WEB = Path("web").resolve()  # chemin figé à l'import : indépendant du cwd ensuite
# POURQUOI : refonte 3D servie en parallèle sur /3d (2e nom Tailscale openlux-3d), même API /v1
if Path("web3d").exists():
    app.mount("/3d", StaticFiles(directory=Path("web3d").resolve(), html=True), name="web3d")
if _WEB.exists():
    app.mount("/", StaticFiles(directory=_WEB, html=True), name="web")
