"""Rôle : Parsers de flux data.public.lu à structure fixe (trafic mesuré Cita, GTFS).
Entrées/Sorties : Reçoit des octets (XML DATEX II ou zip GTFS) ; produit des dicts plats WGS84.
Hors-scope : shapes.txt, transfers.txt et frequencies.txt du GTFS ; aucun appel réseau.
"""

from __future__ import annotations

import csv
import io
import xml.etree.ElementTree as ET
import zipfile
from collections.abc import Callable

from openlux.core.parsers import _f, _j, _utc, _x


def cita_trafficstatus(raw: bytes) -> list[dict]:
    """Parse le DATEX II MeasuredDataPublication Cita : vitesse, débit et occupation par site."""
    out = []
    for sm in (e for e in ET.fromstring(raw).iter() if e.tag.endswith("}siteMeasurements")):
        ref = next(e for e in sm if e.tag.endswith("}measurementSiteReference")).get("id")
        vals = {}
        for mv in (e for e in sm.iter() if e.tag.endswith("}basicData")):
            kind = mv.get("{http://www.w3.org/2001/XMLSchema-instance}type")
            vals[kind] = {
                "TrafficSpeed": _x(mv, "speed"),
                "TrafficFlow": _x(mv, "vehicleFlowRate"),
                "TrafficConcentration": _x(mv, "percentage"),
            }.get(kind)
        loc = next((e for e in sm.iter() if e.tag.endswith("}locationForDisplay")), None)
        out.append(
            {
                "site_id": ref,
                "road": _x(sm, "roadNumber"),
                "direction": _x(sm, "directionBoundOnLinearSection"),
                "observed_at": _utc(_x(sm, "measurementTimeDefault")),
                "speed_kmh": _f(vals.get("TrafficSpeed")),
                "flow_veh_per_h": _f(vals.get("TrafficFlow")),
                "occupancy_pct": _f(vals.get("TrafficConcentration")),
                "lat": _f(_x(loc, "latitude")) if loc is not None else None,
                "lon": _f(_x(loc, "longitude")) if loc is not None else None,
            }
        )
    return out


def gtfs_stops(raw: bytes) -> list[dict]:
    """Parse stops.txt d'un zip GTFS (Mobiliteit.lu) : arrêts, gares et accessibilité."""
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        rows = csv.DictReader(io.TextIOWrapper(z.open("stops.txt"), encoding="utf-8-sig"))
        return [
            {
                "stop_id": r["stop_id"],
                "stop_name": r["stop_name"],
                "lat": _f(r["stop_lat"]),
                "lon": _f(r["stop_lon"]),
                "location_type": int(r["location_type"] or 0),
                "parent_station": r["parent_station"] or None,
                "wheelchair_boarding": int(r["wheelchair_boarding"] or 0),
                "platform_code": r["platform_code"] or None,
            }
            for r in rows
            if _f(r["stop_lat"]) is not None
        ]


def _gtfs(z: zipfile.ZipFile, name: str) -> csv.DictReader:
    return csv.DictReader(io.TextIOWrapper(z.open(name), encoding="utf-8-sig"))


def _feed(z: zipfile.ZipFile) -> str:
    # POURQUOI : service_id et trip_id sont renumérotés à chaque dépôt hebdomadaire ; le début de
    # validité du fichier les rend uniques dans l'historique accumulé
    return min(r["start_date"] for r in _gtfs(z, "calendar.txt"))


def gtfs_trips(raw: bytes) -> list[dict]:
    """Parse trips + routes + stop_times : une course avec la liste ordonnée de ses passages."""
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        ag = {r["agency_id"]: r["agency_name"] for r in _gtfs(z, "agency.txt")}
        rt = {r["route_id"]: r for r in _gtfs(z, "routes.txt")}
        st: dict[str, list] = {}
        # POURQUOI : listes par course plutôt qu'une ligne par passage (770 k) : 10x moins de dicts
        for r in _gtfs(z, "stop_times.txt"):
            st.setdefault(r["trip_id"], []).append(
                (int(r["stop_sequence"]), r["stop_id"], r["arrival_time"], r["departure_time"])
            )
        feed, out = _feed(z), []
        for t in _gtfs(z, "trips.txt"):
            r, p = rt[t["route_id"]], sorted(st.pop(t["trip_id"], []))
            out.append(
                {
                    "feed_start_date": feed,
                    "trip_id": t["trip_id"],
                    "service_id": t["service_id"],
                    "route_short_name": r["route_short_name"],
                    "route_type": int(r["route_type"]),
                    "agency_name": ag.get(r["agency_id"]),
                    "trip_headsign": t["trip_headsign"] or None,
                    "direction_id": int(t["direction_id"]) if t["direction_id"] else None,
                    "stop_ids": [x[1] for x in p],
                    "arrival_times": [x[2] for x in p],
                    "departure_times": [x[3] for x in p],
                }
            )
        return out


def gtfs_calendar(raw: bytes) -> list[dict]:
    """Parse calendar + calendar_dates : jours de circulation et exceptions par service."""
    days = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        cal = {
            r["service_id"]: {
                "weekdays": "".join(r[d] for d in days),
                "start_date": r["start_date"],
                "end_date": r["end_date"],
            }
            for r in _gtfs(z, "calendar.txt")
        }
        add: dict[str, list] = {}
        rem: dict[str, list] = {}
        for r in _gtfs(z, "calendar_dates.txt"):
            (add if r["exception_type"] == "1" else rem).setdefault(r["service_id"], []).append(
                r["date"]
            )
        feed = _feed(z)
    # POURQUOI : ordre trié = même payload, même SHA-256 d'une collecte à l'autre (UNCHANGED)
    return [
        {"feed_start_date": feed, "service_id": s, "weekdays": "0000000"}
        | cal.get(s, {})
        | {"added_dates": add.get(s, []), "removed_dates": rem.get(s, [])}
        for s in sorted(cal.keys() | add.keys() | rem.keys())
    ]


def udata_datasets(raw: bytes) -> list[dict]:
    """Parse une page de l'API udata en inventaire (sans description ni ressources)."""
    out = []
    for d in _j(raw).get("data", []):
        res, m = d.get("resources") or [], d.get("metrics") or {}
        out.append(
            {
                "dataset_id": d["id"],
                "slug": d.get("slug"),
                "title": (d.get("title") or "")[:140],
                "organization": (d.get("organization") or {}).get("name"),
                "license": d.get("license"),
                "frequency": d.get("frequency"),
                "created_at_src": _utc(d.get("created_at")),
                "last_modified_src": _utc(d.get("last_modified")),
                "resources_count": len(res),
                "formats": ",".join(sorted({r["format"] for r in res if r.get("format")})),
                "views": m.get("views"),
                "followers": m.get("followers"),
                "reuses": m.get("reuses"),
                "archived": bool(d.get("archived")),
                "page_url": d.get("page"),
            }
        )
    return out


DATAPUB_PARSERS: dict[str, Callable[[bytes], list[dict]]] = {
    f.__name__: f
    for f in (cita_trafficstatus, gtfs_stops, gtfs_trips, gtfs_calendar, udata_datasets)
}
