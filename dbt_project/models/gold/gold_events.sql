-- Gold événements unifiés : une ligne par événement réel, quelle que soit la source qui le cite.
-- Clé = titre normalisé + jour local + commune. Chaque champ vient de la source la plus prioritaire
-- qui le renseigne : salle officielle (Rockhal, Opderschmelz) > echo.lu > agenda Ville de Luxembourg.
WITH src AS (
    SELECT
        *,
        CASE
            WHEN source_id IN ('events_rockhal', 'events_opderschmelz') THEN 1
            WHEN source_id LIKE 'culture_echo_lu%' THEN 2
            ELSE 3
        END AS prio,
        -- POURQUOI : les 9 fenêtres de dates echo.lu sont une seule source pour le lecteur
        CASE WHEN source_id LIKE 'culture_echo_lu%' THEN 'culture_echo_lu' ELSE source_id END
            AS source_name,
        -- POURQUOI : l'agenda VdL affiche les fiches echo.lu (« Contenu délivré par echo.lu ») :
        -- VdL + echo ne sont pas deux confirmations indépendantes
        CASE WHEN source_id IN ('events_rockhal', 'events_opderschmelz') THEN source_id ELSE 'echo' END AS origin,
        -- POURQUOI : titre comparé sans accents, ponctuation ni labels entre crochets ([TEMPLE OF METAL])
        REGEXP_REPLACE(
            LOWER(STRIP_ACCENTS(REGEXP_REPLACE(title, '\[[^\]]*\]', '', 'g'))), '[^a-z0-9]', '', 'g'
        ) AS title_key,
        -- POURQUOI : jour LOCAL, sinon un concert à 0h30 serait rattaché à la veille (UTC)
        CAST((start_utc AT TIME ZONE 'UTC') AT TIME ZONE 'Europe/Luxembourg' AS DATE) AS event_date,
        REGEXP_REPLACE(LOWER(STRIP_ACCENTS(SPLIT_PART(commune_slug, ',', 1))), '[^a-z]', '', 'g')
            AS commune_key
    FROM {{ ref('gold_culture_events') }}
    WHERE title IS NOT NULL AND start_utc IS NOT NULL
),

base AS (
    SELECT
        *,
        MD5(COALESCE(NULLIF(title_key, ''), LOWER(title)) || '|' || event_date || '|' || COALESCE(commune_key, ''))
            AS base_key
    FROM src
),

-- POURQUOI : la Rockhal écrit « ARTISTE – Tournée » quand echo.lu écrit « ARTISTE » ou
-- « ARTISTE - Tournée ». Une source plus prioritaire d'une autre origine se rattache à l'événement
-- echo.lu du même jour, dans la même commune, dont le titre commence pareil (4 caractères minimum).
keyed AS (
    SELECT
        k.*,
        COALESCE((
            SELECT ARG_MIN(e.base_key, LENGTH(e.title_key))
            FROM base e
            WHERE e.origin <> k.origin AND e.prio > k.prio
                AND e.event_date = k.event_date AND e.commune_key = k.commune_key
                AND LEAST(LENGTH(e.title_key), LENGTH(k.title_key)) >= 4
                AND (STARTS_WITH(e.title_key, k.title_key) OR STARTS_WITH(k.title_key, e.title_key))
        ), k.base_key) AS event_key
    FROM base k
),

