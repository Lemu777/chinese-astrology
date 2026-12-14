#!/bin/sh
# setup.sh —— 一次性环境安装：根依赖（互证 CLI）+ 两个子引擎依赖；--with-tests 额外装 jsdom
set -e
cd "$(dirname "$0")/.."
npm install --no-audit --no-fund
(cd modes/ziwei && sh scripts/setup.sh "$@")
(cd modes/bazi && sh scripts/setup.sh "$@")
echo "setup 完成（三模式就绪）。验证: npm test"
