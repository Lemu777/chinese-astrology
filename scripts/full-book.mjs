#!/usr/bin/env node
// full-book.mjs —— 完整命书生成器
// 紫微斗数 + 八字 + 双盘互证，一份贯通「命盘详析 → 运限总览 → 逐年流年 → 八维走势 → 综合建议」的长篇命书。
// 设计约束：只消费两个已验证引擎的 fullReport() 公开输出与互证核心，不改动任何排盘/评分内核。
import { fullReport as zwFull } from '../modes/ziwei/assets/engine.mjs';
import { fullReport as bzFull } from '../modes/bazi/assets/engine.mjs';
import { buildHybrid, DIM_IDS, DIM_NAMES, synthYear } from '../hybrid/engine.mjs';
import { DIMENSIONS as ZDIMS } from '../modes/ziwei/assets/kb.mjs';
import { DIMENSIONS as BDIMS } from '../modes/bazi/assets/kb.mjs';
import { shiShen } from '../modes/bazi/assets/oracle.mjs';
const GAN_IDX = { '甲': 0, '乙': 1, '丙': 2, '丁': 3, '戊': 4, '己': 5, '庚': 6, '辛': 7, '壬': 8, '癸': 9 };
import { writeFileSync, mkdirSync } from 'fs';
import { join, resolve } from 'path';
import { solar2lunar } from 'lunar-lite';

const HELP = `完整命书生成器（紫微 × 八字 × 双盘互证，v1.1 典籍深化版）

用法: node scripts/full-book.mjs --solar 1987-10-31 --time 6 --gender 男 [选项]

必填:
  --solar YYYY-M-D     公历生日（与 --lunar 二选一）
  --lunar YYYY-M-D     农历生日（配合 --leap 表示闰月）
  --time 0-12          时辰序（0子…11亥，12=晚子时）
  --gender 男|女

选项:
  --name 名字          命主名称（默认"命主"）
  --school sanhe|zhongzhou  紫微流派（默认 sanhe）
  --day-divide forward|current  晚子时口径（默认 current）
  --years N            推演年数 40-120（默认 82）
  --focus-year N       重点合成流年（默认当前农历年）
  --out-dir 目录       输出目录（默认 ./full-book-output）
  --no-year-detail     跳过逐年逐季详批（仅生成前四卷速览版）

产出: *-完整命书.md 一份贯通一生的长篇报告（含典籍原文出处标注）`;

const die = m => { console.error('错误: ' + m); process.exit(1); };
const argv = process.argv.slice(2);
if (argv.includes('-h') || argv.includes('--help')) { console.log(HELP); process.exit(0); }
const A = {};
for (let i = 0; i < argv.length; i++)
  if (argv[i].startsWith('--')) A[argv[i].slice(2)] = (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) ? true : argv[++i];

const span = Math.min(120, Math.max(40, Math.round(+A.years || 82)));
const input = {
  name: A.name || '命主', gender: A.gender || '男',
  kind: A.lunar ? 'lunar' : 'solar', date: String(A.lunar || A.solar || '').trim(),
  timeIndex: A.time === undefined ? 6 : Math.round(+A.time), leap: !!A.leap,
  school: A.school === 'zhongzhou' ? 'zhongzhou' : 'sanhe',
  dayDivide: A['day-divide'] === 'forward' ? 'forward' : 'current',
};
if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(input.date)) die('必须提供 --solar YYYY-M-D 或 --lunar YYYY-M-D');
if (!['男', '女'].includes(input.gender)) die('--gender 只能是 男 或 女');
if (!(input.timeIndex >= 0 && input.timeIndex <= 12)) die('--time 范围 0-12');

// 宫名去重
function palN(n){ return !n ? n : (n.endsWith('宫') ? n : n + '宫'); }

const t0 = Date.now();
const zw = zwFull(input, { endVirtual: span });
const bz = bzFull(input, { endVa: span });
const H = buildHybrid(zw, bz);
const focus = +(A['focus-year'] || solar2lunar(`${new Date().getFullYear()}-${new Date().getMonth() + 1}-${new Date().getDate()}`).lunarYear);

