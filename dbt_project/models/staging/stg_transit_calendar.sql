-- Staging calendrier GTFS Mobiliteit.lu (calendar + calendar_dates, une ligne par service)
{% set cols = {'feed_start_date': 'VARCHAR', 'service_id': 'VARCHAR', 'weekdays': 'VARCHAR', 'start_date': 'VARCHAR', 'end_date': 'VARCHAR', 'added_dates': 'VARCHAR[]', 'removed_dates': 'VARCHAR[]'} %}
SELECT * REPLACE (STRPTIME(feed_start_date, '%Y%m%d')::DATE AS feed_start_date)
FROM {{ bronze('gtfs_calendar_lu', cols) }}
