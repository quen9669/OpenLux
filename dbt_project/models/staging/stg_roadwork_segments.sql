-- Staging tronçons de chantiers : KML Ponts et Chaussées (routes et pistes cyclables, en cours et planifiés)
{% set cols = {'work_id': 'VARCHAR', 'kind': 'VARCHAR', 'name': 'VARCHAR', 'road_name': 'VARCHAR', 'route_text': 'VARCHAR', 'start_time_utc': 'VARCHAR', 'end_time_utc': 'VARCHAR', 'restriction': 'VARCHAR', 'full_closure': 'BOOLEAN', 'mobility': 'VARCHAR', 'work_type': 'VARCHAR', 'period_note': 'VARCHAR', 'geometry': 'VARCHAR', 'length_m': 'INTEGER', 'lat': 'DOUBLE', 'lon': 'DOUBLE'} %}
{% for s in ['current', 'planned', 'cycle_current', 'cycle_planned'] %}
SELECT *, '{{ s }}'::VARCHAR AS phase FROM {{ bronze('roadworks_segments_' ~ s, cols) }}
{% if not loop.last %}UNION ALL BY NAME{% endif %}
{% endfor %}
