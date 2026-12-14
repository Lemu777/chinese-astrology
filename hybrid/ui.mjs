// ui.mjs —— 互证交互页：浏览器内同时跑两个引擎并渲染对照报告
import { fullReport as zwFull } from '../modes/ziwei/assets/engine.mjs';
import { fullReport as bzFull } from '../modes/bazi/assets/engine.mjs';
import { buildHybrid, synthYear, DIM_IDS, DIM_NAMES, VERDICT_TEXT } from './engine.mjs';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const $ = id => document.getElementById(id);

function readForm() {
  const kind = $('kind').value, date = $('date').value.trim(), timeIndex = Math.round(+$('time').value);
  const gender = $('gender').value, leap = $('leap').checked;
  const school = $('school').value, dayDivide = $('dayDivide').value;
  const endVirtual = Math.min(120, Math.max(40, Math.round(+$('years').value || 82)));
  const focus = +$('focus').value || null;
  if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(date)) throw new Error('生日格式应为 YYYY-M-D');
  if (!(timeIndex >= 0 && timeIndex <= 12)) throw new Error('时辰序范围 0-12');
  const base = { name: '命主', gender, kind, date, timeIndex, leap };
  return {
    zwIn: { ...base, school, dayDivide, endVirtual },
    bzIn: { ...base, dayDivide, years: endVirtual },
    focus, endVirtual,
  };
}

