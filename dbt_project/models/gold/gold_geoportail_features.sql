-- Gold objets Geoportail : une ligne par collection et objet, rattachée à la commune la plus proche
{{ with_commune("SELECT * FROM " ~ ref('stg_geoportail_features')) }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY collection_id, feature_id ORDER BY collected_at_utc DESC) = 1
