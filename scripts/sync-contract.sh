#!/usr/bin/env bash
# Copies the backend contract the dashboard is checked against from an
# archie-core checkout: the OpenAPI document and the validator fixture.
set -euo pipefail

core=${ARCHIE_CORE:-"$(cd "$(dirname "$0")/../.." && pwd)/archie-core"}
here=$(cd "$(dirname "$0")/.." && pwd)

cp "$core/api/openapi.yaml" "$here/contract/openapi.yaml"
cp "$core/internal/infrastructure/controlplanestore/testdata/dashboard-validators.json" "$here/contract/dashboard-validators.json"
echo "contract synced from $core at $(git -C "$core" rev-parse --short HEAD)"
