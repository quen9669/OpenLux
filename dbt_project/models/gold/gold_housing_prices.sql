-- Gold prix annoncés par commune (Observatoire de l'Habitat), rattachés à la commune actuelle (LAU)
-- POURQUOI : une commune fusionnée garde son nom d'origine et reçoit le LAU de la commune actuelle ;
-- la ligne nationale « Total d'offres » est conservée sans commune_lau (ce n'est pas une commune).
SELECT h.*, r.code_lau AS commune_lau, r.canton
FROM {{ ref('stg_housing_prices') }} h
LEFT JOIN {{ ref('ref_commune_names') }} r ON r.name_key = {{ name_key('h.commune_name') }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY reference_year, property_type, h.commune_name ORDER BY collected_at_utc DESC) = 1
