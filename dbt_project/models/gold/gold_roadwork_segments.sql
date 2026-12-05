-- Gold tronçons de chantiers : dernier état de chaque chantier (tracé GeoJSON, période, restriction).
-- POURQUOI : le Gold garde l'état le plus récent ; un chantier retiré du flux reste (clé jamais supprimée),
-- sa dernière collecte (collected_at_utc) dit quand il a été vu pour la dernière fois.
{{ with_commune("SELECT * EXCLUDE (start_time_utc, end_time_utc), " ~ utc('start_time_utc') ~ " AS start_time_utc, " ~ utc('end_time_utc') ~ " AS end_time_utc FROM " ~ ref('stg_roadwork_segments')) }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY kind, work_id ORDER BY collected_at_utc DESC) = 1
