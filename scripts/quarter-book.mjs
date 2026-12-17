#!/usr/bin/env node
// quarter-book.mjs —— 0–100 岁逐季度命运详批生成器
// 复用紫微 / 八字 / 双盘互证三个已验证引擎的公开输出，不改动任何排盘与评分内核。
// 每一季（周岁 0-100 共 404 季）产出：公历时段 + 运限（大限/大运）+ 流年命宫与四化
// + 季令旺衰 + 综合总断 + 八维合成评分 + 旺弱维度详批 + 行动指引。
// 紫微季度按农历四季、八字季度按节气四季，两套口径并列呈现，不强行合并月令。
import { fullReport as zwFull } from '../modes/ziwei/assets/engine.mjs';
import { fullReport as bzFull } from '../modes/bazi/assets/engine.mjs';
import { buildHybrid, DIM_IDS, DIM_NAMES } from '../hybrid/engine.mjs';
import { narrateQuarter } from './narrative.mjs';
import { narrateQuarterEvidence } from './evidence_narrative.mjs';
import { shiShen, STEMS } from '../modes/bazi/assets/oracle.mjs';
import { computePrior, posteriorFor, flatPrior, validateAnswers, DIM_NAMES as PDIM } from './bayes_prior.mjs';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'fs';
import { join, resolve } from 'path';
import { solar2lunar } from 'lunar-lite';

const HELP = `逐季度命书生成器（紫微 × 八字 × 双盘互证，0–100 岁每季详批）

用法: node scripts/quarter-book.mjs --solar 1987-10-31 --time 6 --gender 男 [选项]

必填:
  --solar YYYY-M-D     公历生日（与 --lunar 二选一）
  --lunar YYYY-M-D     农历生日（配合 --leap 表示闰月）
  --time 0-12          时辰序（0子…11亥，12=晚子时）
  --gender 男|女

选项:
  --name 名字          命主名称（默认"命主"）
  --end-age N          批到周岁 N（默认 100；引擎上限 119）
  --school sanhe|zhongzhou  紫微流派（默认 sanhe）
  --day-divide forward|current  晚子时口径（默认 current）
  --out-dir 目录       输出目录（默认 ./quarter-book-output）
  --brief              仅输出逐年四星速览表（不逐季详批）
  --prior FILE         贝叶斯先验问卷答案 JSON（由 consult.mjs 生成）
  --prior-k 0.55       命盘似然权重（0=只听先验，1=原始盘面权重更大）

产出: *-0-100岁逐季命书.md —— 每季一段完整详批，共 (end-age+1)×4 季`;

const die = m => { console.error('错误: ' + m); process.exit(1); };
const argv = process.argv.slice(2);
if (argv.includes('-h') || argv.includes('--help')) { console.log(HELP); process.exit(0); }
const A = {};
for (let i = 0; i < argv.length; i++)
  if (argv[i].startsWith('--')) A[argv[i].slice(2)] = (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) ? true : argv[++i];

// 宫名去重：'命宫' 不再拼成 '命宫宫'
function palN(n){ return !n ? n : (n.endsWith('宫') ? n : n + '宫'); }

// 跨季共享的叙述上下文（底色去重用），每次运行重置
global.__narrCtx = {};

const USE_EVIDENCE = A['evidence'] !== false && !A['template']; // 默认证据驱动；--template 切回旧模板对照
const endAge = Math.min(119, Math.max(10, Math.round(+A['end-age'] || 100)));
const SPAN = endAge + 1; // 虚岁 1..endAge+1 = 周岁 0..endAge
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

// ── 贝叶斯先验（可选）：问卷答案 → 先验概率；命盘评分作为似然，赔率相乘得后验 ──
let PRIOR = flatPrior();
let PRIOR_ACTIVE = false;
const PRIOR_K = A['prior-k'] !== undefined ? Math.max(0, Math.min(1, +A['prior-k'])) : 0.55;
if (A.prior) {
  const p = resolve(String(A.prior));
  if (!existsSync(p)) die('找不到先验答案文件: ' + p);
  let ans;
  try { ans = JSON.parse(readFileSync(p, 'utf8')); } catch (e) { die('先验答案 JSON 解析失败: ' + e.message); }
  const errs = validateAnswers(ans);
  if (errs.length) die('先验答案有误: ' + errs.join('；'));
  PRIOR = computePrior(ans);
  PRIOR_ACTIVE = PRIOR.informative > 0;
}

