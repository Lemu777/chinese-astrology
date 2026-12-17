// evidence.mjs —— 证据提取层：把两个引擎散落的结构化输出，归一成统一的「证据单元」。
// 设计契约：
//   1. 只做提取与归一，不做任何推断、不产生结论（推断交给 reasoning.mjs）。
//   2. 每条证据必带 source（可追溯到引擎的哪个字段/典籍）与 tier（可信度等级）。
//   3. polarity: +1 吉 / -1 凶 / 0 中性；weight: 证据强度（用于推理层聚合）。
//   4. 不修改任何引擎，纯函数消费 fullReport 的公开输出。
//
// 证据单元 schema:
//   { dim, kind, text, source, tier, polarity, weight }
//   dim      : 八维之一 career/wealth/love/family/health/study/social/mind
//   kind     : 证据类型（见 KIND 枚举，决定推理规则如何消费）
//   text     : 口语化/原始证据文本
//   source   : 出处（引擎字段 + 典籍），如 "紫微·流年四化" / "八字·渊海子平"
//   tier     : 'classic'(古籍原文) | 'modern'(近现代整理) | 'engine'(引擎计算) | 'folk'(民俗参考)
//   polarity : +1 / -1 / 0
//   weight   : 0~1

export const DIM_IDS = ['career', 'wealth', 'love', 'family', 'health', 'study', 'social', 'mind'];

// 四化吉凶（落宫断语的倾向）：禄权科偏吉、忌偏凶；但要看具体星性与宫位，这里给基础极性
const MUT_POLARITY = { 禄: 1, 权: 1, 科: 1, 忌: -1 };

// 从一段文本里猜 polarity（保守：只在明确吉凶词时判定）
function polarityOf(text, fallback = 0) {
  if (/化忌|口舌|是非|破财|波折|灾|病|损|害|刑|克|凶|小心|防变|谨慎|操劳|孤|败/.test(text)) return -1;
  if (/化禄|化权|化科|得财|得名|贵人|助|吉|利|成|发达|进财|荣显|富贵|顺遂/.test(text)) return 1;
  return fallback;
}

// 从 sugg 的 id 判断证据类型
function kindOf(id = '') {
  if (id.startsWith('sp:')) return 'star-palace';      // 诸星问答论·星在宫
  if (id.startsWith('natal:')) return 'natal-mutagen';  // 生年四化
  if (id.startsWith('y:')) return 'year-mutagen';       // 流年四化
  if (id.startsWith('q:')) return 'month-mutagen';      // 流月四化
  if (id.startsWith('yp:')) return 'year-palace';       // 流年命宫
  if (id.startsWith('qband:') || id === 'band:' || id.startsWith('band:')) return 'band';
  if (id.startsWith('geju')) return 'geju';
  return 'other';
}

const tierOfKind = {
  'star-palace': 'classic',   // 诸星问答论原文
  'geju': 'classic',
  'natal-mutagen': 'classic', // 四化古诀
  'year-mutagen': 'modern',
  'month-mutagen': 'modern',
  'year-palace': 'modern',
  'band': 'engine',
  'other': 'engine',
};

/**
 * 从紫微某维的 sugg 数组提取证据。
 * @param {Array} sugg  zy.dims[dim].sugg 或 zy.quarters[].dims[dim].sugg
 * @param {string} dim
 * @param {object} meta { scale:'year'|'quarter', ganzhi }
 */
