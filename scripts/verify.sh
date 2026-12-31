#!/usr/bin/env bash
# The one command that decides whether a change works.
# Contributors, AI assistants and CI all run this same file.
set -euo pipefail
cd "$(dirname "$0")/.."

npm ci
npm run typecheck
npm test
npm run test:e2e # also makes the production build
node --test scripts/ai/kit.test.mjs
