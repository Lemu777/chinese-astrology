// reasoning.mjs —— 证据驱动推理解释层。
// 核心原则（与旧 narrative.mjs 的根本区别）：
//   旧：档位(分数段) → 固定话术槽 → 拼装（同一档位永远同一句 = 模板化）
//   新：具体证据单元 → 匹配推理规则 → 每条结论带 claim/evidence/reasoning/confidence
//
// 设计契约：
//   1. 不产生新算法、不改排盘与评分；只消费 evidence.mjs 的证据单元 + 引擎上下文。
//   2. 每条结论可追溯到具体证据（引用 evidence.id）与推导过程（人话）。
//   3. 证据强度聚合为置信度；吉凶冲突显式呈现而非抹平。
//   4. 结论按"具体人事"组织，而非按"维度档位"组织。

import { DIM_IDS } from './evidence.mjs';
import { lookupSihuaRule, SIHUA_RULES } from './rules.mjs';

const DIM_NAMES = {
  career: '事业工作', wealth: '钱财进出', love: '感情婚姻', family: '家宅亲人',
  health: '身体健康', study: '学业进修', social: '人际社交', mind: '心境精神',
};

// 流派归属：把证据出处映射到可核验的流派/典籍，用于「流派验证」展示。
function traditionOf(ref = {}) {
  const s = (ref.source || '') + ' ' + (ref.tier || '');
  if (/紫微/.test(s)) {
    if (/四化/.test(s)) return '中州派·四化';
    if (/格局/.test(s)) return '三合派·格局';
    return '三合派·《紫微斗数全书》';
  }
  if (/穷通宝鉴|调候/.test(s)) return '《穷通宝鉴》调候';
  if (/子平真诠|格局/.test(s)) return '《子平真诠》格局';
  if (/渊海子平/.test(s)) return '《渊海子平》';
  if (/六亲/.test(s)) return '《三命通会》六亲';
  if (/神煞/.test(s)) return '神煞（民俗参考）';
  if (/刑冲|流月|流年|十神/.test(s)) return '子平/盲派·十神宫位';
  return ref.tier === 'classic' ? '典籍原文' : '通行整理本';
}

// ── 推理规则库（RULE）──
// 每条规则：{ id, when(evidence, ctx) -> bool, build(evidence, ctx) -> conclusion }
// conclusion: { claim, reasoning, confidence, evidenceRefs:[{text,source,tier,polarity}], tag }
// 规则的 when 是"证据模式匹配"，不是"分数阈值"——这是去模板化的关键。

// 规则 1：四化落宫的"星-化-宫"三元组 → 具体人事结论
// 这是紫微断事的核心：什么星、化什么、落哪个宫，三者决定发生什么事。
const SIHUA_STAR_PLAIN = {
  天同: '情绪与享受', 天机: '计划与变动', 文昌: '文书契约考试', 廉贞: '感情与原则',
  太阴: '财务与内务', 巨门: '口舌与专业表达', 太阳: '名声与男性长辈', 武曲: '钱财与执行',
  紫微: '主导权与体面', 天梁: '荫庇与监察', 贪狼: '欲望与人缘', 七杀: '决断与风险',
  破军: '变动与革新', 天府: '库藏与守成', 天相: '协调与背书',
};
const SIHUA_PALACE_PLAIN = {
  命宫: '你这个人和整体状态', 兄弟: '同辈合伙与同事', 夫妻: '感情与婚姻', 子女: '孩子与主导的项目',
  财帛: '现金流与赚钱方式', 疾厄: '身体状态', 迁移: '外出与发展环境', 仆役: '朋友圈与人际',
  官禄: '事业与工作', 田宅: '家宅与不动产', 福德: '精神享受与福气', 父母: '长辈与文书制度',
};
// 宫名去重：'命宫' 不再拼成 '命宫宫'
const palName = n => (!n ? n : (n.endsWith('宫') ? n : n + '宫'));

// 化性作用：{P} 占位符替换为落宫白话，生成自包含的断语（不再是缺宾语的"把X带到"）。
const MUT_VERB = {
  禄: { pos: '把机会和资源带到{P}，顺势可有进益', neg: '让{P}变得活跃，也容易分心' },
  权: { pos: '把主导权和责任压到{P}，扛住就能出头', neg: '让{P}压力变大，容易与人较劲' },
  科: { pos: '给{P}带来名声、文书与贵人', neg: '让{P}看似体面、实则发虚' },
  忌: { pos: '把必须处理的功课摆到{P}', neg: '给{P}埋下阻滞、口舌与损耗' },
};

