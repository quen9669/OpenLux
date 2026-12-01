-- Gold logements autorisés par canton et type de bâtiment (STATEC)
SELECT
    canton AS canton_code,
    -- POURQUOI : STATEC sépare la Ville de Luxembourg (VDL) du reste du canton (LUX) ; on aligne
    -- `canton` sur les autres tables Gold (Luxembourg, Esch-sur-Alzette) et `area_scope` garde la nuance
    CASE canton WHEN 'VDL' THEN 'Luxembourg' WHEN 'LUX' THEN 'Luxembourg' WHEN 'ESC' THEN 'Esch-sur-Alzette'
        ELSE REPLACE(canton_label, 'Canton ', '') END AS canton,
    CASE canton WHEN 'VDL' THEN 'ville' WHEN 'LUX' THEN 'hors_ville' ELSE 'canton' END AS area_scope,
    product_bcs AS building_type_code, product_bcs_label AS building_type,
    indicator_bcs_label AS indicator, TRY_CAST(time_period AS INTEGER) AS reference_year,
    obs_value AS dwellings, collected_at_utc, source_id
FROM {{ ref('stg_building_permits') }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY canton, product_bcs, time_period ORDER BY collected_at_utc DESC) = 1
