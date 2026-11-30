# Image du collecteur OpenLux : dépendances uniquement ; le code est cloné dans le volume /work.
# POURQUOI : le Gold doit être commité/poussé depuis un vrai clone git, et le code se met à jour
# par `git pull` sans reconstruire l'image (seul un changement de uv.lock exige un redéploiement).
FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends git openssh-client ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=ghcr.io/astral-sh/uv:0.5 /uv /usr/local/bin/uv
ENV UV_PROJECT_ENVIRONMENT=/opt/venv UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
WORKDIR /build
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-install-project --no-dev
COPY infra/openlux-collector/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh && mkdir /work && chown 10001:10001 /work
USER 10001:10001
ENV HOME=/work/.home PATH=/opt/venv/bin:$PATH PYTHONPATH=/work/src
WORKDIR /work
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
