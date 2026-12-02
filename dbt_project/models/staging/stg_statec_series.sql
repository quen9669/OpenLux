-- Staging séries STATEC (LUSTAT SDMX-CSV, format long) : un Bronze par dataflow
{% set cols = {'dataset_id': 'VARCHAR', 'dataset_title': 'VARCHAR', 'series_key': 'VARCHAR', 'series_label': 'VARCHAR', 'dimensions': 'VARCHAR', 'freq': 'VARCHAR', 'time_period': 'VARCHAR', 'obs_value': 'DOUBLE'} %}
{% set ids = ['b1100', 'b1115', 'b2112', 'b2400', 'b3010', 'b3019', 'b3201', 'c1202', 'c1600', 'c5201', 'a3207', 'a4203', 'd6120', 'd6130', 'e2100', 'e2500'] %}
{% for i in ids %}
SELECT * FROM {{ bronze('statec_' ~ i, cols) }}
{% if not loop.last %}UNION ALL BY NAME{% endif %}
{% endfor %}
