-- Staging alertes LU-Alert (CAP-LU, version française)
{% set cols = {'alert_id': 'VARCHAR', 'sent_utc': 'VARCHAR', 'status': 'VARCHAR', 'msg_type': 'VARCHAR', 'category': 'VARCHAR', 'event': 'VARCHAR', 'event_code': 'VARCHAR', 'severity': 'VARCHAR', 'headline': 'VARCHAR', 'effective_utc': 'VARCHAR', 'expires_utc': 'VARCHAR', 'zone_name': 'VARCHAR', 'cell_broadcast_level': 'VARCHAR', 'observed_at': 'VARCHAR'} %}
SELECT * FROM {{ bronze('lu_alert_cap', cols) }}
