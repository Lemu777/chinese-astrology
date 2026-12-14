// run-tests.mjs —— 三层验证入口：oracle 交叉验证 → 引擎不变量 → 流年对齐（+ 可选 DOM 端到端）
import { spawnSync } from 'child_process';
import { existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const T = join(root, 'scripts/tests');
const runs = [
  ['oracle×iztro 交叉验证', join(T, 'verify.mjs')],
  ['引擎不变量（4盘×82年）', join(T, 'test-engine.mjs')],
  ['流年/流月对齐 iztro', join(T, 'test-align.mjs')],
];
const html = join(root, 'dist/紫微斗数排盘器.html');
if (existsSync(html) && existsSync(join(root, 'node_modules/jsdom')))
  runs.push(['DOM 端到端（jsdom）', join(T, 'test-dom.mjs'), html]);
let fail = 0;
for (const [name, script, ...xs] of runs) {
  console.log(`\n==== ${name} ====`);
  const r = spawnSync('node', [script, ...xs], { stdio: 'inherit', cwd: root });
  if (r.status !== 0) { fail++; console.log(`✗ ${name} 失败`); }
}
console.log(fail ? `\nFAILED: ${fail} 组测试未通过` : '\n全部测试通过 ✓');
process.exit(fail ? 1 : 0);
