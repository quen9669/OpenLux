# ADR-008 : Catalogue DCAT-AP 3.0 déclaratif

- **Statut** : Accepté
- **Date** : 2026-12-04

## Contexte
L'audit data.europa.eu (04/12/2026) note ~50/100 : `dcat_ap_lu.json` décrivait un seul `dcat:Dataset`
avec 31 distributions, sans thème, fréquence, description ni HVD. Le moissonnage exige un vrai
`dcat:Catalog`. Le budget Python est déjà dépassé (AGENTS.md).

## Options envisagées
1. **Bibliothèque RDF (rdflib)** : sérialisations multiples, mais 8e dépendance runtime interdite.
2. **JSON-LD écrit à la main en Python + éditorial en TOML** : zéro dépendance, le contenu éditorial
   (titres, thèmes, HVD, dictionnaire de colonnes) reste déclaratif et relisible par FRANKS.

## Décision
Option 2. `config/catalog.toml` porte le seul contenu saisi à la main ; `publish/dcat.py` assemble un
`dcat:Catalog` DCAT-AP 3.0 en JSON-LD (contexte inline) à partir du catalogue mesuré. `publish/tables.py`
disparaît. Routes : `/catalog.jsonld`, `/datapackage.json`, `/v1/datasets/{id}`.

## Conséquences
- Positives : 31 datasets moissonnables, 15 marqués HVD, dictionnaire de colonnes réutilisé par le
  site et le Data Package ; une table = un bloc TOML.
- Compromis : JSON-LD seulement (pas de RDF/XML ni Turtle) ; distributions à licences mixtes en
  `dct:rights` ; codes NAL de licence limités à CC BY 4.0 et CC0 (SPDX sinon).
- Réévaluation : si data.europa.eu refuse le JSON-LD, ou si `OPENLUX_PUBLIC_URL` devient public
  (passer alors le Parquet sur l'API plutôt que GitHub).