function parseSihuaEvidence(e) {
  // 从 "2月（辛卯月）文昌化忌入财帛宫：契约票据出错..." 提取 星/化/宫
  const m = e.text.match(/([一-龥]{1,3})化([禄权科忌])入(?:本命)?([一-龥]{1,3})宫/);
  if (!m) return null;
  // 宫名可能是「命宫」被截成「命」，补回「宫」字以便查表
  let palace = m[3];
  if (palace === '命') palace = '命宫';
  return { star: m[1], mut: m[2], palace };
}

// 规则 1：流月/流年四化 → 具体人事
const ruleSihua = {
  id: 'sihua-trigger',
  applies(e) { return (e.kind === 'month-mutagen' || e.kind === 'year-mutagen') && parseSihuaEvidence(e); },
  build(e) {
    const p = parseSihuaEvidence(e);
    const palacePlain = SIHUA_PALACE_PLAIN[p.palace] || p.palace;
    const isBad = p.mut === '忌';
    const detail = e.text.replace(/^.*?：/, '').replace(/[；;].*$/, '').trim();
    // 优先查具体化规则库（星×化×宫→具体人事+应对），这是去模板化的核心
    const rule = lookupSihuaRule(p.star, p.mut, p.palace);
    let claim, reasoning, action;
    if (rule) {
      claim = rule.claim;
      action = rule.action || '';
      reasoning = `${p.star}化${p.mut}落${palName(p.palace)}（${palacePlain}）→ ${rule.claim}${rule.caveat ? '；前提：' + rule.caveat : ''}`;
    } else {
      // 兜底必须用活三张星性表：星性 × 化性 × 落宫，生成自包含人话。
      // 绝不能再退化成"X引动这一块"这种无信息量的裸断语。
      const starRule = lookupSihuaRule(p.star, p.mut, '__none__'); // 仅忌星有古诀 caveat
      const starNature = SIHUA_STAR_PLAIN[p.star];                 // 星性白话（如"计划与变动"）
      const mutEffect = MUT_VERB[p.mut][posOrNeg(isBad)].replace('{P}', palacePlain);
      // 有古诀 caveat 就用它的具体断语；否则用星性表拼装的完整句
      let baseClause;
      if (starRule?.claim) {
        baseClause = starRule.claim;
      } else if (starNature) {
        baseClause = `${p.star}主${starNature}，${mutEffect}`;
      } else {
        // 星性表里也没有的杂曜（左辅右弼擎羊等）：给通用但带落宫语境的断语
        baseClause = `${p.star}${mutEffect}`;
      }
      // baseClause 已自带落宫白话，不再前置宫名，避免"朋友圈与人际：左辅给朋友圈与人际…"重复
      if (isBad) {
        claim = starRule?.claim ? `${palacePlain}要留心：${baseClause}` : `要留心：${baseClause}`;
        action = starRule?.action || '事前问清、写下凭据、留好记录，把可能的坑变成提前的功课';
      } else {
        claim = starRule?.claim ? `${palacePlain}：${baseClause}` : baseClause;
        action = starRule?.action || `${starNature ? starNature + '方面' : ''}顺势推进，别让机会停在想法里`;
      }
      reasoning = `${p.star}化${p.mut}落${palName(p.palace)}（${palacePlain}）→ ${baseClause}${detail ? '；引擎断语：' + detail : ''}${starRule?.caveat ? '；前提：' + starRule.caveat : ''}`;
    }
    return {
      claim, action, reasoning, confidence: e.weight * (rule?.tier === 'classic' ? 1 : 0.85),
      tag: p.mut, evidenceRefs: [{ text: e.text, source: e.source, tier: rule?.tier || e.tier, polarity: e.polarity, kindHint: e.kind }],
    };
  },
};
function posOrNeg(isBad) { return isBad ? 'neg' : 'pos'; }

// 规则 2：诸星问答论原文（星在宫） → 直接引典籍的具体断语
const ruleStarPalace = {
  id: 'classic-star-palace',
  applies(e) { return e.kind === 'star-palace'; },
  build(e) {
    return {
      claim: e.text.slice(0, 120),
      reasoning: `《紫微斗数全书·诸星问答论》原文断语（古籍级）：${e.text.slice(0, 90)}`,
      confidence: e.weight,
      tag: 'classic',
      evidenceRefs: [{ text: e.text, source: e.source, tier: 'classic', polarity: e.polarity }],
    };
  },
};

