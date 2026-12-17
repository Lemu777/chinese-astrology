// engine.mjs —— 八字分析引擎：旺衰用忌 × 大运/流年/四节气季 × 8 维评分与建议（不重不漏）
// 量化框架=子平旺衰中和（《滴天髓》《子平真诠》）；判词框架=盲派十神组合做功（段建业《盲派命理》）——取舍见 methodology.md
import { STEMS, BRANCHES, STEM_WUXING, BRANCH_WUXING, WUXING, SHENG, KE, shiShen, CANGGAN, pillarsAt, jieBoundaries, dayunPlan, monthGZOf, yearGZIndex, twelveStage } from './oracle.mjs';
import { DIMENSIONS, SHISHEN, COMBO_RULES, LIUCHONG, LIUHE, SANHE, XING, HAI, PO, ZHI_REL_TEXTS, WENCHANG, TIANYI, AGE_STAGES, BAND_ADVICE, WUXING_THEME, STEM_XIANG, TIAOHOU, TIAOHOU_MONTHS, TIAOHOU_SOURCE, TIAOHOU_PENDING, BAGE, BAGE_SOURCE, LIUQIN, GONGWEI, TIANDE, YUEDE, SHENSHA_LEVEL, SHENSHA_CAVEAT } from './kb.mjs';
import { lunar2solar } from 'lunar-lite';

const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
const GZ = gz => ({ stem: STEMS.indexOf(gz[0]), branch: BRANCHES.indexOf(gz[1]) });
const posName = ['年柱', '月柱', '日柱', '时柱'];
const dimName = id => (DIMENSIONS.find(d => d.id === id) || { name: id }).name;

// 十神→维度基础权重（按四柱干十神 + 支藏干本气十神计）
const SS_DIM = {
  career: { 正官: 8, 七杀: 6, 正印: 5, 偏印: 4, 伤官: 3, 食神: 2, 正财: 2, 偏财: 2, 比肩: 1, 劫财: 0 },
  wealth: { 正财: 8, 偏财: 7, 食神: 6, 伤官: 5, 正官: -1, 七杀: -2, 正印: -2, 偏印: -2, 比肩: -2, 劫财: -3 },
  family: { 正印: 6, 偏印: 3, 食神: 5, 伤官: 3, 比肩: 3, 劫财: 2, 正财: 2, 偏财: 1, 正官: -1, 七杀: -2 },
  study: { 正印: 9, 偏印: 6, 食神: 4, 伤官: 3, 比肩: 1, 劫财: 1, 正官: 2, 七杀: 1 },
  social: { 比肩: 5, 劫财: 4, 食神: 5, 伤官: 3, 正官: 3, 七杀: 2, 正财: 1, 偏财: 2 },
  mind: { 正印: 3, 偏印: -2, 食神: 4, 伤官: -2, 正官: 2, 七杀: -4, 正财: 2, 偏财: 1, 比肩: 3, 劫财: -3 },
};

// 宫位冲合的维度定向（年=祖上家庭、月=平台事业、日=婚姻自身、时=子女晚景）
const POS_DIM_HIT = {
  chong: { 0: { family: -6, mind: -2 }, 1: { career: -5, family: -3 }, 2: { love: -8, health: -4 }, 3: { family: -5, mind: -2 } },
  he: { 0: { family: 4 }, 1: { career: 4 }, 2: { love: 6 }, 3: { family: 4 } },
  xing: { 0: { family: -4 }, 1: { career: -3, health: -3 }, 2: { love: -4, health: -4 }, 3: { family: -3 } },
  hai: { 0: { family: -3 }, 1: { wealth: -3 }, 2: { love: -3, social: -3 }, 3: { social: -3 } },
  po: { 1: { career: -3 }, 2: { love: -3 }, 0: { family: -2 } },
};
export function createChart(input) {
  let Y, M, D;
  if (input.kind === 'lunar') {
    const s = lunar2solar(input.date, !!input.leap);
    Y = s.solarYear; M = s.solarMonth; D = s.solarDay;
  } else {
    const p = input.date.split('-').map(Number);
    Y = p[0]; M = p[1]; D = p[2];
  }
  const i = input.timeIndex;
  const h = i === 0 ? 0 : i === 12 ? 23 : 2 * i - 1;
  const plan = dayunPlan(Y, M, D, h, 0, input.gender === '女' ? 0 : 1, input.dayDivide || 'forward');
  return { input, birth: { y: Y, m: M, d: D, h }, plan, pillars: plan.pillars };
}

