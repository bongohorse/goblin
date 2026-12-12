#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/check-node.mjs
npm ci --no-audit --no-fund
printf '%s\n' 'Goblin ready: npm run dev -> http://localhost:5174/'
