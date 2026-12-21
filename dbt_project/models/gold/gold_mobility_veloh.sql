-- Gold Vel'oh : série temporelle des disponibilités par station
-- POURQUOI : stations 148/149 (Hesperange, absentes du seed) renvoient la date sentinelle 0001-01-01 ou rien : jamais observées, donc écartées (bronze conservé)
{{ with_commune("SELECT * EXCLUDE (observed_at), " ~ utc('observed_at') ~ " AS observed_at_utc FROM " ~ ref('stg_mobility_veloh') ~ " WHERE " ~ utc('observed_at') ~ " >= TIMESTAMP '2015-01-01'") }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY station_number, observed_at_utc ORDER BY collected_at_utc DESC) = 1
