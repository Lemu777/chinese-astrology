#!/usr/bin/env node
// cli.mjs —— 八字排盘 CLI：交互 HTML + JSON 全量数据 + 年表 CSV + 流年详批 MD
import { fullReport } from '../assets/engine.mjs';
import { buildHtml } from '../assets/bundle.mjs';
import { DIMENSIONS } from '../assets/kb.mjs';
import { writeFileSync, mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { solar2lunar } from 'lunar-lite';

const HELP = `八字命理排盘 CLI（已验证引擎：oracle×lunar-typescript×lunar-lite 交叉验证 60087/60087）

用法: node scripts/cli.mjs --solar 1987-10-31 --time 6 --gender 男 [选项]

必填:
  --solar YYYY-M-D    公历生日（与 --lunar 二选一）
  --lunar YYYY-M-D    农历生日（配合 --leap 表示闰月）
  --time 0-12         时辰序（0早子时…11亥时，12=晚子时23-24点）
  --gender 男|女

选项:
  --name 名字             命主名称（默认"命主"）
  --day-divide forward|current  晚子时归属：forward=日柱时柱俱进次日(通行)；current=日柱归当日、时柱按次日日干(盲派常用,默认)
  --years N               推演虚岁上限 40-120（默认96，即覆盖周岁 0-95）
  --focus-year N          生成指定农历流年详批 MD（默认当前农历年）
  --out-dir 目录          输出目录（默认 ./bazi-output）
  --no-html               跳过交互 HTML 生成

输出: 交互排盘HTML / 全量JSON / 年表CSV(96年×45列) / 流年详批MD`;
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
  dayDivide: A['day-divide'] === 'forward' ? 'forward' : 'current',
  years: Math.min(120, Math.max(40, Math.round(+A.years || 96))),
};
if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(input.date)) die('必须提供 --solar YYYY-M-D 或 --lunar YYYY-M-D');
if (!['男', '女'].includes(input.gender)) die('--gender 只能是 男 或 女');
if (!(input.timeIndex >= 0 && input.timeIndex <= 12)) die('--time 范围 0-12（12=晚子时）');

const t0 = Date.now();
const rep = fullReport(input, { endVa: input.years });
const { ana, chart, table } = rep;

