#!/bin/sh
set -eu
command=${1:-serve}
if [ "$#" -gt 0 ]; then shift; fi
case "$command" in
  serve) exec node /app/scripts/secure-server.mjs "$@" ;;
  migrate) node /app/node_modules/tsx/dist/cli.mjs /app/scripts/migrate.ts "$@"; exec node /app/node_modules/tsx/dist/cli.mjs /app/scripts/workflow-bootstrap.ts ;;
  bootstrap) exec node /app/node_modules/tsx/dist/cli.mjs /app/scripts/bootstrap.ts "$@" ;;
  reset-password) exec node /app/node_modules/tsx/dist/cli.mjs /app/scripts/reset-password.ts "$@" ;;
  migrate-storage) exec node /app/node_modules/tsx/dist/cli.mjs /app/scripts/migrate-storage.ts "$@" ;;
  --version) exec node -p 'require("/app/package.json").version' ;;
  --help|-h) echo 'Usage: prompts-hub-for-web [serve|migrate|bootstrap|reset-password|migrate-storage|--help|--version]' ;;
  *) echo "Unknown command: $command" >&2; exit 2 ;;
esac
