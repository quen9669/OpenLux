-- Gold séries STATEC en format long : dataset × série × période, dernière version collectée
SELECT
    dataset_id, dataset_title, series_key, series_label, dimensions, freq, time_period,
    obs_value, collected_at_utc, source_id
FROM {{ ref('stg_statec_series') }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY dataset_id, series_key, time_period ORDER BY collected_at_utc DESC) = 1
