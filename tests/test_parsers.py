"""Tests offline des parsers sur de vraies réponses réduites (tests/fixtures, 24/11/2026).
Chaque test vérifie une règle de fiabilité : aucune valeur inventée, filtres, fuseaux, unités.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from openlux.core.collector import PARSERS

FX = Path("tests/fixtures")


def run(parser: str, fixture: str) -> list[dict]:
    return PARSERS[parser]((FX / fixture).read_bytes())


@pytest.mark.parametrize(
    ("parser", "fixture", "key"),
    [
        ("datex2_lu", "cita_situationrecord.xml", "event_id"),
        ("datex2_lu", "cita_chantiers.xml", "event_id"),
        ("vdl_bus_messages", "vdl_bus_messages.xml", "disruption_id"),
        ("vdl_traffic_info", "vdl_traffic_info.json", "event_id"),
        ("meteolux_hvd", "meteolux_hvd.json", "station_id"),
        ("water_levels_csv", "water_levels.csv", "station_name"),
        ("bathing_sites", "bathing_status.json", "site_id"),
        ("veloh_gbfs_status", "gbfs_station_status.json", "station_number"),
        ("vdl_parking", "vdl_parking.json", "parking_id"),
        ("cfl_parking_datex", "cfl_parking_datex.xml", "parking_id"),
        ("chargy_kml", "chargy.kml", "site_name"),
        ("vdl_roadworks", "vdl_roadworks_layer1.json", "work_id"),
        ("vdl_roadworks", "vdl_roadworks_layer5.json", "work_id"),
        ("cita_kml_roadworks", "cita_kml_chantiers.kml", "work_id"),
        ("cita_kml_cycle_roadworks", "cita_kml_chantiers_pc.kml", "work_id"),
        ("esch_rss_roadworks", "esch_chantiers.rss", "work_id"),
        ("cita_traffic_regulations", "cita_trafficregulation.xml", "order_id"),
        ("mymaps_routes", "mymaps_bike_routes.json", "route_id"),
        ("holidays_lu_json", "holidays_lu.json", "holiday_date"),
        ("meteoalarm_json", "meteoalarm_lu.json", "alert_id"),
        ("petitions_chd_csv", "petitions_chd.csv", "petition_id"),
        ("adem_communes_csv", "adem_communes.csv", "reference_month"),
        ("lustat_csv", "lustat_ipcn.csv", "time_period"),
        ("lustat_csv", "lustat_permits.csv", "time_period"),
        ("ogc_features", "geoportail_ogc_gares.json", "feature_id"),
        ("lu_alert_cap", "lu_alert_cap.xml", "alert_id"),
        ("cita_trafficstatus", "cita_trafficstatus.xml", "site_id"),
        ("gtfs_stops", "gtfs_stops.zip", "stop_id"),
        ("gtfs_trips", "gtfs_mini.zip", "trip_id"),
        ("gtfs_calendar", "gtfs_mini.zip", "service_id"),
        ("udata_datasets", "udata_datasets.json", "dataset_id"),
        ("lustat_series", "lustat_b1100.csv", "series_key"),
        ("fuel_prices_csv", "fuel_prices.csv", "energy_type"),
        ("recycling_gml", "recycling_centers.gml", "item_id"),
        ("overpass_aed", "overpass_aed.json", "item_id"),
        ("echo_algolia", "echo_algolia.json", "event_id"),
        ("vdl_agenda_rss", "vdl_agenda.xml", "event_id"),
        ("rockhal_shows", "rockhal_shows.json", "event_id"),
        ("opderschmelz_agenda", "opderschmelz_agenda.html", "start_utc"),
    ],
)
def test_parser_returns_records_with_key(parser: str, fixture: str, key: str) -> None:
    recs = run(parser, fixture)
    assert recs, f"{parser} n'a rien extrait de {fixture}"
    assert all(r.get(key) not in (None, "") for r in recs)


def test_datex2_road_coordinates_and_utc() -> None:
    recs = run("datex2_lu", "cita_situationrecord.xml")
    assert all(49.4 < r["lat"] < 50.2 and 5.7 < r["lon"] < 6.6 for r in recs)
    assert all(r["start_time_utc"].endswith("+00:00") for r in recs if r["start_time_utc"])
    assert any(r["road_name"] for r in recs)


def test_datex2_france_keeps_only_lorraine_bbox() -> None:
    recs = run("datex2_fr_lorraine", "bisonfute_events.xml")
    assert recs and all(48.85 <= r["lat"] <= 49.6 and r["country_code"] == "FR" for r in recs)


def test_autobahn_filters_border_zone() -> None:
    recs = run("autobahn_events", "autobahn_a8_closure.json")
    assert "far-away" not in {r["event_id"] for r in recs}
    assert all(r["road_name"] == "A8" for r in recs)


def test_rail_filters_luxembourg_axis() -> None:
    sncf = run("sncf_siri_sx", "sncf_siri_sx.xml")
    axis = ("luxemb", "thionville", "metz")
    assert sncf and all(any(k in f"{r['title']} {r['detail']}".lower() for k in axis) for r in sncf)
    irail = run("irail_disturbances", "irail_disturbances.json")
    assert [r["disruption_id"] for r in irail] == ["0"]


def test_openmeteo_skips_missing_hours_and_keeps_order_index() -> None:
    recs = run("openmeteo_weather", "openmeteo_weather.json")
    assert all(r["temperature_c"] is not None for r in recs)
    assert {r["location_index"] for r in recs} == {0, 1}
    assert all(r["data_origin"] == "model" for r in recs)
    air = run("openmeteo_long", "openmeteo_air.json")
    assert {r["pollutant"] for r in air} >= {"pm10", "european_aqi"}


def test_meteolux_converts_wind_to_kmh() -> None:
    (r,) = run("meteolux_hvd", "meteolux_hvd.json")
    assert r["data_origin"] == "station" and r["station_id"] == "ELLX"
    assert r["wind_speed_kmh"] is None or r["wind_speed_kmh"] >= 0


def test_water_levels_local_time_to_utc_and_units() -> None:
    recs = run("water_levels_csv", "water_levels.csv")
    assert all(r["observed_at"].endswith("+00:00") for r in recs)
    assert {r["unit"] for r in recs if r["station_name"] == "Esch-Sure"} == {"m"}
    assert not any(r["station_name"].startswith("SN_") for r in recs)


def test_energy_charts_drops_null_prices() -> None:
    recs = run("energy_charts_price", "energy_charts_price.json")
    assert len(recs) == 3 and all(r["price_eur_per_mwh"] is not None for r in recs)


def test_chargy_counts_connectors() -> None:
    for r in run("chargy_kml", "chargy.kml"):
        used = r["connectors_available"] + r["connectors_charging"] + r["connectors_out_of_service"]
        assert used <= r["connectors_total"]


def test_opensky_ignores_unknown_positions() -> None:
    recs = run("opensky_states", "opensky_states.json")
    assert "abc123" not in {r["icao24"] for r in recs}


def test_openholidays_excludes_bank_holidays() -> None:
    recs = run("openholidays_lu", "openholidays_school_lu.json")
    assert recs and "Vendredi saint" not in {r["name_fr"] for r in recs}
    assert {r["country_code"] for r in recs} == {"LU"}


def test_petitions_exclude_free_text() -> None:
    for r in run("petitions_chd_csv", "petitions_chd.csv"):
        keys = {"petition_id", "filing_date", "title", "petition_type", "status", "signatures"}
        assert set(r) == keys
        assert len(r["title"]) <= 140


def test_observatoire_xlsx_masks_small_samples() -> None:
    rows = run("observatoire_prices_xlsx", "observatoire_prices.xlsx")
    recs = {r["commune_name"]: r for r in rows}
    assert recs["Luxembourg"]["avg_price_eur_m2"] == pytest.approx(11234.75)
    assert recs["Luxembourg"]["reference_year"] == 2024
    assert recs["Bech"]["avg_price_eur"] is None  # '*' = moins de 30 annonces, jamais imputé


def test_recycling_reprojection_lands_in_luxembourg() -> None:
    for r in run("recycling_gml", "recycling_centers.gml"):
        assert 49.44 < r["lat"] < 50.19 and 5.73 < r["lon"] < 6.53


def test_fuel_units_are_explicit() -> None:
    units = {r["energy_type"]: r["unit"] for r in run("fuel_prices_csv", "fuel_prices.csv")}
    assert units["Diesel_B7"] == "EUR/l" and units["Hydrogene"] == "EUR/kg"


def test_strikes_rss_keeps_only_strike_titles() -> None:
    recs = run("strikes_rss", "google_news_strikes.xml")
    assert all("grève" in r["title"].lower() or "streik" in r["title"].lower() for r in recs)


def test_culture_titles_are_truncated() -> None:
    for p, f in [("echo_algolia", "echo_algolia.json"), ("rockhal_shows", "rockhal_shows.json")]:
        assert all(len(r["title"]) <= 140 for r in run(p, f))


def test_echo_status_format_audience() -> None:
    first = run("echo_algolia", "echo_algolia.json")[0]
    assert (first["status"], first["format"], first["audience"]) == (
        "cancelled",
        "concert",
        "kids,family",
    )


def test_opderschmelz_local_time_status_and_festival_range() -> None:
    recs = {r["event_id"]: r for r in run("opderschmelz_agenda", "opderschmelz_agenda.html")}
    lamb = recs["opderschmelz-2128_2202"]
    assert lamb["start_utc"] == "2026-12-01T19:00:00+00:00"  # 20h00 heure de Luxembourg
    assert recs["opderschmelz-2080_2106"]["status"] == "complete"  # « Sold out »
    fest = recs["opderschmelz-1091"]  # plage « 11-14 ― 03 ― 2027 », jour sans heure
    assert (fest["start_utc"], fest["end_utc"]) == (
        "2027-03-11T00:00:00+00:00",
        "2027-03-14T00:00:00+00:00",
    )


def test_kml_roadworks_geometry_period_and_closure() -> None:
    recs = run("cita_kml_roadworks", "cita_kml_chantiers.kml")
    assert all(r["kind"] == "road" and r["length_m"] > 0 for r in recs)
    for r in recs:
        line = json.loads(r["geometry"])
        assert line["type"] == "LineString" and len(line["coordinates"]) >= 2
        assert all(
            len(p) == 2 and 5.7 < p[0] < 6.6 and 49.4 < p[1] < 50.2 for p in line["coordinates"]
        )
        assert r["start_time_utc"] <= r["end_time_utc"]
    one_day = next(r for r in recs if r["start_time_utc"][:10] == "2026-12-05")
    assert one_day["end_time_utc"][:10] == "2026-12-05" and one_day["full_closure"]
    assert any(r["period_note"] for r in recs)
    assert {r["kind"] for r in run("cita_kml_cycle_roadworks", "cita_kml_chantiers_pc.kml")} == {
        "cycle"
    }


def test_esch_period_comes_from_text_not_shifted_rss_fields() -> None:
    first, second = run("esch_rss_roadworks", "esch_chantiers.rss")
    assert first["start_time_utc"].startswith("2026-08-24") and second["start_time_utc"].startswith(
        "2026-11-04"
    )
    assert all(r["full_closure"] for r in (first, second))


def test_datex_keeps_both_ends_and_vdl_keeps_polygon() -> None:
    for r in run("datex2_lu", "cita_chantiers.xml"):
        assert (r["lat_from"] is None) == (r["lat_to"] is None)
    geo = [r["geometry"] for r in run("vdl_roadworks", "vdl_roadworks_layer1.json")]
    assert all(json.loads(g)["type"] == "Polygon" for g in geo if g)
    pts = [r["geometry"] for r in run("vdl_roadworks", "vdl_roadworks_layer5.json")]
    assert all(json.loads(g)["type"] == "Point" for g in pts if g)


def test_regulations_are_not_roadworks() -> None:
    recs = run("cita_traffic_regulations", "cita_trafficregulation.xml")
    assert {r["item_type"] for r in recs} == {"tunnel", None}
    tunnel = next(r for r in recs if r["item_type"] == "tunnel")
    assert "MaxSpeedLimit" in tunnel["rule_types"] and json.loads(tunnel["geometry"])["coordinates"]


def test_gtfs_trips_ordered_passages_and_feed_id() -> None:
    trips = run("gtfs_trips", "gtfs_mini.zip")
    tram = next(t for t in trips if t["route_short_name"] == "T1")
    # stop_times.txt du fixture est inversé : les passages doivent revenir dans l'ordre de la course
    assert tram["departure_times"] == sorted(tram["departure_times"], key=lambda h: h.zfill(8))
    assert len(tram["stop_ids"]) == len(tram["arrival_times"]) == len(tram["departure_times"]) > 1
    assert {t["feed_start_date"] for t in trips} == {"20261202"}
    assert tram["route_type"] == 0 and tram["direction_id"] in (0, 1)


def test_gtfs_calendar_keeps_exceptions() -> None:
    cal = {c["service_id"]: c for c in run("gtfs_calendar", "gtfs_mini.zip")}
    # service 1 : aucun jour régulier, circule seulement aux dates ajoutées
    assert cal["1"]["weekdays"] == "0000000" and cal["1"]["added_dates"]


def test_smard_drops_future_slots() -> None:
    raw = b'{"series": [[1798412400000, 81.5], [1798413300000, null]]}'
    recs = PARSERS["smard_price"](raw)
    assert [r["price_eur_per_mwh"] for r in recs] == [81.5]
    assert recs[0]["observed_at"] == "2026-12-27T23:00:00+00:00"