// 执行入口位于文件末尾（在所有常量与函数定义之后，避免 TDZ）

// ══════════════════════════════════════════════════════════════════════════
const BAND_ORDER = { lo: 0, mid: 1, hi: 2 };
const bandOf = s => (s >= 70 ? 'hi' : s >= 40 ? 'mid' : 'lo');
const BAND_CN = { hi: '旺', mid: '平', lo: '弱' };
const STRAT = {
  hi: '顺势进取，把关键事项安排在本季落地',
  mid: '稳中求进，按既定节奏稳步执行',
  lo: '守成为主，重大决策避开本季、先做铺垫与复盘',
};
const VERDICT_CN = { corroborated: '双盘互证', independent: '部分印证', divergent: '双盘分歧' };
const SEASONS = [
  { name: '春', wx: '木', note: '木旺火相、水休金囚，宜生发筹划、开新局' },
  { name: '夏', wx: '火', note: '火旺土相、木休水囚，宜主动推进、曝光造势' },
  { name: '秋', wx: '金', note: '金旺水相、土休火囚，宜收敛结算、收获成果' },
  { name: '冬', wx: '水', note: '水旺木相、金休火囚，宜潜藏蓄势、静待时机' },
];

function mutText(zy) {
  const parts = Object.entries(zy.mutagen || {}).map(([m, s]) => `${m}在${s}`);
  return parts.length ? `流年四化：${parts.join('、')}` : '流年四化：本年天干无四化引动';
}

// 一条建议的信息量打分：带典籍/四化/具体宫位的优先，纯档位套话靠后
function actScore(t) {
  let s = 0;
  if (/【|经云|诗曰|诸星问答论|全书|穷通宝鉴|子平真诠|三命通会/.test(t)) s += 3;
  if (/化[禄权科忌]入|化[禄权科忌]在/.test(t)) s += 2;
  if (/本月|本季|逢|冲|会|照|夹/.test(t)) s += 1;
  if (/评分\s*\d+/.test(t)) s -= 1;
  return s;
}

