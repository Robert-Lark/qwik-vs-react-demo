#!/usr/bin/env bash
# Install dependencies and build both apps so the dashboard can run end-to-end.
# Usage:  ./setup.sh

set -euo pipefail

cd "$(dirname "$0")"

echo "==> react-app: install + build"
( cd react-app && npm install && npm run build )

echo "==> qwik-app: install + build (preview SSR)"
( cd qwik-app && npm install && npx qwik build preview )

echo "==> dashboard: install"
( cd dashboard && npm install )

echo
echo "Setup complete. Start the dashboard with:"
echo "  cd dashboard && node server.js"
echo "Then open http://localhost:3000"