// 规则 3：格局组合（八字） → 命局底色
const ruleCombo = {
  id: 'bazi-combo',
  applies(e) { return e.kind === 'combo'; },
  build(e) {
    const name = (e.text.match(/【([^】]+)】/) || [])[1] || '格局';
    const detail = e.text.replace(/^【[^】]+】/, '');
    return {
      claim: `${name}：${detail.slice(0, 90)}`,
      reasoning: `${e.source}——${detail.slice(0, 70)}（此为命局底色，行运引动时应验更明显）`,
      confidence: e.weight, tag: 'base',
      evidenceRefs: [{ text: e.text, source: e.source, tier: e.tier, polarity: e.polarity, kindHint: e.kind }],
    };
  },
};

// 规则 4：刑冲合害（八字流月/流年） → 具体事件
const ruleFlow = {
  id: 'bazi-flow',
  applies(e) { return e.kind === 'flow'; },
  build(e) {
    return {
      claim: e.text.slice(0, 100),
      reasoning: `${e.source}——${e.text.slice(0, 80)}`,
      confidence: e.weight, tag: e.polarity < 0 ? 'caution' : 'chance',
      evidenceRefs: [{ text: e.text, source: e.source, tier: e.tier, polarity: e.polarity, kindHint: e.kind }],
    };
  },
};

// 规则 5：八字「十神 × 柱位」证据 —— 具体到"哪一柱的什么十神"
// 这是八字最具具体性的证据：柱位决定它管哪段人生/哪个领域，十神决定什么事。
const PILLAR_SCOPE = {
  年柱: '早年与祖业底色', 月柱: '父母兄弟、事业门户与青年期',
  日柱: '本人与配偶（夫妻宫）', 时柱: '子女晚辈与晚年归宿',
};
const ruleShishenPillar = {
  id: 'bazi-shishen-pillar',
  applies(e) { return e.kind === 'shishen-pillar'; },
  build(e) {
    const scope = PILLAR_SCOPE[e.pillar] || e.pillar;
    const body = e.text.replace(/^[^｜|]*[｜|]/, '').trim();
    return {
      claim: body,
      reasoning: `${e.pillar}见${e.shishen}——${scope}：${body}`,
      action: '',
      confidence: e.weight, tag: 'base',
      evidenceRefs: [{ text: e.text, source: e.source, tier: e.tier, polarity: e.polarity, kindHint: e.kind }],
    };
  },
};

const RULES = [ruleSihua, ruleStarPalace, ruleCombo, ruleShishenPillar, ruleFlow];

/**
 * 对一个维度的证据集合做推理，输出结论列表（每条可追溯）。
 * @param {Array} evidences evidence.mjs 的证据单元
 * @param {object} ctx 引擎上下文
 */
export function reasonDimension(evidences = [], ctx = {}) {
  const conclusions = [];
  const seen = new Set();
  // 按证据强度降序，让最硬的证据先形成结论
  const sorted = [...evidences].sort((a, b) => b.weight - a.weight);
  for (const e of sorted) {
    for (const rule of RULES) {
      if (!rule.applies(e)) continue;
      const c = rule.build(e, ctx);
      if (!c) continue;
      const key = (c.claim || '').slice(0, 30);
      if (seen.has(key)) continue;
      seen.add(key);
      conclusions.push(c);
      break; // 一条证据只走一条规则（第一条匹配的规则最优）
    }
  }

  // ── 机制①：多信号门槛 + 置信度分级（mingli-skills）──
  // 同一方向（吉/凶）的独立证据数决定该方向结论的置信等级。
  // 孤证不得下强结论——这是破"模板断言"与"孤证定论"的关键。
  const corroborate = (c) => {
    const dir = c.evidenceRefs[0]?.polarity;
    // 数同向、且来源不同的独立证据（同来源不算独立信号）
    const sources = new Set();
    let n = 0;
    for (const e of evidences) {
      const ep = e.polarity;
      if (dir !== 0 && ep === dir && !sources.has(e.source)) {
        sources.add(e.source); n++;
      }
    }
    c.signalCount = n;
    c.level = n >= 3 ? '强' : n === 2 ? '中' : '弱';
    // 基线置信度按信号数缩放：孤证压到 0.4 以下，禁止断言口吻
    c.confidence = Math.min(1, c.confidence * (n >= 3 ? 1 : n === 2 ? 0.8 : 0.5));
    if (n < 2) c.weakSignal = true; // 下游叙述层必须用"可能/留意"措辞
    // 流派验证：结论由哪些流派的证据共同支持（多流派同向 = 更硬）
    const traditions = [...new Set((c.evidenceRefs || []).map(traditionOf))];
    c.traditions = traditions;
    return c;
  };
  conclusions.forEach(corroborate);

  // 置信度降序
  conclusions.sort((a, b) => b.confidence - a.confidence);
  return conclusions;
}

