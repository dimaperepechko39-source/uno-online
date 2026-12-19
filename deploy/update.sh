#!/usr/bin/env bash
# Updates UNO Online to the latest code of the current branch and restarts it.
#   bash deploy/update.sh
set -euo pipefail
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PORT="$(grep -E '^PORT=' "$HOME/uno.env" | cut -d= -f2)"
cd "$REPO_DIR"

echo "== Getting the new code"
git pull --ff-only

echo "== Installing packages and building"
npm ci --no-audit --no-fund
npm run build

echo "== Restarting"
sudo systemctl restart uno-online
for i in $(seq 1 60); do
  if curl -fs "http://127.0.0.1:${PORT:-3100}/api/health" > /dev/null; then
    echo "Updated: $(git log -1 --format='%h %s')"
    exit 0
  fi
  sleep 2
done
echo "The site did not start after the update. Logs: journalctl -u uno-online -n 100 --no-pager"
exit 1
