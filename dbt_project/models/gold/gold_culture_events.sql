-- POURQUOI : echo.lu publie parfois une fin antérieure au début ; fin invalide => NULL, jamais inventée
-- Gold agenda culturel (echo.lu, Ville de Luxembourg, Rockhal) — champs factuels uniquement
{{ with_commune("SELECT * EXCLUDE (start_utc, end_utc), " ~ utc('start_utc') ~ " AS start_utc, " ~ "CASE WHEN " ~ utc('end_utc') ~ " >= " ~ utc('start_utc') ~ " THEN " ~ utc('end_utc') ~ " END AS end_utc FROM " ~ ref('stg_culture_events')) }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY event_id ORDER BY collected_at_utc DESC) = 1
