-- Gold inventaire du portail data.public.lu : une ligne par jeu (dernier relevé), audience incluse
SELECT * EXCLUDE (created_at_src, last_modified_src),
    {{ utc('created_at_src') }} AS created_at_utc, {{ utc('last_modified_src') }} AS last_modified_utc
FROM {{ ref('stg_udata_inventory') }}
QUALIFY ROW_NUMBER() OVER (PARTITION BY dataset_id ORDER BY collected_at_utc DESC) = 1
