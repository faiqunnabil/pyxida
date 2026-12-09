#!/usr/bin/env sh
# Copies a commit to the server and rebuilds the Compose stack there. The server keeps its own .env.
set -eu

: "${DEPLOY_HOST:?Set DEPLOY_HOST, for example dev@example.com}"
port="${DEPLOY_PORT:-22}"
dir="${DEPLOY_DIR:-pyxida}"
ref="${1:-HEAD}"

git archive --format=tar "$ref" | ssh -p "$port" "$DEPLOY_HOST" "
  set -eu
  mkdir -p '$dir'
  cd '$dir'
  test -f .env || { echo 'Create $dir/.env on the server first, from .env.example.' >&2; exit 1; }
  tar -x
  docker compose up -d --build --remove-orphans
  docker image prune -f
"
