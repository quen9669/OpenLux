-- Gold qualité de l'air & pollens (modèle CAMS) : 1 ligne par point, heure et polluant
-- POURQUOI : is_forecast = heure postérieure à la collecte (prévision), à exclure des analyses historiques
{{ with_commune("SELECT * EXCLUDE (observed_at), " ~ utc('observed_at') ~ " AS observed_at_utc, " ~ utc('observed_at') ~ " > collected_at_utc AS is_forecast FROM " ~ ref('stg_air_quality')) }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY station_id, observed_at_utc, pollutant ORDER BY collected_at_utc DESC) = 1