export function analyze(chart) {
  const { pillars } = chart;
  const dayStem = GZ(pillars.day).stem, dayXing = STEM_WUXING[dayStem];
  const gender = chart.input.gender;
  const stemIdx = ['year', 'month', 'day', 'hour'].map(k => GZ(pillars[k]).stem);
  const branchIdx = ['year', 'month', 'day', 'hour'].map(k => GZ(pillars[k]).branch);
  const stemSS = stemIdx.map(s => shiShen(dayStem, s));
  // 支藏干本气十神
  const brMainSS = branchIdx.map(b => shiShen(dayStem, CANGGAN[b][0]));
  // ── 五行计数（干1.0 / 支本气0.8 中气0.3 余气0.1）──
  const wxCount = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  for (const s of stemIdx) wxCount[STEM_WUXING[s]] += 1;
  for (const b of branchIdx) { const c = CANGGAN[b]; wxCount[BRANCH_WUXING[b]] += 0.8; if (c[1]) wxCount[STEM_WUXING[c[1]]] += 0.3; if (c[2]) wxCount[STEM_WUXING[c[2]]] += 0.1; }
  const present = WUXING.filter(x => wxCount[x] > 0.05);
  const missing = WUXING.filter(x => wxCount[x] <= 0.05);
  // ── 日主强弱（得令/得地/得势，子平通法）──
  const monthBen = BRANCH_WUXING[branchIdx[1]];
  let strength = 50;
  // 得令（印/比劫）加分；失令（食伤泄、财耗、官杀克）一律减分。
  // 修复记录：原「财月」分支 strength += 5 方向写反——日主克月令（财当令）为失令耗身，
  // 应与官杀同级减分，否则财格身弱者被系统性误判为身强、喜用全反。
  if (monthBen === dayXing) strength += 35;                 // 比劫月：得令
  else if (SHENG[monthBen] === dayXing) strength += 25;     // 印月：得令
  else if (SHENG[dayXing] === monthBen) strength -= 15;     // 食伤月：泄身失令
  else if (KE[dayXing] === monthBen) strength -= 25;        // 财月：耗身失令（原+5，已修正）
  else strength -= 25;                                       // 官杀月：克身失令
  for (let i = 0; i < 4; i++) {
    const w = i === 2 ? 1.2 : 1, c = CANGGAN[branchIdx[i]];
    if (STEM_WUXING[c[0]] === dayXing) strength += 14 * w;
    else if (SHENG[STEM_WUXING[c[0]]] === dayXing) strength += 6 * w;
    if (c[1] && STEM_WUXING[c[1]] === dayXing) strength += 7 * w;
    if (c[2] && STEM_WUXING[c[2]] === dayXing) strength += 3 * w;
  }
  for (let i = 0; i < 4; i++) {
    if (i === 2) continue;
    const x = STEM_WUXING[stemIdx[i]];
    if (x === dayXing) strength += 10;
    else if (SHENG[x] === dayXing) strength += 8;
    else if (SHENG[dayXing] === x) strength -= 8;
    else if (KE[dayXing] === x) strength -= 6;
    else strength -= 10;
  }
  strength = clamp(strength);
  const strong = strength >= 62, weak = strength <= 38;
  // ── 用忌神（身强喜克泄耗，身弱喜生扶；中和取缺行与流通）──
  const keWo = WUXING.find(x => KE[x] === dayXing);       // 官杀行
  const woSheng = SHENG[dayXing];                          // 食伤行
  const woKe = KE[dayXing];                                // 财行
  const shengWo = WUXING.find(x => SHENG[x] === dayXing);  // 印行
  let yongSet, jiSet, yongNote;
  if (strong) { yongSet = [keWo, woSheng, woKe]; jiSet = [shengWo, dayXing]; yongNote = '身强：喜官杀（克）、食伤（泄）、财（耗）以疏其势'; }
  else if (weak) { yongSet = [shengWo, dayXing]; jiSet = [keWo, woSheng, woKe]; yongNote = '身弱：喜印（生）、比劫（扶）以助其身'; }
  else {
    yongSet = missing.length ? [missing[0]] : [woKe, woSheng];
    // 修复记录：原忌神取「最旺行」，当最旺行恰为财/食伤（已被列为喜用）时，
    // 会出现「同一行既喜又忌」的自相矛盾（本案壬水生巳月：火为财又最旺）。
    // 中和格喜忌必须互斥：忌神只在非喜用行中取最旺者，都不存在则不论忌。
    const maxCount = Math.max(...WUXING.map(v => wxCount[v]));
    jiSet = WUXING.filter(x => !yongSet.includes(x) && wxCount[x] === maxCount).slice(0, 1);
    if (!jiSet.length) {
      const rest = WUXING.filter(x => !yongSet.includes(x)).sort((a, b) => wxCount[b] - wxCount[a]);
      if (rest.length && wxCount[rest[0]] > 0.05) jiSet = [rest[0]];
    }
    yongNote = '中和：取命中缺弱之行补其缺，忌过旺之行（喜忌互斥）';
  }
  const favor = x => (yongSet.includes(x) ? 1 : jiSet.includes(x) ? -0.8 : 0.25);
  // ── 神煞与组合上下文 ──
  const ssSet = [...stemSS, ...brMainSS];
  const ctx = {
    has: n => n === '官' ? ssSet.includes('正官') || ssSet.includes('七杀') : n === '印' ? ssSet.includes('正印') || ssSet.includes('偏印') : n === '财' ? ssSet.includes('正财') || ssSet.includes('偏财') : ssSet.includes(n),
    count: n => n === '印' ? ssSet.filter(s => s === '正印' || s === '偏印').length : n === '财' ? ssSet.filter(s => s === '正财' || s === '偏财').length : n === '官' ? ssSet.filter(s => s === '正官' || s === '七杀').length : ssSet.filter(s => s === n).length,
    strong, yong: yongSet, ji: jiSet, missing,
    hasLu: branchIdx.some(b => twelveStage(dayStem, b) === '临官'),
    tianyi: TIANYI[dayStem].filter(b => branchIdx.includes(b)),
    wenchang: branchIdx.includes(WENCHANG[dayStem]) ? [BRANCHES[WENCHANG[dayStem]]] : [],
    diaohou: null,
  };
  const hasStem = st => stemIdx.some(s => STEM_WUXING[s] === st) || branchIdx.some(b => STEM_WUXING[CANGGAN[b][0]] === st);
  if ([11, 0, 1].includes(branchIdx[1]) && !hasStem('火')) ctx.diaohou = '寒局缺火（冬月生而无丙丁）：全局偏寒，宜补火调候——向阳而居、火属性行业与红暖色系环境';
  else if ([5, 6, 7].includes(branchIdx[1]) && !hasStem('水')) ctx.diaohou = '燥局缺水（夏月生而无壬癸）：全局偏燥，宜补水调候——近水而居、水属性行业与冷色调环境';
  // ── 命盘基础分（十神×维度 × 用忌方向）──
  const dims = {}; const lines = [];
  for (const d of DIMENSIONS) dims[d.id] = 50;
  for (let i = 0; i < 4; i++) {
    const ss = stemSS[i], w = i === 2 ? 0.7 : 1; // 日主自身十神权重略降
    for (const d of DIMENSIONS) {
      const base = (SS_DIM[d.id] || {})[ss];
      if (base !== undefined) dims[d.id] += base * w * favor(STEM_WUXING[stemIdx[i]]);
    }
    // 婚恋维度性别定向：男看财星女看官星
    const lx = gender === '男' ? { 正财: 9, 偏财: 4, 劫财: -5, 比肩: -3, 伤官: -3 } : { 正官: 9, 七杀: 4, 伤官: -5, 食神: -2, 比肩: -3 };
    if (lx[ss] !== undefined) dims.love += lx[ss] * w * favor(STEM_WUXING[stemIdx[i]]);
  }
  // 支藏干本气十神（权重 0.4）
  for (let i = 0; i < 4; i++) {
    const ss = brMainSS[i];
    for (const d of DIMENSIONS) {
      const base = (SS_DIM[d.id] || {})[ss];
      if (base !== undefined) dims[d.id] += base * 0.4 * favor(BRANCH_WUXING[branchIdx[i]]);
    }
  }
  // 文昌/天乙加成
  if (ctx.wenchang.length) { dims.study += 6; dims.mind += 2; }
  if (ctx.tianyi.length) { dims.social += 5; dims.career += 3; }
  // ── 地支关系（四柱内部）──
  const relLines = [];
  const relDim = {};
  const applyRel = (type, posA, posB, label) => {
    const map = (POS_DIM_HIT[type] || {})[posA] || {};
    for (const [dim, dv] of Object.entries(map)) relDim[dim] = (relDim[dim] || 0) + dv;
    relLines.push({ type, label, text: `${label}（${ZHI_REL_TEXTS[type] || ''}）` });
  };
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const a = branchIdx[i], b = branchIdx[j];
    if (LIUCHONG[a] === b) applyRel('chong', i, j, `${posName[i]}${BRANCHES[a]} 与 ${posName[j]}${BRANCHES[b]} 相冲`);
    else if (LIUHE[a] === b) applyRel('he', i, j, `${posName[i]}${BRANCHES[a]} 与 ${posName[j]}${BRANCHES[b]} 相合`);
    else if (HAI.some(x => (x[0] === a && x[1] === b) || (x[1] === a && x[0] === b))) applyRel('hai', i, j, `${posName[i]}${BRANCHES[a]} 与 ${posName[j]}${BRANCHES[b]} 相害`);
    else if (PO.some(x => (x[0] === a && x[1] === b) || (x[1] === a && x[0] === b))) applyRel('po', i, j, `${posName[i]}${BRANCHES[a]} 与 ${posName[j]}${BRANCHES[b]} 相破`);
  }
  for (const grp of XING) {
    const hit = branchIdx.map((b, i) => grp.includes(b) ? i : -1).filter(i => i >= 0);
    if (hit.length >= 2) applyRel('xing', hit[0], hit[1], `${hit.map(i => posName[i] + BRANCHES[branchIdx[i]]).join('、')} 相刑`);
  }
  for (const sh of SANHE) {
    const hit = branchIdx.map((b, i) => sh.branches.includes(b) ? i : -1).filter(i => i >= 0);
    if (hit.length >= 3) {
      relLines.push({ type: 'sanhe', text: `${hit.map(i => posName[i] + BRANCHES[branchIdx[i]]).join('、')} 会成${sh.name}：${favor(sh.wuxing) > 0 ? '局成喜用，能量聚合有利' : '局成忌神，聚合之力偏耗'}` });
      const dv = favor(sh.wuxing) > 0 ? 5 : -4;
      for (const dim of ['career', 'wealth', 'social']) relDim[dim] = (relDim[dim] || 0) + dv;
    }
  }
  for (const [dim, dv] of Object.entries(relDim)) dims[dim] += dv;
  // ── 健康专项：失衡度 + 战局 ──
  const total = WUXING.reduce((s, x) => s + wxCount[x], 0);
  const spread = Math.max(...WUXING.map(x => wxCount[x])) - Math.min(...WUXING.map(x => wxCount[x]));
  dims.health -= spread * 6;
  const killCnt = ctx.count('官');
  dims.health -= killCnt * (favor(keWo) > 0 ? 2 : 5);
  dims.health += ctx.count('印') * 3 * favor(shengWo);
  const jinmu = (wxCount['金'] / total > 0.28 && wxCount['木'] / total > 0.28);
  const shuihuo = (wxCount['水'] / total > 0.28 && wxCount['火'] / total > 0.28);
  if (jinmu) { dims.health -= 6; relLines.push({ type: 'war', text: '金木交战无通关：筋骨、肝胆系统为薄弱环节，防外伤与情绪郁结' }); }
  if (shuihuo) { dims.health -= 6; relLines.push({ type: 'war', text: '水火相战无通关：心肾、血压与睡眠为薄弱环节，防过激起伏' }); }
  // ── 盲派组合判词 ──
  const combos = [];
  for (const r of COMBO_RULES) {
    if (r.id === 'diaohou' && !ctx.diaohou) continue;
    if (r.id === 'wuhangque' && !ctx.missing.length) continue;
    if (r.id === 'tianyi' && !ctx.tianyi.length) continue;
    if (r.id === 'wenchang' && !ctx.wenchang.length) continue;
    let ok = false;
    try { ok = r.detect(ctx); } catch { ok = false; }
    if (!ok) continue;
    let text = typeof r.text === 'function' ? r.text(ctx) : r.text;
    text = text.replace('{tianyi}', ctx.tianyi.map(b => BRANCHES[b]).join('、') || '').replace('{missing}', ctx.missing.join('、'));
    combos.push({ id: r.id, name: r.name, text, source: r.source, dims: r.dims });
    if (r.dims) for (const [dim, dv] of Object.entries(r.dims)) if (dims[dim] !== undefined) dims[dim] += dv;
  }
  for (const d of DIMENSIONS) dims[d.id] = clamp(dims[d.id]);
  // ── 判词行（不重：id 去重）──
  const seen = new Set();
  const push = l => { if (!seen.has(l.id) && seen.add(l.id)) lines.push(l); };
  for (let i = 0; i < 4; i++) {
    const ss = stemSS[i], t = SHISHEN[ss];
    push({ id: `ss:${posName[i]}:${ss}`, text: `${posName[i]}·${STEMS[stemIdx[i]]}（${STEM_XIANG[STEMS[stemIdx[i]]]}）——【${ss}】${t.traits}。${t.advice ? '建议：' + t.advice : ''}（${t.source}）` });
    for (const d of ['career', 'wealth', 'love', 'family', 'health', 'study', 'social', 'mind']) {
      const f = t[d];
      if (f) push({ id: `dim:${d}:${posName[i]}:${ss}`, text: `${dimName(d)}｜${posName[i]}见${ss}：${f}` });
    }
    push({ id: `zhigan:${i}`, text: `${posName[i]}支${BRANCHES[branchIdx[i]]}藏${STEMS[CANGGAN[branchIdx[i]][0]]}（本气${brMainSS[i]}）` });
  }
  relLines.forEach((l, i) => push({ id: `rel:${i}:${l.type}`, text: l.text }));
  combos.forEach(c => push({ id: `combo:${c.id}`, text: `【${c.name}】${c.text}（${c.source}）` }));
  // ── v1.1 典籍深化层：调候 / 八格 / 六亲 / 天月二德 ──
  // 全部只生成判词，不写入 dims 评分：排盘与旺衰量化保持不变，已验证内核零改动。
  const monthBranchName = BRANCHES[branchIdx[1]], dayStemName = STEMS[dayStem];
  const tiao = (TIAOHOU[dayStemName] || {})[monthBranchName] || null;
  const tiaoLines = [];
  if (tiao) {
    const hit = tiao.yong.filter(hasStem);
    tiaoLines.push({ id: 'tiaohou:main', text: `【调候·穷通宝鉴】${dayStemName}日主生于${monthBranchName}月：喜用${tiao.yong.join('、')}。${tiao.note}` });
    tiaoLines.push({ id: 'tiaohou:state', text: hit.length
      ? `调候有应：原局见${hit.join('、')}，调候之力有着落，以上喜用可后天顺势加强。`
      : `调候虚浮：原局未见${tiao.yong.join('、')}透干通根，古籍称「调候虚浮」，宜从行业、方位、作息与色彩后天补之。` });
    tiaoLines.push({ id: 'tiaohou:src', text: `出处：${TIAOHOU_SOURCE}。异文提示：${TIAOHOU_PENDING[0]}` });
  }
  // 月令本气定格（工程化简化；真格成败须逐柱人工核验，报告如实标注）
  const monthSS = brMainSS[1];
  const bageKey = ['正官', '七杀', '食神', '伤官'].includes(monthSS) ? monthSS
    : ['正财', '偏财'].includes(monthSS) ? '财'
    : ['正印', '偏印'].includes(monthSS) ? '印'
    : ['比肩', '劫财'].includes(monthSS) ? '建禄'
    : ['辰', '戌', '丑', '未'].includes(monthBranchName) ? '杂气' : null;
  const bage = bageKey ? BAGE[bageKey] : null;
  const bageLines = [];
  if (bage) {
    bageLines.push({ id: 'bage:name', text: `【月令定格·${bage.name}】按月令本气十神「${monthSS}」定格；此为工程化简化，真格成败须逐柱核验。` });
    bageLines.push({ id: 'bage:cheng', text: `成格：${bage.cheng}` });
    bageLines.push({ id: 'bage:bai', text: `败格：${bage.bai}` });
    bageLines.push({ id: 'bage:jiu', text: `救应：${bage.jiu}` });
    bageLines.push({ id: 'bage:yun', text: `行运喜忌：${bage.yun}` });
    bageLines.push({ id: 'bage:advice', text: `立身建议：${bage.advice}（出处：${BAGE_SOURCE}）` });
  }
  const liuqinLines = [];
  for (let i = 0; i < 4; i++) {
    const ss = stemSS[i], lq = LIUQIN[ss];
    if (!lq) continue;
    liuqinLines.push({ id: `liuqin:${i}:${ss}`, text: `六亲｜${posName[i]}天干${STEMS[stemIdx[i]]}（${ss}）：${gender === '男' ? lq.male : lq.female}；${GONGWEI[i].name}为${GONGWEI[i].kin}（约 ${GONGWEI[i].va}），${GONGWEI[i].note}。${lq.palace}。` });
  }
  const shenshaLines = [];
  const td = TIANDE[monthBranchName], yd = YUEDE[monthBranchName];
  const hasGan = g => stemIdx.some(s => STEMS[s] === g);
  if (td && hasGan(td)) shenshaLines.push({ id: 'ss:tiande', text: `【天德贵人】${monthBranchName}月见天干${td}（四柱透出）：可靠度「${SHENSHA_LEVEL.天德贵人}」，主心地仁厚、逢凶有救。` });
  if (yd && hasGan(yd)) shenshaLines.push({ id: 'ss:yuande', text: `【月德贵人】${monthBranchName}月见天干${yd}（四柱透出）：可靠度「${SHENSHA_LEVEL.月德贵人}」，主宽厚包容、贵人暗助。` });
  if (shenshaLines.length) shenshaLines.push({ id: 'ss:caveat', text: SHENSHA_CAVEAT });
  [...tiaoLines, ...bageLines, ...liuqinLines, ...shenshaLines].forEach(push);
  return {
    pillars, stemIdx, branchIdx, stemSS, brMainSS, dayStem, dayXing,
    strength, strong, weak, yongSet, jiSet, yongNote, missing, wxCount,
    dims, lines, combos, relLines, tianyi: ctx.tianyi, wenchang: ctx.wenchang, diaohou: ctx.diaohou,
    tiao, tiaoLines, bageKey, bage, bageLines, liuqinLines, shenshaLines,
    baziYear: pillars.baziYear, gender,
  };
}

