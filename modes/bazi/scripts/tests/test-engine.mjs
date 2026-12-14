// test-engine.mjs —— 引擎不变量：分数区间/档位一致/建议去重不漏/大运方向与序列/节气边界/0-95岁覆盖/季度口径
import { fullReport } from '../../assets/engine.mjs';
import { GANZHI60, STEMS, WUXING, SHENG, KE, yearGZIndex, pillarsAt, jieBoundaries, monthGZOf } from '../../assets/oracle.mjs';
import { DIMENSIONS } from '../../assets/kb.mjs';

let fails = 0, checks = 0;
const ok = (c, m) => { checks++; if (!c) { fails++; console.log('FAIL:', m); } };

const CASES = [
  { kind: 'solar', date: '1987-10-31', timeIndex: 3, gender: '男', name: 'T1' },
  { kind: 'lunar', date: '1988-1-20', timeIndex: 6, gender: '女', name: 'T2' },
  { kind: 'solar', date: '2000-2-4', timeIndex: 12, gender: '女', name: 'T3', dayDivide: 'forward' },
  { kind: 'solar', date: '1955-11-3', timeIndex: 2, gender: '男', name: 'T4', dayDivide: 'current' },
  { kind: 'lunar', date: '1975-6-9', leap: true, timeIndex: 12, gender: '男', name: 'T5' },
];

for (const c of CASES) {
  const rep = fullReport(c, { endVa: 96 });
  const { ana, table } = rep;
  // 0-95 岁全覆盖：虚岁 1-96 ↔ 周岁 0-95
  ok(table.years.length === 96, `${c.name} 年数 ${table.years.length}`);
  ok(table.years[0].va === 1 && table.years[0].zhou === 0 && table.years[95].va === 96 && table.years[95].zhou === 95, `${c.name} 岁序端点`);
  ok(table.years.every((y, i) => y.va === i + 1 && y.zhou === i), `${c.name} 虚岁周岁连续`);
  ok(table.years.every(y => y.quarters.length === 4), `${c.name} 季节数`);
  // 大运：pre 段 + 12 步、方向规则、60 甲子连续序列、区间无缝衔接
  const yg = yearGZIndex(ana.baziYear);
  const fwd = (yg.stem % 2 === 0) === (c.gender === '男');
  ok(rep.chart.plan.forward === fwd, `${c.name} 大运方向 plan=${rep.chart.plan.forward} 规则=${fwd}`);
  ok(table.steps.length === 13 && table.steps[0].pre, `${c.name} 大运步结构`);
  const mp = GANZHI60.indexOf(ana.pillars.month);
  table.steps.slice(1).forEach((s, i) => {
    ok(s.gz === GANZHI60[(mp + (fwd ? 1 : -1) * (i + 1) + 600) % 60], `${c.name} 大运#${i + 1} ${s.gz}`);
    ok(s.endVa - s.startVa === 9 && s.startYear - rep.chart.plan.startYear === 10 * i, `${c.name} 大运#${i + 1} 区间`);
  });
  ok(table.years.every(y => (!!y.dayun.pre) === (y.va < table.steps[1].startVa)), `${c.name} pre 段归属`);
  // 分数/档位/建议不变量
  const dimAll = (grp, where) => {
    ok(Object.keys(grp).length === 8, `${where} 维度数`);
    for (const [id, v] of Object.entries(grp)) {
      ok(v.score >= 0 && v.score <= 100, `${where} ${id} 分数 ${v.score}`);
      ok(v.band === (v.score >= 70 ? 'hi' : v.score >= 40 ? 'mid' : 'lo'), `${where} ${id} 档位`);
      ok(v.sugg.length >= 1, `${where} ${id} 建议空`);
      const ids = v.sugg.map(s => s.id);
      ok(new Set(ids).size === ids.length, `${where} ${id} 建议 id 重复`);
      ok(v.sugg.every(s => s.text && !/undefined|NaN/.test(s.text)), `${where} ${id} 建议文本异常`);
      ok(ids[ids.length - 1].startsWith('band:'), `${where} ${id} 缺档位兜底（不漏机制）`);
    }
  };
  for (const y of table.years) {
    dimAll(y.dims, `${c.name} va${y.va} 年`);
    for (const q of y.quarters) {
      dimAll(q.dims, `${c.name} va${y.va} ${q.name}季`);
      ok(q.monthsGZ.length === 3 && q.solar && !q.solar.includes('undefined'), `${c.name} va${y.va} ${q.name}季 口径`);
      const i0 = GANZHI60.indexOf(q.monthsGZ[0]);
      ok(q.monthsGZ[1] === GANZHI60[(i0 + 1) % 60] && q.monthsGZ[2] === GANZHI60[(i0 + 2) % 60], `${c.name} va${y.va} ${q.name}季 月序`);
    }
    ok(y.theme && y.stage && y.stage.theme && y.stage.advice, `${c.name} va${y.va} 主题/阶段`);
  }
  // 用忌与旺衰规则一致
  const dx = ana.dayXing;
  if (ana.strong) {
    ok([KE[dx], SHENG[dx], WUXING.find(x => KE[dx] === x)].every(x => ana.yongSet.includes(x)), `${c.name} 身强喜克泄耗`);
    ok(ana.jiSet.includes(WUXING.find(x => SHENG[x] === dx)) && ana.jiSet.includes(dx), `${c.name} 身强忌生扶`);
  } else if (ana.weak) {
    ok(ana.yongSet.includes(WUXING.find(x => SHENG[x] === dx)) && ana.yongSet.includes(dx), `${c.name} 身弱喜生扶`);
  }
  ok(ana.dims && Object.keys(ana.dims).length === 8 && Object.values(ana.dims).every(v => v >= 0 && v <= 100), `${c.name} 先天八维分`);
  // 判词行 id 唯一
  const lids = ana.lines.map(l => l.id);
  ok(new Set(lids).size === lids.length, `${c.name} 判词行重复`);
}

// 节气边界：2000-02-04 立春 时刻 ±1h 年柱变化（forward 流派）
const jc = jieBoundaries(2000)[0].solar;
const before = pillarsAt(jc.getYear(), jc.getMonth(), jc.getDay(), jc.getHour() - 1, jc.getMinute(), 'forward');
const after = pillarsAt(jc.getYear(), jc.getMonth(), jc.getDay(), jc.getHour() + 1, jc.getMinute(), 'forward');
ok(before.year === '己卯' && after.year === '庚辰', `立春界年柱 ${before.year}/${after.year}`);
ok(before.month !== after.month, `立春界月柱切换 ${before.month}/${after.month}`);
// 12 节齐且升序
const bounds = jieBoundaries(2024);
ok(bounds.length === 12 && bounds.every((b, i) => i === 0 || Date.UTC(b.solar.getYear(), b.solar.getMonth(), b.solar.getDay()) > Date.UTC(bounds[i - 1].solar.getYear(), bounds[i - 1].solar.getMonth(), bounds[i - 1].solar.getDay())), '12 节升序');

console.log(`test-engine checks=${checks} fails=${fails}`);
process.exit(fails ? 1 : 0);
