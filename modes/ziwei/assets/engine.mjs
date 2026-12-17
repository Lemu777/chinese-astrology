// engine.js —— 评分与建议引擎：八维度 × 流年 × 四季（不重不漏）
import { bySolar, byLunar } from 'iztro/lib/astro/index.js';
import { config as izConfig, resetConfig } from 'iztro/lib/astro/config.js';
import { fixEarthlyBranchIndex, fixIndex, getMutagensByHeavenlyStem } from 'iztro/lib/utils/index.js';
import { solar2lunar, lunar2solar, getHeavenlyStemAndEarthlyBranchBySolarDate } from 'lunar-lite';
import { STAR_TEXTS, MINOR_TEXTS, SIHUA, SIHUA_STAR, PALACE_TOPICS, DIMENSIONS, GEJU, BRIGHT_SCORE, STAR_PALACE, STAR_PALACE_SOURCE, SIHUA_PALACE, SIHUA_PALACE_SOURCE, GEJU_CLASSIC, GEJU_CLASSIC_SOURCE } from './kb.mjs';

const EB = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

const MUS = ['禄', '权', '科', '忌'];
const YD = { '禄': 6, '权': 5, '科': 5, '忌': -10 };
const DD = { '禄': 4, '权': 3, '科': 3, '忌': -8 };
const MD = { '禄': 3, '权': 3, '科': 3, '忌': -6 };
const MINOR_SCORE = { '禄存': 8, '天马': 4, '文昌': 6, '文曲': 6, '左辅': 6, '右弼': 6, '天魁': 6, '天钺': 6, '擎羊': -8, '陀罗': -7, '火星': -7, '铃星': -7, '地空': -9, '地劫': -9 };
const STAR_FIELD = { '官禄': 'career', '迁移': 'career', '财帛': 'wealth', '田宅': 'wealth', '夫妻': 'love', '子女': 'love', '疾厄': 'health' };
const clamp = v => Math.max(0, Math.min(100, Math.round(v)));

export function createChart(input) {
  resetConfig();
  if (input.school !== 'zhongzhou') izConfig({ mutagens: { jia: ['lianzhenMaj', 'pojunMaj', 'wuquMaj', 'taiyinMaj'] } });
  izConfig({ dayDivide: input.dayDivide === 'current' ? 'current' : 'forward' });
  const a = input.kind === 'lunar'
    ? byLunar(input.date, input.timeIndex, input.gender, !!input.leap, true, 'zh-CN')
    : bySolar(input.date, input.timeIndex, input.gender, true, 'zh-CN');
  a._timeIndex = input.timeIndex;
  return a;
}

function makeHelper(a) {
  const P = i => a.palaces.find(p => p.index === i);
  const byName = n => a.palaces.find(p => p.name === n);
  const namesOf = p => [...p.majorStars, ...p.minorStars].map(s => s.name);
  const star = n => {
    for (const p of a.palaces) for (const s of [...p.majorStars, ...p.minorStars])
      if (s.name === n) return { name: s.name, mutagen: s.mutagen, brightness: s.brightness, palace: p.name };
    return null;
  };
  return {
    majors: n => byName(n).majorStars.map(s => s.name),
    stars: n => namesOf(byName(n)),
    star,
    branch: n => byName(n).earthlyBranch,
    opposite: n => P((byName(n).index + 6) % 12).name,
    prev: n => namesOf(P((byName(n).index + 11) % 12)),
    next: n => namesOf(P((byName(n).index + 1) % 12)),
    tri: n => { const i = byName(n).index; return [i, (i + 4) % 12, (i + 8) % 12, (i + 6) % 12].flatMap(j => namesOf(P(j))); },
    mutIn: n => [...byName(n).majorStars, ...byName(n).minorStars].filter(s => s.mutagen).map(s => s.mutagen),
    triMut: n => { const i = byName(n).index; return [i, (i + 4) % 12, (i + 8) % 12, (i + 6) % 12].flatMap(j => [...P(j).majorStars, ...P(j).minorStars].filter(s => s.mutagen).map(s => s.mutagen)); },
  };
}

