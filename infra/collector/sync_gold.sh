#!/bin/sh
# Pousse data/gold (+ catalogue et statut) vers GitHub ; le VPS fait foi : on repart toujours de origin/main.
set -u
PUSH_URL="${OPENLUX_PUSH_URL:-git@github.com:quen9669/OpenLux.git}"
if [ -z "${OPENLUX_DEPLOY_KEY_B64:-}" ]; then echo "OPENLUX_DEPLOY_KEY_B64 absente : push désactivé"; exec sleep infinity; fi
printf '%s' "$OPENLUX_DEPLOY_KEY_B64" | base64 -d > /tmp/key && chmod 600 /tmp/key
export GIT_SSH_COMMAND="ssh -i /tmp/key -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=/tmp/known_hosts"
export HOME=/sync/.home; mkdir -p "$HOME"; cd /sync
# POURQUOI : un clone conservé entassait chaque version des Parquet (15 Go au 30/12) ; on repart
# à chaque cycle d'un clone d'un seul commit, sans gc (qui dépassait la limite mémoire, 09/12)
while true; do
  rm -rf repo
  git clone -q --depth 1 "$PUSH_URL" repo || { echo "clone échoué (réessai dans 30 min)"; sleep 1800; continue; }
  cd repo || exit 1
  git config user.name "openlux-vps"; git config user.email "openlux-vps@users.noreply.github.com"
  cp /app/data/gold/*.parquet /app/data/gold/*.json /app/data/gold/*.jsonld data/gold/ 2>/dev/null
  [ -f /app/data/site/catalog.json ] && cp /app/data/site/catalog.json web/data/catalog.json
  [ -f /app/data/STATUS.md ] && cp /app/data/STATUS.md STATUS.md
  [ -f /app/data/DATA_CATALOG.md ] && cp /app/data/DATA_CATALOG.md docs/DATA_CATALOG.md
  git add data/gold web/data/catalog.json STATUS.md docs/DATA_CATALOG.md
  if ! git diff --staged --quiet -- data/gold/*.parquet; then
    git commit -q -m "chore(data): update gold datasets from VPS [skip ci]" && git push -q origin HEAD:main \
      || echo "push échoué (réessai au prochain cycle)"
  fi
  cd /sync
  # POURQUOI : chaque publication ajoute ~11 Mo à l'historique GitHub : 6 h entre deux, pas 30 min
  sleep "${OPENLUX_PUSH_INTERVAL:-21600}"
done
