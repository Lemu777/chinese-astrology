import { createChart, buildLifeTable } from '../../assets/engine.mjs';
import { fixIndex, fixEarthlyBranchIndex, getMutagensByHeavenlyStem } from 'iztro/lib/utils/index.js';
import { solar2lunar, getHeavenlyStemAndEarthlyBranchBySolarDate } from 'lunar-lite';

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL:', m); } };
const EB = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];

const CASES = [
  { gender: '男', kind: 'solar', date: '1987-10-31', timeIndex: 6, school: 'sanhe', dayDivide: 'next' },
  { gender: '女', kind: 'solar', date: '2000-02-15', timeIndex: 0, school: 'zhongzhou', dayDivide: 'next' },
  { gender: '男', kind: 'lunar', date: '1975-6-9', leap: true, timeIndex: 12, school: 'sanhe', dayDivide: 'next' },
  { gender: '女', kind: 'solar', date: '1995-08-08', timeIndex: 3, school: 'sanhe', dayDivide: 'current' },
];

for (const c of CASES) {
  const a = createChart(c);
  const bl = solar2lunar(a.solarDate);
  const t0 = Date.now();
  const tbl = buildLifeTable(a, { endVirtual: 82 });
  const ms = Date.now() - t0;
  ok(tbl.years.length === 82, `${c.date} 年表行数 ${tbl.years.length}`);
  console.log(`${c.date} buildLifeTable ${ms}ms`);
}
console.log('---- 精确对齐 ----');
for (const c of CASES) {
  const a = createChart(c);
  const bl = solar2lunar(a.solarDate);
  let n = 0;
  for (let k = 0; k < 82; k += 6) {
    const Y = bl.lunarYear + k;
    const va = k + 1;
    const h = a.horoscope(`${Y}-6-15`, 0); // 公历6-15（多数年份落在该农历年内）
    const gz = getHeavenlyStemAndEarthlyBranchBySolarDate(`${Y}-6-15`, 0, { year: 'normal', month: 'normal' });
    ok(h.yearly.heavenlyStem === gz.yearly[0] && h.yearly.earthlyBranch === gz.yearly[1], `${c.date} ${Y} 年干支 ${h.yearly.heavenlyStem}${h.yearly.earthlyBranch} vs ${gz.yearly}`);
    ok(JSON.stringify(h.yearly.mutagen) === JSON.stringify(getMutagensByHeavenlyStem(gz.yearly[0])), `${c.date} ${Y} 年四化`);
    ok(h.yearly.index === fixEarthlyBranchIndex(gz.yearly[1]), `${c.date} ${Y} 流年宫`);
    ok(h.age.nominalAge === va + (gz.yearly[1] === undefined ? 0 : 0), `${c.date} ${Y} 虚岁 ${h.age.nominalAge} vs ${va}`);
    const dl = solar2lunar(`${Y}-6-15`);
    const mIdx = fixIndex(fixEarthlyBranchIndex(gz.yearly[1]) - (bl.lunarMonth + (bl.isLeap && bl.lunarDay > 15 ? 1 : 0)) + (c.timeIndex === 12 ? 0 : c.timeIndex) + (dl.lunarMonth + (dl.isLeap && dl.lunarDay > 15 ? 1 : 0)));
    ok(h.monthly.index === mIdx, `${c.date} ${Y} 流月宫 ${h.monthly.index} vs ${mIdx}`);
    ok(JSON.stringify(h.monthly.mutagen) === JSON.stringify(getMutagensByHeavenlyStem(gz.monthly[0])), `${c.date} ${Y} 月四化 ${h.monthly.mutagen} vs ${getMutagensByHeavenlyStem(gz.monthly[0])}`);
    n++;
  }
  console.log(`${c.date} 对齐${n}点`);
}
console.log('fails =', fails);
process.exit(fails ? 1 : 0);