export function palaceScore(p, all) {
  let s = 50, borrowed = false, stars = p.majorStars;
  if (!stars.length) {
    const opp = all.find(x => x.index === (p.index + 6) % 12);
    stars = opp.majorStars; borrowed = true;
  }
  for (const st of stars) s += (BRIGHT_SCORE[st.brightness || ''] || 5) * (borrowed ? 0.6 : 1);
  for (const st of p.minorStars) s += MINOR_SCORE[st.name] || 0;
  for (const st of [...p.majorStars, ...p.minorStars]) s += ({ '禄': 10, '权': 8, '科': 8, '忌': -12 })[st.mutagen] || 0;
  return clamp(s);
}

export function analyze(a) {
  const h = makeHelper(a);
  const gejuBase = GEJU.filter(g => { try { return g.cond(h); } catch { return false; } })
    .map(g => ({ name: g.name, text: g.text, source: g.source }));
  // v1.1：《全书》原文格局——可自动判定者并入格局判词；不可可靠自动判定者入 gejuRef 供命书展示
  const gejuClassic = GEJU_CLASSIC.filter(g => { try { return g.cond && g.cond(h); } catch { return false; } })
    .map(g => ({ name: g.name, text: g.text, source: g.source, tier: g.tier, negative: !!g.negative }));
  const gejuRef = GEJU_CLASSIC.filter(g => !g.cond)
    .map(g => ({ name: g.name, text: g.text, source: g.source, tier: g.tier, negative: !!g.negative }));
  const geju = [...gejuBase, ...gejuClassic];
  const palaces = a.palaces.map(p => {
    const opp = a.palaces.find(x => x.index === (p.index + 6) % 12);
    const field = STAR_FIELD[p.name] || 'traits';
    const lines = [];
    for (const st of p.majorStars) {
      const t = STAR_TEXTS[st.name] || {};
      lines.push({ id: 'mj:' + st.name, text: `${st.name}${st.brightness || ''}${st.mutagen ? '（化' + st.mutagen + '）' : ''}：${t.traits}。${t[field] || ''}` });
      if (t.advice) lines.push({ id: 'ad:' + st.name, text: `${st.name}建议：${t.advice}` });
      // v1.1：《全书·诸星问答论》分宫古籍断语（最高可信度）
      const sp = STAR_PALACE[st.name] && STAR_PALACE[st.name][p.name];
      if (sp) lines.push({ id: 'sp:' + st.name + ':' + p.name, text: `【诸星问答论】${st.name}在${palN(p.name)}：${sp}` });
    }
    for (const st of p.minorStars) if (MINOR_TEXTS[st.name]) lines.push({ id: 'mn:' + st.name, text: `${st.name}：${MINOR_TEXTS[st.name]}` });
    // v1.1：四化落宫（近现代整理，参考级，明确标注非古籍）
    for (const st of [...p.majorStars, ...p.minorStars]) {
      const sp4 = st.mutagen && SIHUA_PALACE[st.mutagen] && SIHUA_PALACE[st.mutagen][p.name];
      if (sp4) lines.push({ id: 'sp4:' + st.name + st.mutagen + ':' + p.name, text: `【四化落宫·参考级】${st.name}化${st.mutagen}入${palN(p.name)}：${sp4}` });
    }
    if (!p.majorStars.length) {
      lines.push({ id: 'borrow', text: `本宫无主星（空宫），论断借对宫${opp.name}（${opp.majorStars.map(s => s.name).join('、') || '亦空'}），力量约六成，吉凶随大限流年波动` });
      for (const st of opp.majorStars) {
        const t = STAR_TEXTS[st.name] || {};
        lines.push({ id: 'bw:' + st.name, text: `借${palN(opp.name)}${st.name}${st.brightness || ''}论断：${t.traits}。${t[field] || ''}（借星力量减弱）` });
      }
    }
    lines.push({ id: 'topic', text: `宫位主题：${PALACE_TOPICS[p.name]}。宫干${p.heavenlyStem}${p.earthlyBranch}` });
    return {
      name: p.name, branch: p.earthlyBranch, stem: p.heavenlyStem, index: p.index,
      major: p.majorStars.map(s => ({ name: s.name, brightness: s.brightness, mutagen: s.mutagen })),
      minor: p.minorStars.map(s => ({ name: s.name, mutagen: s.mutagen })),
      adj: p.adjectiveStars.map(s => s.name),
      decadal: p.decadal.range, isBody: !!p.isBodyPalace, score: palaceScore(p, a.palaces),
      lines: dedup(lines),
    };
  });
  const life = {};
  for (const d of DIMENSIONS) {
    const ls = [];
    for (const [pn] of d.palaces) {
      const p = a.palaces.find(x => x.name === pn);
      const opp = a.palaces.find(x => x.index === (p.index + 6) % 12);
      const src = p.majorStars.length ? p : opp;
      if (!p.majorStars.length) ls.push({ id: `${d.id}:empty:${pn}`, text: `${palN(pn)}无主星，借对宫论断：${src.majorStars.map(s => s.name).join('、') || '对宫亦空'}` });
      for (const st of src.majorStars) {
        const t = STAR_TEXTS[st.name] || {};
        ls.push({ id: `${d.id}:${pn}:${st.name}`, text: `${palN(pn)}坐${st.name}${st.brightness || ''}${st.mutagen ? '（化' + st.mutagen + '）' : ''}：${t[fieldOf(d.id)] || t.traits}。${t.advice || ''}` });
      }
      for (const st of p.minorStars) if (MINOR_TEXTS[st.name] && /禄存|天马|昌|曲|辅|弼|魁|钺|羊|陀|火|铃|空|劫/.test(st.name))
        ls.push({ id: `${d.id}:${pn}:mn:${st.name}`, text: `${palN(pn)}见${st.name}：${MINOR_TEXTS[st.name]}` });
    }
    life[d.id] = dedup(ls);
  }
  const natalMut = [];
  for (const p of a.palaces) for (const s of [...p.majorStars, ...p.minorStars]) if (s.mutagen) natalMut.push(`${s.name}化${s.mutagen}（${palN(p.name)}）`);
  return {
    soul: a.soul, body: a.body, fiveElements: a.fiveElementsClass,
    solarDate: a.solarDate, lunarDate: a.lunarDate, chineseDate: a.chineseDate,
    time: a.time, timeRange: a.timeRange, zodiac: a.zodiac, sign: a.sign,
    geju, gejuRef, palaces, life, natalMut,
    sourceNote: { starPalace: STAR_PALACE_SOURCE, sihuaPalace: SIHUA_PALACE_SOURCE, gejuClassic: GEJU_CLASSIC_SOURCE },
  };
}
const fieldOf = id => ({ career: 'career', wealth: 'wealth', love: 'love', family: 'traits', health: 'health', study: 'career', social: 'traits', mind: 'traits' })[id] || 'traits';
function dedup(ls) { const seen = new Set(); return ls.filter(l => !seen.has(l.id) && seen.add(l.id)); }
// 宫名规整：'命宫' 已是全称不再追加 '宫'，'官禄' 等补成 '官禄宫'，消除「命宫宫」类重复
export function palN(n) { return !n ? n : (n.endsWith('宫') ? n : n + '宫'); }

