#!/usr/bin/env bash
# Run from the root. Project-specific regression tests run in addition to the common gates.
set -euo pipefail

case "$1" in
  registry)
    cd registry
    npm run lint
    npm run typecheck
    npm run build
    npm run sync:docs --if-present
    npx --no-install shadcn registry validate ./registry.json
    node --test scripts/distribution.test.mjs scripts/consumer-command.test.mjs
    npm run registry:check --if-present
    ;;
  docs)
    cd docs
    npm run lint
    npm run typecheck:site
    npm run build:site
    npm run check:budget
    node --test scripts/release.test.mjs scripts/font-budget.test.mjs scripts/verify-deployment.test.mjs
    npm test
    ;;
  core|browser)
    cd docs
    if [[ "$1" == core ]]; then WRANGLER_SEND_METRICS=false npm run test:cloudflare; fi
    bash ../.github/product.sh "$1"
    npx playwright test --config=scripts/review.config.mjs
    ;;
  consumers)
    npm run consumer:verify --prefix registry -- vite --item=dialog
    npm run consumer:verify --prefix registry -- next --item=dialog
    (cd docs && npx playwright install --with-deps firefox webkit)
    if [[ "${COMPREHENSIVE:-false}" == true ]]; then
      npm run consumer:verify --prefix registry -- next vite --integration
      npm run consumer:verify --prefix registry
      npm run consumer:workspaces --if-present --prefix registry
      npm run registry:verify-directory --prefix registry
    else
      npm run consumer:verify --prefix registry -- vite --integration
      npm run consumer:workspaces --if-present --prefix registry -- --smoke
    fi
    ;;
  generated)
    node registry/scripts/verify-generated.mjs
    ;;
  independent)
    node registry/scripts/verify-independent-items.mjs --shard="$2"
    ;;
  *)
    echo "Unknown verification stage: $1" >&2
    exit 1
    ;;
esac
