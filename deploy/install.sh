#!/usr/bin/env bash
# First installation of UNO Online on an Ubuntu server, next to other sites.
# Run as the normal user (not root) from the cloned repository:
#   bash deploy/install.sh uno.web.if.ua you@example.com
# It never touches other sites: it adds one systemd service (uno-online) on its own port.
set -euo pipefail

DOMAIN="${1:?Usage: bash deploy/install.sh <domain> <admin email>}"
ADMIN_EMAIL="${2:?Usage: bash deploy/install.sh <domain> <admin email>}"
PORT="${UNO_PORT:-3100}"
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$HOME/uno.env"
NODE_BIN="$(command -v node)"
NPM_BIN="$(command -v npm)"

echo "== Checks"
node -e 'const [maj]=process.versions.node.split(".").map(Number); if (maj < 20) { console.error("Node.js 20+ is needed, found " + process.version); process.exit(1) }'
if ss -tln | grep -q ":$PORT\b"; then echo "Port $PORT is busy. Run again with UNO_PORT=<free port>."; exit 1; fi

echo "== Settings file $ENV_FILE"
if [ ! -f "$ENV_FILE" ]; then
  umask 077
  cat > "$ENV_FILE" <<ENV
NODE_ENV=production
PORT=$PORT
LISTEN_HOST=127.0.0.1
BETTER_AUTH_URL=https://$DOMAIN
# Never change or lose this: sessions and the keys saved in the admin panel depend on it.
BETTER_AUTH_SECRET=$(openssl rand -hex 32)
ADMIN_EMAILS=$ADMIN_EMAIL
DATA_DIR=$HOME/uno-data
BACKUP_DIR=$HOME/uno-backups
ENV
  echo "Created. A copy of BETTER_AUTH_SECRET should be kept somewhere safe."
else
  echo "Exists, left as is."
fi

echo "== Installing packages and building (a few minutes)"
cd "$REPO_DIR"
npm ci --no-audit --no-fund
npm run build

echo "== systemd service uno-online"
sudo tee /etc/systemd/system/uno-online.service > /dev/null <<UNIT
[Unit]
Description=UNO Online (website and game server)
After=network.target

[Service]
User=$USER
WorkingDirectory=$REPO_DIR/apps/web
EnvironmentFile=$ENV_FILE
Environment=PATH=$(dirname "$NODE_BIN"):/usr/local/bin:/usr/bin:/bin
ExecStart=$NPM_BIN run start
Restart=always
RestartSec=3
# The server saves every move, so a restart loses nothing.
KillSignal=SIGTERM
TimeoutStopSec=15

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now uno-online

echo "== Waiting for the site"
for i in $(seq 1 60); do
  if curl -fs "http://127.0.0.1:$PORT/api/health" > /dev/null; then
    echo "UNO Online is running on 127.0.0.1:$PORT."
    echo "Next: point https://$DOMAIN to it in the web server (see deploy/README.md)."
    exit 0
  fi
  sleep 2
done
echo "The site did not start. Logs: journalctl -u uno-online -n 100 --no-pager"
exit 1
