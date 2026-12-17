// evidence_narrative.mjs —— 证据驱动版季度叙述（替代 narrative.mjs 的模板填槽）。
// 接口与 narrateQuarter 一致，便于在 quarter-book.mjs 中切换对照。
//
// 核心设计（来自三路调研共识）：
//   1. 结论来自「证据单元→推理规则→具体结论」，不是档位套话。
//   2. 每条结论可追溯到盘面证据（证据三元组：宫位+星曜+时间层）。
//   3. 变化优先：流月四化在十二个月里循环，只罗列"本季有什么"必然复读；
//      因此以"相对上一季多了什么/少了什么"为主线，才是真正逐季有用。
//   4. 密度分级：只在"当季有新引动"时展开；无新引动则明说"延续中"。
//   5. 宁缺勿凑 + 孤证降级：无明显信号就直说，不硬凑结论。

import { collectQuarterEvidence, DIM_IDS } from './evidence.mjs';
import { reasonDimension, densityOf, narrateFromConclusions, traceability } from './reasoning.mjs';

const DIM_NAMES = {
  career: '事业工作', wealth: '钱财进出', love: '感情婚姻', family: '家宅亲人',
  health: '身体健康', study: '学业进修', social: '人际社交', mind: '心境精神',
};
const SEASON_OPEN = { 春: '开春这季', 夏: '入夏这季', 秋: '入秋这季', 冬: '入冬这季' };
const MAX_FULL_DIMS = 2;       // 每季最多展开几个维度
const MAX_CLAIMS_PER_DIM = 2;  // 每维最多几条结论
// 正文门槛：低于此置信度或仅单一信号（孤证）的结论不进正文，统一收入书末附录。
const CONF_MIN = 0.40;
const isLowConf = c => !!c.weakSignal || (c.confidence ?? 0) < CONF_MIN;

// ── 人生阶段语境层 ──
// 同一个"星×化×落宫"信号，在童年/青年/中年/老年的落点与建议完全不同。
// 这是去除"跨十年文字逐字复读"的关键：让相同引动在三段人生里被译为不同的现实抓手。
// 依据：八字 AGE_STAGES（童蒙→高寿）与紫微大限"童限/青壮/中年/老年"的分段共识。
const LIFE_PHASES = [
  { upto: 5,  key: 'child',  lens: '养育与安全感', redirect: '这一信号主要体现在家庭氛围、照护方式与身体发育上，别当成学业成绩来看' },
  { upto: 13, key: 'teen',   lens: '学习习惯与兴趣', redirect: '把它当作发现兴趣、养成习惯的线索，重在过程不重在结果' },
  { upto: 20, key: 'youth',  lens: '升学与自我认同', redirect: '可用来辅助专业与方向选择，避免纯从众或随大流' },
  { upto: 27, key: 'startup',lens: '立业与试错', redirect: '正是试错成本低的窗口，可拿小成本去验证这条线索' },
  { upto: 34, key: 'family', lens: '成家与深耕', redirect: '把这条线索落到事业深耕或关系磨合上，注意精力分配' },
  { upto: 44, key: 'career', lens: '事业巅峰与双线责任', redirect: '可放大成事业机会，同时兼顾父母养老与子女教育' },
  { upto: 54, key: 'midlife',lens: '转型与身体转折', redirect: '用来布局第二曲线或调整节奏，体检与调适别忽略' },
  { upto: 67, key: 'retire', lens: '退休过渡与兴趣', redirect: '转向兴趣与社群，财务趋保守，帮衬晚辈但守住边界' },
  { upto: 81, key: 'senior', lens: '健康与心安', redirect: '落在慢病管理、规律作息与社交连接上，财产与照护早安排' },
  { upto: 999,key: 'elder',  lens: '生活质量与传承', redirect: '以舒适、陪伴与心境安定为先，回顾与传承胜过进取' },
];
function lifePhase(age) {
  const a = Number.isFinite(age) ? age : 30;
  return LIFE_PHASES.find(p => a <= p.upto) || LIFE_PHASES[LIFE_PHASES.length - 1];
}
// 给一条具体结论打上简短阶段标签（完整解释放在每季唯一的 stageLine，避免同段复读整句）。
// 标签随人生阶段变，使跨十年复现的同一四化在正文里也带上不同注记。
const PHASE_TAG = { child: '养育期', teen: '少年期', youth: '升学定向', startup: '立业试错', family: '成家深耕', career: '事业盛期', midlife: '转型期', retire: '退休过渡', senior: '颐养期', elder: '高寿期' };
function stageFlavor(claim, action, phase) {
  if (!claim) return '';
  return `${claim}〔${PHASE_TAG[phase.key] || phase.lens}〕`;
}

/**
 * 证据驱动叙述。ctx 与旧 narrateQuarter 相同（须跨季复用同一对象以记住底色与上一季引动）。
 */
