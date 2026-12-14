#!/bin/sh
# 安装依赖（esbuild 仅构建需要，jsdom 仅 DOM 测试需要）
set -e
cd "$(dirname "$0")/.."
if [ "$1" = "--with-tests" ]; then
  npm install --no-save --no-audit --no-fund lunar-typescript@1.8.8 lunar-lite@0.2.9 esbuild@0.28.2 jsdom@29.1.1
else
  npm install --no-save --no-audit --no-fund lunar-typescript@1.8.8 lunar-lite@0.2.9 esbuild@0.28.2
fi
echo "依赖就绪"