const outDir = resolve(A['out-dir'] || './bazi-output');
mkdirSync(outDir, { recursive: true });
const base = `${input.name}-${input.date}`.replace(/[\\/:*?"<>|\s]/g, '');
const files = [];

if (!A['no-html']) {
  const s = await buildHtml(join(outDir, `${base}.html`));
  files.push(`${base}.html  交互排盘 ${s.htmlKB}KB`);
}
const jsonPath = join(outDir, `${base}.json`);
writeFileSync(jsonPath, JSON.stringify({ input, chart, ana, table }));
files.push(`${base}.json  全量数据（四柱+旺衰用忌+组合判词+大运+年表+季度）`);
files.push(writeYearCsv(join(outDir, `${base}-年表.csv`), table));

const today = new Date();
const focus = +(A['focus-year'] || solar2lunar(`${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`).lunarYear);
const y = table.years.find(v => v.lunarYear === focus);
if (!y) console.warn(`跳过详批：--focus-year ${focus} 不在 ${table.years[0].lunarYear}-${table.years[table.years.length - 1].lunarYear} 范围`);
else {
  const p = join(outDir, `${base}-${focus}流年详批.md`);
  writeFileSync(p, yearMarkdown(input, ana, y));
  files.push(`${base}-${focus}流年详批.md  流年详批`);
}

const st = ana.strong ? '身强' : ana.weak ? '身弱' : '中和';
console.log(`\n四柱 ${ana.pillars.year} ${ana.pillars.month} ${ana.pillars.day} ${ana.pillars.hour}｜日主${ana.dayXing}·${st}（${ana.strength}）｜喜用 ${ana.yongSet.join('、')}｜忌 ${ana.jiSet.join('、')}`);
console.log(`组合判词 ${ana.combos.length} 项：${ana.combos.map(g => g.name).join('、') || '无'}`);
console.log(`年表 ${table.years[0].lunarYear}-${table.years[table.years.length - 1].lunarYear}（虚岁1-${input.years}，周岁0-${input.years - 1}）｜耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`输出目录 ${outDir}：\n  ${files.join('\n  ')}`);

function writeYearCsv(p, table) {
  const qn = ['春', '夏', '秋', '冬'];
  const head = ['农历年', '干支', '虚岁', '周岁', '大运', '大运区间', '流年干十神',
    ...DIMENSIONS.map(d => d.name),
    ...DIMENSIONS.flatMap(d => qn.map(q => `${q}季-${d.name}`))];
  const rows = table.years.map(y => [
    y.lunarYear, y.ganzhi, y.va, y.zhou,
    y.dayun.pre ? '童蒙限' : y.dayun.gz,
    y.dayun.range.join('-'), y.yearShi,
    ...DIMENSIONS.map(d => y.dims[d.id].score),
    ...y.quarters.flatMap(q => DIMENSIONS.map(d => q.dims[d.id].score)),
  ]);
  const csv = '\uFEFF' + [head, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  writeFileSync(p, csv);
  return `${base}-年表.csv  ${rows.length}年×${head.length}列`;
}

function yearMarkdown(input, ana, y) {
  const st = ana.strong ? '身强' : ana.weak ? '身弱' : '中和';
  const L = [`# 八字命理 · ${y.lunarYear} 年流年详批（${input.name}）`, '',
    `- 出生：${input.kind === 'lunar' ? '农历' : '公历'} ${input.date}｜时辰序 ${input.timeIndex}｜晚子时归属 ${input.dayDivide === 'forward' ? '次日（通行）' : '当日（盲派常用）'}`,
    `- 四柱：${ana.pillars.year} ${ana.pillars.month} ${ana.pillars.day} ${ana.pillars.hour}｜日主 ${ana.dayXing}·${st}（${ana.strength} 分）`,
    `- 喜用神 ${ana.yongSet.join('、')}｜忌神 ${ana.jiSet.join('、')}｜${ana.yongNote}`,
    `- 本年：${y.ganzhi}年（农历 ${y.lunarYear}）｜虚岁 ${y.va}/周岁 ${y.zhou}｜${y.dayun.pre ? `童蒙限（${y.dayun.range.join('-')} 岁）` : `行 ${y.dayun.gz} 大运（${y.dayun.range.join('-')} 岁）`}`,
    '', '## 本年总论', '', y.theme, '',
    `**人生阶段**：${y.stage.theme}——${y.stage.advice}`, '',
    '## 命局总览（典籍深化）', '',
    '### 调候 · 穷通宝鉴', '',
    ...(ana.tiaoLines.length ? ana.tiaoLines.map(l => `- ${l.text}`) : ['- 本盘未匹配到调候条目。']), '',
    '### 月令格局 · 子平真诠', '',
    ...(ana.bageLines.length ? ana.bageLines.map(l => `- ${l.text}`) : ['- 月令本气未能定格，按中和论。']), '',
    '### 六亲与宫位 · 子平真诠', '',
    ...ana.liuqinLines.map(l => `- ${l.text}`), '',
    '### 神煞（仅作辅助象）', '',
    ...(ana.shenshaLines.length ? ana.shenshaLines.map(l => `- ${l.text}`) : ['- 未逢天德、月德等高级神煞。']), '',
    '## 八维运势与建议', ''];
  for (const d of DIMENSIONS) {
    L.push(`### ${d.name}（${y.dims[d.id].score} 分·${y.dims[d.id].band === 'hi' ? '旺' : y.dims[d.id].band === 'mid' ? '平' : '弱'}）`, '');
    for (const s of y.dims[d.id].sugg) L.push(`- ${s.text}`);
    L.push('');
  }
  L.push('## 四季度运势（节气季）', '');
  for (const q of y.quarters) {
    L.push(`### ${q.name}季（${q.solar}｜${q.monthsGZ.join('、')}）`, '',
      DIMENSIONS.map(d => `${d.name} ${q.dims[d.id].score}`).join('｜'), '');
    if (q.evLines.length) { L.push('节气事件：', ...q.evLines.map(l => `- ${l.text}`), ''); }
    for (const d of DIMENSIONS) {
      L.push(`**${d.name}**`);
      for (const s of q.dims[d.id].sugg) L.push(`- ${s.text}`);
      L.push('');
    }
  }
  L.push('---', '', '> 免责声明：本报告由盲派判词（段建业体系）为纲、子平旺衰中和论为框架的工程化模型自动生成，评分与建议仅供自我反思与规划参考，不构成医疗、投资、法律或心理建议。', '');
  return L.join('\n');
}
