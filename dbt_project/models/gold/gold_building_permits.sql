-- Gold logements autorisés par canton et type de bâtiment (STATEC)
-- POURQUOI : STATEC découpe le canton de Luxembourg (Ville / reste) ; canton suit le référentiel des
-- 12 cantons, area_scope garde la nuance et canton_code le code d'origine.
SELECT
    p.canton AS canton_code, COALESCE(r.canton, REPLACE(p.canton_label, 'Canton ', '')) AS canton,
    r.area_scope,
    p.product_bcs AS building_type_code, p.product_bcs_label AS building_type,
    p.indicator_bcs_label AS indicator, TRY_CAST(p.time_period AS INTEGER) AS reference_year,
    p.obs_value AS dwellings, p.collected_at_utc, p.source_id
FROM {{ ref('stg_building_permits') }} p
LEFT JOIN {{ ref('ref_cantons_statec') }} r ON r.statec_code = p.canton
QUALIFY ROW_NUMBER() OVER (PARTITION BY p.canton, p.product_bcs, p.time_period ORDER BY p.collected_at_utc DESC) = 1
