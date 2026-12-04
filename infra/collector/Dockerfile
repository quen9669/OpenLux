# Collecteur OpenLux : code, config et Gold de départ copiés dans l'image (Coolify ne monte pas le dépôt).
FROM python:3.12.13-slim-bookworm@sha256:4766d8b510c428e595d74b9cc5bbb2fae8e26316fffb4adc89908d79aacd58a2
WORKDIR /app
# POURQUOI : git + ssh servent uniquement au service gold-sync (push du Gold vers GitHub)
RUN apt-get update && apt-get install -y --no-install-recommends git openssh-client \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir uv==0.13.3
COPY pyproject.toml uv.lock README.md ./
COPY src src
RUN uv sync --frozen --no-dev --no-cache
COPY config config
COPY dbt_project dbt_project
COPY data/gold data/gold
# POURQUOI : site statique servi sur / ; web/data est exclu (.dockerignore), remplacé par le lien vers le volume
COPY web web
COPY web3d web3d
COPY infra/collector/sync_gold.sh /usr/local/bin/sync_gold.sh
# POURQUOI : racine en lecture seule, tout ce que le pipeline écrit pointe vers le volume data/.
# Un volume nommé neuf reprend le contenu et les droits de /app/data (historique Gold du dépôt).
RUN mkdir -p data/site data/dbt_target data/dbt_logs web docs \
    && ln -s data/STATUS.md STATUS.md \
    && ln -s ../data/DATA_CATALOG.md docs/DATA_CATALOG.md \
    && ln -s ../data/site web/data \
    && ln -s ../data/site web3d/data \
    && ln -s ../data/dbt_target dbt_project/target \
    && chown -R 10001:10001 data
ENV PATH=/app/.venv/bin:$PATH HOME=/tmp PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DBT_LOG_PATH=/app/data/dbt_logs
# POURQUOI : ssh exige une entrée /etc/passwd pour l uid 10001 ; /sync doit appartenir à cet uid (volume gold-sync)
RUN useradd --uid 10001 --no-create-home openlux && mkdir -p /sync && chown 10001:10001 /sync
USER 10001:10001
CMD ["openlux", "schedule", "--interval", "300"]
