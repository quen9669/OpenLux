# OpenLux Hub — Architecture technique (v3, « données fiables »)

> Document vivant : il décrit l'état réel du dépôt. Toute évolution de module, de flux ou de table
> Gold le met à jour dans le même lot. Décisions structurantes : [ADR-006](adr/006-refonte-v3-donnees-fiables.md).

## 1. Principe directeur

**Aucune donnée inventée.** Une source qui échoue produit 0 ligne et un statut `ERROR` ; elle n'est
jamais remplacée par une fixture, une valeur par défaut ou une date codée en dur. Chaque ligne Gold
porte sa `source_id` et son `collected_at_utc` (horodatage réel de collecte). La nature de chaque
source est déclarée (`data_origin` : `official`, `model`, `community`, `press`).

## 2. Flux de données

```mermaid
flowchart LR
    TOML["config/sources.toml<br/>54 flux vérifiés"] --> COL["collector.py<br/>primaire → backup<br/>2 essais, SHA-256"]
    COL -->|parser + sanitizer| BRZ[("Bronze<br/>data/bronze/{id}/AAAA/MM/JJ/*.json.gz")]
    BRZ --> STG["dbt staging<br/>schéma explicite par domaine"]
    SEEDS["seeds officiels<br/>communes, Vel'oh, stations hydro,<br/>points modèle"] --> STG
    STG --> GLD["dbt gold<br/>dédoublonnage par clé +<br/>commune/canton"]
    GLD -->|export clé par clé| PQ[("data/gold/*.parquet ZSTD")]
    PQ --> API["FastAPI /v1"] --> SITE["Site /"]
    PQ --> MCP["FastMCP"]
    META["config/catalog.toml<br/>titres, thèmes UE, HVD,<br/>colonnes + unités"] --> CAT
    PQ --> CAT["datapackage.json, catalog.jsonld (DCAT-AP 3.0),<br/>web/data/catalog.json, docs/DATA_CATALOG.md"]
    COL --> OBS["obs_runs + Trust Score<br/>STATUS.md"]
```

## 3. Couches

| Couche | Emplacement | Règle |
| :--- | :--- | :--- |
| Bronze | `data/bronze/{source_id}/…/*.json.gz` (non versionné) | Sortie du parser, sanitisée (Zero-PII, Factual-Only). Un payload identique (`UNCHANGED`) n'écrit rien. Une source jamais collectée reçoit `empty.json.gz` = `[]` (0 ligne). |
| Staging | `dbt_project/models/staging/stg_<domaine>.sql` (vues) | Union des sources d'un domaine via la macro `bronze(source_id, columns)` : schéma explicite, `collected_at_utc` extrait du nom d'archive. |
| Gold | `dbt_project/models/gold/gold_<domaine>.sql` (tables) | Horodatages en UTC, rattachement commune/canton (`with_commune`), dernière version par clé métier. |
| Parquet | `data/gold/*.parquet` (versionné) | `core/gold.py` fusionne l'historique Parquet et la table du run : pour chaque clé de `GOLD_KEYS`, la version au `collected_at_utc` le plus récent ; aucune clé passée n'est supprimée ; à date de collecte égale, la ligne recalculée par dbt l'emporte. La clé météo est le point demandé (`location_index`), pas la maille. Écriture dans `.tmp/` puis `os.replace()`. |

dbt s'exécute **depuis `dbt_project/`** (`cwd`), car dbt-duckdb résout `seeds/` et `../data/` depuis le
répertoire courant. Exécuté depuis la racine, `dbt seed` échouait sans bruit (régression corrigée en v3).

### Rattachement territorial

`with_commune(rel)` associe chaque point (lat, lon) à la commune dont le centroïde officiel est le plus
proche, si elle est à 8 km ou moins ; sinon `NULL` (point hors Luxembourg). Le seed `ref_communes_lu.csv`
est régénéré par `scripts/build_reference_seeds.py` depuis les limites administratives officielles
(CC0, 100 communes, 12 cantons). Les points modèle Open-Meteo sont rattachés au chef-lieu demandé
(`ref_model_points.csv`) ; la maille réelle reste dans `grid_lat` et `grid_lon`.

