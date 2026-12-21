"""Rôle : Alertes sur mesure : croise chantiers, trafic, transports, grèves, météo et LU-Alert.
Entrées/Sorties : Points GPS (trajet ou sites) + rayon + instant -> liste d'alertes, JSON ou Atom.
Hors-scope : Aucun envoi (règle : une app ne notifie jamais) ; rien n'est stocké, Zero-PII.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

import duckdb

MAX_POINTS, MAX_RADIUS_KM, AHEAD_DAYS = 20, 50.0, 7


def parse_points(raw: str) -> list[tuple[float, float]]:
    """`lat,lon;lat,lon` -> points validés (1 à 20, dans le globe)."""
    try:
        pts = [tuple(float(v) for v in p.split(",")) for p in raw.split(";") if p.strip()]
    except ValueError:
        pts = []
    if not 1 <= len(pts) <= MAX_POINTS or any(
        len(p) != 2 or not (-90 <= p[0] <= 90 and -180 <= p[1] <= 180) for p in pts
    ):
        raise ValueError(f"points : 1 à {MAX_POINTS} couples 'lat,lon' séparés par ';'")
    return pts  # type: ignore[return-value]


def _dist(la: str, lo: str) -> str:
    # POURQUOI : haversine SQL pur (comme gold_query) ; NULL si la colonne est vide
    return (
        f"12742 * ASIN(SQRT(POWER(SIN(RADIANS({la} - p.plat) / 2), 2) + COS(RADIANS(p.plat)) "
        f"* COS(RADIANS({la})) * POWER(SIN(RADIANS({lo} - p.plon) / 2), 2)))"
    )


# type -> (table, id, titre, date, filtre « actif », distance) ; $now et $ahead sont des instants
_LOCAL = {
    "chantier": (
        "gold_roadwork_segments",
        "work_id",
        "coalesce(name, road_name, route_text)",
        "start_time_utc",
        "duplicate_of IS NULL AND (start_time_utc IS NULL OR start_time_utc <= $ahead) "
        "AND (end_time_utc IS NULL OR end_time_utc >= $now)",
        # POURQUOI : un chantier est un tronçon A→B : on teste son milieu et ses deux bouts
        f"least({_dist('lat', 'lon')}, {_dist('lat_a', 'lon_a')}, {_dist('lat_b', 'lon_b')})",
    ),
    "trafic": (
        "gold_traffic_events",
        "event_id",
        "concat_ws(' · ', road_name, situation_type, description)",
        "coalesce(start_time_utc, first_seen_utc)",
        "collected_at_utc >= $now - INTERVAL 2 DAY AND (start_time_utc IS NULL OR "
        "start_time_utc <= $ahead) AND (end_time_utc IS NULL OR end_time_utc >= $now)",
        _dist("lat", "lon"),
    ),
}
# POURQUOI : ces flux n'ont pas de coordonnées : ils concernent tout le pays tant qu'ils sont actifs
_NATIONAL = {
    "transport": (
        "gold_transit_disruptions",
        # POURQUOI : l'identifiant SNCB est un rang (0, 1, 2…), instable d'une collecte à l'autre
        "concat_ws(':', operator, title, start_time_utc)",
        "title",
        "start_time_utc",
        "start_time_utc <= $now AND (end_time_utc IS NULL OR end_time_utc >= $now)",
    ),
    "greve": (
        "gold_strikes_news",
        "article_id",
        "title",
        "published_at_utc",
        "published_at_utc >= $now - INTERVAL 3 DAY",
    ),
    "meteo": (
        "gold_weather_warnings",
        "alert_id",
        "concat_ws(' · ', area, severity, event)",
        "onset_utc",
        "onset_utc <= $now AND expires_utc >= $now AND severity <> 'Minor'",
    ),
    "lu-alert": (
        "gold_lu_alerts",
        "alert_id",
        "headline",
        "sent_at_utc",
        "status = 'Actual' AND msg_type <> 'Cancel' "
        "AND effective_at_utc <= $now AND expires_at_utc >= $now",
    ),
}


def build_alerts(
    points: list[tuple[float, float]],
    radius_km: float,
    now: datetime,
    gold_dir: Path | str = "data/gold",
) -> list[dict[str, Any]]:
    """Alertes actives près des points (proches) ou nationales ; table absente = ignorée."""
    gold, out = Path(gold_dir), []
    vals = ", ".join("(?::DOUBLE, ?::DOUBLE)" for _ in points)  # valeurs liées, jamais en f-string
    flat = [float(c) for p in points for c in p]
    with duckdb.connect(":memory:") as con:
        for kind, (table, i, t, d, where, dist) in _LOCAL.items():
            if (f := gold / f"{table}.parquet").exists():
                sql = (
                    f"SELECT '{kind}', {i}, {t}, {d}, round(min({dist}), 2) FROM read_parquet(?) "
                    f"CROSS JOIN (VALUES {vals}) p(plat, plon) WHERE {where} "
                    f"GROUP BY ALL HAVING min({dist}) <= ?"
                )
                out += _run(con, sql, [f.as_posix(), *flat, radius_km], now)
        for kind, (table, i, t, d, where) in _NATIONAL.items():
            if (f := gold / f"{table}.parquet").exists():
                cols = f"'{kind}', {i}, {t}, {d}, NULL"
                sql = f"SELECT DISTINCT {cols} FROM read_parquet(?) WHERE {where}"
                out += _run(con, sql, [f.as_posix()], now)
    return sorted(out, key=lambda a: a["since_utc"] or "", reverse=True)


def _run(con: duckdb.DuckDBPyConnection, sql: str, params: list[Any], now: datetime):
    named = {"now": now, "ahead": now + timedelta(days=AHEAD_DAYS)}
    # POURQUOI : instants (datetime Python, pas d'entrée utilisateur) inlinés : évite de mêler '?'
    for k, v in named.items():
        sql = sql.replace(f"${k}", f"TIMESTAMP '{v:%Y-%m-%d %H:%M:%S}'")
    return [
        {
            "type": r[0],
            "id": r[1],
            "title": r[2],
            "since_utc": f"{r[3]:%Y-%m-%dT%H:%M:%SZ}" if r[3] else None,
            "distance_km": r[4],
        }
        for r in con.execute(sql, params).fetchall()
    ]


def alerts_atom(alerts: list[dict[str, Any]], base: str, now: datetime) -> str:
    """Flux Atom : l'`id` d'une entrée est stable, un lecteur RSS n'alerte qu'une fois."""
    upd = max(
        (a["since_utc"] for a in alerts if a["since_utc"]), default=f"{now:%Y-%m-%dT%H:%M:%SZ}"
    )
    entries = "".join(
        f"<entry><id>openlux:{a['type']}:{escape(str(a['id']))}</id>"
        f'<title>[{a["type"]}] {escape(a["title"] or "")}</title><link href="{escape(base)}"/>'
        f"<updated>{a['since_utc'] or upd}</updated></entry>"
        for a in alerts
    )
    return (
        '<?xml version="1.0" encoding="utf-8"?><feed xmlns="http://www.w3.org/2005/Atom">'
        f"<id>openlux:alertes</id><title>OpenLux : alertes sur mesure</title>"
        f"<updated>{upd}</updated>"
        f"<author><name>OpenLux Hub</name></author>{entries}</feed>"
    )
