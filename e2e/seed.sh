#!/usr/bin/env bash
# Seed a running backend through the dashboard's own HTTP API:
#   e2e/seed.sh
# ARCHIE_E2E_API points at the backend (default http://localhost:8484),
# ARCHIE_E2E_EMAIL and ARCHIE_E2E_PASSWORD name the test account. The seed is
# safe to run again: each step skips what already exists. The steps live in
# seed.cjs.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
exec node "$here/seed.cjs"
