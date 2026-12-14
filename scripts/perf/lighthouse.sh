#!/usr/bin/env bash
# Lighthouse mobile (Slow 4G + CPU 4x, simulated), 5 runs per page, against a running production build.
# Usage: BASE_URL=http://127.0.0.1:3000 CHROME_PATH=/path/to/chrome scripts/perf/lighthouse.sh [out-dir]
# Then: node scripts/perf/lighthouse-summary.mjs <out-dir> accueil liste fiche connexion staffconn
# Needs `lighthouse` (pnpm dlx lighthouse@12.8.2 is enough); nothing is added to the application's dependencies.
set -euo pipefail
BASE_URL="${BASE_URL:-http://127.0.0.1:3000}"
OUT="${1:-tmp/lighthouse}"
mkdir -p "$OUT"
EVENT_SLUG="${EVENT_SLUG:-exemple-open-basketball}"
run() {
  for i in 1 2 3 4 5; do
    pnpm dlx lighthouse@12.8.2 "$BASE_URL$2" --quiet --output=json --output-path="$OUT/$1-$i.json" \
      --chrome-flags="--headless=new --no-sandbox --disable-gpu" \
      --only-categories=performance,accessibility,best-practices --throttling-method=simulate >/dev/null 2>&1 || true
  done
}
run accueil /
run liste /evenements
run fiche "/evenements/$EVENT_SLUG"
run connexion /connexion
run staffconn /staff/connexion
echo "done: node scripts/perf/lighthouse-summary.mjs $OUT accueil liste fiche connexion staffconn"
