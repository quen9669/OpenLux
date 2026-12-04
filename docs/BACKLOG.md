# Backlog & Feuille de Route — OpenLux Hub

> Ce document centralise les évolutions futures et sources complémentaires identifiées pour enrichir continuellement la base de données unifiée du Luxembourg et de sa Grande Région.

---

## 0. Actions prioritaires du porteur de projet (hors code)

| Priorité | Action | Pourquoi | Étapes |
| :--- | :--- | :--- | :--- |
| **P1** | Créer l'adresse mail du projet (ex. `contact@openlux.lu`) | Une demande de clé API envoyée depuis une adresse au nom du projet est plus crédible | Acheter le domaine (`.lu` ou `.eu`) ; réception gratuite via Cloudflare Email Routing vers Gmail ; envoi via Gmail « Envoyer en tant que » + SMTP gratuit Brevo ; ajouter SPF et DKIM dans le DNS |
| **P1** | Mettre le site et l'API en ligne | La demande à ECHO doit pouvoir montrer le projet (lien public) | Déployer `web/` et l'API FastAPI sur le VPS (Coolify) sous le domaine du projet |
| **P1** | Demander la clé API officielle ECHO (`GET /v1/allExperiences`) | Accès légal et complet à la base nationale des événements ; remplace les 9 fenêtres de l'index de recherche public | 1. Créer un compte organisation « OpenLux » sur echo.lu avec l'adresse du projet. 2. Chercher la clé dans l'espace organisateur. 3. Sinon, écrire à info@echo.lu (adresse du communiqué de 2021, à confirmer) et ouvrir un ticket support (lien dans la doc `api.echo.lu`). 4. Relancer après 10 jours ouvrés. Brouillon dans l'artifact « Audit des sources d'événements » |
| P2 | Tester une restauration complète de la sauvegarde nocturne | L'archive est vérifiée (déchiffrée, listée) mais jamais restaurée (audit du 04/12/2026) | Télécharger la dernière archive `gcrypt:sauvegarde-vps`, extraire `openlux-data` dans un volume jetable, lancer le collecteur dessus sans réseau, vérifier `/health` et le nombre de lignes Gold ; noter la durée de restauration |
| P2 | Demander un flux daté à den Atelier, Trifolion et Kulturfabrik | Leur API WordPress n'expose pas la date des spectacles ; den Atelier charge son agenda en JavaScript | E-mail type « Modèle pour une salle » de l'artifact d'audit |
| P2 | Demander l'accord de la Rockhal pour son flux JSON | API WordPress non documentée ; l'heure de début manque | E-mail via la page presse rockhal.lu |

À la réception de la clé ECHO : une source `culture_echo_api` (`auth_env_var = "ECHO_API_KEY"`, en-tête `api-key`) et un parser ; les 9 fenêtres passent en secours.

---

## 1. Événements, Culture & Réseaux Sociaux

| ID / Thème | Source Cible | Description & Objectif | Modalité & Conformité |
| :--- | :--- | :--- | :--- |
| `social_vdl_events` | Facebook Pages VdL / Communes | Manifestations et fêtes communales publiées par les comptes officiels des 100 communes | Meta Graph API (Pages publiques vérifiées), Zero-PII, Factual-Only |
| `social_culture_insta` | Instagram Musées & Salles | Expositions et concerts annoncés par Mudam, Philharmonie, Rockhal, Kulturfabrik | Extraction métadonnées factuelles (dates, prix, lieux), sans commentaires |
| `events_cinemas_lu` | Kinepolis & Cinémathèque | Grille complète des séances et tarifs cinématographiques au Grand-Duché | Flux ouvert JSON / API partenaires cinéma |
| `nightlife_lu` | Événements nocturnes et clubs | Programmation des clubs et scènes musicales émergentes | Déclaration `config/sources.toml` + modèles SQL |

---

## 2. Marché Immobilier & Logement Élargi

| ID / Thème | Source Cible | Description & Objectif | Modalité & Conformité |
| :--- | :--- | :--- | :--- |
| `housing_dvf_frontiere` | Demandes de Valeurs Foncières (DVF France) | Prix réels des transactions immobilières dans le bassin de vie frontalier (Thionville, Longwy, Metz) | Open Data officiel Etalab (licence ouverte), parcelles anonymisées |
| `housing_rent_indices` | Observatoire de l'Habitat | Séries trimestrielles des loyers annoncés au m² par commune et type de bien | Import CSV officiel dans `data/bronze/` |
| `cadastre_parcels` | Geoportail.lu | Découpage parcellaire et autorisations d'urbanisme | WFS / GeoJSON officiel |

---

## 3. Profondeur Historique des Séries Temporelles

| Domaine | Couverture Cible | Source & Format |
| :--- | :--- | :--- |
| **Électricité Spot** | Historique horaire complet 2020–2026 (zone DE-LU) | Archives ENTSO-E / SMARD (Parquet partitionné) |
| **Météorologie** | Données climatiques quotidiennes sur 20 ans (2005–2025) | Archives Open-Meteo Historical / MeteoLux |
| **Économie & Inflation** | Séries mensuelles de l'indice des prix à la consommation depuis 1990 | Archives statistiques STATEC (Tableaux Excel / CSV ouverts) |
| **Niveaux des Cours d'Eau** | Historique des crues majeures (Alzette, Sûre, Moselle) sur 10 ans | Archives Administration de la Gestion de l'Eau (AGE) |

---

## 4. Garde-Fous Techniques pour le Backlog
Toute implémentation future issue de ce backlog devra respecter les principes fondateurs d'OpenLux :
1. **Config-driven** : 1 flux = 1 bloc dans `config/sources.toml` + modèle dbt SQL.
2. **Budget de code strict** : Préservation du cœur Python $< 1\,500$ lignes.
3. **Zéro-PII & Factual-Only** : Filtrage automatique systématique de tout nom ou identifiant personnel.
4. **Pas de contournement de sécurité** : Respect absolu des CGU et des robots.txt.

---

## Domaines sans source fiable (retirés)

- **Radioactivité ambiante** : les valeurs EURDEP/REMAP exigent une authentification ; seule la liste des 14 sondes est publique.
- **Bruit** : cartes stratégiques (polygones) sans série temporelle exploitable.
- **Trafic wallon (E411/E25)** : le flux DATEX II exige des identifiants.
- **Temps réel RGTR/CFL/TICE** : l'API mobiliteit.lu exige une clé `accessId`.
- **Ouvertures dominicales** : aucune source machine-lisible.
- **LU-Alert** : publié en CAP sur data.public.lu, mais sans URL stable « dernière alerte » (un fichier par alerte).
- **Agendas visitluxembourg, Luxexpo, Stade, Coque** : aucune donnée structurée (ni API ni JSON-LD).
