#!/usr/bin/env node
// cli.mjs —— 紫微斗数排盘 CLI：交互 HTML + JSON 全量数据 + CSV 年表 + 流年详批 MD
import { fullReport, palN } from '../assets/engine.mjs';
import { buildHtml } from '../assets/bundle.mjs';
import { DIMENSIONS } from '../assets/kb.mjs';
import { writeFileSync, mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { solar2lunar } from 'lunar-lite';

const HELP = `紫微斗数排盘 CLI（已验证引擎：oracle×iztro 交叉验证 267/267）

用法: node scripts/cli.mjs --solar 1987-10-31 --time 6 --gender 男 [选项]

必填:
  --solar YYYY-M-D    公历生日（与 --lunar 二选一）
  --lunar YYYY-M-D    农历生日（配合 --leap 表示闰月）
  --time 0-12         时辰序（0子时…11亥时，12=晚子时）
  --gender 男|女

选项:
  --name 名字         盘主名称（默认"盘主"）
  --school sanhe|zhongzhou   流派（默认 sanhe 三合通行本；zhongzhou=中州派）
  --day-divide forward|current  晚子时归次日(默认forward)或当日(current)
  --years N           推演虚岁上限 40-120（默认82）
  --focus-year N      生成指定农历流年详批 MD（默认当前农历年）
  --out-dir 目录      输出目录（默认 ./ziwei-output）
  --no-html           跳过交互 HTML 生成

输出: 交互排盘HTML / 全量JSON / 年表CSV(82年×40列) / 流年详批MD`;
const die = m => { console.error('错误: ' + m); process.exit(1); };

const argv = process.argv.slice(2);
if (argv.includes('-h') || argv.includes('--help')) { console.log(HELP); process.exit(0); }
const A = {};
for (let i = 0; i < argv.length; i++)
  if (argv[i].startsWith('--')) A[argv[i].slice(2)] = (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) ? true : argv[++i];

const input = {
  name: A.name || '盘主',
  gender: A.gender || '男',
  kind: A.lunar ? 'lunar' : 'solar',
  date: String(A.lunar || A.solar || '').trim(),
  timeIndex: A.time === undefined ? 6 : Math.round(+A.time),
  leap: !!A.leap,
  school: A.school === 'zhongzhou' ? 'zhongzhou' : 'sanhe',
  dayDivide: A['day-divide'] === 'current' ? 'current' : 'forward',
  endVirtual: Math.min(120, Math.max(40, Math.round(+A.years || 82))),
};
if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(input.date)) die('必须提供 --solar YYYY-M-D 或 --lunar YYYY-M-D');
if (!['男', '女'].includes(input.gender)) die('--gender 只能是 男 或 女');
if (!(input.timeIndex >= 0 && input.timeIndex <= 12)) die('--time 范围 0-12（12=晚子时）');

const t0 = Date.now();
const rep = fullReport(input, { endVirtual: input.endVirtual });
const { ana, table } = rep;

const outDir = resolve(A['out-dir'] || './ziwei-output');
mkdirSync(outDir, { recursive: true });
const base = `${input.name}-${input.date}`.replace(/[\\/:*?"<>|\s]/g, '');
const files = [];

if (!A['no-html']) {
  const s = await buildHtml(join(outDir, `${base}.html`));
  files.push(`${base}.html  交互排盘 ${s.htmlKB}KB`);
}
const jsonPath = join(outDir, `${base}.json`);
writeFileSync(jsonPath, JSON.stringify({ input, ana, table }));
files.push(`${base}.json  全量数据（盘面+逐宫+格局+年表+季度）`);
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

console.log(`\n命宫${ana.soul}·身宫${ana.body}·${ana.fiveElements}｜${ana.chineseDate}`);
console.log(`格局 ${ana.geju.length} 项：${ana.geju.map(g => g.name).join('、') || '无'}`);
console.log(`年表 ${table.years[0].lunarYear}-${table.years[table.years.length - 1].lunarYear}（虚岁1-${input.endVirtual}）｜耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`输出目录 ${outDir}：\n  ${files.join('\n  ')}`);

function writeYearCsv(p, table) {
  const qn = ['春', '夏', '秋', '冬'];
  const head = ['农历年', '干支', '虚岁', '大限', '大限区间', '流年命宫', '年干', '流年禄', '流年权', '流年科', '流年忌',
    ...DIMENSIONS.map(d => d.name),
    ...DIMENSIONS.flatMap(d => qn.map(q => `${q}-${d.name}`))];
  const rows = table.years.map(y => [
    y.lunarYear, y.ganzhi, y.virtualAge,
    y.decade.childhood ? '童限' : y.decade.palace,
    y.decade.range ? y.decade.range.join('-') : '',
    y.yearPalace.name, y.ganzhi[0],
    y.mutagen['禄'] || '', y.mutagen['权'] || '', y.mutagen['科'] || '', y.mutagen['忌'] || '',
    ...DIMENSIONS.map(d => y.dims[d.id].score),
    ...y.quarters.flatMap(q => DIMENSIONS.map(d => q.dims[d.id].score)),
  ]);
  const csv = '\uFEFF' + [head, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  writeFileSync(p, csv);
  return `${base}-年表.csv  ${rows.length}年×${head.length}列`;
}

function yearMarkdown(input, ana, y) {
  const L = [`# 紫微斗数 · ${y.lunarYear} 年流年详批（${input.name}）`, '',
    `- 出生：公历 ${ana.solarDate}｜农历 ${ana.lunarDate}｜${ana.time}`,
    `- 命宫 ${ana.soul}｜身宫 ${ana.body}｜${ana.fiveElements}｜八字 ${ana.chineseDate}`,
    `- 本年：${y.ganzhi}年（农历 ${y.lunarYear}）｜虚岁 ${y.virtualAge}｜大限 ${y.decade.childhood ? '童限' : palN(y.decade.palace) + '（' + y.decade.range.join('-') + '岁）'}｜流年命宫落本命 ${palN(y.yearPalace.name)}`,
    '', '## 流年总论', '', y.theme, ''];
  const mus = ['禄', '权', '科', '忌'].filter(m => y.mutagen[m]).map(m => `- **${y.mutagen[m]}** 化${m}`);
  L.push('## 流年四化', '', mus.join('\n'), '', '## 八维运势与建议', '');
  for (const d of DIMENSIONS) {
    L.push(`### ${d.name}（${y.dims[d.id].score} 分）`, '');
    for (const s of y.dims[d.id].sugg) L.push(`- ${s.text}`);
    L.push('');
  }
  L.push('## 四季度运势', '');
  for (const q of y.quarters) {
    L.push(`### ${q.name}（${q.months.join('、')}）`, '',
      DIMENSIONS.map(d => `${d.name} ${q.dims[d.id].score}`).join('｜'), '');
    for (const d of DIMENSIONS) {
      L.push(`**${d.name}**`);
      for (const s of q.dims[d.id].sugg) L.push(`- ${s.text}`);
      L.push('');
    }
  }
  L.push('---', '', '> 免责声明：本报告由紫微斗数古典理论的工程化模型自动生成，评分与建议仅供自我反思与规划参考，不构成医疗、投资、法律或心理建议。', '');
  return L.join('\n');
}
