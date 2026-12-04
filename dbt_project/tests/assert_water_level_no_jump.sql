-- Plausibilité : une hauteur d'eau ne varie pas de plus d'1 m en 30 min ou moins (capteur ou saisie).
-- POURQUOI : le 24/11/2026, Perl est passé de ~220 cm à 446 puis 18 cm ; les crues réelles du pays
-- montent de quelques cm par quart d'heure. Fenêtre : 2 derniers jours de collecte (alerte récente).
-- Esch-Sûre (cote de retenue en m) est exclue : autre grandeur.
{{ config(severity='warn') }}
SELECT station_name, observed_at_utc, water_level, prev_level
FROM (
    SELECT
        station_name, observed_at_utc, water_level, collected_at_utc,
        LAG(water_level) OVER w AS prev_level, LAG(observed_at_utc) OVER w AS prev_at
    FROM {{ ref('gold_water_levels') }}
    WHERE unit = 'cm'
    WINDOW w AS (PARTITION BY station_name ORDER BY observed_at_utc)
)
WHERE ABS(water_level - prev_level) > 100
  AND observed_at_utc - prev_at <= INTERVAL 30 MINUTE
  AND collected_at_utc >= CAST(current_timestamp AS TIMESTAMP) - INTERVAL 2 DAY
