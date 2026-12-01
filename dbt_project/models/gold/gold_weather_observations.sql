-- Gold météo : 1 ligne par station/point de grille et heure (dernière collecte retenue)
-- POURQUOI : is_forecast = heure postérieure à la collecte (prévision Open-Meteo) ; elle repasse à
-- FALSE dès qu'une collecte ultérieure revoit la même heure, donc mesures et prévisions ne se mélangent pas
{{ with_commune("SELECT * EXCLUDE (observed_at), " ~ utc('observed_at') ~ " AS observed_at_utc, " ~ utc('observed_at') ~ " > collected_at_utc AS is_forecast FROM " ~ ref('stg_weather')) }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY station_id, observed_at_utc ORDER BY collected_at_utc DESC) = 1
