-- Test générique : valeurs non NULL hors de [min_value, max_value] (borne omise = non testée), 0 ligne attendue
{% test in_range(model, column_name, min_value=none, max_value=none) %}
SELECT {{ column_name }}
FROM {{ model }}
WHERE {{ column_name }} IS NOT NULL
  AND (
    FALSE
    {% if min_value is not none %} OR {{ column_name }} < {{ min_value }} {% endif %}
    {% if max_value is not none %} OR {{ column_name }} > {{ max_value }} {% endif %}
  )
{% endtest %}
