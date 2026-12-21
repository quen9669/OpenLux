"""Rôle : Politique HTTP du portail (cache, CORS lecture seule) et fichiers de découverte.
Entrées/Sorties : Requêtes HTTP -> ETag, Last-Modified, Cache-Control, robots, sitemap, Atom.
Hors-scope : Aucune donnée servie ici ; les tables Gold restent dans main.py.
"""

from __future__ import annotations

import re
from email.utils import formatdate
from typing import Any
from xml.sax.saxutils import escape

from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse, Response

from openlux.api.keys import install_api_keys
from openlux.core.gold import get_gold_table_path, list_gold_datasets
from openlux.publish.community import atom_feed
from openlux.publish.opendata_lu import build_catalog

discovery = APIRouter()
API_INFO: dict[str, str] = {
    "title": "OpenLux Hub API",
    "version": "0.1.0",
    "summary": "Données ouvertes du Luxembourg : tables Gold en lecture seule.",
    "description": (
        "Tables Gold mesurées (Parquet ZSTD) issues de sources publiques, Zero-PII. "
        "Catalogue : `/v1/datasets` ; lignes filtrées : `/v1/data/{dataset}` ; exports "
        "Parquet, CSV, GeoJSON : `/v1/exports/{dataset}.{format}`. Lecture seule, CORS ouvert, "
        "en-têtes ETag/Last-Modified ; la licence de chaque jeu est celle de ses sources."
    ),
}
_GOLD_URL = re.compile(r"/v1/(?:data|exports)/([^/]+?)(?:\.(?:parquet|csv|geojson))?")
_SITEMAP_NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
_LIVE = ("/health", "/metrics", "/v1/status", "/vitrine.json")


def _gold_validators(url_path: str) -> dict[str, str]:
    """ETag faible et Last-Modified d'une table Gold, d'après son fichier Parquet."""
    m = _GOLD_URL.fullmatch(url_path)
    if not (m and (p := get_gold_table_path(m[1]))):
        return {}
    st = p.stat()  # POURQUOI : taille + mtime, sans relire le Parquet (hash trop coûteux par appel)
    tag = f'W/"{st.st_size:x}-{st.st_mtime_ns:x}"'
    return {"ETag": tag, "Last-Modified": formatdate(st.st_mtime, usegmt=True)}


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


def install_http_policies(app: FastAPI) -> None:
    """Cache HTTP puis CORS ; CORS ajouté en dernier = couche externe."""
    app.middleware("http")(_http_cache)
    install_api_keys(app)  # POURQUOI : après le cache = couche plus externe : un 304 compte aussi
    # POURQUOI : ajouté en dernier = couche externe : préflights et réponses 304 portent aussi CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["GET", "HEAD", "OPTIONS"],
        allow_headers=["X-API-Key"],
        expose_headers=["ETag", "Last-Modified", "Content-Disposition", "Retry-After"]
        + ["X-RateLimit-Limit", "X-RateLimit-Remaining", "X-RateLimit-Reset"],
    )


@discovery.get("/robots.txt", response_class=PlainTextResponse)
def robots_txt(request: Request) -> str:
    return f"User-agent: *\nAllow: /\nDisallow: /metrics\nSitemap: {request.base_url}sitemap.xml\n"


@discovery.get("/sitemap.xml")
def sitemap_xml(request: Request) -> Response:
    """Accueil, documentation OpenAPI et permalien de chaque table Gold publiée."""
    base = str(request.base_url)
    urls = [base, f"{base}docs"] + [f"{base}#dataset/{d}" for d in sorted(list_gold_datasets())]
    locs = "".join(f"<url><loc>{escape(u)}</loc></url>" for u in urls)
    xml = f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="{_SITEMAP_NS}">{locs}</urlset>'
    return Response(xml, media_type="application/xml")


@discovery.get("/feed.xml")
def feed_xml(request: Request) -> Response:
    if not (xml := atom_feed(build_catalog(), str(request.base_url))):
        raise HTTPException(status_code=404, detail="Aucune collecte mesurée.")
    return Response(xml, media_type="application/atom+xml")
