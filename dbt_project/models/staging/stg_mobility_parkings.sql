-- Staging parkings temps réel : Ville de Luxembourg et P+R CFL
{% set cols = {'parking_id': 'VARCHAR', 'parking_name': 'VARCHAR', 'observed_at': 'VARCHAR', 'available_spaces': 'INTEGER', 'total_capacity': 'INTEGER', 'trend': 'INTEGER', 'is_open': 'BOOLEAN', 'is_full': 'BOOLEAN', 'is_out_of_order': 'BOOLEAN', 'pricing_policy': 'VARCHAR', 'district': 'VARCHAR', 'lat': 'DOUBLE', 'lon': 'DOUBLE'} %}
SELECT * FROM {{ bronze('parkings_vdl', cols) }}
UNION ALL BY NAME
SELECT * FROM {{ bronze('parkings_cfl', cols) }}
