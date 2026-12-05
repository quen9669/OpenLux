-- Staging courses GTFS Mobiliteit.lu (trips + routes + stop_times, une ligne par course)
{% set cols = {'feed_start_date': 'VARCHAR', 'trip_id': 'VARCHAR', 'service_id': 'VARCHAR', 'route_short_name': 'VARCHAR', 'route_type': 'INTEGER', 'agency_name': 'VARCHAR', 'trip_headsign': 'VARCHAR', 'direction_id': 'INTEGER', 'stop_ids': 'VARCHAR[]', 'arrival_times': 'VARCHAR[]', 'departure_times': 'VARCHAR[]'} %}
SELECT * REPLACE (STRPTIME(feed_start_date, '%Y%m%d')::DATE AS feed_start_date)
FROM {{ bronze('gtfs_trips_lu', cols, latest=true) }}
