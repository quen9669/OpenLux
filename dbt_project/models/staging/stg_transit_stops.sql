-- Staging arrêts GTFS Mobiliteit.lu (stops.txt)
{% set cols = {'stop_id': 'VARCHAR', 'stop_name': 'VARCHAR', 'lat': 'DOUBLE', 'lon': 'DOUBLE', 'location_type': 'INTEGER', 'parent_station': 'VARCHAR', 'wheelchair_boarding': 'INTEGER', 'platform_code': 'VARCHAR'} %}
SELECT * FROM {{ bronze('gtfs_stops_lu', cols) }}
