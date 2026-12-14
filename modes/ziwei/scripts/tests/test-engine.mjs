import { fullReport, analyze, createChart, buildLifeTable } from '../../assets/engine.mjs';
import { DIMENSIONS } from '../../assets/kb.mjs';
import { resetConfig, config as izConfig } from 'iztro/lib/astro/config.js';

const noNaN = o => !JSON.stringify(o).includes('NaN') && !JSON.stringify(o).includes('Infinity');
let fails = 0;
const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL:', msg); } };

const CASES = [
  { gender: '男', kind: 'solar', date: '1987-10-31', timeIndex: 6, school: 'sanhe', dayDivide: 'next' },
  { gender: '女', kind: 'solar', date: '2000-02-15', timeIndex: 0, school: 'zhongzhou', dayDivide: 'next' },
  { gender: '男', kind: 'lunar', date: '1975-6-9', leap: true, timeIndex: 12, school: 'sanhe', dayDivide: 'next' },
  { gender: '女', kind: 'solar', date: '1995-08-08', timeIndex: 3, school: 'sanhe', dayDivide: 'current' },
];

const t0 = Date.now();
for (const c of CASES) {
  const a = createChart(c);
  const ana = analyze(a);
  ok(ana.palaces.length === 12 && ana.fiveElements, `chart ${c.date} basics`);
  ok(ana.palaces.every(p => p.lines.length >= 3), `${c.date} 逐宫解释非空`);
  for (const d of DIMENSIONS) ok(ana.life[d.id].length >= 1, `${c.date} ${d.id} 生涯建议非空`);
  const { table } = { table: buildLifeTable(a, { endVirtual: 82 }) };
  ok(table.years.length === 82, `${c.date} 82年`);
  const Y0 = table.years[0];
  ok(Y0.virtualAge === 1 && Y0.ganzhi, `${c.date} 虚岁1+干支 ${Y0.ganzhi}`);
  for (const y of table.years) {
    ok(Object.keys(y.dims).length === 8, `${c.date} ${y.lunarYear} 8维`);
    for (const d of DIMENSIONS) {
      const s = y.dims[d.id].score;
      ok(Number.isFinite(s) && s >= 0 && s <= 100, `${c.date} ${y.lunarYear} ${d.id} score=${s}`);
      ok(y.dims[d.id].sugg.length >= 1, `${c.date} ${y.lunarYear} ${d.id} 年建议`);
      ok(y.quarters.length === 4, `${c.date} ${y.lunarYear} 4季`);
      for (const q of y.quarters) {
        const qs = q.dims[d.id].score;
        ok(Number.isFinite(qs) && qs >= 0 && qs <= 100, `${c.date} ${y.lunarYear} Q${q.q} ${d.id} score=${qs}`);
        ok(q.dims[d.id].sugg.length >= 1, `${c.date} ${y.lunarYear} Q${q.q} ${d.id} 季建议`);
        const ids = q.dims[d.id].sugg.map(x => x.id);
        ok(new Set(ids).size === ids.length, `${c.date} Q${q.q} ${d.id} 建议去重`);
      }
      const ids = y.dims[d.id].sugg.map(x => x.id);
      ok(new Set(ids).size === ids.length, `${c.date} ${y.lunarYear} ${d.id} 年建议去重`);
    }
    ok(y.mutagen['禄'] && y.mutagen['权'] && y.mutagen['科'] && y.mutagen['忌'], `${c.date} ${y.lunarYear} 流年四化齐`);
  }
  ok(noNaN(table), `${c.date} 无NaN`);
  console.log(`${c.date}/${c.school} ok — 命宫${ana.soul} 五行${ana.fiveElements} 格局${ana.geju.map(g => g.name).join('/') || '无'} 年表${table.years.length}年`);
}

// 流派差异：甲年生人 1984-05-20
resetConfig();
const s1 = createChart({ gender: '男', kind: 'solar', date: '1984-05-20', timeIndex: 4, school: 'sanhe' });
const s2 = createChart({ gender: '男', kind: 'solar', date: '1984-05-20', timeIndex: 4, school: 'zhongzhou' });
const m1 = s1.palaces.flatMap(p => p.majorStars.filter(s => s.mutagen).map(s => s.name + s.mutagen));
const m2 = s2.palaces.flatMap(p => p.majorStars.filter(s => s.mutagen).map(s => s.name + s.mutagen));
ok(m1.join() !== m2.join(), '甲年两流派四化应不同');
ok(m1.some(x => x === '太阴忌') && m2.some(x => x === '太阳忌'), `三合=太阴忌 中州=太阳忌 实得 ${m1} vs ${m2}`);

// 晚子时：lunar 6-9 timeIndex12（进次日）vs current（不进）
const z1 = createChart({ gender: '男', kind: 'lunar', date: '1975-6-9', leap: true, timeIndex: 12, dayDivide: 'next' });
const z2 = createChart({ gender: '男', kind: 'lunar', date: '1975-6-9', leap: true, timeIndex: 12, dayDivide: 'current' });
const mj = a => a.palaces.find(p => p.name === '命宫').majorStars.map(s => s.name).join(',');
ok(mj(z1) !== mj(z2), `晚子时应换日（${mj(z1)} vs ${mj(z2)}）`);
console.log('晚子时 next 命宫:', z1.soul, 'current 命宫:', z2.soul, '| solar:', z1.solarDate, 'vs', z2.solarDate);

// 流月斗君连续性：同一年12个月 index 都在0-11
const rep = createChart({ gender: '男', kind: 'solar', date: '1990-01-01', timeIndex: 2, school: 'sanhe' });
const tbl = buildLifeTable(rep, { endVirtual: 5 });
const h5 = rep.horoscope('1994-6-15', 0);
ok(h5.monthly.index >= 0 && h5.monthly.index <= 11, '流月index范围');
ok(h5.yearly.mutagen.length === 4, '流年mutagen长度4');

console.log('耗时', Date.now() - t0, 'ms; fails =', fails);
process.exit(fails ? 1 : 0);
