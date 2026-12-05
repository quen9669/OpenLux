-- Staging réglementations de circulation permanentes (CITA, DATEX II v3)
{% set cols = {'order_id': 'VARCHAR', 'version': 'VARCHAR', 'description': 'VARCHAR', 'authority': 'VARCHAR', 'status': 'VARCHAR', 'valid_from_utc': 'VARCHAR', 'road_number': 'VARCHAR', 'road_name': 'VARCHAR', 'item_type': 'VARCHAR', 'item_name': 'VARCHAR', 'length_m': 'DOUBLE', 'rule_types': 'VARCHAR', 'rules': 'VARCHAR', 'geometry': 'VARCHAR', 'lat': 'DOUBLE', 'lon': 'DOUBLE'} %}
SELECT * FROM {{ bronze('regulations_cita', cols) }}
