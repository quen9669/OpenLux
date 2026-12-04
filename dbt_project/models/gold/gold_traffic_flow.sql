-- Gold trafic mesuré : moyenne horaire par site de mesure (le brut 15 min reste en Bronze)
-- POURQUOI : un site appartient à une seule route donc à un seul flux : source_id porte la
-- provenance (licence, Trust Score) ; with_commune rattache le site à sa commune et son canton.
{% set hourly %}
SELECT
    site_id, ANY_VALUE(source_id) AS source_id, ANY_VALUE(road) AS road,
    ANY_VALUE(direction) AS direction,
    DATE_TRUNC('hour', {{ utc('observed_at') }}) AS hour_utc,
    ROUND(AVG(speed_kmh), 1) AS avg_speed_kmh, ROUND(AVG(flow_veh_per_h), 0) AS avg_flow_veh_per_h,
    ROUND(AVG(occupancy_pct), 1) AS avg_occupancy_pct, COUNT(*) AS samples,
    ANY_VALUE(lat) AS lat, ANY_VALUE(lon) AS lon, MAX(collected_at_utc) AS collected_at_utc
FROM (
    SELECT * FROM {{ ref('stg_traffic_flow') }}
    QUALIFY ROW_NUMBER() OVER (PARTITION BY site_id, observed_at ORDER BY collected_at_utc DESC) = 1
)
GROUP BY site_id, hour_utc
{% endset %}
{{ with_commune(hourly) }}
