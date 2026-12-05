-- Staging chantiers nationaux : toutes les sources, un schéma commun (tronçon A→B, tracé GeoJSON, période)
{% set kml = {'work_id': 'VARCHAR', 'kind': 'VARCHAR', 'name': 'VARCHAR', 'road_name': 'VARCHAR', 'route_text': 'VARCHAR', 'start_time_utc': 'VARCHAR', 'end_time_utc': 'VARCHAR', 'restriction': 'VARCHAR', 'full_closure': 'BOOLEAN', 'mobility': 'VARCHAR', 'work_type': 'VARCHAR', 'period_note': 'VARCHAR', 'geometry': 'VARCHAR', 'length_m': 'INTEGER', 'lat': 'DOUBLE', 'lon': 'DOUBLE', 'lat_a': 'DOUBLE', 'lon_a': 'DOUBLE', 'lat_b': 'DOUBLE', 'lon_b': 'DOUBLE'} %}
{% set dx = {'event_id': 'VARCHAR', 'road_name': 'VARCHAR', 'situation_type': 'VARCHAR', 'situation_subtype': 'VARCHAR', 'start_time_utc': 'VARCHAR', 'end_time_utc': 'VARCHAR', 'description': 'VARCHAR', 'lat': 'DOUBLE', 'lon': 'DOUBLE', 'lat_from': 'DOUBLE', 'lon_from': 'DOUBLE', 'lat_to': 'DOUBLE', 'lon_to': 'DOUBLE', 'constriction': 'VARCHAR', 'lanes_open': 'DOUBLE', 'lanes_total': 'DOUBLE', 'direction': 'VARCHAR'} %}
{% set vdl = {'work_id': 'VARCHAR', 'road_name': 'VARCHAR', 'title': 'VARCHAR', 'contractor': 'VARCHAR', 'start_time_utc': 'VARCHAR', 'end_time_utc': 'VARCHAR', 'lat': 'DOUBLE', 'lon': 'DOUBLE', 'geometry': 'VARCHAR'} %}
{% set esch = {'work_id': 'VARCHAR', 'name': 'VARCHAR', 'start_time_utc': 'VARCHAR', 'end_time_utc': 'VARCHAR', 'full_closure': 'BOOLEAN'} %}
{% for s in ['current', 'planned', 'cycle_current', 'cycle_planned'] %}
SELECT *, 'pch_kml' AS origin, 'Administration des ponts et chaussées' AS authority
FROM {{ bronze('roadworks_segments_' ~ s, kml) }}
UNION ALL BY NAME
{% endfor %}
{% for s in ['current', 'planned'] %}
SELECT
    event_id AS work_id, 'pch_datex' AS origin, 'road' AS kind,
    'Administration des ponts et chaussées' AS authority, road_name, description AS name,
    situation_type || COALESCE(': ' || situation_subtype, '') AS work_type,
    start_time_utc, end_time_utc,
    concat_ws(' ; ', constriction, CASE WHEN lanes_total IS NOT NULL THEN lanes_open::INT || '/' || lanes_total::INT || ' voies' END) AS restriction,
    constriction = 'roadBlocked' AS full_closure, direction AS mobility,
    CASE WHEN lat_from IS NOT NULL AND lat_to IS NOT NULL THEN
        '{"type":"LineString","coordinates":[[' || lon_from || ',' || lat_from || '],[' || lon_to || ',' || lat_to || ']]}'
    END AS geometry,
    (lat_from + lat_to) / 2 AS lat, (lon_from + lon_to) / 2 AS lon,
    lat_from AS lat_a, lon_from AS lon_a, lat_to AS lat_b, lon_to AS lon_b,
    source_id, collected_at_utc
FROM {{ bronze('roadworks_cita_' ~ s, dx) }}
WHERE lat_from IS NOT NULL OR lat IS NOT NULL
UNION ALL BY NAME
{% endfor %}
{% for s, kind in [('vdl', 'vdl_works'), ('vdl_permits', 'vdl_permits')] %}
SELECT
    work_id, '{{ kind }}' AS origin, 'road' AS kind, 'Ville de Luxembourg' AS authority,
    road_name, title AS name, contractor, start_time_utc, end_time_utc, geometry, lat, lon,
    source_id, collected_at_utc
FROM {{ bronze('roadworks_' ~ s, vdl) }}
UNION ALL BY NAME
{% endfor %}
SELECT
    work_id, 'esch_rss' AS origin, 'road' AS kind, 'Ville d''Esch-sur-Alzette' AS authority,
    name, start_time_utc, end_time_utc, full_closure, NULL::DOUBLE AS lat, NULL::DOUBLE AS lon,
    source_id, collected_at_utc
FROM {{ bronze('roadworks_esch', esch) }}