/**
 * 机制②+③：密度分级 + 宁缺勿凑。
 * 判断某维本季是否值得深析：
 *   - 无任何具体引动证据 → 返回 null（宁缺勿凑，合并跳过）
 *   - 仅孤证 → 'brief'（一句话提醒，不展开推理链）
 *   - ≥2 独立信号 → 'full'（深析，带推理链与出处）
 */
export function densityOf(evidences = [], conclusions = []) {
  const concrete = evidences.filter(e => e.kind !== 'band' && e.kind !== 'strength');
  if (!concrete.length) return { level: 'none', reason: '本季此维无明确星曜/干支引动' };
  const maxSignals = conclusions.length ? Math.max(...conclusions.map(c => c.signalCount || 1)) : 1;
  if (maxSignals >= 2) return { level: 'full', reason: `${maxSignals} 个独立信号同向` };
  return { level: 'brief', reason: '仅单一信号，作简要提示' };
}

/**
 * 把结论列表聚合成一段"讲人话"的推理叙述。
 * 与旧版最大区别：每段话都挂在具体证据/结论上，而非档位套话。
 */
export function narrateFromConclusions(dim, conclusions = [], ctx = {}) {
  if (!conclusions.length) return '';
  const lines = [];
  const good = conclusions.filter(c => (c.tag === '禄' || c.tag === '权' || c.tag === '科' || c.evidenceRefs[0]?.polarity > 0));
  const bad = conclusions.filter(c => (c.tag === '忌' || c.tag === 'caution' || c.evidenceRefs[0]?.polarity < 0));
  const base = conclusions.filter(c => c.tag === 'base' || c.tag === 'classic');
  const name = DIM_NAMES[dim] || dim;

  if (base.length) {
    lines.push(`**${name}的底层底色**：${base[0].claim}`);
  }
  // 弱信号用"可能/留意"措辞，强信号才用确定语气（宁缺勿凑）
  const hedge = c => c.weakSignal ? '（单一信号，供参考）' : '';
  // 重复引动：同一组合再次出现时降级为一句，不复读整段
  const brief = c => (c.repeat && c.repeat > 1)
    ? `${c.claim.split('：').slice(-1)[0].slice(0, 30)}（本盘面反复引动，仍需留意）`
    : null;
  const show = c => {
    const b = brief(c);
    if (b) return { text: b, action: '' };
    return { text: c.claim + hedge(c), action: c.action || '' };
  };
  if (good.length) {
    const g0 = show(good[0]);
    lines.push(`**这季${name}的有利面**：${g0.text}。`);
    if (g0.action) lines.push(`→ 建议：${g0.action}`);
    if (good[1]) {
      const g1 = show(good[1]);
      lines.push(`同时，${g1.text}${g1.action ? '——' + g1.action : ''}。`);
    }
  }
  if (bad.length) {
    const b0 = show(bad[0]);
    lines.push(`**要留意的**：${b0.text}。`);
    if (b0.action) lines.push(`→ 建议：${b0.action}`);
    if (bad[1]) {
      const b1 = show(bad[1]);
      lines.push(`另外，${b1.text}${b1.action ? '——' + b1.action : ''}。`);
    }
  }
  if (!good.length && !bad.length) {
    lines.push(`${name}这季没有强烈的星曜引动，${base.length ? base[0].claim : '按部就班即可'}。`);
  }
  // 可追溯：附推理出处（调研要求"每条结论可回答从哪宫哪星哪层推出"）
  const top = [...good, ...bad].filter(c => c.reasoning).slice(0, 2);
  if (top.length) {
    lines.push(`<sub>依据：${top.map(c => c.reasoning).join('；')}</sub>`);
  }
  return lines.join('\n');
}

/**
 * 生成可追溯附录：列出本季所有结论的证据来源，供"为什么这么说"查询。
 */
export function traceability(conclusions = []) {
  return conclusions.map(c => ({
    claim: c.claim,
    confidence: Number(c.confidence.toFixed(2)),
    traditions: c.traditions || [],
    evidence: c.evidenceRefs.map(r => `[${r.tier}/${r.source}] ${r.text.slice(0, 70)}`),
    reasoning: c.reasoning,
  }));
}
