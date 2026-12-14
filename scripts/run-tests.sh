#!/bin/sh
# run-tests.sh —— 全量验证：紫微三层 → 八字三层 → 互证引擎
set -e
cd "$(dirname "$0")/.."
echo "== 1/3 紫微引擎（oracle×iztro 交叉验证 + 不变量 + 流年对齐）=="
(cd modes/ziwei && npm test)
echo "== 2/3 八字引擎（三源交叉验证 + 不变量 + DOM 端到端）=="
(cd modes/bazi && npm test)
echo "== 3/3 双引擎互证（对齐/指标/事件/CLI）=="
node hybrid/tests/test-hybrid.mjs
echo "ALL TESTS PASSED"