// ── 大运步 ──
export function dayunSteps(chart) {
  const { plan } = chart;
  const steps = [{ idx: 0, gz: null, startVa: 1, endVa: plan.startVaYear - 1, pre: true, startYear: chart.birth.y }];
  for (let i = 0; i < plan.dayunStart.length; i++) {
    const startVa = plan.startVaYear + 10 * i;
    steps.push({ idx: i + 1, gz: plan.dayunStart[i], startVa, endVa: startVa + 9, startYear: plan.startYear + 10 * i, pre: false });
  }
  return steps;
}
const stepForVa = (steps, va) => steps.find(s => va >= s.startVa && va <= s.endVa) || steps[steps.length - 1];

// 大运/流年/流月支与命局支关系 → 维度 delta 与事件行（lines 带 dims 定向键，供分维建议过滤）
function branchHits(dyBr, branchIdx, weight, tag) {
  const out = { dims: {}, lines: [] };
  const tagName = tag === 'dy' ? '大运' : tag === 'yr' ? '流年' : '流月';
  for (let i = 0; i < 4; i++) {
    const b = branchIdx[i];
    const hit = type => {
      const m = (POS_DIM_HIT[type] || {})[i] || {};
      for (const [dim, dv] of Object.entries(m)) out.dims[dim] = (out.dims[dim] || 0) + dv * weight;
      return Object.keys(m);
    };
    if (LIUCHONG[dyBr] === b || LIUCHONG[b] === dyBr) {
      const ds = hit('chong');
      out.lines.push({ id: `${tag}:chong:${i}`, dims: ds, text: `${tagName}支${BRANCHES[dyBr]}冲${posName[i]}${BRANCHES[b]}：${ds.length ? dimName(ds[0]) + '等领域易生变动迁转' : '变动之年，出行搬迁增多'}` });
    }
    if (LIUHE[dyBr] === b || LIUHE[b] === dyBr) {
      const ds = hit('he');
      out.lines.push({ id: `${tag}:he:${i}`, dims: ds, text: `${tagName}支${BRANCHES[dyBr]}合${posName[i]}${BRANCHES[b]}：牵引聚合之力进入${['家庭', '事业平台', '婚姻自身', '子女晚景'][i]}领域` });
    }
    if (XING.some(g => g.includes(dyBr) && g.includes(b)) && dyBr !== b) {
      const ds = hit('xing');
      out.lines.push({ id: `${tag}:xing:${i}`, dims: ds, text: `${tagName}支${BRANCHES[dyBr]}刑${posName[i]}${BRANCHES[b]}：${ZHI_REL_TEXTS.xing}` });
    }
    if (HAI.some(x => (x[0] === dyBr && x[1] === b) || (x[1] === dyBr && x[0] === b))) {
      const ds = hit('hai');
      out.lines.push({ id: `${tag}:hai:${i}`, dims: ds, text: `${tagName}支${BRANCHES[dyBr]}害${posName[i]}${BRANCHES[b]}：${ZHI_REL_TEXTS.hai}` });
    }
  }
  return out;
}

