#!/bin/sh
# Pousse data/gold (+ catalogue et statut) vers GitHub ; le VPS fait foi : on repart toujours de origin/main.
set -u
PUSH_URL="${OPENLUX_PUSH_URL:-git@github.com:quen9669/OpenLux.git}"
if [ -z "${OPENLUX_DEPLOY_KEY_B64:-}" ]; then echo "OPENLUX_DEPLOY_KEY_B64 absente : push désactivé"; exec sleep infinity; fi
printf '%s' "$OPENLUX_DEPLOY_KEY_B64" | base64 -d > /tmp/key && chmod 600 /tmp/key
export GIT_SSH_COMMAND="ssh -i /tmp/key -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=/tmp/known_hosts"
export HOME=/sync/.home; mkdir -p "$HOME"; cd /sync
[ -d repo/.git ] || git clone -q "$PUSH_URL" repo || exit 1
cd repo
git config user.name "openlux-vps"; git config user.email "openlux-vps@users.noreply.github.com"
# POURQUOI : le gc auto (repack) dépassait la limite mémoire et tuait le service (OOM 09/12)
git config gc.auto 0
while true; do
  # POURQUOI : reset sur origin/main = jamais de conflit de rebase sur des Parquet binaires
  git fetch -q origin main && git reset -q --hard origin/main
  cp /app/data/gold/*.parquet /app/data/gold/*.json /app/data/gold/*.jsonld data/gold/ 2>/dev/null
  [ -f /app/data/site/catalog.json ] && cp /app/data/site/catalog.json web/data/catalog.json
  [ -f /app/data/STATUS.md ] && cp /app/data/STATUS.md STATUS.md
  [ -f /app/data/DATA_CATALOG.md ] && cp /app/data/DATA_CATALOG.md docs/DATA_CATALOG.md
  git add data/gold web/data/catalog.json STATUS.md docs/DATA_CATALOG.md
  if git diff --staged --quiet -- data/gold/*.parquet; then
    git reset -q --hard
  else
    git commit -q -m "chore(data): update gold datasets from VPS [skip ci]" && git push -q origin HEAD:main \
      || echo "push échoué (réessai au prochain cycle)"
  fi
  sleep 1800
done
