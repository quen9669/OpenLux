"""Rôle : clés API par entreprise (en-tête X-API-Key) et quota quotidien sur les données et exports.
Entrées/Sorties : OPENLUX_API_KEYS="nom:clé:quota_jour,..." + requête -> compteur sqlite -> 401/429.
Hors-scope : accès sans clé (reste libre, non compté), facturation, création de clés (OpenBao).
"""

from __future__ import annotations

import asyncio
import hmac
import os
import sqlite3
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response

_METERED = ("/v1/data/", "/v1/exports/", "/v1/usage")


def load_keys() -> dict[str, tuple[str, int]]:
    """Clé -> (entreprise, quota/jour), relu à chaque requête : rotation sans redémarrage."""
    keys: dict[str, tuple[str, int]] = {}
    for item in filter(
        None, (s.strip() for s in os.environ.get("OPENLUX_API_KEYS", "").split(","))
    ):
        name, _, rest = item.partition(":")
        key, _, quota = rest.partition(":")
        if name and key and quota.isdigit():
            keys[key] = (name, int(quota))
    return keys


def _count(client: str, day: str, bump: bool) -> int:
    # POURQUOI : sqlite3 (stdlib) plutôt que le DuckDB du collecteur, qui garde le verrou d'écriture
    db = Path("data/api_usage.sqlite")
    db.parent.mkdir(parents=True, exist_ok=True)
    with sqlite3.connect(db, timeout=5) as con:
        con.execute("CREATE TABLE IF NOT EXISTS usage(client, day, n, PRIMARY KEY(client, day))")
        if bump:
            con.execute(
                "INSERT INTO usage VALUES (?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1",
                (client, day),
            )
        row = con.execute("SELECT n FROM usage WHERE client=? AND day=?", (client, day)).fetchone()
    return row[0] if row else 0


def _match(sent: str) -> tuple[str, int] | None:
    found = None
    for (
        key,
        who,
    ) in load_keys().items():  # POURQUOI : comparaison à temps constant, sans fuite par timing
        if hmac.compare_digest(key.encode(), sent.encode()):
            found = who
    return found


async def _quota_gate(request: Request, call_next: Any) -> Response:
    sent = request.headers.get("x-api-key")
    path = request.url.path
    if sent is None or request.method not in ("GET", "HEAD") or not path.startswith(_METERED):
        return await call_next(request)
    if not (who := _match(sent)):
        return JSONResponse({"detail": "Clé API inconnue."}, status_code=401)
    name, quota = who
    now = datetime.now(UTC)
    n = await asyncio.to_thread(_count, name, now.date().isoformat(), path != "/v1/usage")
    reset = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    info = {
        "X-RateLimit-Limit": str(quota),
        "X-RateLimit-Remaining": str(max(0, quota - n)),
        "X-RateLimit-Reset": str(int(reset.timestamp())),
    }
    if n > quota:
        retry = {"Retry-After": str(int((reset - now).total_seconds())), **info}
        return JSONResponse({"detail": f"Quota quotidien atteint ({quota})."}, 429, retry)
    if path == "/v1/usage":
        return JSONResponse(
            {"client": name, "date": now.date().isoformat(), "used": n, "quota": quota}
        )
    res = await call_next(request)
    res.headers.update(info)
    return res


def install_api_keys(app: FastAPI) -> None:
    app.middleware("http")(_quota_gate)