### Référentiel communes et cantons (MDM)

Les tables publiées par nom de commune (`gold_housing_prices`, `gold_unemployment`) se rattachent via
`ref_commune_names` (modèle staging) : noms officiels de `ref_communes_lu.csv` + alias de
`ref_commune_aliases.csv` (communes d'avant fusion, graphies), comparés par la clé `name_key()`
(minuscules, sans accents ni ponctuation). Une commune fusionnée garde son nom d'origine et reçoit le LAU
de la commune actuelle. Les codes canton STATEC passent par `ref_cantons_statec.csv` (12 cantons ;
`area_scope` garde le découpage Ville de Luxembourg / reste du canton).

## 4. Modules Python (`src/openlux/`)

| Module | Rôle |
| :--- | :--- |
| `config.py` | Modèle Pydantic du registre (`parser` obligatoire, `parser` propre au backup, `data_origin`) ; lecture de `config/catalog.toml`. |
| `core/health.py` | `/health` (en_service / degrade / arrete), `/vitrine.json`, ping heartbeat Healthchecks.io. |
| `core/collector.py` | Collecte primaire → backup, 2 essais, jetons d'URL (`{today}`, `{last_year}`…), sanitisation, Bronze. |
| `core/parsers.py` | Helpers (`_utc`, `_f`, `_x`) + DATEX II (CITA v2/v3, Bison Futé), Autobahn, infos trafic VdL. |
| `core/parsers_transit.py` | SNCF SIRI SX, SNCB iRail, messages bus VdL. |
| `core/parsers_env.py` | Open-Meteo (météo, air, pollen), MeteoLux Findel, niveaux d'eau AGE, baignade, prix spot. |
| `core/parsers_city.py` | Vel'oh (JCDecaux v3, GBFS), parkings VdL, Chargy KML, OpenSky, chantiers VdL. |
| `core/parsers_civic.py` | Fériés LU et OpenHolidays, MeteoAlarm, pétitions CHD, ADEM, LUSTAT SDMX, carburants. |
| `core/parsers_files.py` | XLSX (stdlib), GML INSPIRE (inverse LAEA EPSG:3035 → WGS84), Overpass, mymaps. |
| `core/parsers_culture.py` | echo.lu (avec statut, format, public), agenda VdL, Rockhal, Opderschmelz (HTML), RSS grèves. |
| `core/gold.py` | Export Parquet par clé (`GOLD_KEYS`), registre des tables, provenance des tables dérivées (`GOLD_LINEAGE`, `gold_source_ids`). |
| `core/gold_query.py` | Lecture paramétrée (`?`), filtre rayon (haversine SQL), streaming CSV et GeoJSON, métadonnées mesurées. |
| `core/checks.py` | Contrôles après dbt : validité par source (`run_results.json` + `manifest.json` → tables `gold_*` → `source_id`), chute de volume (< 50 % de la médiane des 5 derniers runs, sources avec `min_rows` > 0 seulement), `required_fields` vides. |
| `core/alerts.py` | Alertes sur trajet et sites : `/v1/alerts` (JSON) et `/v1/alerts.atom` (flux), page `/alertes.html`. Croise `gold_roadwork_segments` et `gold_traffic_events` (par distance à `points=lat,lon;…`, rayon ≤ 50 km) avec `gold_transit_disruptions`, `gold_strikes_news`, `gold_weather_warnings`, `gold_lu_alerts` (nationaux, sans coordonnées). Sans état ni notification. |
| `core/quality.py` / `core/monitoring.py` | Trust Score (un échec de collecte vaut toujours `ERROR`), `obs_runs`, `STATUS.md`, `/v1/status`. |
| `core/run_metrics.py` | `/metrics` : volumétrie par source depuis `obs_runs` (passages par statut, lignes écrites en Bronze, doublons exacts, durée, cause du dernier échec, dernier succès, cadence, SLA) et par table Gold (lignes, clés en double). Alimente le dashboard Grafana « OpenLux - Qualité des sources » (dépôt Référentiel). |
| `publish/opendata_lu.py` | Catalogue mesuré (volumes, couverture, sources, licences, fréquence déduite de la cadence) enrichi par `config/catalog.toml` (titre, description, thèmes UE, HVD, description et unité de chaque colonne) → API, site, Data Package. |
| `publish/dcat.py` | `dcat:Catalog` DCAT-AP 3.0 + HVD en JSON-LD : un `dcat:Dataset` par table Gold, distributions Parquet (GitHub) + CSV/GeoJSON (API, si URL publique connue), `dcat:DataService`, vocabulaires NAL UE (thème, fréquence, format, langue, pays, licence). |
| `publish/community.py` | Vues dérivées du même catalogue : `docs/DATA_CATALOG.md` (régénéré avec `catalog.json`) et flux Atom (date d'entrée = dernière collecte mesurée). |
| `api/main.py`, `mcp/server.py` | REST (`/v1/datasets`, `/v1/datasets/{id}`, `/v1/data`, `/v1/exports`, `/v1/status`, `/catalog.jsonld`, `/datapackage.json`) et 4 outils MCP. |
| `api/keys.py` | Clés API par entreprise (`OPENLUX_API_KEYS="nom:clé:quota_jour,..."`, secret OpenBao `apps/openlux`) : sur `/v1/data/*`, `/v1/exports/*` et `/v1/usage`, un `X-API-Key` est vérifié (401) et compté par jour UTC dans `data/api_usage.sqlite` (sqlite3 stdlib) ; au-delà du quota : 429 + `Retry-After`. Sans clé, accès libre non compté (aucune IP stockée). |
| `api/web.py` | Politique HTTP (CORS lecture seule, ETag/Last-Modified/Cache-Control, 304), métadonnées OpenAPI, `/robots.txt`, `/sitemap.xml` et `/feed.xml` (Atom). |

## 5. Tables Gold (25)

Environnement : `gold_weather_observations`, `gold_air_quality` (+ pollens), `gold_water_levels`,
`gold_bathing_water`, `gold_weather_warnings`. Mobilité : `gold_traffic_events` (LU, FR, DE),
`gold_roadworks`, `gold_roadwork_segments` (tous chantiers du pays : tracé GeoJSON, période, restriction, `duplicate_of`), `gold_traffic_regulations` (réglementations permanentes), `gold_transit_disruptions`, `gold_mobility_veloh`, `gold_mobility_parkings`,
`gold_chargy_stations`, `gold_aviation`, `gold_transit_stops` (GTFS, historisée SCD2 : une version par nom/position, `first_seen_utc` → `collected_at_utc`), `gold_transit_stop_times` (horaires GTFS en vigueur : un passage course × arrêt avec ligne, sens et opérateur ; seule table Gold remplacée à chaque fichier, voir `GOLD_SNAPSHOT`), `gold_transit_service_dates` (jours de circulation par service, cumulés), `gold_traffic_flow` (trafic mesuré Cita, moyenne horaire, avec `source_id` et commune/canton). Vie civique : `gold_lu_alerts` (LU-Alert). Économie : `gold_fuel_prices`, `gold_inflation`, `gold_statec_series` (16 séries STATEC en format long),
`gold_electricity_spot`, `gold_unemployment`. Logement : `gold_building_permits`, `gold_housing_prices`.
Catalogue : `gold_udata_inventory` (3 224 jeux data.public.lu). Calendrier : `gold_holidays`. Territoire : `gold_equipment`, `gold_geoportail_features` (7 collections OGC API Features, parser `ogc_features`). Vie civique : `gold_petitions`.
Culture : `gold_culture_events` (une ligne par fiche source), `gold_events` (une ligne par événement réel). Actualité : `gold_strikes_news`. Synthèse : `gold_luxembourg_daily_context`
(jour × canton).

**Événements unifiés (`gold_events`, clé `event_key`).** echo.lu est collecté en 9 fenêtres sur la date
de fin (`{now_ms+Nd}` dans l'URL), car l'index renvoie au plus 1000 résultats par requête ; `max_rows = 999`
signale une fenêtre pleine (ATTENTION). `gold_events` regroupe les fiches de `gold_culture_events` par
titre normalisé + jour local + commune ; une salle se rattache aussi à la fiche echo.lu dont le titre
commence pareil (« ARTISTE – Tournée » / « ARTISTE »). Chaque champ vient de la source la plus prioritaire
qui le renseigne (salles officielles Rockhal et Opderschmelz > echo.lu > VdL) ; `sources`, `source_urls`, `source_count` citent toutes les
sources, et `is_confirmed` exige deux origines indépendantes (l'agenda VdL relaie echo.lu et ne compte pas).
`status` (published, complete, cancelled, draft), `format` (concert, workshop…) et `audience` (kids, family…)
viennent d'echo.lu ; `is_cancelled` est vrai dès qu'une source annonce l'annulation.

Détail des sources, licences et limites : [DATA_CATALOG.md](DATA_CATALOG.md) et
[rapport de vérification des sources](sources/Sources%20ouvertes%20Luxembourg%20vérifiées.md).

**Domaines retirés faute de source réelle vérifiée** : radioactivité (EURDEP exige une authentification),
bruit (couches cartographiques sans série), trafic wallon (identifiants requis), ouvertures
dominicales, visitluxembourg, Luxexpo, Stade et Coque (aucune donnée structurée), annonces immobilières
aspirées sur athome.lu (instantané figé d'un site commercial).

## 6. Qualité

- `pytest` (107 tests, 100 % hors ligne) sur de **vraies réponses réduites** (`tests/fixtures/`, capturées le 24/11/2026).
- `dbt test` : unicité des clés Gold, absence d'e-mail ou de téléphone dans les textes, points rattachés à un canton situés dans l'emprise du Luxembourg (bloquants) ; `not_in_future` sur `observed_at_utc` des 6 tables d'observation (`models/gold/_gold_quality.yml`, `severity: warn`, non bloquant) ; plausibilité (`severity: warn`, même fichier) : bornes physiques `in_range` (météo, air, eau, trafic, aviation, prix, permis, loyers), `not_above` entre colonnes (vélos ≤ places, places libres ≤ capacité, bornes libres ≤ total, début ≤ fin des événements), saut de hauteur d'eau > 1 m en 30 min (`tests/assert_water_level_no_jump.sql`) et `source_id` non nul sur les 29 tables qui le portent. Les tables en flux continu ne testent que les 2 derniers jours de collecte.
- Trust Score = 0,35 × fraîcheur + 0,25 × complétude (`min_rows`) + 0,20 × validité + 0,20 × source (backup 80) ; échec de collecte ⇒ `ERROR` (< 60). Le pipeline collecte, lance dbt, **puis** note : la validité = % de nœuds dbt réussis touchant les tables Gold de la source. Validité < 100, champ requis vide, chute de volume ou donnée trop vieille (`max_data_age_days` sur `freshness_column` : « Données figées », ou « Flux muet » si la source ne renvoie plus rien) ⇒ `ATTENTION` (score ≤ 84), avec le constat dans `error_message` (« Anomalie » du site). Un `dbt seed/run/test` en erreur arrête l'export, mais `STATUS.md` est d'abord régénéré.
- Fraîcheur de la donnée : le drawer du site affiche le max de la colonne temporelle (`coverage.to`) et son âge, distinct de la date de collecte.
- `gold_luxembourg_daily_context` ne recalcule que la veille et le jour courant ; les jours antérieurs restent figés dans le Parquet.

## 7. Exposition

- `openlux serve` : `/` sert le site (`web/`) ; l'ancien portail à catalogue codé en dur a été retiré. `/legal.html` porte mentions légales, confidentialité, retrait sous 48 h, accessibilité et contact (liens en pied de page). Uvicorn tourne sans journal d'accès (aucune IP de visiteur conservée).
- Pages « entreprises » (statiques, autonomes, sans `app.js`) : `/entreprises.html` (garanties, cas d'usage, démo sans compte : aperçu de 5 lignes + téléchargements, lit `/v1/datasets` et `/v1/data`) et `/statut.html` (statut public par flux, lit `/v1/status` et `/health`, sans URL de source ni message d'erreur). `/v1/datasets` expose `licenses` et `commercial_use_safe` par table (faux dès qu'une source a la licence `unspecified`). `/v1/exports/{table}.csv?excel=true` : CSV ouvrable dans Excel fr (BOM UTF-8, `;`, virgule décimale) ; le bouton « Excel » de la fiche l'utilise. `/connecteurs.html` (statique, autonome) : tutoriel Excel (À partir du Web, `?excel=true`) et Power BI (requête M `Csv.Document(Web.Contents(...))` sur le CSV standard), généré par jeu depuis `/v1/datasets` ; aucun code Python ajouté, pas d'OData.
- Pages « entreprises » (statiques, autonomes, sans `app.js`) : `/entreprises.html` (garanties, cas d'usage, démo sans compte : aperçu de 5 lignes + téléchargements, lit `/v1/datasets` et `/v1/data`) et `/statut.html` (statut public par flux, lit `/v1/status` et `/health`, sans URL de source ni message d'erreur). `/v1/datasets` expose `licenses` et `commercial_use_safe` par table (faux dès qu'une source a la licence `unspecified`). `/v1/exports/{table}.csv?excel=true` : CSV ouvrable dans Excel fr (BOM UTF-8, `;`, virgule décimale) ; le bouton « Excel » de la fiche l'utilise.
- Vues sectorielles : `/secteurs.html#immobilier|mobilite|tourisme` (statique, autonome). Un secteur = une liste de tables Gold dans la constante `SECTORS` de la page ; chaque jeu affiche licence, fraîcheur, 5 lignes et exports, avec filtre `commune` (communes, cantons) de `/v1/data`. Aucune route ni table ajoutée.
- Langues (FR, EN, DE) : `web/js/i18n.js` (≈45 lignes) lit `?lang=`, sinon `localStorage.openlux_lang`, sinon la langue du navigateur, puis remplace les textes, `placeholder`, `aria-label`, `title`, `alt` et `<title>` d'après `web/js/i18n-dict.js` (`{texte FR: [EN, DE]}`, clé = texte français sans espaces de bord) et ré-applique à chaque ajout dans le DOM (rendus de `app.js`). Les textes construits en JS passent par `t("clé {x}", {x})` ; `LOCALE` règle les nombres. Restent en français : `legal.html` et les données des jeux (titres, descriptions, limites). `tests/test_web_i18n.py` bloque tout texte sans traduction. Le site 3D (`web3d/`) n'est pas concerné.
- Refonte 3D (`web3d/`, issue d'Antigravity) servie en parallèle sur `/3d/` par le même processus, avec la même API `/v1`. Le sidecar `tailscale-3d` la publie sur `https://openlux-3d.<tailnet>.ts.net` (racine → `/3d/`, et `/v1`, `/docs`, `/openapi.json`, `/feed.xml`, `/metrics` relayés tels quels). Le site actuel (`web/`, nom `openlux`) n'est pas touché.
- Catalogue moissonnable : `/catalog.jsonld` (DCAT-AP 3.0, `application/ld+json`) ; les URL des distributions CSV/GeoJSON et du `DataService` viennent de `OPENLUX_PUBLIC_URL`, sinon de l'hôte de la requête. `openlux run` écrit aussi `data/gold/catalog.jsonld` et `data/gold/datapackage.json` (sans `OPENLUX_PUBLIC_URL`, le fichier ne décrit que les distributions Parquet GitHub).
- Le site lit `/v1/datasets` et `/v1/status`, sinon l'instantané `web/data/catalog.json` régénéré à chaque `openlux run` (et `openlux publish`), en même temps que `docs/DATA_CATALOG.md`. Aucun chiffre n'est écrit à la main. Dans l'image du collecteur, `docs/DATA_CATALOG.md` est un lien vers `data/DATA_CATALOG.md` (volume) que `sync_gold.sh` recopie et pousse avec le Gold.
- Provenance : le catalogue et `/v1/data/{dataset}._meta` lisent `source_id` dans la table ; pour une table dérivée (`gold_events`, `gold_luxembourg_daily_context`), dans ses tables parentes déclarées dans `GOLD_LINEAGE`, avec les filtres du modèle dbt.
- HTTP : CORS ouvert en lecture (`GET`, `HEAD`, `OPTIONS`) ; `/v1/data` et `/v1/exports` portent un ETag faible (taille + mtime du Parquet) et `Last-Modified`, et répondent 304 ; `Cache-Control` public 5 min, `no-cache` pour `/health`, `/metrics`, `/v1/status`, `/vitrine.json`.
- Site : polices auto-hébergées (`web/fonts/`, OFL), aucun appel à un CDN tiers depuis le portail (la page `/docs` de FastAPI charge encore Swagger UI depuis jsDelivr). Permaliens `#<vue>` et `#dataset/<id_table>` (`datasetPermalink(d)` dans `app.js`), balisage schema.org `DataCatalog`/`Dataset` injecté après chargement du catalogue, `favicon.svg`, OpenGraph.
- Accessibilité (WCAG 2.1 AA) : lien d'évitement, focus visible, motif WAI-ARIA Tabs (flèches, Début, Fin) pour la navigation et les exemples de code, tiroir en dialogue modal (focus piégé, reste de la page `inert`, focus restauré à la fermeture).
- Communauté, sans backend : le tiroir d'un jeu propose Copier le lien (`#dataset/<table>`), Citer (APA, BibTeX, avec sources et licences) et Signaler une erreur ; le catalogue propose Demander un jeu. Ce sont des liens GitHub Issues pré-remplis. L'onglet API présente les 2 notebooks (`notebooks/`) et le flux Atom `/feed.xml` (aussi annoncé par `<link rel="alternate">`).
- GitHub Actions (`data_pipeline.yml`, toutes les 30 min) : `openlux run --due` (seuls les flux échus), puis commit de `data/gold`, `STATUS.md`, `web/data/catalog.json` et `docs/DATA_CATALOG.md`. `data/openlux.duckdb` (`obs_runs`) est restauré d'un run à l'autre par `actions/cache` : `UNCHANGED`, `--due` et les alertes s'appuient sur cet historique.

### Déploiement VPS

`infra/collector/` : conteneur Coolify qui exécute `openlux run --due` toutes les 5 min dans un clone git (volume nommé `openlux_work`) et pousse le Gold toutes les 30 min (deploy key `OPENLUX_DEPLOY_KEY`, optionnelle). Voir `docs/adr/007-collecteur-vps-coolify.md`.
## Déploiement du collecteur (VPS)

`infra/collector/` : application Coolify sans port publié, `openlux serve --auto-sync` (API + `run --due` toutes les 60 s dans un seul processus), `/health` (contrat infra, 503 si arrêté), `/vitrine.json` et `/metrics` sur `obs-net` pour Prometheus, ping Healthchecks.io (`HEALTHCHECKS_URL`) après chaque run (`core/health.py`), racine en lecture seule, écritures dans le volume `openlux-data` (`data/`, `STATUS.md`, cibles et journaux dbt, catalogue du site). Clé optionnelle `JCDECAUX_API_KEY`.
