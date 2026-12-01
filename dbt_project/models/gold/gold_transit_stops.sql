-- Gold arrêts de transport public : une ligne par arrêt, rattachée à la commune la plus proche
{{ with_commune("SELECT * FROM " ~ ref('stg_transit_stops')) }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY stop_id ORDER BY collected_at_utc DESC) = 1