const outDir = resolve(A['out-dir'] || './full-book-output');
mkdirSync(outDir, { recursive: true });
const base = `${input.name}-${input.date}`.replace(/[\\/:*?"<>|\s]/g, '');
const outPath = join(outDir, `${base}-完整命书${A['no-year-detail'] ? '-速览' : ''}.md`);
const md = buildBook(input, zw, bz, H, focus, !A['no-year-detail']);
writeFileSync(outPath, md);

console.log(`\n完整命书已生成：${outPath}`);
console.log(`卷一 紫微命盘 · 卷二 八字命局 · 卷三 运限总览 · 卷四 逐年流年 · 卷五 八维走势 · 卷六 综合建议`);
console.log(`覆盖 ${H.meta.yearsRange[0]}-${H.meta.yearsRange[1]}（${H.meta.span} 年）｜格局 ${zw.ana.geju.length} 项｜组合判词 ${bz.ana.combos.length} 项｜典籍深化已启用｜耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
console.log(`篇幅 ${(Buffer.byteLength(md, 'utf8') / 1024).toFixed(0)} KB`);

// ══════════════════════════════════════════════════════════════════════════
function buildBook(input, zw, bz, H, focus, withYearDetail) {
  const L = [];
  const za = zw.ana, ba = bz.ana;
  L.push(`# 完整命书 · ${input.name}`, '');
  L.push('> 紫微斗数 × 八字命理 × 双盘互证。本书由工程化模型自动生成，逐条标注典籍出处与可信度等级；「互证」是两套独立模型的同向，不是对未来的断言。', '');
  L.push('## 卷首 · 命主与口径', '');
  L.push(`- 出生：${input.kind === 'lunar' ? '农历' : '公历'} ${input.date}｜时辰序 ${input.timeIndex}｜晚子时口径 ${input.dayDivide === 'forward' ? '归次日（通行）' : '归当日（盲派常用）'}`);
  L.push(`- 紫微流派：${input.school === 'zhongzhou' ? '中州派' : '三合通行本'}｜推演跨度：${H.meta.yearsRange[0]}-${H.meta.yearsRange[1]} 年（${H.meta.span} 年）`);
  L.push(`- 典籍层：《紫微斗数全书》《太微赋》《骨髓赋》原文格局与分宫断语；《穷通宝鉴》120 组调候；《子平真诠》八格成败；《三命通会》判词；四化落宫为近现代整理，已单独标注参考级。`);
  L.push('', '---', '');

  // ── 卷一 紫微 ──
  L.push('## 第一卷 · 紫微斗数命盘详析', '');
  L.push('### 1.1 命盘总纲', '');
  L.push(`- **命宫 ${za.soul}**｜身宫 ${za.body}｜${za.fiveElements}｜出生八字 ${za.chineseDate}`);
  L.push(`- 公历 ${za.solarDate}｜农历 ${za.lunarDate}｜${za.time}（${za.timeRange || ''}）｜生肖 ${za.zodiac || '—'}｜星座 ${za.sign || '—'}`);
  L.push('', '### 1.2 格局全析', '', '**本题盘触发格局**：', '');
  for (const g of za.geju) L.push(`- **${g.name}**：${g.text}${g.negative ? '（古籍凶格，今作风险提示）' : ''}　〔出处：${g.source}〕`);
  if (za.gejuRef && za.gejuRef.length) {
    L.push('', '**《全书》原文格局（可查证，但此盘未触发，供对照参考）**：', '');
    for (const g of za.gejuRef) L.push(`- ${g.name}：${g.text}${g.negative ? '（凶格）' : ''}　〔${g.source}〕`);
  }
  L.push('', '### 1.3 十二宫逐宫详解', '');
  for (const p of za.palaces) {
    const majors = p.major.map(s => `${s.name}${s.brightness || ''}${s.mutagen ? '·化' + s.mutagen : ''}`).join('、') || '空宫（借对宫）';
    const minors = p.minor.map(s => `${s.name}${s.mutagen ? '·化' + s.mutagen : ''}`).join('、') || '无';
    L.push(`#### ${p.name}（${p.stem}${p.branch}｜${p.isBody ? '身宫·' : ''}宫评分 ${p.score}｜大限 ${p.decadal.join('-')} 岁）`, '');
    L.push(`- 主星：${majors}`, `- 辅佐煞曜：${minors}`, `- 杂曜：${p.adj.join('、') || '无'}`, '');
    for (const line of p.lines) L.push(`- ${line.text}`);
    L.push('');
  }
  L.push('### 1.4 生年四化全析', '');
  for (const m of za.natalMut) L.push(`- ${m}`);
  L.push('', '> 分宫断语来源：' + (za.sourceNote?.starPalace || '《紫微斗数全书·诸星问答论》') + '；四化落宫为参考级近现代整理，非古籍原文。', '', '---', '');

  // ── 卷二 八字 ──
  L.push('## 第二卷 · 八字命局详析', '');
  const stLabel = ba.strong ? '身强' : ba.weak ? '身弱' : '中和';
  L.push('### 2.1 四柱与日主', '');
  L.push(`- 四柱：**${ba.pillars.year} ${ba.pillars.month} ${ba.pillars.day} ${ba.pillars.hour}**｜八字年 ${ba.baziYear}｜性别 ${ba.gender}`);
  L.push(`- 日主：${ba.dayXing}｜${stLabel}（量化 ${ba.strength} 分）｜喜用 **${ba.yongSet.join('、')}**｜忌 **${ba.jiSet.join('、')}**`);
  L.push(`- 旺衰取法：${ba.yongNote}`);
  L.push(`- 五行分布：${Object.entries(ba.wxCount).map(([k, v]) => `${k} ${v.toFixed(1)}`).join('｜')}｜缺：${ba.missing.join('、') || '无'}`, '');
  L.push('### 2.2 调候 · 穷通宝鉴（120 组）', '');
  L.push(...(ba.tiaoLines.length ? ba.tiaoLines.map(x => `- ${x.text}`) : ['- 本盘未匹配调候条目。']));
  L.push('', '### 2.3 月令格局 · 子平真诠（八格成败）', '');
  L.push(...(ba.bageLines.length ? ba.bageLines.map(x => `- ${x.text}`) : ['- 月令本气未能定格，按中和论。']));
  L.push('', '### 2.4 十神逐柱与六亲宫位', '');
  for (let i = 0; i < 4; i++) {
    L.push(`- ${['年柱', '月柱', '日柱', '时柱'][i]}天干 ${ba.stemIdx[i]}（十神：${ba.stemSS[i]}）｜地支 ${ba.branchIdx[i]}（本气十神：${ba.brMainSS[i]}）`);
  }
  L.push('', ...ba.liuqinLines.map(x => `- ${x.text}`));
  L.push('', '### 2.5 地支关系（冲合刑害会局）', '');
  L.push(...(ba.relLines.length ? ba.relLines.map(x => `- ${x.text}`) : ['- 原局四支无冲合刑害会局。']));
  L.push('', '### 2.6 盲派组合判词与神煞', '');
  for (const c of ba.combos) L.push(`- **【${c.name}】** ${c.text}　〔${c.source}〕`);
  L.push('', ...(ba.shenshaLines.length ? ba.shenshaLines.map(x => `- ${x.text}`) : ['- 未逢天德、月德等高级神煞。']));
  L.push('', '### 2.7 命局判词全文（规则去重后，不重不漏）', '');
  for (const line of ba.lines) L.push(`- ${line.text}`);
  L.push('', '---', '');

  // ── 卷三 运限 ──
  L.push('## 第三卷 · 大限与大运总览', '');
  L.push('### 3.1 紫微大限（十年宫限）', '');
  const zSegs = [];
  for (const y of zw.table.years) {
    const d = y.decade;
    const key = d.childhood ? '童限' : d.palace + (d.range ? d.range.join('-') : '');
    if (!zSegs.length || zSegs[zSegs.length - 1].key !== key)
      zSegs.push({ key, from: y.virtualAge, to: y.virtualAge, palace: d.childhood ? '童限' : d.palace, range: d.range, years: [y.lunarYear] });
    else { const s = zSegs[zSegs.length - 1]; s.to = y.virtualAge; s.years.push(y.lunarYear); }
  }
  for (const s of zSegs) {
    const p = za.palaces.find(x => x.name === s.palace);
    L.push(`- **${palN(s.palace)}（${s.from}-${s.to} 岁，${s.years[0]}-${s.years[s.years.length - 1]}）**：${p ? p.major.map(m => m.name + (m.brightness || '')).join('、') || '空宫借对宫' : '童限以家庭环境为主'}${p ? `｜宫评分 ${p.score}` : ''}`);
  }
  L.push('', '### 3.2 八字大运（十年干支）', '');
  for (const s of bz.table.steps) {
    L.push(s.pre ? `- **童蒙限（${s.startVa}-${s.endVa} 岁）**：未上运，家庭环境主导。`
      : `- **${s.gz} 大运（${s.startVa}-${s.endVa} 岁，约 ${s.startYear} 年起）**：运干十神 ${shiShen(ba.dayStem, GAN_IDX[s.gz[0]] || 0)}`);
  }
  L.push('', '### 3.3 双盘运限对照', '', '| 虚岁 | 紫微大限 | 八字大运 | 覆盖农历年 |', '|---|---|---|---|');
  for (const s of H.timeline) L.push(`| ${s.from}-${s.to} | ${s.zwRange ? s.zwPalace + '宫(' + s.zwRange.join('-') + ')' : s.zwPalace} | ${s.bzGZ === '童蒙限' ? '童蒙限' : s.bzGZ + '(' + (s.bzRange || []).join('-') + ')'} | ${s.years[0]}-${s.years[s.years.length - 1]} |`);
  L.push('', '---', '');

  // ── 卷四 逐年 ──
  L.push('## 第四卷 · 逐年流年详批', '');
  if (!withYearDetail) {
    L.push('> 已使用 --no-year-detail，仅输出逐年八维分数速览。', '', '| 农历年 | 干支 | 虚岁 | 紫微大限 | 八字大运 | 事业 | 财富 | 婚恋 | 健康 |', '|---|---|---|---|---|---|---|---|---|');
    for (const y of H.align.years) {
      const d = y.dims;
      L.push(`| ${y.lunarYear} | ${y.ganzhi} | ${y.va} | ${y.zwDecade.palace || '童限'} | ${y.bzDayun.gz} | ${d.career.blended} | ${d.wealth.blended} | ${d.love.blended} | ${d.health.blended} |`);
    }
  } else {
    const zByYear = new Map(zw.table.years.map(y => [y.lunarYear, y]));
    const bByYear = new Map(bz.table.years.map(y => [y.lunarYear, y]));
    for (const y of H.align.years) {
      const zy = zByYear.get(y.lunarYear), by = bByYear.get(y.lunarYear);
      const sy = synthYear(y, H.metrics.perDim);
      L.push(`### ${y.lunarYear} 年（${y.ganzhi}）· 虚岁 ${y.va}`, '');
      L.push(`- 紫微大限：${y.zwDecade.range ? palN(y.zwDecade.palace) + '（' + y.zwDecade.range.join('-') + '岁）' : '童限'}｜八字大运：${y.bzDayun.gz === '童蒙限' ? '未上运' : y.bzDayun.gz}`);
      if (zy) L.push(`- 紫微流年命宫：${zy.yearPalace.name}（${zy.yearPalace.stars.join('、') || '空宫'}）｜流年四化：${Object.entries(zy.mutagen).map(([m, s]) => s + '化' + m).join('、') || '无'}`);
      if (by) L.push(`- 八字流年干十神：${by.yearShi}｜${by.stage.theme}`);
      L.push('', '**流年总论**', '', zy ? zy.theme : (by ? by.theme : ''), '');
      L.push('**八维合成结论**（紫微 / 八字 / 合成分 · 置信度）', '');
      for (const id of DIM_IDS) {
        const d = sy.dims[id];
        L.push(`- **${DIM_NAMES[id]}**：${d.zw.score} / ${d.bz.score} / ${d.blended}（${d.blendedBand === 'hi' ? '旺' : d.blendedBand === 'mid' ? '平' : '弱'}｜置信度 ${d.confidence}）——${d.summary}`);
      }
      L.push('', '**紫微八维建议**', '');
      if (zy) for (const d of ZDIMS) {
        L.push(`*${d.name}（${zy.dims[d.id].score} 分）*`, ...zy.dims[d.id].sugg.map(s => `- ${s.text}`), '');
      }
      L.push('**八字八维建议**', '');
      if (by) for (const d of BDIMS) {
        L.push(`*${d.name}（${by.dims[d.id].score} 分·${by.dims[d.id].band === 'hi' ? '旺' : by.dims[d.id].band === 'mid' ? '平' : '弱'}）*`, ...by.dims[d.id].sugg.map(s => `- ${s.text}`), '');
      }
      L.push('**紫微四季度**', '');
      if (zy) for (const q of zy.quarters) {
        L.push(`*${q.name}（${q.months.join('、')}）*：${ZDIMS.map(d => `${d.name} ${q.dims[d.id].score}`).join('｜')}`);
        for (const d of ZDIMS) for (const s of q.dims[d.id].sugg) L.push(`- ${s.text}`);
        L.push('');
      }
      L.push('**八字四节气季**', '');
      if (by) for (const q of by.quarters) {
        L.push(`*${q.name}季（${q.solar}｜${q.monthsGZ.join('、')}）*：${BDIMS.map(d => `${d.name} ${q.dims[d.id].score}`).join('｜')}`);
        for (const l of q.evLines) L.push(`- ${l.text}`);
        for (const d of BDIMS) for (const s of q.dims[d.id].sugg) L.push(`- ${s.text}`);
        L.push('');
      }
      L.push('---', '');
    }
  }

  // ── 卷五 八维走势 ──
  L.push('## 第五卷 · 八维一生走势与关键年份', '');
  for (const id of DIM_IDS) {
    const m = H.metrics.perDim[id];
    const arr = H.align.years.map(y => ({ y: y.lunarYear, va: y.va, s: y.dims[id].blended }));
    const avg = arr.reduce((a, b) => a + b.s, 0) / arr.length;
    const hi = arr.reduce((a, b) => b.s > a.s ? b : a), lo = arr.reduce((a, b) => b.s < a.s ? b : a);
    const verdict = m.verdict === 'corroborated' ? '互证' : m.verdict === 'divergent' ? '分歧' : '独立';
    L.push(`### ${DIM_NAMES[id]}（${verdict}）`, '');
    L.push(`- 平均 ${avg.toFixed(1)} 分｜峰值 ${hi.y} 年（${hi.va} 岁，${hi.s} 分）｜谷值 ${lo.y} 年（${lo.va} 岁，${lo.s} 分）`);
    L.push(`- 双引擎 Pearson r = ${m.r}｜档位一致率 ${(m.bandAgree * 100).toFixed(0)}%｜平均分差 ${m.meanGap}`);
    L.push(`- 判定说明：${m.verdict === 'corroborated' ? '两体系同向，置信度高' : m.verdict === 'divergent' ? '两体系系统性背离，置信度低，以现实反馈为准' : '弱相关无背离，各自独立参考'}`, '');
  }
  const ev = H.events;
  const fmt = list => list.length ? list.map(e => `${e.lunarYear} 年（${e.va} 岁）· ${DIM_NAMES[e.dim]}`).join('、') : '无';
  L.push('### 共振与冲突年份', '');
  L.push(`- **共振高峰**（双盘一致看旺）：${fmt(ev.resonanceHigh)}`);
  L.push(`- **共振低谷**（双盘一致看弱）：${fmt(ev.resonanceLow)}`);
  L.push(`- **冲突年**（一旺一弱，低置信）：${fmt(ev.conflicts)}`, '');

  // ── 卷六 综合 ──
  L.push('## 第六卷 · 重点流年与综合建议', '');
  const fy = H.align.years.find(y => y.lunarYear === focus) || H.align.years[H.align.years.length - 1];
  const fsy = synthYear(fy, H.metrics.perDim);
  L.push(`### ${fy.lunarYear} 年（虚岁 ${fsy.va}）合成详批`, '');
  for (const id of DIM_IDS) {
    const d = fsy.dims[id];
    L.push(`- **${DIM_NAMES[id]}**（合成 ${d.blended} 分｜置信度 ${d.confidence}）：${d.summary}`);
  }
  L.push('', '### 使用原则', '');
  L.push('- 双盘一致且档位为旺：可按策略自信推进；一致为弱：防守、补短板。');
  L.push('- 档位相邻：方向大体一致而强度有差，取稳健档。');
  L.push('- 冲突年：两派背离，不宜重仓押注，小步试错、以现实反馈定夺。');
  L.push('- 高置信 ≠ 命中注定；低置信 ≠ 错误。命理是自我反思与规划的结构化参考。', '');
  L.push('---', '');
  L.push('> **免责声明**：本书由紫微斗数与八字两套古典体系的工程化模型自动生成，仅供文化研究、自我反思与规划参考，不构成医疗、投资、法律、婚姻或心理建议。重大决策请咨询相应专业人士。命运掌握在自己手中。', '');
  return L.join('\n');
}
