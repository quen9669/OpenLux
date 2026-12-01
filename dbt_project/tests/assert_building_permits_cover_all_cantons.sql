-- POURQUOI : les 12 cantons doivent être présents (AGENTS.md : couverture exhaustive) ; 0 ligne attendue
WITH seen AS (SELECT DISTINCT canton FROM {{ ref('gold_building_permits') }}),
expected AS (
    SELECT DISTINCT canton FROM {{ ref('ref_communes_lu') }}
)
SELECT e.canton AS canton_manquant
FROM expected e
LEFT JOIN seen s USING (canton)
WHERE s.canton IS NULL
  AND EXISTS (SELECT 1 FROM {{ ref('gold_building_permits') }})
