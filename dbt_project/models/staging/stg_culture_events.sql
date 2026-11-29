-- Staging agenda culturel : echo.lu (9 fenêtres de dates), agenda VdL, Rockhal, Opderschmelz
{% set cols = {'event_id': 'VARCHAR', 'title': 'VARCHAR', 'start_utc': 'VARCHAR', 'end_utc': 'VARCHAR', 'venue': 'VARCHAR', 'category': 'VARCHAR', 'is_free': 'BOOLEAN', 'price_min_eur': 'DOUBLE', 'commune_slug': 'VARCHAR', 'url': 'VARCHAR', 'lat': 'DOUBLE', 'lon': 'DOUBLE', 'status': 'VARCHAR', 'format': 'VARCHAR', 'audience': 'VARCHAR'} %}
{% set sources = ['culture_echo_lu'] %}
{% for i in range(2, 10) %}{% do sources.append('culture_echo_lu_w' ~ i) %}{% endfor %}
{% do sources.extend(['events_vdl_agenda', 'events_rockhal', 'events_opderschmelz']) %}
{% for s in sources %}
SELECT * FROM {{ bronze(s, cols) }}
{% if not loop.last %}UNION ALL BY NAME{% endif %}
{% endfor %}
