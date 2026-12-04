-- Gold séries STATEC en format long : dataset × série × période, dernière version collectée
-- POURQUOI : unit = unité SDMX de la série (UNIT_MEASURE, UNIT), sinon celle que le titre du
-- dataflow annonce (ref_statec_units) ; NULL quand STATEC ne la publie pas (jamais devinée).
-- period_start rend comparables '2025', '2025-Q4', '2026-10' et '1821-01-01'.
SELECT
    s.dataset_id, s.dataset_title, s.series_key, s.series_label, s.dimensions, s.freq, s.time_period,
    CASE
        WHEN s.time_period ~ '^\d{4}$' THEN MAKE_DATE(CAST(s.time_period AS INTEGER), 1, 1)
        WHEN s.time_period ~ '^\d{4}-Q[1-4]$' THEN MAKE_DATE(
            CAST(LEFT(s.time_period, 4) AS INTEGER), 3 * CAST(RIGHT(s.time_period, 1) AS INTEGER) - 2, 1)
        WHEN s.time_period ~ '^\d{4}-\d{2}$' THEN CAST(s.time_period || '-01' AS DATE)
        ELSE TRY_CAST(s.time_period AS DATE)
    END AS period_start,
    s.obs_value,
    COALESCE(
        JSON_EXTRACT_STRING(s.dimensions, '$.UNIT_MEASURE'),
        JSON_EXTRACT_STRING(s.dimensions, '$.UNIT'), u.unit
    ) AS unit,
    s.collected_at_utc, s.source_id
FROM {{ ref('stg_statec_series') }} s
LEFT JOIN {{ ref('ref_statec_units') }} u USING (dataset_id)
QUALIFY ROW_NUMBER() OVER (PARTITION BY s.dataset_id, s.series_key, s.time_period ORDER BY s.collected_at_utc DESC) = 1
