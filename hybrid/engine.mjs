// engine.mjs —— 双引擎互证核心（纯函数，Node/浏览器双端可用）
// 输入：两个已验证引擎的 fullReport() 结果（紫微 + 八字），按农历年对齐，
// 输出：逐年八维对照、一致性指标（Pearson r / 档位一致率 / 平均分差）、
//       共振与冲突事件、大限×大运时间轴合并、指定流年合成结论。
// 设计原则：不改动两个子引擎，只消费其公开输出 schema
// （years[]: {lunarYear, ganzhi, virtualAge|va, decade|dayun, dims:{id:{score,band,sugg}}, quarters, theme}）。

export const DIM_IDS = ['career', 'wealth', 'love', 'family', 'health', 'study', 'social', 'mind'];
export const DIM_NAMES = {
  career: '事业工作', wealth: '财富理财', love: '恋爱婚姻', family: '家庭亲情',
  health: '健康身心', study: '学业成长', social: '人际社交', mind: '精神休闲',
};
const BAND_ORDER = { lo: 0, mid: 1, hi: 2 };
// 两子引擎档位阈值同为 70/40；紫微年表只带 score，统一从分数推导档位保证口径一致
const bandOf = s => (s >= 70 ? 'hi' : s >= 40 ? 'mid' : 'lo');

// ── 统计基元 ──
export function pearson(xs, ys) {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;
  let sx = 0, sy = 0;
  for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; }
  const mx = sx / n, my = sy / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  if (sxx === 0 || syy === 0) return 0;
  return sxy / Math.sqrt(sxx * syy);
}

// 维度判定：r 高且档位一致率高 → 互证；r 显著为负或档位一致率过低 → 分歧；否则独立
export function classifyDim(r, bandAgree) {
  if (r >= 0.45 && bandAgree >= 0.55) return 'corroborated';
  if (r <= -0.15 || bandAgree <= 0.35) return 'divergent';
  return 'independent';
}
export const VERDICT_TEXT = {
  corroborated: '双引擎互证：两套独立体系对该维度的走势判断显著同向，结论置信度高。',
  independent: '部分印证：走势弱相关但无系统性背离，各自结论独立参考。',
  divergent: '双引擎分歧：两套体系对该维度给出系统性背离的判断，置信度低，宜以现实条件为准。',
};

// ── 逐年对齐 ──
export function crossAlign(zwTable, bzTable) {
  const zw = new Map(zwTable.years.map(y => [y.lunarYear, y]));
  const bz = new Map(bzTable.years.map(y => [y.lunarYear, y]));
  const years = [...zw.keys()].filter(k => bz.has(k)).sort((a, b) => a - b).map(Y => {
    const z = zw.get(Y), b = bz.get(Y);
    const dims = {};
    for (const id of DIM_IDS) {
      const zs = z.dims[id].score, bs = b.dims[id].score;
      const zb = bandOf(zs), bb = bandOf(bs);
      const d = BAND_ORDER[zb] - BAND_ORDER[bb];
      dims[id] = {
        zw: { score: zs, band: zb }, bz: { score: bs, band: bb },
        gap: Math.abs(zs - bs), blended: Math.round((zs + bs) / 2),
        consensus: d === 0 ? 'same' : Math.abs(d) === 1 ? 'adjacent' : 'conflict',
      };
    }
    return {
      lunarYear: Y, ganzhi: z.ganzhi,
      va: z.virtualAge ?? z.va,
      zwDecade: z.decade.childhood ? { palace: '童限', range: null } : { palace: z.decade.palace, range: z.decade.range },
      bzDayun: b.dayun.pre ? { gz: '童蒙限', range: b.dayun.range } : { gz: b.dayun.gz, range: b.dayun.range },
      dims,
    };
  });
  return { years };
}

// ── 一致性指标 ──
export function dimMetrics(alignYears) {
  const perDim = {};
  for (const id of DIM_IDS) {
    const zs = alignYears.map(y => y.dims[id].zw.score);
    const bs = alignYears.map(y => y.dims[id].bz.score);
    const zbs = alignYears.map(y => y.dims[id].zw.band);
    const bbs = alignYears.map(y => y.dims[id].bz.band);
    const r = pearson(zs, bs);
    const bandAgree = alignYears.filter((_, i) => zbs[i] === bbs[i]).length / alignYears.length;
    const meanGap = zs.reduce((s, v, i) => s + Math.abs(v - bs[i]), 0) / zs.length;
    perDim[id] = { r: +r.toFixed(3), bandAgree: +bandAgree.toFixed(3), meanGap: +meanGap.toFixed(1), verdict: classifyDim(r, bandAgree) };
  }
  const vs = Object.values(perDim);
  const overall = {
    avgR: +(vs.reduce((s, v) => s + v.r, 0) / vs.length).toFixed(3),
    avgGap: +(vs.reduce((s, v) => s + v.meanGap, 0) / vs.length).toFixed(1),
    agreeRate: +(vs.reduce((s, v) => s + v.bandAgree, 0) / vs.length).toFixed(3),
    verdictCounts: vs.reduce((m, v) => ((m[v.verdict] = (m[v.verdict] || 0) + 1), m), {}),
  };
  return { perDim, overall };
}

