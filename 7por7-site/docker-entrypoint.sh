#!/bin/sh
set -e

# URL_APP: endereço do app de serviços (app-servicos), para onde vão os botões do site. Vazio: vale o VITE_URL_APP do .env.
cat > /usr/share/nginx/html/env-config.js <<CFG
window.__env = {
  URL_APP: "${URL_APP:-}",
};
CFG

echo "[entrypoint] env-config.js gerado:"
cat /usr/share/nginx/html/env-config.js

exec "$@"