function monthDates(Y) {
  const s = lunar2solar(`${Y}-1-1`, false), e = lunar2solar(`${Y + 1}-1-1`, false);
  const res = [], seen = new Set();
  let t = Date.UTC(s.solarYear, s.solarMonth - 1, s.solarDay);
  const end = Date.UTC(e.solarYear, e.solarMonth - 1, e.solarDay);
  while (t < end) {
    const d = new Date(t);
    const ds = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    const l = solar2lunar(ds);
    const key = l.lunarMonth + (l.isLeap ? 'L' : '');
    if (!seen.has(key)) { seen.add(key); res.push({ key, lunarM: l.lunarMonth, isLeap: !!l.isLeap, solar: ds }); }
    else if (l.lunarDay === 15) res.find(r => r.key === key).solar = ds;
    t += 86400000;
  }
  return res;
}

function dimScores(a, adj12) {
  const out = {};
  for (const d of DIMENSIONS) {
    let v = 0;
    for (const [pn, w] of d.palaces) v += w * adj12[a.palIdx(pn)];
    out[d.id] = clamp(v);
  }
  return out;
}

// 给 astrolabe 挂宫名→下标查询
function prep(a) { a.palIdx = n => a.palaces.find(p => p.name === n).index; return a; }
function applyMut(a, helper, base12, mutStars, delta) {
  const out = [...base12];
  mutStars.forEach((star, i) => {
    const st = helper.star(star);
    if (st) out[a.palIdx(st.palace)] += delta[MUS[i]];
  });
  return out;
}

