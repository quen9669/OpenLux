-- Gold réglementations permanentes (tunnels, ponts, vitesses, dépassement) : dernière version de chaque arrêté
{{ with_commune("SELECT * EXCLUDE (valid_from_utc), " ~ utc('valid_from_utc') ~ " AS valid_from_utc FROM " ~ ref('stg_traffic_regulations')) }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY collected_at_utc DESC) = 1
