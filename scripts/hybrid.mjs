#!/usr/bin/env node
// hybrid.mjs —— 双盘互证 CLI：同盘同问双引擎各出结论 → 交叉比对 → HTML/JSON/CSV/MD
import { fullReport as zwFull } from '../modes/ziwei/assets/engine.mjs';
import { fullReport as bzFull } from '../modes/bazi/assets/engine.mjs';
import { buildHybrid } from '../hybrid/engine.mjs';
import { writeHybridCsv, writeHybridMd } from '../hybrid/report.mjs';
import { buildHtml } from '../hybrid/bundle.mjs';
import { writeFileSync, mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { solar2lunar } from 'lunar-lite';

const HELP = `双盘互证 CLI（紫微斗数 × 八字命理，双引擎同盘交叉印证）

用法: node scripts/hybrid.mjs --solar 1987-10-31 --time 6 --gender 男 [选项]

必填:
  --solar YYYY-M-D    公历生日（与 --lunar 二选一）
  --lunar YYYY-M-D    农历生日（配合 --leap 表示闰月）
  --time 0-12         时辰序（0子…11亥，12=晚子时）
  --gender 男|女

选项:
  --name 名字             命主名称（默认"命主"）
  --school sanhe|zhongzhou   紫微流派（默认 sanhe）
  --day-divide forward|current  晚子时归属，双引擎统一口径（默认 current=归当日·盲派）
  --years N               推演虚岁上限 40-120（默认82，双引擎对齐范围）
  --focus-year N          生成指定农历年合成详批 MD（默认当前农历年）
  --out-dir 目录          输出目录（默认 ./hybrid-output）
  --no-html               跳过互证 HTML 生成

输出: 互证HTML / 互证JSON / 互证年表CSV / 合成详批MD`;
const die = m => { console.error('错误: ' + m); process.exit(1); };

const argv = process.argv.slice(2);
if (argv.includes('-h') || argv.includes('--help')) { console.log(HELP); process.exit(0); }
const A = {};
for (let i = 0; i < argv.length; i++)
  if (argv[i].startsWith('--')) A[argv[i].slice(2)] = (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) ? true : argv[++i];

const input = {
  name: A.name || '命主',
  gender: A.gender || '男',
  kind: A.lunar ? 'lunar' : 'solar',
  date: String(A.lunar || A.solar || '').trim(),
  timeIndex: A.time === undefined ? 6 : Math.round(+A.time),
  leap: !!A.leap,
};
if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(input.date)) die('必须提供 --solar YYYY-M-D 或 --lunar YYYY-M-D');
if (!['男', '女'].includes(input.gender)) die('--gender 只能是 男 或 女');
if (!(input.timeIndex >= 0 && input.timeIndex <= 12)) die('--time 范围 0-12（12=晚子时）');

// 双引擎统一口径：同一年数、同一晚子时归属，保证年表逐位可比
const dayDivide = A['day-divide'] === 'forward' ? 'forward' : 'current';
const years = Math.min(120, Math.max(40, Math.round(+A.years || 82)));
const zwIn = { ...input, school: A.school === 'zhongzhou' ? 'zhongzhou' : 'sanhe', dayDivide, endVirtual: years };
const bzIn = { ...input, dayDivide, years };

const t0 = Date.now();
const zwRep = zwFull(zwIn, { endVirtual: years });
const bzRep = bzFull(bzIn, { endVa: years });
const h = buildHybrid(zwRep, bzRep);
h.align.name = input.name;

const outDir = resolve(A['out-dir'] || './hybrid-output');
mkdirSync(outDir, { recursive: true });
const base = `${input.name}-${input.date}`.replace(/[\\/:*?"<>|\s]/g, '');
const files = [];

if (!A['no-html']) {
  const s = await buildHtml(join(outDir, `${base}-互证.html`));
  files.push(`${base}-互证.html  交互互证报告 ${s.htmlKB}KB`);
}
writeFileSync(join(outDir, `${base}-互证.json`), JSON.stringify(h));
files.push(`${base}-互证.json  全量互证数据（对齐+指标+事件+时间轴）`);
files.push(writeHybridCsv(join(outDir, `${base}-互证年表.csv`), h) && `${base}-互证年表.csv  ${h.meta.span}年×43列`);

const today = new Date();
const focus = +(A['focus-year'] || solar2lunar(`${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`).lunarYear);
const mdYear = writeHybridMd(join(outDir, `${base}-${focus}合成详批.md`), h, focus, zwRep, bzRep);
files.push(`${base}-${mdYear}合成详批.md  指定年双引擎合成结论`);

const M = h.metrics.overall;
console.log(`\n紫微 命宫${h.ziwei.soul}·${h.ziwei.fiveElements} ｜ 八字 ${Object.values(h.bazi.pillars).join(' ')}·${h.bazi.strengthLabel}`);
console.log(`互证 ${h.meta.yearsRange[0]}-${h.meta.yearsRange[1]}（${h.meta.span}年）：平均r=${M.avgR} 档位一致率=${(M.agreeRate * 100).toFixed(0)}% 互证${M.verdictCounts.corroborated || 0}维/分歧${M.verdictCounts.divergent || 0}维`);
console.log(`共振高峰 ${h.events.resonanceHigh.length} 年项 · 共振低谷 ${h.events.resonanceLow.length} · 冲突 ${h.events.conflicts.length} ｜耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`输出目录 ${outDir}：\n  ${files.join('\n  ')}`);