export function buildLifeTable(a, opts = {}) {
  prep(a);
  const h = makeHelper(a);
  const end = opts.endVirtual || 82;
  const bl = solar2lunar(a.solarDate);
  const base12 = a.palaces.map(p => palaceScore(p, a.palaces));
  const qNames = ['春（农历1-3月）', '夏（农历4-6月）', '秋（农历7-9月）', '冬（农历10-12月）'];
  const hourIdx = a._timeIndex === 12 ? 0 : (a._timeIndex ?? 0); // 生时支序（子0），晚子时按早子
  const birthM = bl.lunarMonth + (bl.isLeap && bl.lunarDay > 15 ? 1 : 0);
  const years = [];
  for (let k = 0; k < end; k++) {
    const Y = bl.lunarYear + k;
    const months = monthDates(Y);
    const va = Y - bl.lunarYear + 1; // ageDivide=normal：虚岁按农历年
    const dp = a.palaces.find(p => p.decadal.range && va >= p.decadal.range[0] && va <= p.decadal.range[1]);
    // 年干支取该年正月的干支（normal 界）
    const gz0 = getHeavenlyStemAndEarthlyBranchBySolarDate(months[0].solar, 0, { year: 'normal', month: 'normal' });
    const yearStem = gz0.yearly[0], yearBr = gz0.yearly[1];
    const yearIdx = fixEarthlyBranchIndex(yearBr);
    const yearMut = getMutagensByHeavenlyStem(yearStem);
    const decadeMut = dp ? getMutagensByHeavenlyStem(dp.heavenlyStem) : [];
    const decade = dp
      ? { palace: dp.name, range: dp.decadal.range, mutagen: decadeMut, childhood: false }
      : { palace: null, range: null, mutagen: [], childhood: true };
    let adjY = applyMut(a, h, base12, yearMut, YD);
    if (!decade.childhood && decadeMut.length) adjY = applyMut(a, h, adjY, decadeMut, DD);
    const dimY = dimScores(a, adjY);
    // 流月：斗君公式（复刻 iztro FunctionalAstrolabe L129-137）+ 节气月干四化
    const mRecs = months.map(m => {
      const gz = getHeavenlyStemAndEarthlyBranchBySolarDate(m.solar, 0, { year: 'normal', month: 'normal' });
      const dateLeapAdd = 0; // 取月中15日为代表，>15 不成立
      const mIdx = fixIndex(yearIdx - birthM + hourIdx + (m.lunarM + dateLeapAdd));
      const mm = gz.monthly;
      const mut = getMutagensByHeavenlyStem(mm[0]);
      const adjM = applyMut(a, h, adjY, mut, MD);
      return { ...m, mutagen: mut, stem: mm[0], branch: mm[1], dims: dimScores(a, adjM), palace: mIdx };
    });
    const quarters = [1, 2, 3, 4].map(qi => {
      const mem = mRecs.filter(m => Math.min(4, Math.ceil(m.lunarM / 3)) === qi);
      const dims = {};
      for (const d of DIMENSIONS) {
        const vals = mem.map(m => m.dims[d.id]);
        const sc = clamp(vals.reduce((x, y) => x + y, 0) / (vals.length || 1));
        dims[d.id] = { score: sc, sugg: quarterSugg(a, h, d, sc, mem, qi) };
      }
      return { q: qi, name: qNames[qi - 1], months: mem.map(m => (m.isLeap ? '闰' : '') + m.lunarM + '月'), dims };
    });
    // 流年命宫（yearIdx 为寅0坐标，同 palace.index）
    const yp = a.palaces.find(p => p.index === yearIdx);
    const ypStars = yp.majorStars.map(s => s.name);
    const firstOfYear = dp && dp.decadal.range[0] === va;
    const theme = `流年命宫在${yearBr}，落本命${palN(yp.name)}，坐${ypStars.join('、') || '空宫（借' + a.palaces.find(x => x.index === (yp.index + 6) % 12).name + '）'}。${firstOfYear ? `本年进入${palN(dp.name)}大限（${dp.decadal.range[0]}-${dp.decadal.range[1]}岁）。` : ''}${ypStars.filter(s => STAR_TEXTS[s]).map(s => STAR_TEXTS[s].traits).join('')}`;
    const mutMap = {};
    yearMut.forEach((s, i) => mutMap[MUS[i]] = s);
    // 年内跨维度文本去重（band 建议逐维不同，不漏；事件建议先到先得，不重）
    const dimObj = Object.fromEntries(DIMENSIONS.map(d => [d.id, { score: dimY[d.id], sugg: yearSugg(a, h, d, dimY[d.id], yearMut, yearStem, yp) }]));
    const usedY = new Set();
    for (const d of DIMENSIONS) dimObj[d.id].sugg = dimObj[d.id].sugg.filter(s => !usedY.has(s.text) && usedY.add(s.text));
    const usedQ = new Set();
    for (const q of quarters) for (const d of DIMENSIONS) q.dims[d.id].sugg = q.dims[d.id].sugg.filter(s => !usedQ.has(s.text) && usedQ.add(s.text));
    years.push({
      lunarYear: Y, ganzhi: `${yearStem}${yearBr}`, virtualAge: va, actualAge: va - 1,
      decade, yearPalace: { name: yp.name, branch: yearBr, stars: ypStars }, mutagen: mutMap, theme,
      dims: dimObj,
      quarters,
    });
  }
  return { base12, dimBase: dimScores(a, base12), years };
}