export function extractZiweiEvidence(sugg = [], dim, meta = {}) {
  const out = [];
  for (const s of sugg) {
    if (!s || !s.text) continue;
    const kind = kindOf(s.id);
    if (kind === 'band') continue; // 档位套话不是证据，跳过（这正是旧引擎的模板源）
    const text = s.text.replace(/^【[^】]+】/, '').trim();
    out.push({
      dim, kind, text,
      source: `紫微·${kindName(kind)}${meta.scale === 'quarter' ? '（流月）' : ''}`,
      tier: tierOfKind[kind] || 'engine',
      polarity: polarityOf(text, kind === 'year-mutagen' || kind === 'month-mutagen'
        ? MUT_POLARITY[text.match(/化([禄权科忌])/)?.[1]] ?? 0 : 0),
      weight: kind === 'star-palace' ? 1.0 : kind === 'natal-mutagen' ? 0.9
        : kind === 'year-mutagen' ? 0.8 : kind === 'month-mutagen' ? 0.6 : 0.5,
    });
  }
  return out;
}
function kindName(kind) {
  return {
    'star-palace': '诸星问答论', 'natal-mutagen': '生年四化', 'year-mutagen': '流年四化',
    'month-mutagen': '流月四化', 'year-palace': '流年命宫', 'geju': '格局', 'other': '引擎',
  }[kind] || '引擎';
}

/**
 * 从八字命局 ana 提取「先天底盘证据」（不随流年变，但一生底色的推理依据）。
 */
export function extractBaziBaseEvidence(ana) {
  const out = [];
  const push = (dim, kind, text, source, tier, polarity, weight) =>
    out.push({ dim, kind, text, source, tier, polarity, weight });

  // 旺衰与喜忌（引擎计算，中性偏吉凶取决于喜忌匹配）
  push('_all', 'strength', `${ana.strong ? '身强' : ana.weak ? '身弱' : '中和'}（强度${ana.strength}）：${ana.yongNote || ''}喜${(ana.yongSet||[]).join('')}、忌${(ana.jiSet||[]).join('')}`,
    '八字·子平旺衰', 'engine', 0, 1.0);

  // 格局组合（经典判词）
  for (const c of (ana.combos || [])) {
    const dim = comboDim(c.name);
    push(dim, 'combo', `【${c.name}】${c.text || ''}`, c.source || '八字·格局', 'classic', polarityOf(c.text || '', 1), 0.95);
  }
  // 调候 / 八格 / 六亲 / 神煞 / 地支关系 —— 按 id 里的维度键定向
  for (const [key, lines] of [['tiao', ana.tiaoLines], ['bage', ana.bageLines], ['liuqin', ana.liuqinLines], ['shensha', ana.shenshaLines], ['rel', ana.relLines]]) {
    for (const l of (lines || [])) {
      const dim = l.dims?.[0] || dimFromText(l.text) || '_all';
      push(dim, key, l.text, `八字·${kindNameCN(key)}`, key === 'shensha' ? 'folk' : 'classic', polarityOf(l.text, 0), key === 'shensha' ? 0.3 : 0.8);
    }
  }
  return out;
}
function kindNameCN(k) { return { tiao: '穷通宝鉴调候', bage: '子平真诠格局', liuqin: '六亲类象', shensha: '神煞(参考)', rel: '地支刑冲合害' }[k] || k; }
function comboDim(name = '') {
  if (/财|富/.test(name)) return 'wealth';
  if (/官|杀|印|贵/.test(name)) return 'career';
  if (/食|伤|才艺/.test(name)) return 'study';
  if (/桃花|红/.test(name)) return 'love';
  return '_all';
}
function dimFromText(text = '') {
  if (/事业|官|工作|职业/.test(text)) return 'career';
  if (/财|钱|富/.test(text)) return 'wealth';
  if (/婚|感情|妻|夫|桃花/.test(text)) return 'love';
  if (/父母|子女|兄弟|家庭/.test(text)) return 'family';
  if (/健康|病|身体|疾/.test(text)) return 'health';
  if (/学|文|考试|读书/.test(text)) return 'study';
  if (/朋友|人际|社交|小人/.test(text)) return 'social';
  if (/心|情绪|精神/.test(text)) return 'mind';
  return '_all';
}

/**
 * 从八字某年/某季的证据提取（精确归位）。
 * 八字年表/季度表的 sugg id 形态：
 *   dim:<维度>:<柱位>:<十神>   → 十神落在哪一柱（宫位），是"十神×宫位"交集的关键
 *   qc:<格局>:<维度>          → 命局格局（底色）
 *   dy:<步>:<...>              → 大运引动
 *   band:<维度>:<档>           → 档位套话（丢弃）
 * evLines 的 dims 粒度较粗，仅作补充证据。
 */
