"""Rôle : API REST FastAPI exposant les Data Marts Gold en lecture seule et monitoring.
Entrées/Sorties : Requêtes HTTP GET -> JSON standardisé (_meta), streaming CSV/GeoJSON, Parquet.
Hors-scope : N'effectue aucune écriture en base ni modification de données.
"""

from __future__ import annotations

import asyncio
import os
import re
import time
from contextlib import asynccontextmanager
from email.utils import formatdate
from pathlib import Path
from typing import Any

import duckdb
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import (
    FileResponse,
    JSONResponse,
    PlainTextResponse,
    Response,
    StreamingResponse,
)
from starlette.staticfiles import StaticFiles

from openlux.config import load_sources_config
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
from openlux.publish.opendata_lu import build_catalog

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
    try:
        from openlux.cli import run_pipeline

        await asyncio.to_thread(run_pipeline, due_only=True)
    except Exception:
        pass
    while True:
        try:
            await asyncio.sleep(60)
            from openlux.cli import run_pipeline

            await asyncio.to_thread(run_pipeline, due_only=True)
        except (asyncio.CancelledError, KeyboardInterrupt):
            break
        except Exception:
            pass


@asynccontextmanager
async def lifespan(_app: FastAPI):
    sync = os.environ.get("OPENLUX_AUTO_SYNC") == "1"
    task = asyncio.create_task(_bg_scheduler_loop()) if sync else None
    yield
    if task:
        task.cancel()


app = FastAPI(
    title="OpenLux Hub API",
    version="0.1.0",
    summary="Données ouvertes du Luxembourg : tables Gold en lecture seule.",
    description=(
        "Tables Gold mesurées (Parquet ZSTD) issues de sources publiques, Zero-PII. "
        "Catalogue : `/v1/datasets` ; lignes filtrées : `/v1/data/{dataset}` ; exports "
        "Parquet, CSV, GeoJSON : `/v1/exports/{dataset}.{format}`. Lecture seule, CORS ouvert, "
        "en-têtes ETag/Last-Modified ; la licence de chaque jeu est celle de ses sources."
    ),
    docs_url="/docs",
    lifespan=lifespan,
)
_GOLD_URL = re.compile(r"/v1/(?:data|exports)/([^/]+?)(?:\.(?:parquet|csv|geojson))?")
_LIVE = ("/health", "/metrics", "/v1/status", "/vitrine.json")


def _gold_validators(url_path: str) -> dict[str, str]:
    """ETag faible et Last-Modified d'une table Gold, d'après son fichier Parquet."""
    m = _GOLD_URL.fullmatch(url_path)
    if not (m and (p := get_gold_table_path(m[1]))):
        return {}
    st = p.stat()  # POURQUOI : taille + mtime, sans relire le Parquet (hash trop coûteux par appel)
    tag = f'W/"{st.st_size:x}-{st.st_mtime_ns:x}"'
    return {"ETag": tag, "Last-Modified": formatdate(st.st_mtime, usegmt=True)}


@app.middleware("http")
async def _http_cache(request: Request, call_next: Any) -> Response:
    v = _gold_validators(request.url.path)
    if v and v["ETag"] in request.headers.get("if-none-match", ""):
        return Response(status_code=304, headers=v)
    res = await call_next(request)
    # POURQUOI : l'état de santé n'est jamais servi en cache, même en 503
    if request.url.path in _LIVE:
        res.headers["Cache-Control"] = "no-cache"
    elif res.status_code == 200:
        res.headers.update(v)
        res.headers.setdefault("Cache-Control", "public, max-age=300")
    return res


# POURQUOI : ajouté en dernier = couche externe : préflights et réponses 304 portent aussi CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "HEAD", "OPTIONS"],
    expose_headers=["ETag", "Last-Modified", "Content-Disposition"],
)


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


@app.get("/v1/datasets")
def list_datasets() -> dict[str, Any]:
    return {"datasets": build_catalog()}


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
def export_csv(dataset: str) -> StreamingResponse:
    p = _get_path_or_404(dataset)
    return StreamingResponse(
        stream_gold_export(p, False),
        media_type="text/csv",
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


# POURQUOI : monté en dernier, il ne masque ainsi aucune route /v1, /health ni /metrics
_WEB = Path("web").resolve()  # chemin figé à l'import : indépendant du cwd ensuite
if _WEB.exists():
    app.mount("/", StaticFiles(directory=_WEB, html=True), name="web")
