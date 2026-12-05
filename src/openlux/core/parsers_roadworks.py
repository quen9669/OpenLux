"""Rôle : Parser des tronçons de chantiers routiers (KML Ponts et Chaussées, flux CITA).
Entrées/Sorties : Reçoit un KML en octets et produit un dict par chantier (tracé GeoJSON + période).
Hors-scope : Aucun appel réseau ; le rattachement aux communes et le dédoublonnage sont en dbt.
"""

from __future__ import annotations

import hashlib
import html
import itertools
import json
import math
import re
import xml.etree.ElementTree as ET
from collections.abc import Callable

from openlux.core.parsers import _utc

_PERIOD = re.compile(
    r"(?:du (\d\d/\d\d/\d{4}) à (\d\d:\d\d) au (\d\d/\d\d/\d{4}) à (\d\d:\d\d)"
    r"|le (\d\d/\d\d/\d{4}) de (\d\d:\d\d) à (\d\d:\d\d))(?:, (.+))?"
)
_CELL = re.compile(r"<div class='divTableCell2'>(.*?)</div>", re.S)
_TAG = re.compile(r"<(?!img)[^>]+>")


def _path(coords: str) -> list[list[float]]:
    """Lon/lat à ~1 m près, sans altitude (inutile ici) ni points consécutifs identiques."""
    pts: list[list[float]] = []
    for tok in coords.split():
        lon, lat = (round(float(v), 5) for v in tok.split(",")[:2])
        if not pts or pts[-1] != [lon, lat]:
            pts.append([lon, lat])
    return pts


def _length_m(pts: list[list[float]]) -> int:
    # POURQUOI : approximation équirectangulaire (1° lat = 111,2 km ; 1° lon ≈ 72 km à 49,7° N)
    dist = (
        math.hypot((b[0] - a[0]) * 72000, (b[1] - a[1]) * 111200)
        for a, b in itertools.pairwise(pts)
    )
    return round(sum(dist))


def _restrictions(cells: list[str]) -> list[str]:
    """Libellés de restriction : titre d'icône (feux, barrée, déviation…) ou texte libre."""
    out = []
    for c in cells[1:]:
        title = re.search(r"title='([^']*)'", c)
        text = html.unescape(_TAG.sub("", re.sub(r"<img[^>]*>", "", c))).strip()
        out += [x for x in (html.unescape(title.group(1)) if title else "", text) if x]
    return out


def _placemark(pm: ET.Element, kind: str, ns: str) -> dict | None:
    desc = pm.findtext(f"{ns}description") or ""
    work_id = re.search(r"href='#(\d+)'", desc)
    coords = pm.findtext(f".//{ns}coordinates")
    if not (work_id and coords):
        return None
    pts = _path(coords)
    cols = {
        h.group(1): _CELL.findall(chunk)
        for chunk in desc.split("<div class='divTableColumn'>")
        if (h := re.match(r"<div class='divTableHeader'>([^<]+)</div>", chunk))
    }
    per = _PERIOD.search(html.unescape((cols.get("Circulation") or [""])[0]))
    d0, h0, d1, h1, day, a, b, note = per.groups() if per else (None,) * 8
    d0, d1, h0, h1 = d0 or day, d1 or day, h0 or a, h1 or b
    fmt = "%d/%m/%Y %H:%M"
    restr = _restrictions(cols.get("Circulation", []))
    route = html.unescape(
        _TAG.sub("", (cols.get("Route") or [""])[0].replace("<br />", " "))
    ).strip()
    mid = pts[len(pts) // 2] if pts else [None, None]
    return {
        "work_id": work_id.group(1),
        "kind": kind,
        "name": html.unescape(pm.findtext(f"{ns}name") or "")[:140] or None,
        "road_name": route.split(" ")[0] or None,
        "route_text": route or None,
        "start_time_utc": _utc(f"{d0} {h0}", fmt) if d0 else None,
        "end_time_utc": _utc(f"{d1} {h1}", fmt) if d1 else None,
        "restriction": " ; ".join(restr) or None,
        "full_closure": any("barrée" in r.lower() for r in restr),
        "mobility": html.unescape((cols.get("Type") or [""])[0]).strip() or None,
        "work_type": html.unescape((cols.get("Travaux") or [""])[0]).strip() or None,
        "period_note": note,
        "geometry": json.dumps({"type": "LineString", "coordinates": pts}, separators=(",", ":")),
        "length_m": _length_m(pts),
        "lat": mid[1],
        "lon": mid[0],
        "lon_a": pts[0][0],
        "lat_a": pts[0][1],
        "lon_b": pts[-1][0],
        "lat_b": pts[-1][1],
    }


def cita_kml_roadworks(raw: bytes, kind: str = "road") -> list[dict]:
    """Parse un KML de chantiers PCH (tracé, période, restriction)"""
    root = ET.fromstring(raw)
    ns = root.tag[: root.tag.index("}") + 1]
    recs = (_placemark(p, kind, ns) for p in root.iter(f"{ns}Placemark"))
    return [r for r in recs if r]


def cita_kml_cycle_roadworks(raw: bytes) -> list[dict]:
    return cita_kml_roadworks(raw, kind="cycle")


_MOIS = (
    "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split()
)
_FR_DATE = r"(?:\w+ )?(\d{1,2})(?:er)? (\w+) (\d{4})(?: à (\d{1,2})h(\d{2})?)?"
_FR_PERIOD = re.compile(rf"du {_FR_DATE} au {_FR_DATE}")


def _fr_dt(day: str, mois: str, year: str, h: str | None, m: str | None, end: bool) -> str | None:
    if mois.lower() not in _MOIS:
        return None
    hm = f"{h or ('23' if end else '00')}:{m or ('59' if end and not h else '00')}"
    iso = f"{year}-{_MOIS.index(mois.lower()) + 1:02d}-{int(day):02d} {hm}"
    return _utc(iso, "%Y-%m-%d %H:%M")


def esch_rss_roadworks(raw: bytes) -> list[dict]:
    """Parse le fil RSS d'Esch-sur-Alzette ; période lue dans le texte (pas de coordonnées)."""
    out = []
    for it in ET.fromstring(raw).iter("chantier"):
        title = it.findtext("title", "").strip()
        # POURQUOI : les champs chantierStart/End du flux sont décalés (-1 jour, voire -1 mois) par
        # rapport au texte publié : seule la période écrite dans le texte est reprise.
        per = _FR_PERIOD.search(it.findtext("description", ""))
        if not (title and per):
            continue
        g = per.groups()
        out.append(
            {
                "work_id": hashlib.sha1(f"{title}|{g[:3]}".encode()).hexdigest()[:12],
                "name": title[:140],
                "start_time_utc": _fr_dt(*g[:5], end=False),
                "end_time_utc": _fr_dt(*g[5:], end=True),
                "full_closure": "barr" in title.lower(),
            }
        )
    return out


ROADWORK_PARSERS: dict[str, Callable[[bytes], list[dict]]] = {
    "cita_kml_roadworks": cita_kml_roadworks,
    "cita_kml_cycle_roadworks": cita_kml_cycle_roadworks,
    "esch_rss_roadworks": esch_rss_roadworks,
}
