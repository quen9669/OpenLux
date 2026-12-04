-- Gold calendrier GTFS : une ligne par (fichier, service, jour de circulation)
WITH c AS (SELECT * FROM {{ ref('stg_transit_calendar') }}),
d AS (
    SELECT
        feed_start_date, service_id, collected_at_utc, source_id, added_dates, removed_dates,
        UNNEST(GENERATE_SERIES(
            STRPTIME(start_date, '%Y%m%d')::DATE, STRPTIME(end_date, '%Y%m%d')::DATE, INTERVAL 1 DAY
        ))::DATE AS service_date,
        weekdays
    FROM c WHERE start_date IS NOT NULL
)
SELECT feed_start_date, service_id, service_date, collected_at_utc, source_id
FROM d
-- POURQUOI : ISODOW 1 = lundi, position 1 de weekdays (ordre GTFS lundi..dimanche)
WHERE SUBSTR(weekdays, ISODOW(service_date), 1) = '1'
    AND NOT LIST_CONTAINS(removed_dates, STRFTIME(service_date, '%Y%m%d'))
UNION
SELECT feed_start_date, service_id, STRPTIME(x, '%Y%m%d')::DATE, collected_at_utc, source_id
FROM (SELECT *, UNNEST(added_dates) AS x FROM c)