function buildQuarterBook(input, zw, bz, H, endAge, withDetail) {
  const L = [];
  const lowConfAppendix = [];
  const za = zw.ana, ba = bz.ana;
  // 星曜→宫位反查表：供四化人话判断「化忌落在哪里」用
  const starPalace = {};
  for (const p of za.palaces) for (const s of [...(p.major || []), ...(p.minor || [])]) starPalace[s.name] = p.name;
  const zByYear = new Map(zw.table.years.map(y => [y.lunarYear, y]));
  const bByYear = new Map(bz.table.years.map(y => [y.lunarYear, y]));

  L.push(`# 逐季度命书 · ${input.name}（周岁 0–${endAge}）`, '');
  L.push('> 紫微斗数 × 八字命理 × 双盘互证。本书按「每季一段」贯通一生：紫微以农历四季分季，八字以节气四季分季，两套历法口径并列呈现（故公历时段与农历月份不完全对应）。所有评分与判词均由已独立验证的引擎输出编织而成，「互证」指两套模型的同向，不是对未来的断言。', '');
  L.push('', '## 卷首 · 命主命格总纲', '');
  L.push(`- 出生：${input.kind === 'lunar' ? '农历' : '公历'} ${input.date}｜时辰序 ${input.timeIndex}｜晚子时口径 ${input.dayDivide === 'forward' ? '归次日（通行）' : '归当日（盲派常用）'}`);
  L.push(`- 紫微：命宫 ${za.soul}｜身宫 ${za.body}｜${za.fiveElements}｜出生八字 ${za.chineseDate}｜流派 ${input.school === 'zhongzhou' ? '中州派' : '三合通行本'}`);
  L.push(`- 触发格局（${za.geju.length}）：${za.geju.map(g => g.name).join('、') || '无特别格局'}`);
  L.push(`- 八字：四柱 ${ba.pillars.year} ${ba.pillars.month} ${ba.pillars.day} ${ba.pillars.hour}｜日主 ${ba.dayXing}（${ba.strong ? '身强' : ba.weak ? '身弱' : '中和'}·量化 ${ba.strength}）｜喜用 ${ba.yongSet.join('、')}｜忌 ${ba.jiSet.join('、')}`);
  L.push(`- 月令格局：${ba.bageLines.length ? ba.bageLines.map(x => x.text).join('；') : '未成格，按中和论'}`);
  L.push(`- 组合判词（${ba.combos.length}）：${ba.combos.map(c => c.name).join('、') || '无'}`);
  L.push(`- 覆盖：周岁 0–${endAge}（虚岁 1–${SPAN}）｜农历 ${H.meta.yearsRange[0]}–${H.meta.yearsRange[1]} 年｜共 ${SPAN * 4} 季`);
  L.push('', '**八维互证等级**（由逐年统计得出，供逐季批断参照）：', '');
  for (const id of DIM_IDS) {
    const m = H.metrics.perDim[id];
    L.push(`- ${DIM_NAMES[id]}：${VERDICT_CN[m.verdict]}（Pearson r=${m.r}｜档位一致 ${(m.bandAgree * 100).toFixed(0)}%）`);
  }
  // ── 贝叶斯先验摘要（有问卷时） ──
  if (PRIOR_ACTIVE) {
    L.push('', '**贝叶斯先验（问卷）**', '');
    L.push(`- 问卷作答 ${PRIOR.answered}/${PRIOR.total} 题｜有效信息 ${PRIOR.informative} 题｜不确定/跳过 ${PRIOR.skipped} 题｜先验可靠度 ${(PRIOR.reliability * 100).toFixed(0)}%`);
    if (PRIOR.goal) L.push(`- 你最想优先改善：${PDIM[PRIOR.goal]}（该维已在叙述中加权）`);
    L.push(`- 后验公式：logit(P_post) = logit(P_prior) + ${PRIOR_K}·logit(命盘分/100)；先验只调整基线，不替代命盘证据。`);
    L.push('', `| 维度（覆盖 0–${endAge} 岁） | 先验概率 | 先验分 | 观察题数 | 关注权重 | 与命盘融合后的含义 |`, '|---|---:|---:|---:|---:|---|');
    for (const id of DIM_IDS) {
      const d = PRIOR.dims[id];
      const tone = d.prob >= 0.56 ? '先验偏顺' : d.prob <= 0.44 ? '先验偏紧' : '先验中性';
      L.push(`| ${PDIM[id]} | ${(d.prob * 100).toFixed(0)}% | ${d.score} | ${d.n} | ${(d.salience * 100).toFixed(0)}% | ${tone}${d.n === 0 ? '（无有效题）' : ''} |`);
    }
  } else {
    L.push('', '> 未提供先验问卷：本次以平坦先验（各维 50%）运行。可用 `node scripts/consult.mjs` 完成 50 题问卷后再生成，先验会校正基线并调整维度权重。');
  }
  L.push('', '**阅读说明**：每季先看「综合总断」把握态势，再看「八维合成」定位强弱，最后按「旺弱详批」与「行动指引」落实。童限/童蒙限阶段（未交大限大运）以家庭环境为主，分数仅作禀赋背景参考；出生当年按农历年整年推演，其中出生前月份属回溯性禀赋底色。八维表中的「全年互证等级」是整段人生的统计判定，「档位」一列才是当季强弱，两者口径不同。**正文只收录置信度 ≥ 0.40 且至少两个独立信号支持的结论；单一信号或低置信度线索不进正文，统一收入书末附录。**', '', '---', '');

  // ── 逐季正文 ──
  L.push('## 第一卷 · 逐季度详批', '');
  let seasonNo = 0;

  for (const y of H.align.years) {
    const zy = zByYear.get(y.lunarYear), by = bByYear.get(y.lunarYear);
    if (!zy || !by) continue;
    L.push(`# ${y.lunarYear} 年（${y.ganzhi}）· 虚岁 ${y.va} / 周岁 ${y.va - 1}`, '');
    L.push(`- 紫微大限：${zy.decade.childhood ? '童限（未交大限，家庭主导）' : `${palN(zy.decade.palace)}（${zy.decade.range.join('-')}岁）`}｜八字大运：${by.dayun.pre ? '童蒙限（未上运）' : `${by.dayun.gz}（${by.dayun.range.join('-')}岁，约 ${by.dayun.startYear} 年起）`}`);
    L.push(`- 流年命宫：本命${palN(zy.yearPalace.name)}（${zy.yearPalace.stars.join('、') || '空宫借对宫'}）｜${mutText(zy)}｜流年干见${by.yearShi}｜${by.stage.theme}`);
    L.push(`- 流年总论：${zy.theme}`);
    L.push('');

    if (!withDetail) {
      L.push(`| 季（${y.lunarYear}年·虚岁${y.va}） | 公历时段（周岁${y.va - 1}） | 紫微农历月 | 事业 | 财富 | 婚恋 | 健康 | 最旺 | 最弱 |`);
      L.push('|---|---|---|---|---|---|---|---|---|');
    }

    for (let qi = 1; qi <= 4; qi++) {
      seasonNo++;
      const zq = zy.quarters[qi - 1], bq = by.quarters[qi - 1];
      if (!zq || !bq) continue;
      const season = SEASONS[qi - 1];

      // 季合成评分（紫微/八字等权；档位阈值与互证核心一致 70/40）
      const qdims = {};
      for (const id of DIM_IDS) {
        const zs = zq.dims[id].score, bs = bq.dims[id].score;
        const rawBlended = Math.round((zs + bs) / 2);
        let blended = rawBlended, bf = null;
        if (PRIOR_ACTIVE) {
          const post = posteriorFor(rawBlended, PRIOR.dims[id], PRIOR_K);
          blended = post.postScore;
          bf = post.bayesFactor;
        }
        qdims[id] = { zs, bs, rawBlended, blended, bf, zb: bandOf(zs), bb: bandOf(bs), hb: bandOf(blended) };
      }
      const child = zy.decade.childhood || by.dayun.pre; // 童限/童蒙限：分数仅作禀赋背景
      const sorted = DIM_IDS.map(id => ({ id, ...qdims[id] })).sort((a, b) => b.blended - a.blended);
      const top = sorted[0], bottom = sorted[sorted.length - 1];
      const zAvg = Math.round(DIM_IDS.reduce((a, id) => a + qdims[id].zs, 0) / 8);
      const bAvg = Math.round(DIM_IDS.reduce((a, id) => a + qdims[id].bs, 0) / 8);
      const hAvg = Math.round((zAvg + bAvg) / 2);
      const trend = child
        ? (hAvg >= 70 ? '禀赋底子较厚，宜营造滋养环境' : hAvg >= 40 ? '禀赋平稳，宜重养护与启蒙' : '底子偏薄，宜悉心养护、缓图启蒙')
        : (hAvg >= 70 ? '走高、宜主动进取' : hAvg >= 40 ? '平顺、宜稳中求进' : '偏低、宜守不宜攻');

      let same = 0, adj = 0, conf = 0;
      for (const id of DIM_IDS) {
        const d = BAND_ORDER[qdims[id].zb] - BAND_ORDER[qdims[id].bb];
        if (d === 0) same++; else if (Math.abs(d) === 1) adj++; else conf++;
      }
      const agree = conf >= 3
        ? `当季八维中有 ${conf} 个维度两派档位相左，季内强弱以现实反馈为准`
        : same >= 5
          ? '当季八维档位多数同向（仅指本季强弱，非全年互证结论）'
          : '当季八维档位接近、强弱略异，取稳健档执行';

      if (!withDetail) {
        L.push(`| ${season.name}季·虚岁${y.va} | ${bq.solar} | ${zq.months.join('、')} | ${qdims.career.blended} | ${qdims.wealth.blended} | ${qdims.love.blended} | ${qdims.health.blended} | ${DIM_NAMES[top.id]} ${top.blended} | ${DIM_NAMES[bottom.id]} ${bottom.blended} |`);
        continue;
      }

      L.push(`### 第 ${seasonNo} 季 · ${season.name}季｜${y.lunarYear}年·虚岁${y.va} / 周岁${y.va - 1}｜公历约 ${bq.solar}｜农历 ${zq.months.join('、')}`, '');
      L.push(`**季令**：${season.wx}当令——${season.note}。本季月令干支：${bq.monthsGZ.join('、')}。`);
      L.push('');
      // 叙述层：证据驱动（默认）或旧模板（--template 对照）
      // narrCtx 全书复用同一对象：证据驱动层用它在跨季之间记住"底色已提示过"，避免复读
      if (!global.__narrCtx) global.__narrCtx = {};
      const narrCtx = global.__narrCtx;
      Object.assign(narrCtx, {
        zy, by, zq, bq, qi, qdims,
        top: { ...top, name: DIM_NAMES[top.id] },
        bottom: { ...bottom, name: DIM_NAMES[bottom.id] },
        sorted: sorted.map(s => ({ ...s, name: DIM_NAMES[s.id] })),
        zAvg, bAvg, hAvg, trend, agree, child, ba,
        lifeAge: y.va - 1, stageTheme: by.stage.theme, stageAdvice: by.stage.advice,
        dayunShishen: by.dayun.pre ? null : shiShen(ba.dayStem, Math.max(0, STEMS.indexOf(by.dayun.gz[0]))),
        seasonName: season.name, seasonNote: season.note,
        mutPalace: starPalace,
      });
      const N = USE_EVIDENCE ? narrateQuarterEvidence(narrCtx) : narrateQuarter(narrCtx);
      if (USE_EVIDENCE && N.lowConfidence?.length) {
        lowConfAppendix.push({ year: y.lunarYear, va: y.va, season: season.name, items: N.lowConfidence.slice(0, 2) });
      }
      L.push('**这季怎么说**', '');
      L.push(N.opening, '');
      for (const para of N.story.split('\n')) L.push(para, '');
      L.push(`> 一句话提醒：${N.focus}。`);
      if (USE_EVIDENCE && N.lead) L.push(`> 本季主线（按证据强度，非分数）：${N.lead}。`);
      L.push(`> 数据底稿：两套体系八维均分 紫微 ${zAvg} / 八字 ${bAvg}，合成 ${hAvg}；最旺【${DIM_NAMES[top.id]}】${top.blended}（紫 ${top.zs} / 八 ${top.bs}），最弱【${DIM_NAMES[bottom.id]}】${bottom.blended}（紫 ${bottom.zs} / 八 ${bottom.bs}）。${agree}。${PRIOR_ACTIVE ? '（合成分为先验校正后的后验分，原始分见八维表）' : ''}`);
      // 可追溯附录：每条结论的盘面证据出处（开源调研要求"可回答从哪宫哪星推出"）
      if (USE_EVIDENCE && N.trace?.length) {
        L.push('', '<details><summary>本季推理依据（点击展开）</summary>', '');
        for (const t of N.trace) {
          L.push(`- **${t.dim}**：${t.claim}`);
          L.push(`  - 置信度 ${t.confidence}｜流派验证：${(t.traditions || []).join('、') || '—'}｜依据：${t.evidence.join('；')}`);
        }
        L.push('', '</details>');
      }
      L.push('');
      if (PRIOR_ACTIVE) {
        L.push(`**八维合成评分**（${y.lunarYear}年·虚岁${y.va}·${season.name}季·公历约 ${bq.solar}｜紫微 / 八字 / 原始合成 / 先验后验）`, '');
        L.push(`| 维度（虚岁${y.va}·${season.name}季） | 紫微 | 八字 | 原始合成 | 后验 | 贝叶斯因子 | 档位 | 全年互证等级 |`);
        L.push('|---|---:|---:|---:|---:|---:|---|---|');
        for (const id of DIM_IDS) {
          const q = qdims[id];
          L.push(`| ${DIM_NAMES[id]} | ${q.zs} | ${q.bs} | ${q.rawBlended} | ${q.blended} | ${q.bf} | ${BAND_CN[q.hb]} | ${VERDICT_CN[H.metrics.perDim[id].verdict]} |`);
        }
      } else {
        L.push(`**八维合成评分**（${y.lunarYear}年·虚岁${y.va}·${season.name}季·公历约 ${bq.solar}｜紫微 / 八字 / 合成 · 档位）`, '');
        L.push(`| 维度（虚岁${y.va}·${season.name}季） | 紫微 | 八字 | 合成 | 档位 | 全年互证等级 |`);
        L.push('|---|---:|---:|---:|---|---|');
        for (const id of DIM_IDS) {
          const q = qdims[id];
          L.push(`| ${DIM_NAMES[id]} | ${q.zs} | ${q.bs} | ${q.blended} | ${BAND_CN[q.hb]} | ${VERDICT_CN[H.metrics.perDim[id].verdict]} |`);
        }
      }
      L.push('');

      // 旺弱详批：最旺两项 + 最弱两项，逐维给出两体系的具体断语
      const picks = [sorted[0], sorted[1], sorted[sorted.length - 2], sorted[sorted.length - 1]]
        .filter((v, i, arr) => arr.findIndex(x => x.id === v.id) === i);
      L.push(child ? '**典籍与引擎原始断语**（佐证 · 童蒙期仅作禀赋参考）' : '**典籍与引擎原始断语**（佐证 · 含出处与四化细节）', '');
      for (const p of picks) {
        const zSug = (zq.dims[p.id].sugg || []).slice(0, 2).map(s => s.text.replace(/^本季（[^）]*）[^：]*：?/, ''));
        const bSug = (bq.dims[p.id].sugg || []).slice(0, 2).map(s => s.text);
        const ev = (bq.evLines || []).slice(0, 2).map(s => s.text);
        L.push(`- **${DIM_NAMES[p.id]}**（合成 ${p.blended} · ${BAND_CN[p.hb]}｜紫 ${p.zs} / 八 ${p.bs}｜${VERDICT_CN[H.metrics.perDim[p.id].verdict]}）`);
        L.push(`  - 紫微：${zSug.join('；') || '本季无特别引动'}`);
        L.push(`  - 八字：${[...bSug, ...ev].join('；') || '本季无特别引动'}`);
      }
      L.push('');

      L.push('**本季行动清单**', '');
      for (const t of N.priority) L.push(`- **优先做**　${t}`);
      for (const t of N.caution) L.push(`- **要留心**　${t}`);
      if (N.healthNote) L.push(`- **身体提醒**　${N.healthNote}`);
      L.push('');

      // 引擎逐维建议原文（核对用，让「人话正文」可回溯到规则来源）
      const acts = [];
      for (const id of DIM_IDS) {
        for (const s of (zq.dims[id].sugg || [])) acts.push({ t: s.text, src: '紫微' });
        for (const s of (bq.dims[id].sugg || [])) acts.push({ t: s.text, src: '八字' });
      }
      for (const l of (bq.evLines || [])) acts.push({ t: l.text, src: '八字·节气' });
      const seen = new Set();
      const uniq = acts.filter(a => { if (seen.has(a.t)) return false; seen.add(a.t); return true; });
      uniq.sort((a, b) => actScore(b.t) - actScore(a.t));
      L.push('**引擎逐维建议原文**（核对用 · 人话正文已据此改写）', '');
      for (const a of uniq.slice(0, 4)) L.push(`- 〔${a.src}〕${a.t}`);
      L.push('', '---', '');
    }
    L.push('');
  }

  // ── 卷尾：一生总览 ──
  L.push('## 第二卷 · 一生走势总览与关键节点', '');
  L.push(`> 覆盖：周岁 0–${endAge}（虚岁 1–${SPAN}）｜农历 ${H.meta.yearsRange[0]}–${H.meta.yearsRange[1]} 年`, '');
  L.push(`| 维度（0–${endAge}岁全程） | 全程均分 | 峰值（虚岁·年份） | 谷值（虚岁·年份） | 判定 |`);
  L.push('|---|---:|---|---|---|');
  for (const id of DIM_IDS) {
    const arr = H.align.years.map(y => ({ va: y.va, yr: y.lunarYear, s: y.dims[id].blended }));
    const avg = arr.reduce((a, b) => a + b.s, 0) / arr.length;
    const hi = arr.reduce((a, b) => b.s > a.s ? b : a), lo = arr.reduce((a, b) => b.s < a.s ? b : a);
    L.push(`| ${DIM_NAMES[id]} | ${avg.toFixed(1)} | ${hi.va}岁 (${hi.yr}年·${hi.s}) | ${lo.va}岁 (${lo.yr}年·${lo.s}) | ${VERDICT_CN[H.metrics.perDim[id].verdict]} |`);
  }
  const fmt = list => list.length ? list.map(e => `${e.va}岁·${DIM_NAMES[e.dim]}`).join('、') : '无';
  L.push('', `- **共振高峰**（双盘一致看旺）：${fmt(H.events.resonanceHigh)}`);
  L.push(`- **共振低谷**（双盘一致看弱）：${fmt(H.events.resonanceLow)}`);
  L.push(`- **冲突年**（一旺一弱，低置信）：${fmt(H.events.conflicts)}`);
  L.push('', `### 十年一段速览（虚岁 1–${SPAN}，合成分均值）`, '');
  L.push('| 虚岁段（年龄） | 事业 | 财富 | 婚恋 | 家庭 | 健康 | 学业 | 人际 | 精神 |');
  L.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|');
  for (let a = 1; a <= SPAN; a += 10) {
    const seg = H.align.years.filter(y => y.va >= a && y.va < a + 10);
    if (!seg.length) continue;
    const cells = DIM_IDS.map(id => (seg.reduce((s, y) => s + y.dims[id].blended, 0) / seg.length).toFixed(0));
    L.push(`| ${a}-${Math.min(a + 9, SPAN)}岁 | ${cells.join(' | ')} |`);
  }
  L.push('', '---', '');

  // ── 附录：低置信度结论（不进入正文） ──
  const lowCount = lowConfAppendix.reduce((s, x) => s + x.items.length, 0);
  L.push(`## 附录 · 低置信度与待验证线索（不进入正文）`, '');
  L.push(`> 正文只收录置信度 ≥ 0.40 且至少两个独立信号同向的结论。以下 ${lowCount} 条为单一信号（孤证）或置信度不足的内容，按「宁缺勿凑」原则移出正文，仅供核对与自我验证，不构成断言。`, '');
  if (lowCount) {
    L.push(`| 年份（虚岁） | 季（时间） | 维度 | 线索 | 置信度 | 原因 |`);
    L.push('|---|---|---|---|---:|---|');
    for (const blk of lowConfAppendix) {
      for (const it of blk.items) {
        const claim = (it.claim || '').replace(/\|/g, '／').slice(0, 72);
        L.push(`| ${blk.year}（虚岁${blk.va}） | ${blk.season}季 | ${it.dim} | ${claim} | ${it.confidence} | ${it.reason} |`);
      }
    }
  } else {
    L.push('本次全书没有低于正文门槛的结论。');
  }
  L.push('', '---', '');
  L.push('> **免责声明**：本书由紫微斗数与八字两套古典体系的工程化模型自动生成，仅供文化研究、自我反思与规划参考，不构成医疗、投资、法律、婚姻或心理建议。命理由人解，运数随心转；重大决策请咨询相应专业人士。', '');
  return L.join('\n');
}

// ══════════════════════════════════════════════════════════════════════════
// 执行入口（位于所有常量与函数定义之后）
const t0 = Date.now();
const zw = zwFull(input, { endVirtual: SPAN });
const bz = bzFull(input, { endVa: SPAN });
const H = buildHybrid(zw, bz);

const outDir = resolve(A['out-dir'] || './quarter-book-output');
mkdirSync(outDir, { recursive: true });
const base = `${input.name}-${input.date}`.replace(/[\\/:*?"<>|\s]/g, '');
const outPath = join(outDir, `${base}-0-${endAge}岁逐季命书${A.brief ? '-速览' : ''}.md`);
const md = buildQuarterBook(input, zw, bz, H, endAge, !A.brief);
writeFileSync(outPath, md);

console.log(`\n逐季命书已生成：${outPath}`);
console.log(`覆盖周岁 0-${endAge}（虚岁 1-${SPAN}）｜共 ${SPAN * 4} 季｜${H.meta.yearsRange[0]}-${H.meta.yearsRange[1]} 年`);
console.log(`篇幅 ${(Buffer.byteLength(md, 'utf8') / 1024).toFixed(0)} KB｜耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
