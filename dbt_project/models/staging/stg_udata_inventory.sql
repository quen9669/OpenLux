-- Staging inventaire data.public.lu (API udata) : une source par page de 1000 jeux
{% set cols = {'dataset_id': 'VARCHAR', 'slug': 'VARCHAR', 'title': 'VARCHAR', 'organization': 'VARCHAR', 'license': 'VARCHAR', 'frequency': 'VARCHAR', 'created_at_src': 'VARCHAR', 'last_modified_src': 'VARCHAR', 'resources_count': 'INTEGER', 'formats': 'VARCHAR', 'views': 'INTEGER', 'followers': 'INTEGER', 'reuses': 'INTEGER', 'archived': 'BOOLEAN', 'page_url': 'VARCHAR'} %}
{% set ids = [1, 2, 3, 4, 5] %}
{% for i in ids %}
SELECT * FROM {{ bronze('udata_inventory_p' ~ i, cols) }}
{% if not loop.last %}UNION ALL BY NAME{% endif %}
{% endfor %}