export function extractBaziFlowEvidence(lines = [], dim, meta = {}) {
  const out = [];
  for (const l of lines) {
    if (!l || !l.text) continue;
    const id = l.id || '';
    // 解析柱位与十神（dim:career:年柱:食神）
    let pillar = null, shishen = null;
    const m = id.match(/^dim:([^:]+):(年柱|月柱|日柱|时柱):(.+)$/);
    if (m) { pillar = m[2]; shishen = m[3]; }
    const targetDims = l.dims?.length ? l.dims : (m ? [m[1]] : [dim]);
    for (const d of targetDims) {
      out.push({
        dim: d, kind: 'flow', text: l.text,
        pillar, shishen,
        source: `八字·${meta.scale === 'quarter' ? '流月' : '流年'}${pillar ? '·' + pillar + (shishen ? '·' + shishen : '') : '刑冲合害'}`,
        tier: 'engine', polarity: polarityOf(l.text, 0),
        weight: meta.scale === 'quarter' ? 0.6 : 0.8,
      });
    }
  }
  return out;
}

/**
 * 从八字年/季的 dims[dim].sugg 提取"十神×柱位"证据——这是八字最具体的抓手。
 * 形如「事业｜年柱见食神：宜技术、创作、餐饮文教等产出型行业」——直接给出
 * "哪个柱位的什么十神 → 该领域的具体行事风格"。
 */
export function extractBaziShishenEvidence(sugg = [], dim, meta = {}) {
  const out = [];
  for (const s of sugg || []) {
    if (!s || !s.text) continue;
    const id = s.id || '';
    if (id.startsWith('band:')) continue;           // 档位套话，丢弃
    const m = id.match(/^dim:([^:]+):(年柱|月柱|日柱|时柱):(.+)$/);
    const qc = id.match(/^qc:([^:]+):(.+)$/);
    if (m) {
      const [, , pillar, shishen] = m;
      out.push({
        dim: m[1], kind: 'shishen-pillar', text: s.text,
        pillar, shishen,
        source: `八字·${pillar}见${shishen}（十神×宫位）`,
        tier: 'engine', polarity: polarityOf(s.text, 0), weight: 0.85,
      });
    } else if (qc) {
      out.push({
        dim: qc[2], kind: 'geju-base', text: s.text,
        source: `八字·命局格局（${qc[1]}）`,
        tier: 'classic', polarity: polarityOf(s.text, 1), weight: 0.95,
      });
    }
  }
  return out;
}

/**
 * 汇总一个季度的全部证据，按维度分组。
 */
export function collectQuarterEvidence(ctx) {
  const { zy, by, zq, bq, qi, ba } = ctx;
  const byDim = Object.fromEntries(DIM_IDS.map(d => [d, []]));

  // 紫微：季度月度四化证据 + 年度四化/星宫证据（年度作为背景，权重略降）
  for (const d of DIM_IDS) {
    const qe = extractZiweiEvidence(zq.dims[d].sugg || [], d, { scale: 'quarter', ganzhi: zy.ganzhi });
    const ye = extractZiweiEvidence(zy.dims[d].sugg || [], d, { scale: 'year', ganzhi: zy.ganzhi })
      .map(e => ({ ...e, weight: e.weight * 0.7 })); // 年度背景
    byDim[d].push(...qe, ...ye);
  }
  // 紫微：命宫星曜证据（流年命宫）
  const yp = zy.yearPalace;

  // 八字：①十神×柱位证据（最具体，来自季度dims[dim].sugg）②流月刑冲合害（补充）
  for (const d of DIM_IDS) {
    const se = extractBaziShishenEvidence(bq.dims[d]?.sugg || [], d, { scale: 'quarter' });
    byDim[d].push(...se);
    const be = extractBaziFlowEvidence(bq.evLines || [], d, { scale: 'quarter' });
    byDim[d].push(...be);
  }
  return byDim;
}
