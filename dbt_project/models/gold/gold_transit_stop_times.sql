-- Gold horaires GTFS : un passage (course x arrêt), avec ligne et sens ; l'arrêt est un stop_id
-- à joindre à gold_transit_stops (SCD2), pour ne pas répéter nom et position 770 k fois
-- POURQUOI : seule la dernière archive est lue (bronze latest=true) et la table est remplacée à
-- chaque fichier (GOLD_SNAPSHOT) : l'horaire le plus récent fait foi, l'historique reste en Bronze
SELECT
    feed_start_date, trip_id, service_id, route_short_name, route_type, agency_name,
    trip_headsign, direction_id, collected_at_utc, source_id,
    UNNEST(RANGE(1, LEN(stop_ids) + 1)) AS stop_sequence,
    UNNEST(stop_ids) AS stop_id,
    -- POURQUOI : le GTFS LU écrit 5:32:20 ; complété en 05:32:20 pour que tri et filtres texte marchent
    LPAD(UNNEST(arrival_times), 8, '0') AS arrival_time,
    LPAD(UNNEST(departure_times), 8, '0') AS departure_time
FROM {{ ref('stg_transit_trips') }}
