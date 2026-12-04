-- POURQUOI : forecast_days=1 renvoie les heures à venir ; une prévision n'est pas une observation
-- Gold météo : 1 ligne par point (station Findel ou chef-lieu de canton) et heure (dernière collecte retenue)
-- POURQUOI : la clé est le point demandé (location_index), pas la maille : deux chefs-lieux peuvent
-- partager une maille ERA5 (Luxembourg et Mamer) et l'archive et la prévision ont des mailles différentes.
{{ with_commune("SELECT * EXCLUDE (observed_at), " ~ utc('observed_at') ~ " AS observed_at_utc FROM " ~ ref('stg_weather') ~ " WHERE " ~ utc('observed_at') ~ " <= current_timestamp AT TIME ZONE 'UTC'") }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY COALESCE(CAST(location_index AS VARCHAR), station_id), observed_at_utc ORDER BY collected_at_utc DESC) = 1
