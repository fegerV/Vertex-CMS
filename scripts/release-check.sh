#!/usr/bin/env bash
#
# VertexCMS — релизный чек-лист одной командой.
#
# Запускает:
#   1) php artisan test            — весь набор тестов, включая smoke AI-агента;
#   2) npm run build               — сборку фронтенда;
#   3) php artisan builder:ai-smoke — живой прогон AI-агента на локальной заглушке.
#
# Использование:
#   bash scripts/release-check.sh
#   bash scripts/release-check.sh --skip-build
#   PHP_BIN=/path/to/php bash scripts/release-check.sh
#
# Код возврата 0 — всё зелёное, 1 — хотя бы один шаг упал.

set -uo pipefail

cd "$(dirname "$0")/.." || exit 1

PHP_BIN="${PHP_BIN:-php}"
SKIP_TESTS=0
SKIP_BUILD=0
SKIP_AI_SMOKE=0
AI_PORT="${AI_PORT:-8123}"

for arg in "$@"; do
    case "$arg" in
        --skip-tests) SKIP_TESTS=1 ;;
        --skip-build) SKIP_BUILD=1 ;;
        --skip-ai-smoke) SKIP_AI_SMOKE=1 ;;
        --help|-h)
            sed -n '3,16p' "$0" | sed 's/^# \{0,1\}//'
            exit 0
            ;;
        *)
            echo "Неизвестный аргумент: $arg (см. --help)"
            exit 2
            ;;
    esac
done

if [ ! -f artisan ] || [ ! -f composer.json ]; then
    echo "Ошибка: скрипт нужно запускать из корня проекта VertexCMS."
    exit 1
fi

if ! command -v "$PHP_BIN" >/dev/null 2>&1; then
    echo "Ошибка: PHP не найден ($PHP_BIN). Укажите путь: PHP_BIN=/path/to/php bash scripts/release-check.sh"
    exit 1
fi

names=()
results=()
details=()

run_step() {
    local name="$1"
    local detail="$2"
    shift 2

    echo
    echo "==> $name"
    echo "    $ $*"

    local started
    started=$(date +%s)

    if "$@"; then
        results+=("OK")
    else
        results+=("FAIL")
    fi

    local finished
    finished=$(date +%s)
    names+=("$name")
    details+=("$detail, $((finished - started)) с")
}

if [ "$SKIP_TESTS" -eq 0 ]; then
    run_step "Тесты (php artisan test)" "полный набор + smoke AI" "$PHP_BIN" artisan test
fi

if [ "$SKIP_BUILD" -eq 0 ]; then
    if [ ! -d node_modules ]; then
        echo
        echo "==> Сборка фронтенда"
        echo "    пропущено: нет node_modules (сначала выполните npm ci)"
        names+=("Сборка фронтенда (npm run build)")
        results+=("FAIL")
        details+=("node_modules отсутствует")
    else
        run_step "Сборка фронтенда (npm run build)" "vite build" npm run build
    fi
fi

if [ "$SKIP_AI_SMOKE" -eq 0 ]; then
    run_step "AI-агент конструктора (builder:ai-smoke)" "генерация, правка блока, сохранение" "$PHP_BIN" artisan builder:ai-smoke --port="$AI_PORT"
fi

echo
echo "================================"
echo " Итог релизной проверки"
echo "================================"

failed=0
for index in "${!names[@]}"; do
    printf '%-6s %s — %s\n' "${results[$index]}" "${names[$index]}" "${details[$index]}"
    if [ "${results[$index]}" = "FAIL" ]; then
        failed=$((failed + 1))
    fi
done

echo
if [ "${#names[@]}" -eq 0 ]; then
    echo "Все шаги пропущены — проверять нечего."
    exit 0
fi

if [ "$failed" -ne 0 ]; then
    echo "Провалено шагов: $failed. Релиз не готов."
    exit 1
fi

echo "Все шаги зелёные. Релиз готов."
exit 0