-- Une ligne par (événement, source) : les séances d'un même jour sont regroupées
per_source AS (
    SELECT
        event_key,
        source_name,
        MIN(prio) AS prio,
        ANY_VALUE(origin) AS origin,
        ANY_VALUE(title) AS title,
        ANY_VALUE(event_date) AS event_date,
        ANY_VALUE(commune_key) AS commune_key,
        -- POURQUOI : la Rockhal ne donne que le jour (minuit) : une heure précise est préférée
        MIN(start_utc) FILTER (WHERE CAST(start_utc AS TIME) <> TIME '00:00:00') AS start_precise,
        MIN(start_utc) AS start_any,
        MAX(end_utc) AS end_utc,
        COUNT(DISTINCT start_utc) AS sessions,
        ANY_VALUE(venue) AS venue,
        ANY_VALUE(category) AS category,
        ANY_VALUE(format) AS format,
        ANY_VALUE(audience) AS audience,
        -- POURQUOI : une séance annulée ne doit pas annuler tout le jour : statut commun aux séances,
        -- sinon « published »
        CASE WHEN COUNT(DISTINCT status) = 1 THEN ANY_VALUE(status) ELSE 'published' END AS status,
        BOOL_OR(is_free) AS is_free,
        MIN(price_min_eur) AS price_min_eur,
        MIN(url) AS url,
        ANY_VALUE(lat) AS lat,
        ANY_VALUE(lon) AS lon,
        ANY_VALUE(commune_lau) AS commune_lau,
        ANY_VALUE(commune_name) AS commune_name,
        ANY_VALUE(canton) AS canton,
        MIN(collected_at_utc) AS first_seen_utc,
        MAX(collected_at_utc) AS collected_at_utc
    FROM keyed
    GROUP BY event_key, source_name
),

unified AS (
    SELECT
        event_key,
        ARG_MIN(title, prio) AS title,
        ANY_VALUE(event_date) AS event_date,
        COALESCE(ARG_MIN(start_precise, prio), MIN(start_any)) AS start_utc,
        -- POURQUOI : la Rockhal finit « à minuit » (jour seul) : la fin la plus tardive est la vraie
        MAX(end_utc) AS end_utc,
        MAX(sessions) AS session_count,
        ARG_MIN(venue, prio) AS venue,
        ARG_MIN(category, prio) AS category,
        ARG_MIN(format, prio) AS format,
        ARG_MIN(audience, prio) AS audience,
        ARG_MIN(status, prio) AS status,
        -- POURQUOI : une annulation annoncée par une seule source suffit à alerter
        BOOL_OR(status = 'cancelled') AS is_cancelled,
        ARG_MIN(is_free, prio) AS is_free,
        ARG_MIN(price_min_eur, prio) AS price_min_eur,
        ARG_MIN(url, prio) AS url,
        ARG_MIN(lat, prio) AS lat,
        ARG_MIN(lon, prio) AS lon,
        ARG_MIN(commune_lau, prio) AS commune_lau,
        ARG_MIN(commune_name, prio) AS commune_name,
        ARG_MIN(canton, prio) AS canton,
        ANY_VALUE(commune_key) AS commune_key,
        ARG_MIN(source_name, prio) AS primary_source,
        -- POURQUOI : texte plutôt que liste, comme `category`, pour un CSV lisible partout
        STRING_AGG(source_name, ',' ORDER BY prio) AS sources,
        STRING_AGG(url, ' ' ORDER BY prio) AS source_urls,
        COUNT(*) AS source_count,
        -- POURQUOI : cité par au moins 2 origines indépendantes => tenue de l'événement confirmée
        COUNT(DISTINCT origin) >= 2 AS is_confirmed,
        MIN(first_seen_utc) AS first_seen_utc,
        MAX(collected_at_utc) AS collected_at_utc
    FROM per_source
    GROUP BY event_key
)

-- POURQUOI : sans coordonnées (agenda VdL), la commune déclarée suffit à trouver le canton
SELECT
    u.* EXCLUDE (commune_key, commune_lau, commune_name, canton),
    COALESCE(u.commune_lau, c.code_lau) AS commune_lau,
    COALESCE(u.commune_name, c.commune_name) AS commune_name,
    COALESCE(u.canton, c.canton) AS canton
FROM unified u
LEFT JOIN {{ ref('ref_communes_lu') }} c
    ON u.commune_key = REGEXP_REPLACE(LOWER(STRIP_ACCENTS(c.commune_name)), '[^a-z]', '', 'g')
