-- Référentiel communes (MDM) : tout nom de commune connu -> commune actuelle (LAU, canton).
-- POURQUOI : les sources publient des noms d'avant fusion (Bascharage, Wahl…) ou des graphies
-- variables (Petange, Redange-Sur-Attert) ; la clé normalisée ignore casse, accents et ponctuation.
WITH names AS (
    SELECT commune_name AS known_name, commune_name FROM {{ ref('ref_communes_lu') }}
    UNION ALL
    SELECT alias_name, commune_name FROM {{ ref('ref_commune_aliases') }}
)
SELECT {{ name_key('n.known_name') }} AS name_key, n.known_name, c.code_lau, c.commune_name, c.canton
FROM names n
JOIN {{ ref('ref_communes_lu') }} c USING (commune_name)
