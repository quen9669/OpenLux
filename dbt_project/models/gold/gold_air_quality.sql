-- POURQUOI : forecast_days=1 renvoie les heures à venir ; une prévision n'est pas une observation
-- Gold qualité de l'air & pollens (modèle CAMS) : 1 ligne par point, heure et polluant
-- POURQUOI : l'historique est conservé par le Parquet Gold (fusion à l'export) ; dbt ne recalcule que
-- les 30 derniers jours et les archives collectées depuis moins de 2 jours (sinon plus de 10 Go de RAM)
{{ with_commune("SELECT * EXCLUDE (observed_at), " ~ utc('observed_at') ~ " AS observed_at_utc FROM " ~ ref('stg_air_quality') ~ " WHERE " ~ utc('observed_at') ~ " <= current_timestamp AT TIME ZONE 'UTC' AND (" ~ utc('observed_at') ~ " >= current_timestamp AT TIME ZONE 'UTC' - INTERVAL 30 DAY OR collected_at_utc >= current_timestamp AT TIME ZONE 'UTC' - INTERVAL 2 DAY)") }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY station_id, observed_at_utc, pollutant ORDER BY collected_at_utc DESC) = 1
