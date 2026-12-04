# Licences à qualifier (23 sources « unspecified »)

> Préparé le 2026-12-04 (audit data.europa.eu, action 3b). **Décision de FRANKS (04/12) : toutes ces
> sources restent publiées pour l'instant.** Ce tableau sert à trancher plus tard, source par source.
> Les pages de conditions indiquées sont des pistes à lire : rien n'a été vérifié en ligne depuis
> l'environnement de travail (réseau restreint). Une fois tranché : modifier `license_spdx` (et au
> besoin `commercial_use_safe`) dans `config/sources.toml` et ajouter une ligne à `DECISIONS_LOG.md`.

| # | Source(s) | Producteur | Page de conditions à lire | Ce qu'on sait | Proposition |
|---|-----------|-----------|---------------------------|---------------|-------------|
| 1 | `traffic_de_a1`, `traffic_de_a8`, `traffic_de_a64` | Autobahn GmbH des Bundes | autobahn.api.bund.dev (documentation de l'API) et la fiche Autobahn GmbH sur mobilithek.info | API publique sans clé ; aucune licence affichée sur l'API elle-même. | Chercher la licence de la fiche Mobilithek ; si `dl-de/by-2-0`, l'adopter (attribution). |
| 2 | `rail_sncb_irail` | iRail (données SNCB/NMBS) | docs.irail.be et la page « Open Data » de belgianrail.be | iRail est communautaire ; les données SNCB sont diffusées sous un contrat de licence propre. | Écrire à iRail pour savoir sous quel régime les perturbations sont rediffusées. |
| 3 | `veloh_stations` | JCDecaux | developer.jcdecaux.com, rubrique licence / conditions d'utilisation | Clé API gratuite ; usage commercial déjà déclaré possible (`commercial_use_safe = true`). | Lire la licence du portail développeur ; si Licence Ouverte Etalab, passer en `etalab-2.0` ou `LicenseRef-JCDecaux`. |
| 4 | `aviation_opensky` | OpenSky Network | opensky-network.org/about/terms-of-use | Les CGU réservent l'usage aux fins non commerciales et de recherche. | Passer en `LicenseRef-OpenSky-ToU`, garder `commercial_use_safe = false`, citer OpenSky. |
| 5 | `school_holidays_lu`, `holidays_fr`, `holidays_be`, `holidays_de` | OpenHolidays API (openpotato) | openholidaysapi.org et le dépôt GitHub openpotato/openholidaysapi.data (fichier LICENSE) | Projet ouvert communautaire ; la licence des données est dans le dépôt. | Reprendre la licence du dépôt ; alternative officielle pour le LU : vacances scolaires sur data.public.lu (CC0). |
| 6 | `culture_echo_lu` … `culture_echo_lu_w9` (9 flux) | echo.lu (agenda national) | Mentions légales / CGU de echo.lu | Aucune licence ouverte affichée ; index Algolia public ; seuls des champs factuels sont repris. | Écrire à l'éditeur d'echo.lu pour obtenir une autorisation ou une licence ouverte. |
| 7 | `events_vdl_agenda` | Ville de Luxembourg | Mentions légales de vdl.lu ; catalogue de la Ville sur data.public.lu | Flux RSS public ; la Ville publie d'autres jeux en licence ouverte sur data.public.lu. | Demander à la Ville si l'agenda peut être couvert par sa licence open data (souvent CC0). |
| 8 | `events_rockhal` | Rockhal (établissement public) | Mentions légales de rockhal.lu | API WordPress publique ; aucune licence. | Écrire à la Rockhal ; en attendant, champs factuels seulement (déjà le cas). |
| 9 | `events_opderschmelz` | Centre culturel Opderschmelz (Ville de Dudelange) | Mentions légales d'opderschmelz.lu | Page agenda HTML ; aucune licence. | Écrire au centre ou à la Ville de Dudelange. |
| 10 | `strikes_news` | Google News (titres de presse de tiers) | Conditions d'utilisation de Google ; droits des éditeurs de presse | Titres tronqués à 140 caractères et liens, sans texte éditorial. | Laisser en `unspecified` avec `commercial_use_safe = false` ; ne pas chercher de licence (droits des éditeurs). |

**Total : 23 sources** (3 + 1 + 1 + 1 + 4 + 9 + 1 + 1 + 1 + 1).

## Effet sur le catalogue DCAT

Une table dont toutes les lignes partagent une licence connue reçoit `dct:license` ; sinon sa
distribution reçoit une `dct:rights` qui liste les licences présentes (voir `publish/dcat.py`).
Qualifier ces 23 sources fait donc gagner directement des points MQA (« licence renseignée »).

## Modèle de courriel aux éditeurs

> Objet : Réutilisation des données de [SOURCE] dans OpenLux Hub
>
> Bonjour, je développe OpenLux Hub, un projet personnel, non commercial et indépendant qui rassemble
> des données publiques luxembourgeoises ([URL du site]). Il reprend uniquement des champs factuels de
> [SOURCE] (titre, date, lieu, lien vers votre page), avec mention de la source. Pouvez-vous me dire
> sous quelle licence ces données peuvent être réutilisées, ou m'autoriser à le faire ? Je retire
> toute donnée sur simple demande, sous 48 heures. Merci, [NOM], [EMAIL]