export function buildLifeTable(chart, ana, opts = {}) {
  const endVa = opts.endVa || 96;
  const steps = dayunSteps(chart);
  const { branchIdx, dayStem, yongSet, jiSet } = ana;
  const fav = x => (yongSet.includes(x) ? 1 : jiSet.includes(x) ? -0.8 : 0.25);
  const years = [];
  for (let k = 0; k < endVa; k++) {
    const Yk = ana.baziYear + k;
    const va = k + 1, zhou = va - 1;
    const yg = yearGZIndex(Yk);
    const yearGZStr = STEMS[yg.stem] + BRANCHES[yg.branch];
    const yearShi = shiShen(dayStem, yg.stem);
    const step = stepForVa(steps, va);
    const base = { ...ana.dims };
    let dyLines = [];
    // 大运 delta（权重 1.0）
    if (!step.pre) {
      const sg = GZ(step.gz);
      const sw = STEM_WUXING[sg.stem], bw = BRANCH_WUXING[sg.branch];
      for (const d of DIMENSIONS) base[d.id] += 3 * fav(sw) + 3 * fav(bw);
      const dySS = shiShen(ana.dayStem, sg.stem);
      for (const d of DIMENSIONS) { const v = (SS_DIM[d.id] || {})[dySS]; if (v !== undefined) base[d.id] += v * 0.5 * fav(sw); }
      const hits = branchHits(sg.branch, branchIdx, 1.0, 'dy');
      for (const [dim, dv] of Object.entries(hits.dims)) base[dim] += dv;
      const dyGZStr = step.gz;
      dyLines = [{ id: `dy:${step.idx}:intro`, text: `行${dyGZStr}大运（${step.startVa}-${step.endVa}岁）：${WUXING_THEME[bw]}；运干见${dySS}${fav(sw) > 0 ? '（喜用）' : fav(sw) < 0 ? '（忌神，压力运）' : ''}` }, ...hits.lines];
    } else {
      dyLines = [{ id: 'dy:pre', text: `未上运（${step.startVa}-${step.endVa}岁·童蒙限）：人生基调由年柱月柱与家庭环境主导，家长盘重于自身盘` }];
    }
    // 流年 delta（权重 0.6）
    const yFav = fav(STEM_WUXING[yg.stem]), bFav = fav(BRANCH_WUXING[yg.branch]);
    for (const d of DIMENSIONS) base[d.id] += 0.6 * (2 * yFav + 2 * bFav);
    for (const d of DIMENSIONS) { const v = (SS_DIM[d.id] || {})[yearShi]; if (v !== undefined) base[d.id] += v * 0.45 * yFav; }
    const yHits = branchHits(yg.branch, branchIdx, 0.6, 'yr');
    for (const [dim, dv] of Object.entries(yHits.dims)) base[dim] += dv;
    const theme = `${yearGZStr}年：${WUXING_THEME[BRANCH_WUXING[yg.branch]]}；流年干见${yearShi}${yFav > 0 ? '（喜用到位）' : yFav < 0 ? '（忌神临门，压力测试之年）' : ''}。${yHits.lines.map(l => l.text).join('')}`;
    // 四节气季（春=立春~立夏…）
    const bounds = jieBoundaries(Yk);
    const qDefs = [
      { name: '春', jie: [0, 3], season: '木' }, { name: '夏', jie: [3, 6], season: '火' },
      { name: '秋', jie: [6, 9], season: '金' }, { name: '冬', jie: [9, 12], season: '水' },
    ];
    const quarters = qDefs.map(q => {
      const qs = { ...base };
      const monthsGZ = [], evLines = [];
      for (let ji = q.jie[0]; ji < q.jie[1]; ji++) {
        const mgz = monthGZOf(yg.stem, ji);
        monthsGZ.push(mgz);
        const mg = GZ(mgz);
        const mw = STEM_WUXING[mg.stem], mbw = BRANCH_WUXING[mg.branch];
        for (const d of DIMENSIONS) qs[d.id] += 0.5 * (fav(mw) + fav(mbw));
        const mSS = shiShen(dayStem, mg.stem);
        for (const d of DIMENSIONS) { const v = (SS_DIM[d.id] || {})[mSS]; if (v !== undefined) qs[d.id] += v * 0.25 * fav(mw); }
        const mh = branchHits(mg.branch, branchIdx, 0.5, 'mo');
        for (const [dim, dv] of Object.entries(mh.dims)) qs[dim] += dv;
        for (const l of mh.lines) evLines.push(l);
      }
      for (const d of DIMENSIONS) qs[d.id] += 2.5 * fav(q.season); // 季令旺衰
      const out = {};
      for (const d of DIMENSIONS) {
        const score = clamp(qs[d.id]);
        const band = score >= 70 ? 'hi' : score >= 40 ? 'mid' : 'lo';
        const sugg = dimSugg(d.id, dyLines, evLines, score, band, `${q.name}季`, ana);
        out[d.id] = { score, band, sugg };
      }
      const jie0 = bounds[q.jie[0]].solar, jie3 = q.jie[1] < 12 ? bounds[q.jie[1]].solar : jieBoundaries(Yk + 1)[0].solar;
      return {
        name: q.name, monthsGZ,
        solar: `${jie0.getMonth() + 1}/${jie0.getDay()}~${jie3.getMonth() + 1}/${jie3.getDay()}`,
        season: q.season,
        dims: out, evLines: evLines.slice(0, 6),
      };
    });
    const out = {};
    for (const d of DIMENSIONS) {
      const score = clamp(base[d.id]);
      const band = score >= 70 ? 'hi' : score >= 40 ? 'mid' : 'lo';
      out[d.id] = { score, band, sugg: dimSugg(d.id, dyLines, yHits.lines, score, band, `${yearGZStr}年`, ana) };
    }
    const stage = AGE_STAGES.find(s => va >= s.va[0] && va <= s.va[1]) || AGE_STAGES[AGE_STAGES.length - 1];
    years.push({
      lunarYear: Yk, ganzhi: yearGZStr, va, zhou, yearShi,
      dayun: step.pre ? { pre: true, range: [step.startVa, step.endVa] } : { gz: step.gz, range: [step.startVa, step.endVa], startYear: step.startYear },
      theme, stage, dims: out, quarters,
    });
  }
  return { baziYear: ana.baziYear, steps, years };
}

