-- Gold LU-Alert : une ligne par alerte (dernière version collectée)
SELECT * EXCLUDE (sent_utc, effective_utc, expires_utc, observed_at),
    {{ utc('sent_utc') }} AS sent_at_utc, {{ utc('effective_utc') }} AS effective_at_utc,
    {{ utc('expires_utc') }} AS expires_at_utc
FROM {{ ref('stg_lu_alerts') }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY alert_id ORDER BY collected_at_utc DESC) = 1