export function narrateQuarterEvidence(ctx) {
  const { zy, by, zq, bq, qi, qdims, sorted, child, seasonName, lifeAge, stageAdvice } = ctx;
  const phase = lifePhase(lifeAge);

  // ── 1) 提取本季证据并推理 ──
  const byDim = collectQuarterEvidence(ctx);
  const reasons = {}, densities = {};
  for (const d of DIM_IDS) {
    const evid = byDim[d] || [];
    reasons[d] = reasonDimension(evid, ctx);
    densities[d] = densityOf(evid, reasons[d]);
  }

  // ── 2) 区分"当季引动"与"一生不变的底色" ──
  const FLOW_KINDS = new Set(['month-mutagen', 'year-mutagen']);
  const isFlow = c => FLOW_KINDS.has(c.evidenceRefs[0]?.kindHint);
  const seenBase = ctx.__seenBase || (ctx.__seenBase = new Set());
  const flowCons = d => (reasons[d] || []).filter(isFlow);
  const baseCons = d => (reasons[d] || []).filter(c => !isFlow(c));

  // ── 3) 与上一季比较：本季"新出现"的引动 = 只讲变化 ──
  const prevKeys = ctx.__prevFlowKeys || (ctx.__prevFlowKeys = new Set());
  const curKeys = new Set();
  const noveltyRaw = d => flowCons(d).filter(c => {
    const k = (c.evidenceRefs[0]?.text || '').slice(0, 26);
    curKeys.add(k);
    return !prevKeys.has(k);
  });
  // 置信度闸门：高置信度进正文，低置信度/孤证只进附录
  const novelty = d => noveltyRaw(d).filter(c => !isLowConf(c));
  const novelLow = d => noveltyRaw(d).filter(c => isLowConf(c));
  const novelAll = DIM_IDS.flatMap(d => novelty(d).map(c => ({ d, c })));
  const lowConfidence = [];
  for (const d of DIM_IDS) {
    for (const c of novelLow(d)) {
      lowConfidence.push({
        dim: DIM_NAMES[d], claim: c.claim, action: c.action || '',
        confidence: Number((c.confidence ?? 0).toFixed(2)),
        reason: c.weakSignal ? '单一信号（孤证）' : '置信度低于正文门槛 ' + CONF_MIN,
        evidence: (c.evidenceRefs || []).map(r => r.text).slice(0, 2),
      });
    }
  }
  const stillFlow = DIM_IDS.flatMap(d => flowCons(d).filter(c => !isLowConf(c)).map(c => ({ d, c })));

  // ── 4) 本季主线：有新引动的维度优先，否则按证据强度 ──
  const novelDims = [...new Set(novelAll.map(x => x.d))];
  const ranked = [...DIM_IDS].sort((a, b) => {
    const na = novelDims.includes(a) ? 1 : 0, nb = novelDims.includes(b) ? 1 : 0;
    if (na !== nb) return nb - na;
    const sa = reasons[a].reduce((x, c) => x + c.confidence, 0);
    const sb = reasons[b].reduce((x, c) => x + c.confidence, 0);
    return sb - sa || (qdims[b].blended - qdims[a].blended);
  });
  const lead = ranked[0];
  const leadNovel = novelty(lead);

  // ── 5) 组装 ──
  const leadClause = leadNovel.length
    ? (leadNovel[0].claim.length > 48 ? leadNovel[0].claim.slice(0, 46) + '…' : leadNovel[0].claim)
    : null;

  let opening;
  if (novelAll.length) {
    // 引动句若自带"要留心："，改用逗号衔接，避免出现"有新引动：要留心："双重冒号
    const tail = leadClause && leadClause.startsWith('要留心：')
      ? '，' + leadClause
      : (leadClause ? '：' + leadClause : '');
    opening = `${SEASON_OPEN[seasonName] || '这季'}，${DIM_NAMES[lead]}有新引动${tail}。`;
  } else if (stillFlow.length) {
    opening = `${SEASON_OPEN[seasonName] || '这季'}，没有新的星曜引动——上一季那条线索还在延续。`;
  } else if (lowConfidence.length) {
    opening = `${SEASON_OPEN[seasonName] || '这季'}，只有弱信号（单一来源或置信度不足），已移入书末附录，正文不作断言。`;
  } else {
    opening = `${SEASON_OPEN[seasonName] || '这季'}，盘面无明显星曜引动，${child ? '按养育节奏走即可' : '按既定节奏稳步推进即可'}。`;
  }

  const storyParts = [];
  const expandDims = novelDims.length ? novelDims.slice(0, MAX_FULL_DIMS) : [];
  for (const d of expandDims) {
    const ns = novelty(d).slice(0, MAX_CLAIMS_PER_DIM);
    // 同一个引动在不同人生阶段落到不同现实抓手——用阶段语境改写主线结论，
    // 这样跨十年复现的相同四化会读出不同的建议（去"逐字复读"的关键）。
    const staged = ns.map(c => ({ ...c, claim: stageFlavor(c.claim, c.action, phase) }));
    const part = narrateFromConclusions(d, staged, ctx);
    if (part) storyParts.push(part);
    // 底色首次提示（一生一次）；同样受置信度闸门约束，低置信只进附录
    const b = baseCons(d)[0];
    if (b && !seenBase.has(d + ':' + b.claim.slice(0, 16))) {
      seenBase.add(d + ':' + b.claim.slice(0, 16));
      if (isLowConf(b)) {
        lowConfidence.push({
          dim: DIM_NAMES[d], claim: b.claim, action: b.action || '',
          confidence: Number((b.confidence ?? 0).toFixed(2)),
          reason: b.weakSignal ? '单一信号（孤证）' : '置信度低于正文门槛 ' + CONF_MIN,
          evidence: (b.evidenceRefs || []).map(r => r.text).slice(0, 2),
        });
      } else {
        storyParts.push(`> 底色：${b.claim}`);
      }
    }
  }
  // 每季一条阶段化落点：把本季主线接到"眼下这个年纪最该关心什么"，
  // 并结合八字大运阶段建议。这条随年龄变，即使星化相同也不会逐字重复。
  const firstNovel = novelAll[0];
  if (firstNovel) {
    // 阶段语境(随年龄分段) + 本季独有落点(流年干支 + 主线维度 + 当季引动)，
    // 双重变量确保同一阶段内跨年复现的相同四化也不会逐字复读。
    const flowGZ = by?.ganzhi || zy?.ganzhi || '';
    const hook = firstNovel.c.claim.replace(/要留心：/, '').slice(0, 18);
    const stageLine = `${flowGZ ? flowGZ + '年，' : ''}放到你现在这个年纪（${phase.lens}）：${phase.redirect}` +
      `。这季具体落在【${DIM_NAMES[firstNovel.d]}】——${hook}` +
      (stageAdvice ? `；阶段提醒：${stageAdvice}` : '');
    storyParts.push(`> ${stageLine}`);
  }
  // 没有新引动：说明延续的是什么，而非罗列全部
  if (!expandDims.length && stillFlow.length) {
    const first = stillFlow[0];
    storyParts.push(`**延续中的线索**：${DIM_NAMES[first.d]}——${first.c.claim.slice(0, 60)}。${first.c.action ? '→ 建议：' + first.c.action : ''}`);
    const cont = stillFlow.slice(1, 3).map(x => `${DIM_NAMES[x.d]}：${x.c.claim.slice(0, 40)}`);
    if (cont.length) storyParts.push(`同时仍在起作用：${cont.join('；')}。`);
  }
  if (!storyParts.length) {
    storyParts.push(child
      ? '这季以稳定陪伴和作息为主，没有特别的禀赋引动需要放大。'
      : '这季各维度都没有新的引动，把注意力放在日常质量上就好。');
  }

  // 一句话提醒：具体建议 + 阶段化落点，避免跨十年复读同一句 action
  const strongest = leadNovel[0] || flowCons(lead)[0];
  const baseFocus = strongest?.action
    ? strongest.action
    : child ? '保持稳定作息与陪伴，比任何额外安排都重要'
      : '没有新信号时，守住睡眠与现金流，避免过度反应';
  const focus = `${baseFocus}（当下重心：${phase.lens}）`;

  // 行动清单：只取"新引动"的 action
  const priority = [], caution = [];
  for (const { c } of novelAll) {
    if (!c.action) continue;
    const good = c.evidenceRefs[0]?.polarity > 0;
    const arr = good ? priority : caution;
    if (arr.length < 3 && !arr.includes(c.action)) arr.push(c.action);
  }
  if (!priority.length) priority.push('本季无新的有利引动，按既定节奏推进即可，不需额外加码。');
  if (!caution.length) caution.push('无新的风险引动；维持既有核对与记录习惯即可。');

  // 健康提醒
  let healthNote = '';
  const hn = novelty('health').filter(c => c.evidenceRefs[0]?.polarity < 0);
  if (hn.length) healthNote = `健康信号：${hn[0].claim}${hn[0].action ? '——' + hn[0].action : ''}`;

  // 可追溯附录
  const trace = [];
  for (const d of expandDims) {
    for (const t of traceability(novelty(d)).slice(0, 2)) trace.push({ dim: DIM_NAMES[d], ...t });
  }

  // 下一季比较用：只保留【本季】引动 key，实现真正的"相对上一季变化"。
  // 旧实现用历史累积并集，导致某引动一旦出现就永远算旧，后期 90%+ 季度被误判为"延续"。
  ctx.__prevFlowKeys = new Set(curKeys);

  return {
    opening, story: storyParts.join('\n\n'), focus, priority, caution, healthNote,
    trace, densities, lead: DIM_NAMES[lead],
    lowConfidence,
    plainPalace: '', plainMut: [], dzPlain: '', dyPlain: '',
  };
}