function palaceSet(d) { return new Set(d.palaces.map(([pn]) => pn)); }
function yearSugg(a, h, d, score, yearMut, yearStem, yp) {
  const out = [], ps = palaceSet(d);
  out.push({ id: `band:${d.id}`, text: score >= 70 ? d.hi : score >= 40 ? d.mid : d.lo, tag: score >= 70 ? 'high' : score >= 40 ? 'mid' : 'low' });
  if (ps.has(yp.name)) {
    const stars = yp.majorStars.map(s => s.name);
    out.push({ id: `yp:${d.id}`, text: `流年命宫入本命${palN(yp.name)}${stars.length ? '，坐' + stars.join('、') : ''}：该领域为本年重心，宜主动经营${d.name}相关事务` });
    for (const st of yp.majorStars) {
      const sp = STAR_PALACE[st.name] && STAR_PALACE[st.name][yp.name];
      if (sp) out.push({ id: `sp:${d.id}:${st.name}`, text: `【诸星问答论·${st.name}在${palN(yp.name)}】${sp}` });
    }
  }
  for (const [pn] of d.palaces) {
    for (const st of [...a.palaces.find(x => x.name === pn).majorStars]) {
      if (st.mutagen) out.push({ id: `natal:${d.id}:${st.name}`, text: `生年${st.name}化${st.mutagen}在${palN(pn)}：${SIHUA_STAR[st.name]?.[st.mutagen] || SIHUA[st.mutagen]?.base}，此为先天基调，行运触发时应验更明显` });
    }
  }
  yearMut.forEach((star, i) => {
    const mut = MUS[i], st = h.star(star);
    if (st && ps.has(st.palace)) out.push({ id: `y:${d.id}:${star}${mut}`, text: `${yearStem}年流${mut}：${star}化${mut}入本命${palN(st.palace)}——${SIHUA_STAR[star]?.[mut] || SIHUA[mut].base}。${SIHUA[mut].advice}`, tag: mut });
  });
  return dedup(out);
}
function quarterSugg(a, h, d, score, mem, qi) {
  const out = [], ps = palaceSet(d);
  out.push({ id: `qband:${qi}:${d.id}`, text: `本季（${['春', '夏', '秋', '冬'][qi - 1]}季）${d.name}评分${score}：${score >= 70 ? '顺势推进，关键事项安排在本季落地' : score >= 40 ? '平稳经营，按年度计划稳步执行' : '收缩防守，重大决策尽量避开本季，多复盘准备'}` });
  for (const m of mem) {
    m.mutagen.forEach((star, i) => {
      const mut = MUS[i], st = h.star(star);
      if (st && ps.has(st.palace)) out.push({ id: `q:${qi}:${d.id}:${m.key}:${star}${mut}`, text: `${m.isLeap ? '闰' : ''}${m.lunarM}月（${m.stem}${m.branch}月）${star}化${mut}入${palN(st.palace)}：${SIHUA_STAR[star]?.[mut] || SIHUA[mut].base}；${mut === '忌' ? '本月该领域谨慎防变' : '本月宜主动推进'}` });
    });
  }
  return dedup(out);
}

export function fullReport(input, opts = {}) {
  const a = prep(createChart(input));
  const ana = analyze(a);
  const table = buildLifeTable(a, opts);
  return { ana, table, chart: a, input };
}
