-- Test générique : la colonne ne dépasse pas une autre colonne de la même ligne (ex. vélos <= places)
-- 0 ligne attendue ; une ligne où l'une des deux est NULL n'est pas testée.
{% test not_above(model, column_name, other, where_extra='TRUE') %}
SELECT {{ column_name }}, {{ other }}
FROM {{ model }}
WHERE {{ column_name }} > {{ other }} AND {{ where_extra }}
{% endtest %}