// 每维建议组装：规则行（去重）+ 档位兜底（不漏）
function dimSugg(dimId, dyLines, evLines, score, band, scope, ana) {
  const sugg = [];
  const seen = new Set();
  const add = l => { if (l && !seen.has(l.id) && seen.add(l.id)) sugg.push({ id: l.id, text: l.text }); };
  // 1) 命局层：该维判词行
  for (const l of ana.lines) if (l.id.startsWith('dim:' + dimId + ':')) add(l);
  // 2) 组合判词挂载到相关维
  for (const c of ana.combos) if (c.dims && c.dims[dimId]) add({ id: `qc:${c.id}:${dimId}`, text: `【${c.name}】${c.text}` });
  // 3) 大运层：intro 行通用；事件行按 dims 定向过滤
  for (const l of dyLines) if (!l.dims || l.dims.includes(dimId)) add(l);
  // 4) 流年/流月事件行（定向过滤）
  for (const l of evLines) if (!l.dims || l.dims.includes(dimId)) add(l);
  // 5) 档位兜底（保证每维必有建议）
  add({ id: `band:${dimId}:${band}`, text: `[${scope}${score >= 70 ? '·旺' : score >= 40 ? '·平' : '·弱'}] ${BAND_ADVICE[dimId][band]}` });
  return sugg;
}

export function fullReport(input, opts = {}) {
  const chart = createChart(input);
  const ana = analyze(chart);
  const table = buildLifeTable(chart, ana, opts);
  return { input, chart, ana, table };
}