function svgChart(yrs, zwS, bzS, title) {
  const W = 560, H = 150, L = 30, R = 8, T = 10, B = 16;
  const n = yrs.length, x = i => L + (n === 1 ? 0 : i * (W - L - R) / (n - 1));
  const y = v => T + (100 - v) * (H - T - B) / 100;
  const path = s => s.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const yHi = y(70), yLo = y(40);
  const ticks = [0, Math.floor(n / 2), n - 1].map(i =>
    `<text x="${x(i)}" y="${H - 3}" font-size="9" fill="#8a7a66" text-anchor="middle">${yrs[i]}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%">
  <rect x="${L}" y="${T}" width="${W - L - R}" height="${yLo - T}" fill="#b03030" opacity="0.06"/>
  <rect x="${L}" y="${yHi}" width="${W - L - R}" height="${H - B - yHi}" fill="#2e7d4f" opacity="0.06"/>
  <line x1="${L}" y1="${yHi}" x2="${W - R}" y2="${yHi}" stroke="#2e7d4f" stroke-dasharray="3,3" stroke-width="0.7"/>
  <line x1="${L}" y1="${yLo}" x2="${W - R}" y2="${yLo}" stroke="#b03030" stroke-dasharray="3,3" stroke-width="0.7"/>
  <path d="${path(zwS)}" fill="none" stroke="#a63a2b" stroke-width="1.6"><title>紫微</title></path>
  <path d="${path(bzS)}" fill="none" stroke="#2b5a8a" stroke-width="1.6"><title>八字</title></path>
  ${ticks}</svg>`;
}

function badge(v) {
  const cls = v === 'corroborated' ? 'b-corr' : v === 'divergent' ? 'b-div' : 'b-ind';
  const txt = v === 'corroborated' ? '互证' : v === 'divergent' ? '分歧' : '独立';
  return `<span class="badge ${cls}">${txt}</span>`;
}

function render(h, focusYear) {
  const y0 = h.align.years, yrs = y0.map(y => y.lunarYear);
  const M = h.metrics;
  const zwS = id => y0.map(y => y.dims[id].zw.score), bzS = id => y0.map(y => y.dims[id].bz.score);

  const charts = DIM_IDS.map(id => {
    const m = M.perDim[id];
    return `<div class="chart"><h4>${DIM_NAMES[id]}　${badge(m.verdict)}　<span class="note">r=${m.r}｜档位一致 ${(m.bandAgree * 100).toFixed(0)}%｜均差 ${m.meanGap}</span></h4>
    ${svgChart(yrs, zwS(id), bzS(id), DIM_NAMES[id])}
    <div class="note">${VERDICT_TEXT[m.verdict]}</div></div>`;
  }).join('');

  const fmtEv = (list, cap) => {
    if (!list.length) return '<p class="note">无</p>';
    return '<ul>' + list.slice(0, cap).map(e =>
      `<li>${e.lunarYear} 年（虚岁 ${e.va}）· ${DIM_NAMES[e.dim]}</li>`).join('') +
      (list.length > cap ? `<li class="note">…另有 ${list.length - cap} 年，见 CSV/JSON</li>` : '') + '</ul>';
  };

  const timeline = h.timeline.map(s =>
    `<tr><td>${s.from}-${s.to}</td><td>${s.zwRange ? `${esc(s.zwPalace)}宫（${s.zwRange.join('-')}）` : esc(s.zwPalace)}</td><td>${s.bzGZ === '童蒙限' ? '童蒙限' : `${esc(s.bzGZ)}（${s.bzRange.join('-')}）`}</td><td>${s.years[0]}-${s.years[s.years.length - 1]}</td></tr>`).join('');

  const fy = y0.find(v => v.lunarYear === focusYear) || y0[y0.length - 1];
  const sy = synthYear(fy, M.perDim);
  const synth = DIM_IDS.map(id => {
    const d = sy.dims[id];
    return `<tr><td>${DIM_NAMES[id]}</td><td><span class="badge b-${d.blendedBand}">${d.blended} ${d.blendedBand === 'hi' ? '旺' : d.blendedBand === 'mid' ? '平' : '弱'}</span></td>
    <td>紫微 ${d.zw.score}｜八字 ${d.bz.score}</td><td>${d.confidence}</td><td>${esc(d.summary)}</td></tr>`;
  }).join('');

  const geju = h.ziwei.geju.length ? esc(h.ziwei.geju.join('、')) : '无';
  const combos = h.bazi.combos.length ? esc(h.bazi.combos.join('、')) : '无';
  $('out').innerHTML = `
  <section class="cards">
    <div class="card"><h3>紫微斗数盘</h3>命宫 <b>${esc(h.ziwei.soul)}</b>｜身宫 <b>${esc(h.ziwei.body)}</b>｜${esc(h.ziwei.fiveElements)}<br>
    农历 ${esc(h.ziwei.lunarDate)}｜八字 ${esc(h.ziwei.chineseDate)}<br><span class="note">格局：${geju}</span></div>
    <div class="card"><h3>八字命理盘</h3><b>${Object.values(h.bazi.pillars).join('　')}</b><br>
    日主 ${esc(h.bazi.dayXing)}·${esc(h.bazi.strengthLabel)}（${esc(h.bazi.strength)}）｜喜用 ${esc(h.bazi.yongSet.join('、'))}｜忌 ${esc(h.bazi.jiSet.join('、'))}<br>
    <span class="note">组合判词：${combos}</span></div>
  </section>
  <section><h2>一致性总览（${yrs[0]}-${yrs[yrs.length - 1]} · ${yrs.length} 年）</h2>
    <p>平均 Pearson r=<b>${M.overall.avgR}</b>｜档位一致率 <b>${(M.overall.agreeRate * 100).toFixed(0)}%</b>｜平均分差 ${M.overall.avgGap}｜
    互证 ${M.overall.verdictCounts.corroborated || 0} 维 · 独立 ${M.overall.verdictCounts.independent || 0} 维 · 分歧 ${M.overall.verdictCounts.divergent || 0} 维
    （红线=紫微，蓝线=八字；绿区≥70 旺，红区&lt;40 弱）</p>
    <div class="grid8">${charts}</div>
  </section>
  <section><h2>共振与冲突年份</h2>
    <div class="grid8">
      <div class="chart"><h4>共振高峰（双引擎一致看旺）</h4>${fmtEv(h.events.resonanceHigh, 12)}</div>
      <div class="chart"><h4>共振低谷（双引擎一致看弱）</h4>${fmtEv(h.events.resonanceLow, 12)}</div>
      <div class="chart"><h4>冲突年（一旺一弱，置信度低）</h4>${fmtEv(h.events.conflicts, 12)}</div>
    </div>
  </section>
  <section><h2>大限 × 大运对齐</h2>
    <table><tr><th>虚岁</th><th>紫微大限</th><th>八字大运</th><th>农历年</th></tr>${timeline}</table>
  </section>
  <section><h2>${fy.lunarYear} 年合成详批（虚岁 ${sy.va}·${esc(fy.ganzhi)}年）</h2>
    <p class="note">本年紫微大限：${fy.zwDecade.range ? `${esc(fy.zwDecade.palace)}宫（${fy.zwDecade.range.join('-')} 岁）` : esc(fy.zwDecade.palace)}｜八字大运：${fy.bzDayun.gz === '童蒙限' ? '未上运' : esc(fy.bzDayun.gz)}</p>
    <table><tr><th>维度</th><th>合成档位</th><th>双引擎分</th><th>置信度</th><th>合成结论</th></tr>${synth}</table>
  </section>`;
}

function mount() {
  $('f').addEventListener('submit', e => {
    e.preventDefault();
    const err = $('err');
    err.classList.add('hidden');
    try {
      const { zwIn, bzIn, focus } = readForm();
      const t0 = Date.now();
      const h = buildHybrid(zwFull(zwIn, { endVirtual: zwIn.endVirtual }), bzFull(bzIn, { endVa: bzIn.years }));
      h.align.name = zwIn.name;
      render(h, focus || h.meta.yearsRange[1]);
      console.log(`hybrid done in ${(Date.now() - t0) / 1000 | 0}s`);
    } catch (ex) {
      err.textContent = '错误：' + ex.message;
      err.classList.remove('hidden');
    }
  });
}

if (typeof document !== 'undefined' && document.getElementById('f')) mount();
export { mount };
