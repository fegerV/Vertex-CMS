#!/usr/bin/env bash
#
# Boots a disposable VertexCMS instance for the Playwright builder check.
# It uses its own SQLite file (database/e2e.sqlite, gitignored), so the local
# working database is never touched.
#
# PHP_BIN  PHP binary to use (defaults to `php` from PATH)
# E2E_PORT port to listen on (defaults to 8010)

set -euo pipefail

PHP_BIN="${PHP_BIN:-php}"
PORT="${E2E_PORT:-8010}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DB_PATH="$ROOT/database/e2e.sqlite"

cd "$ROOT"

mkdir -p database storage/app storage/framework/cache/data \
    storage/framework/sessions storage/framework/views storage/logs

rm -f "$DB_PATH"
touch "$DB_PATH"

if [ ! -f storage/app/installed.lock ]; then
    printf '{"installed_at":"e2e"}' > storage/app/installed.lock
fi

export DB_CONNECTION=sqlite
export DB_DATABASE="$DB_PATH"
export CACHE_STORE=file
export SESSION_DRIVER=file
export QUEUE_CONNECTION=sync
export APP_ENV=local

# A browser run sends many requests from one IP; the production limiter would
# reject it with 429 before the test reaches the builder.
export SECURITY_RATE_LIMIT=600/min
export SECURITY_RATE_LIMIT_FALLBACK=600/min

"$PHP_BIN" artisan migrate:fresh --seed --force --no-interaction

# File cache survives between runs; stale login throttles would answer 429.
"$PHP_BIN" artisan cache:clear --no-interaction
"$PHP_BIN" artisan db:seed --class=BuilderE2eSeeder --force --no-interaction

exec "$PHP_BIN" artisan serve --host=127.0.0.1 --port="$PORT"
