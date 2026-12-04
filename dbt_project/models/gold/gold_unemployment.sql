-- Gold demandeurs d'emploi ADEM par commune, sexe et mois, rattachés à la commune actuelle (LAU)
SELECT u.*, r.code_lau AS commune_lau
FROM {{ ref('stg_unemployment') }} u
LEFT JOIN {{ ref('ref_commune_names') }} r ON r.name_key = {{ name_key('u.commune_name') }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY reference_month, u.commune_name, sex ORDER BY collected_at_utc DESC) = 1
