#!/bin/sh
# Boucle de collecte OpenLux : flux échus toutes les 5 min, Gold poussé vers GitHub toutes les 30 min.
set -u
REPO_URL="${OPENLUX_REPO_URL:-https://github.com/quen9669/OpenLux.git}"
PUSH_URL="${OPENLUX_PUSH_URL:-git@github.com:quen9669/OpenLux.git}"
TICK="${OPENLUX_TICK_SECONDS:-300}"
PUSH_EVERY="${OPENLUX_PUSH_EVERY_TICKS:-6}"
mkdir -p "$HOME"; cd /work

# POURQUOI : sans clé de déploiement, la collecte continue (jamais de plantage) mais ne pousse rien.
if [ -n "${OPENLUX_DEPLOY_KEY:-}" ]; then
  printf '%s\n' "$OPENLUX_DEPLOY_KEY" > /tmp/deploy_key && chmod 600 /tmp/deploy_key
  export GIT_SSH_COMMAND="ssh -i /tmp/deploy_key -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=/tmp/known_hosts"
fi
[ -d .git ] || git clone "$REPO_URL" . || exit 1
git remote set-url --push origin "$PUSH_URL"
git config user.name "openlux-vps"; git config user.email "openlux-vps@users.noreply.github.com"

n=0
while true; do
  git pull --rebase --autostash -q origin main || echo "pull échoué (on continue avec le code actuel)"
  python -m openlux.cli run --due || echo "run en échec (code $?)"
  date -u +%s > /work/.heartbeat
  n=$((n + 1))
  if [ $((n % PUSH_EVERY)) -eq 0 ] && [ -n "${OPENLUX_DEPLOY_KEY:-}" ]; then
    git add data/gold/*.parquet data/gold/*.json STATUS.md web_v2/data/catalog.json
    if git diff --staged --quiet data/gold/*.parquet; then
      git checkout -- STATUS.md data/gold/*.json web_v2/data/catalog.json 2>/dev/null || true
    else
      git commit -q -m "chore(data): update gold datasets from VPS [skip ci]" && git push -q origin HEAD:main \
        || echo "push échoué (réessai au prochain cycle)"
    fi
  fi
  sleep "$TICK"
done
