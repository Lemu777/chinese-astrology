#!/bin/sh
# setup.sh —— 安装运行依赖；--with-tests 额外安装 jsdom（DOM 端到端测试用）
set -e
cd "$(dirname "$0")/.."
npm install --no-audit --no-fund
if [ "$1" = "--with-tests" ]; then
  npm install --no-save --no-audit --no-fund jsdom@29.1.1
fi
echo "setup 完成。验证: npm test"
