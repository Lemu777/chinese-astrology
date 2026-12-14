// test-hybrid.mjs —— 互证引擎验证：统计基元单测 + 双盘集成不变量 + CLI 端到端
import { strict as assert } from 'assert';
import { spawnSync } from 'child_process';
import { readFileSync, existsSync, rmSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { pearson, classifyDim, crossAlign, dimMetrics, findEvents, decadeTimeline, synthYear, buildHybrid, DIM_IDS } from '../engine.mjs';
import { fullReport as zwFull } from '../../modes/ziwei/assets/engine.mjs';
import { fullReport as bzFull } from '../../modes/bazi/assets/engine.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CHINESE_ASTRO = dirname(ROOT);
let n = 0;
const ok = m => { n++; console.log(`  ✓ ${m}`); };

// ── 1. 统计基元 ──
assert.equal(pearson([1, 2, 3], [1, 2, 3]), 1);
assert.equal(pearson([1, 2, 3], [3, 2, 1]), -1);
assert.equal(Math.abs(pearson([1, 2, 3], [2, 4, 6]) - 1) < 1e-9, true);
assert.equal(pearson([5, 5, 5], [1, 2, 3]), 0); // 零方差
assert.equal(classifyDim(0.8, 0.8), 'corroborated');
assert.equal(classifyDim(-0.3, 0.5), 'divergent');
assert.equal(classifyDim(0.9, 0.2), 'divergent');
assert.equal(classifyDim(0.1, 0.5), 'independent');
ok('统计基元：pearson/classifyDim 边界');

// 合成表对齐：手工构造 schema 兼容的年表
const mkTable = (y0, len, fn) => ({ years: Array.from({ length: len }, (_, k) => {
  const va = k + 1;
  const dims = {};
  for (const id of DIM_IDS) {
    const s = fn(id, va);
    dims[id] = { score: s, band: s >= 70 ? 'hi' : s >= 40 ? 'mid' : 'lo', sugg: [{ id: 't', text: 'x' }] };
  }
  return { lunarYear: y0 + k, ganzhi: '甲子', virtualAge: va, va, zhou: va - 1,
    decade: { palace: '命宫', range: [1, 10], childhood: false }, dayun: { pre: false, gz: '甲子', range: [1, 10] },
    dims };
}) });
const mkDimTable = t => ({ years: t.years.map(y => ({ ...y, dims: y.dims })) });
const zwT = mkTable(1987, 50, (id, va) => 50 + Math.sin(va / 5) * 30);
const bzT = mkTable(1987, 60, (id, va) => 50 + Math.sin(va / 5) * 30); // 同波形更长
const ali = crossAlign(zwT, bzT);
assert.equal(ali.years.length, 50); // 取交集
assert.deepEqual(ali.years.map(y => y.va), Array.from({ length: 50 }, (_, i) => i + 1));
assert.equal(ali.years[0].lunarYear, 1987);
for (const y of ali.years) for (const id of DIM_IDS) {
  const d = y.dims[id];
  assert.equal(d.consensus, 'same');
  assert.ok(d.gap <= 0.51);
}
ok('对齐：交集年数、虚岁序列、同波形 consensus=same');

const mz = dimMetrics(ali.years);
for (const id of DIM_IDS) {
  const m = mz.perDim[id];
  assert.ok(m.r >= -1 && m.r <= 1 && m.bandAgree >= 0 && m.bandAgree <= 1);
  assert.equal(m.verdict, 'corroborated');
}
assert.ok(mz.overall.avgR > 0.99);
ok('指标：r/一致率有界，同波形判互证');

const ev = findEvents(ali.years);
for (const e of [...ev.resonanceHigh, ...ev.resonanceLow, ...ev.conflicts]) assert.ok(ali.years.some(y => y.lunarYear === e.lunarYear));
for (const c of ev.conflicts) assert.ok(['ziwei', 'bazi'].includes(c.hiSide));
ok('事件：年份均在对齐表内，冲突 hiSide 合法');

const tl = decadeTimeline(ali.years);
assert.equal(tl.length, 1);
assert.equal(tl[0].from, 1); assert.equal(tl[0].to, 50);
ok('时间轴：连续段合并');

// 反向波形 → 分歧 + 冲突事件
const bzT2 = mkTable(1987, 50, (id, va) => 50 - Math.sin(va / 5) * 30);
const ali2 = crossAlign(zwT, bzT2);
const mz2 = dimMetrics(ali2.years);
assert.equal(mz2.perDim.career.verdict, 'divergent');
assert.ok(findEvents(ali2.years).conflicts.length > 0);
ok('分歧路径：反波形判分歧且产生冲突年');

const sy = synthYear(ali2.years[10], mz2.perDim);
assert.ok(sy.dims.career.confidence === '低');
assert.ok(sy.dims.career.summary.includes('背离'));
const sySame = synthYear(ali.years[10], mz.perDim);
assert.equal(sySame.dims.career.confidence, '高');
ok('合成结论：背离年低置信、一致年高置信');

// ── 2. 双引擎真实盘集成 ──
const zwIn = { name: '测试', gender: '男', kind: 'solar', date: '1987-10-31', timeIndex: 6, leap: false, school: 'sanhe', dayDivide: 'current', endVirtual: 82 };
const bzIn = { name: '测试', gender: '男', kind: 'solar', date: '1987-10-31', timeIndex: 6, leap: false, dayDivide: 'current', years: 82 };
const h = buildHybrid(zwFull(zwIn, { endVirtual: 82 }), bzFull(bzIn, { endVa: 82 }));
assert.equal(h.meta.span, 82);
assert.deepEqual(h.meta.yearsRange, [h.align.years[0].lunarYear, h.align.years[81].lunarYear]);
assert.equal(h.align.years[0].va, 1);
for (const id of DIM_IDS) {
  const m = h.metrics.perDim[id];
  assert.ok(Number.isFinite(m.r) && m.r >= -1 && m.r <= 1, `${id} r bounds`);
  assert.ok(m.meanGap >= 0 && m.meanGap <= 100);
}
const tlH = decadeTimeline(h.align.years);
let va = 0;
for (const s of tlH) { assert.equal(s.from, va + 1); va = s.to; }
assert.equal(va, 82); // 时间轴无缝覆盖
const h2 = buildHybrid(zwFull(zwIn, { endVirtual: 82 }), bzFull(bzIn, { endVa: 82 }));
assert.deepEqual(JSON.stringify(h), JSON.stringify(h2)); // 确定性
ok(`真实盘集成：82 年对齐、指标有界、时间轴无缝、结果确定性（共振峰 ${h.events.resonanceHigh.length}·谷 ${h.events.resonanceLow.length}·冲突 ${h.events.conflicts.length}）`);

// 农历输入 + 中州派路径
const hL = buildHybrid(
  zwFull({ ...zwIn, kind: 'lunar', date: '1975-6-9', timeIndex: 12, leap: true, school: 'zhongzhou' }, { endVirtual: 82 }),
  bzFull({ ...bzIn, kind: 'lunar', date: '1975-6-9', timeIndex: 12, leap: true }, { endVa: 82 }));
assert.equal(hL.meta.span, 82);
ok('农历+闰月+晚子时+中州派路径');

// ── 3. CLI 端到端 ──
const out = join(ROOT, '.tmp-test-out');
rmSync(out, { recursive: true, force: true });
const r = spawnSync('node', [join(CHINESE_ASTRO, 'scripts/hybrid.mjs'), '--name', '测试', '--solar', '1987-10-31', '--time', '6', '--gender', '男', '--no-html', '--out-dir', out], { cwd: CHINESE_ASTRO, encoding: 'utf8' });
assert.equal(r.status, 0, `CLI 退出码 ${r.status}: ${r.stderr}`);
const jf = join(out, '测试-1987-10-31-互证.json');
assert.ok(existsSync(jf));
const J = JSON.parse(readFileSync(jf, 'utf8'));
assert.equal(J.meta.span, 82);
assert.ok(existsSync(join(out, '测试-1987-10-31-互证年表.csv')));
const md = join(out, '测试-1987-10-31-2026合成详批.md');
assert.ok(existsSync(md));
assert.ok(readFileSync(md, 'utf8').includes('免责声明'));
const csv = readFileSync(join(out, '测试-1987-10-31-互证年表.csv'), 'utf8');
assert.equal(csv.split('\n').length, 83); // BOM 在首行内：表头+82行
ok('CLI 端到端：JSON/CSV/MD 产物齐全且 schema 正确');
rmSync(out, { recursive: true, force: true });

console.log(`\n互证引擎全部通过 ✓（${n} 组断言）`);
