#!/usr/bin/env bash
# Records `.tape` files in this directory into docs/media/ as GIFs.
#
# Usage:
#   bash recording/record-all.sh       # all tapes
#   bash recording/record-all.sh demo  # one tape by stem

set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p docs/media

if [[ $# -gt 0 ]]; then
  tapes=()
  for stem in "$@"; do
    tapes+=("recording/${stem}.tape")
  done
else
  tapes=(recording/*.tape)
fi

for tape in "${tapes[@]}"; do
  echo "==> $tape"
  vhs "$tape"
done
