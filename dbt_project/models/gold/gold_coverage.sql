-- Gold couverture : 1 ligne par table territoriale ou temporelle (lignes, période, cantons couverts)
-- POURQUOI : rendre visibles les trous (canton absent, historique court) au lieu de les découvrir
-- à l'usage ; AGENTS.md exige les 12 cantons et le maximum d'historique. Calculé sur Bronze (le VPS
-- garde tout Bronze ; en CI, seul le run courant) : `computed_at_utc` date la mesure.
{% set tables = {
    'gold_weather_observations': ['observed_at_utc', true],
    'gold_air_quality': ['observed_at_utc', true],
    'gold_water_levels': ['observed_at_utc', true],
    'gold_mobility_veloh': ['observed_at_utc', true],
    'gold_mobility_parkings': ['observed_at_utc', true],
    'gold_aviation': ['observed_at_utc', true],
    'gold_traffic_events': ['start_time_utc', true],
    'gold_roadworks': ['start_time_utc', true],
    'gold_building_permits': ["MAKE_DATE(reference_year, 1, 1)", true],
    'gold_housing_prices': ["MAKE_DATE(reference_year, 1, 1)", true],
    'gold_unemployment': ["TRY_CAST(reference_month || '-01' AS DATE)", true],
    'gold_luxembourg_daily_context': ['context_date', true],
    'gold_events': ['first_seen_utc', true],
    'gold_electricity_spot': ['observed_at_utc', false],
    'gold_fuel_prices': ["TRY_CAST(reference_month || '-01' AS DATE)", false],
    'gold_inflation': ["TRY_CAST(reference_month || '-01' AS DATE)", false],
    'gold_holidays': ['holiday_date', false],
    'gold_transit_disruptions': ['start_time_utc', false]
} %}
WITH cantons AS (SELECT DISTINCT canton FROM {{ ref('ref_communes_lu') }}),
cov AS (
{% for t, spec in tables.items() %}
    SELECT '{{ t }}' AS table_name, {{ spec[1] }} AS is_territorial, COUNT(*) AS row_count,
        CAST(MIN({{ spec[0] }}) AS TIMESTAMP) AS first_date, CAST(MAX({{ spec[0] }}) AS TIMESTAMP) AS last_date,
        {% if spec[1] %}LIST(DISTINCT canton) FILTER (WHERE canton IS NOT NULL){% else %}[]::VARCHAR[]{% endif %} AS cantons_seen
    FROM {{ ref(t) }}
    {% if not loop.last %}UNION ALL{% endif %}
{% endfor %}
)
SELECT
    table_name, is_territorial, row_count, first_date, last_date,
    DATE_DIFF('day', first_date, last_date) AS history_days,
    CASE WHEN is_territorial THEN LEN(cantons_seen) END AS cantons_covered,
    CASE WHEN is_territorial THEN (SELECT COALESCE(LIST(canton ORDER BY canton), []::VARCHAR[])
        FROM cantons WHERE NOT list_contains(cantons_seen, canton)) END AS cantons_missing,
    CURRENT_TIMESTAMP AT TIME ZONE 'UTC' AS computed_at_utc
FROM cov
