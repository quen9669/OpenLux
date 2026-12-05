-- Gold chantiers nationaux (tous organismes) : une ligne par chantier et par source, dernier état.
-- Doublons : un enregistrement DATEX dont les deux extrémités sont à < 100 m de celles d'un tracé KML
-- (même période) est conservé en backup avec duplicate_of = '<origin>:<work_id>' du KML (source la
-- plus propre). Pour la liste sans doublon : WHERE duplicate_of IS NULL.
{% set rel %}
WITH latest AS (
    SELECT * EXCLUDE (start_time_utc, end_time_utc),
        {{ utc('start_time_utc') }} AS start_time_utc, {{ utc('end_time_utc') }} AS end_time_utc
    FROM {{ ref('stg_roadwork_segments') }}
    QUALIFY ROW_NUMBER() OVER (PARTITION BY origin, work_id ORDER BY collected_at_utc DESC) = 1
),
dup AS (
    SELECT d.work_id, ARG_MIN(k.work_id, dist.m) AS kml_id
    FROM latest d
    JOIN latest k ON d.origin = 'pch_datex' AND k.origin = 'pch_kml'
        AND d.start_time_utc <= COALESCE(k.end_time_utc, TIMESTAMP '9999-01-01')
        AND k.start_time_utc <= COALESCE(d.end_time_utc, TIMESTAMP '9999-01-01')
    -- POURQUOI : distance équirectangulaire (1° lat = 111,2 km ; 1° lon ≈ 72 km à 49,7° N)
    CROSS JOIN LATERAL (
        SELECT LEAST(
            GREATEST(SQRT(POWER((d.lat_a - k.lat_a) * 111.2, 2) + POWER((d.lon_a - k.lon_a) * 72.0, 2)),
                     SQRT(POWER((d.lat_b - k.lat_b) * 111.2, 2) + POWER((d.lon_b - k.lon_b) * 72.0, 2))),
            GREATEST(SQRT(POWER((d.lat_a - k.lat_b) * 111.2, 2) + POWER((d.lon_a - k.lon_b) * 72.0, 2)),
                     SQRT(POWER((d.lat_b - k.lat_a) * 111.2, 2) + POWER((d.lon_b - k.lon_a) * 72.0, 2)))
        ) * 1000 AS m
    ) dist
    WHERE dist.m < 100
    GROUP BY d.work_id
)
SELECT l.*, CASE WHEN dup.kml_id IS NOT NULL THEN 'pch_kml:' || dup.kml_id END AS duplicate_of
FROM latest l LEFT JOIN dup ON l.origin = 'pch_datex' AND l.work_id = dup.work_id
{% endset %}
{{ with_commune(rel) }}
