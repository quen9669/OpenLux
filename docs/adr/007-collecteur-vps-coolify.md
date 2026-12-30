# ADR 007 — Collecteur OpenLux sur le VPS (Coolify)

- **Statut** : accepté (2026-12-02), cron GitHub retiré
- **Contexte** : le cron GitHub `*/30` ne s'exécute qu'environ 4 fois par jour ; les relevés temps réel manqués sont perdus. Le VPS (Coolify, OpenBao, sauvegarde nocturne des volumes nommés) impose : pas de bind mount, conteneur durci, secrets via OpenBao, aucun port publié.
- **Décision** : `infra/collector/` : le service `openlux-collector` lance `openlux run --due` toutes les 5 min (code copié dans l'image, données dans le volume nommé `openlux-data`) et le service `gold-sync` pousse le Gold vers GitHub toutes les 6 h (30 min jusqu'au 30/12/2026, voir DECISIONS_LOG) avec une deploy key. Le VPS fait foi pour la collecte ; le cron GitHub sera retiré une fois le VPS validé.
- **Pas d'ajout de dépendance Python** ; AGENTS.md exclut « Docker complexe » : ce conteneur unique, sans orchestrateur, reste dans l'esprit (à confirmer par le propriétaire).
- **Écart assumé** : healthcheck par fraîcheur de `datapackage.json` (pas de `/health` HTTP) ; alertes via le webhook OpenLux tant que la supervision du socle n'est pas branchée.
