# OpenLux Hub — instructions Claude Code

Règles du dépôt (budget de code, dépendances, Zero-PII, Factual-Only, doc synchrone) : @AGENTS.md
Architecture : `docs/ARCHITECTURE.md` · décisions : `docs/DECISIONS_LOG.md`, `docs/adr/`.

## Principe
Aucune donnée inventée : une source en échec écrit 0 ligne et passe `ERROR`, jamais de fixture ni de valeur par défaut.

## Commandes
- Pipeline complet : `uv run openlux run` (un flux : `--sources <id>`, flux échus : `--due`)
- API + site V2 : `uv run openlux serve` → http://localhost:8000/v2/ (aperçu : `.claude/launch.json`)
- Vérifications avant commit : `uv run ruff check .`, `uv run ruff format --check .`, `uv run pytest`
- dbt : toujours depuis `dbt_project/` → `uv run dbt build --project-dir . --profiles-dir .`

## Données
- `data/gold/*.parquet` est versionné et mis à jour par GitHub Actions (`data_pipeline.yml`, commits `chore(data)`) : faire `git pull` avant de travailler.
- Bronze (`data/bronze/`) et `data/openlux.duckdb` sont locaux, non versionnés.
- Clés optionnelles dans `.env` (non versionné), modèle : `.env.example`.