// ── 事件提取：共振（同旺/同弱）与冲突（一旺一弱） ──
export function findEvents(alignYears) {
  const resonanceHigh = [], resonanceLow = [], conflicts = [];
  for (const y of alignYears) {
    for (const id of DIM_IDS) {
      const d = y.dims[id];
      if (d.consensus === 'same' && d.zw.band === 'hi') resonanceHigh.push({ lunarYear: y.lunarYear, va: y.va, dim: id });
      else if (d.consensus === 'same' && d.zw.band === 'lo') resonanceLow.push({ lunarYear: y.lunarYear, va: y.va, dim: id });
      else if (d.consensus === 'conflict') conflicts.push({ lunarYear: y.lunarYear, va: y.va, dim: id, hiSide: d.zw.band === 'hi' ? 'ziwei' : 'bazi' });
    }
  }
  return { resonanceHigh, resonanceLow, conflicts };
}

// ── 大限×大运时间轴合并：双系统状态同时不变的连续段 ──
export function decadeTimeline(alignYears) {
  const segs = [];
  const keyOf = y => `${y.zwDecade.palace}|${y.zwDecade.range ? y.zwDecade.range.join('-') : ''}|${y.bzDayun.gz}|${y.bzDayun.range ? y.bzDayun.range.join('-') : ''}`;
  let cur = null;
  for (const y of alignYears) {
    const k = keyOf(y);
    if (cur && k === cur.k) { cur.to = y.va; cur.years.push(y.lunarYear); }
    else segs.push(cur = { k, from: y.va, to: y.va, zwPalace: y.zwDecade.palace, zwRange: y.zwDecade.range, bzGZ: y.bzDayun.gz, bzRange: y.bzDayun.range, years: [y.lunarYear] });
  }
  return segs.map(({ k, ...s }) => s);
}

// ── 指定流年合成结论 ──
export function synthYear(y, metricsPerDim) {
  const dims = {};
  for (const id of DIM_IDS) {
    const d = y.dims[id], v = metricsPerDim[id].verdict;
    let confidence, summary;
    if (d.consensus === 'same') {
      confidence = '高';
      const w = d.zw.band === 'hi' ? '双引擎一致看旺' : d.zw.band === 'mid' ? '双引擎一致看平' : '双引擎一致看弱';
      summary = `${w}（紫微 ${d.zw.score} / 八字 ${d.bz.score}）：可按旺/平/弱对应策略自信执行。`;
    } else if (d.consensus === 'conflict') {
      confidence = '低';
      const hi = d.hiSide === 'ziwei' ? '紫微' : '八字';
      summary = `两派背离（紫微 ${d.zw.score}-${d.zw.band}，八字 ${d.bz.score}-${d.bz.band}，${hi}偏乐观）：分歧年，不宜重仓押注该维度，小步试错、以现实反馈定夺。`;
    } else {
      confidence = '中';
      summary = `档位相邻（紫微 ${d.zw.score}-${d.zw.band}，八字 ${d.bz.score}-${d.bz.band}）：方向大体一致、强度有差，取稳健档执行。`;
    }
    dims[id] = { ...d, verdict: v, confidence, summary, blendedBand: d.blended >= 70 ? 'hi' : d.blended >= 40 ? 'mid' : 'lo' };
  }
  return { lunarYear: y.lunarYear, ganzhi: y.ganzhi, va: y.va, dims };
}

// ── 汇总入口 ──
export function buildHybrid(zwRep, bzRep) {
  const align = crossAlign(zwRep.table, bzRep.table);
  if (!align.years.length) throw new Error('两盘年表无重叠年份，无法互证');
  const metrics = dimMetrics(align.years);
  const events = findEvents(align.years);
  const timeline = decadeTimeline(align.years);
  const zA = zwRep.ana, bA = bzRep.ana;
  return {
    meta: {
      yearsRange: [align.years[0].lunarYear, align.years[align.years.length - 1].lunarYear],
      span: align.years.length,
      dims: DIM_IDS.map(id => ({ id, name: DIM_NAMES[id] })),
    },
    ziwei: {
      soul: zA.soul, body: zA.body, fiveElements: zA.fiveElements,
      geju: (zA.geju || []).map(g => g.name), lunarDate: zA.lunarDate, solarDate: zA.solarDate,
      chineseDate: zA.chineseDate,
    },
    bazi: {
      pillars: bA.pillars, dayXing: bA.dayXing,
      strengthLabel: bA.strong ? '身强' : bA.weak ? '身弱' : '中和',
      strength: bA.strength, yongSet: bA.yongSet, jiSet: bA.jiSet, yongNote: bA.yongNote,
      combos: (bA.combos || []).map(c => c.name),
    },
    align, metrics, events, timeline,
  };
}
