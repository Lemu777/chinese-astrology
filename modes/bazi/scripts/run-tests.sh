#!/bin/sh
# run-tests.sh —— 三层测试：排盘交叉验证 → 引擎不变量 → DOM 端到端
set -e
cd "$(dirname "$0")/.."
echo "== 1/3 排盘三源交叉验证 =="
node scripts/tests/verify.mjs
echo "== 2/3 引擎不变量 =="
node scripts/tests/test-engine.mjs
echo "== 3/3 DOM 端到端 =="
node scripts/tests/test-dom.mjs
echo "ALL TESTS PASSED"
