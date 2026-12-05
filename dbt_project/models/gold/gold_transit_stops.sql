-- Gold arrêts de transport public (SCD2) : une ligne par version d'arrêt (identifiant, nom, position),
-- rattachée à la commune la plus proche. first_seen_utc = début de validité de la version,
-- collected_at_utc = dernière collecte où elle figurait (version en vigueur = la plus récente du stop_id)
{% set v = "PARTITION BY stop_id, stop_name, lat, lon" %}
{{ with_commune("SELECT * EXCLUDE (_rn) FROM (SELECT *, MIN(collected_at_utc) OVER (" ~ v ~ ") AS first_seen_utc, ROW_NUMBER() OVER (" ~ v ~ " ORDER BY collected_at_utc DESC) AS _rn FROM " ~ ref('stg_transit_stops') ~ ") WHERE _rn = 1") }}
