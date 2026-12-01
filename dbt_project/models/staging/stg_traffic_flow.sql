-- Staging trafic mesuré Cita (DATEX II MeasuredDataPublication) : un Bronze par route
{% set cols = {'site_id': 'VARCHAR', 'road': 'VARCHAR', 'direction': 'VARCHAR', 'observed_at': 'VARCHAR', 'speed_kmh': 'DOUBLE', 'flow_veh_per_h': 'DOUBLE', 'occupancy_pct': 'DOUBLE', 'lat': 'DOUBLE', 'lon': 'DOUBLE'} %}
{% set ids = ['a1', 'a3', 'a4', 'a6', 'a7', 'a13', 'b40'] %}
{% for i in ids %}
SELECT * FROM {{ bronze('traffic_flow_cita_' ~ i, cols) }}
{% if not loop.last %}UNION ALL BY NAME{% endif %}
{% endfor %}
