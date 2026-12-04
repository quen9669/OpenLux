-- Gold horaires GTFS : un passage (course x arrêt), avec ligne, sens et nom d'arrêt
-- POURQUOI : stg_transit_trips ne lit que la dernière archive (bronze latest=true) ; les fichiers
-- précédents restent dans le Parquet Gold (fusion incrémentale) : chaque run déplie ~770 k lignes
WITH p AS (
    SELECT
        feed_start_date, trip_id, service_id, route_short_name, route_type, agency_name,
        trip_headsign, direction_id, collected_at_utc, source_id,
        UNNEST(RANGE(1, LEN(stop_ids) + 1)) AS stop_sequence,
        UNNEST(stop_ids) AS stop_id,
        UNNEST(arrival_times) AS arrival_time,
        UNNEST(departure_times) AS departure_time
    FROM {{ ref('stg_transit_trips') }}
)
SELECT p.*, s.stop_name
FROM p LEFT JOIN {{ ref('gold_transit_stops') }} s USING (stop_id)
