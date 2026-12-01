-- Staging objets Geoportail (OGC API Features) : un Bronze par collection
{% set cols = {'collection_id': 'VARCHAR', 'feature_id': 'VARCHAR', 'name': 'VARCHAR', 'geometry_type': 'VARCHAR', 'lat': 'DOUBLE', 'lon': 'DOUBLE', 'properties': 'VARCHAR'} %}
{% set ids = ['musees', 'campings', 'stations_velo', 'eau_potable', 'eoliennes', 'comptage_cyclistes', 'gares_cfl'] %}
{% for i in ids %}
SELECT * FROM {{ bronze('geoportail_' ~ i, cols) }}
{% if not loop.last %}UNION ALL BY NAME{% endif %}
{% endfor %}
