#!/usr/bin/env bash
# Additional regression suites for neobrutal-ui. Called from docs/.
set -euo pipefail

case "$1" in
  core)
    npm run test:browser -- docs.spec.ts form-composition.spec.ts local-registry.spec.ts analytics.spec.ts runtime-recovery.spec.ts sidebar-shortcut.spec.ts search-recovery.spec.ts pagination-states.spec.ts demo-feedback.spec.ts
    npm run test:browser -- component-review.spec.ts galleries.spec.ts product-foundation.spec.ts --grep 'scroll area has a name|marquee pause|progress keeps indeterminate work visible|avatar status badges|clipboard|checkbox: changed selection|radio group exposes|skeleton exposes|form errors preserve associations'
    npm run test:browser -- drawer-modal.spec.ts release-controls.spec.ts component-composition.spec.ts --grep 'dialog|select:|[Cc]arousel|Sidebar .*buttons submit forms|Sonner|InputGroup|Tabs vertical line|Tabs narrow|native slider stepping'
    npm run test:browser -- template-states.spec.ts --grep 'template consumer data|document landmark|landing billing|CMS '
    npm run test:browser -- primitive-overflow.spec.ts --grep 'NavigationMenu|Anchored popups preserve|Modal popups preserve|Calendar preserves focus|Calendar inline layout|InputOTP readOnly|Menu labels|Menu submenu|Menubar orientation'
    ;;
  browser)
    case "$DOCS_REVIEW_PROJECT" in
      desktop-light|mobile-dark) script=test:browser ;;
      *) script=test:browser:cross ;;
    esac
    npm run "$script" -- --project="$DOCS_REVIEW_PROJECT"
    ;;
esac
