-- Staging qualité de l'air et pollens (modèle CAMS via Open-Meteo), format long
-- POURQUOI : les archives annuelles se recouvrent d'une collecte à l'autre : seule la dernière est lue
{% set cols = {'station_id': 'VARCHAR', 'location_index': 'INTEGER', 'observed_at': 'VARCHAR', 'pollutant': 'VARCHAR', 'value': 'DOUBLE', 'unit': 'VARCHAR', 'lat': 'DOUBLE', 'lon': 'DOUBLE'} %}
-- POURQUOI : points modèle rattachés au chef-lieu demandé (grid_lat/grid_lon = maille réelle)
SELECT
    m.* EXCLUDE (lat, lon), m.lat AS grid_lat, m.lon AS grid_lon,
    COALESCE(p.point_name, NULL) AS point_name,
    COALESCE(c.lat, m.lat) AS lat, COALESCE(c.lon, m.lon) AS lon
FROM (SELECT * FROM {{ bronze('air_quality_openmeteo', cols) }}
UNION ALL BY NAME
SELECT * FROM {{ bronze('pollen_openmeteo', cols) }}
UNION ALL BY NAME
SELECT * FROM {{ bronze('air_quality_openmeteo_2020', cols, latest=true) }}
UNION ALL BY NAME
SELECT * FROM {{ bronze('air_quality_openmeteo_2021', cols, latest=true) }}
UNION ALL BY NAME
SELECT * FROM {{ bronze('air_quality_openmeteo_2022', cols, latest=true) }}
UNION ALL BY NAME
SELECT * FROM {{ bronze('air_quality_openmeteo_2023', cols, latest=true) }}
UNION ALL BY NAME
SELECT * FROM {{ bronze('air_quality_openmeteo_2024', cols, latest=true) }}
UNION ALL BY NAME
SELECT * FROM {{ bronze('air_quality_openmeteo_2025', cols, latest=true) }}
UNION ALL BY NAME
SELECT * FROM {{ bronze('air_quality_openmeteo_recent', cols, latest=true) }}) m
LEFT JOIN {{ ref('ref_model_points') }} p USING (location_index)
LEFT JOIN {{ ref('ref_communes_lu') }} c ON c.code_lau = p.code_lau
