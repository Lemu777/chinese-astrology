// ui.mjs —— 八字渲染层（可测纯函数 + DOM glue）
import { fullReport } from './engine.mjs';
import { DIMENSIONS } from './kb.mjs';
import { STEMS, BRANCHES, CANGGAN, shiShen, twelveStage } from './oracle.mjs';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const band = s => s >= 70 ? 'hi' : s >= 40 ? 'md' : 'lo';
const posName = ['年柱', '月柱', '日柱', '时柱'];
const PKEY = ['year', 'month', 'day', 'hour'];

export function compute(input) {
  return fullReport(input, { endVa: input.years || 96 });
}

// 四柱命盘卡
export function renderPillars(rep) {
  const { ana, chart } = rep;
  const cells = posName.map((pn, i) => {
    const gz = ana.pillars[PKEY[i]];
    const ss = ana.stemSS[i], b = ana.branchIdx[i];
    const cang = CANGGAN[b].map(s => `${STEMS[s]}·${shiShen(ana.dayStem, s)}`).join(' ');
    return `<div class="pcell"><div class="ph2"><b>${pn}</b></div>
    <div class="gz2">${esc(gz)}</div>
    <div class="psub">干：${esc(ss)}</div>
    <div class="psub">支：${esc(BRANCHES[b])} 藏 ${esc(cang)}</div>
    <div class="psub">日主处「${esc(twelveStage(ana.dayStem, b))}」</div></div>`;
  }).join('');
  const st = ana.strong ? '身强' : ana.weak ? '身弱' : '中和';
  return `<div class="pgrid">${cells}</div>
  <div class="pmeta">日主 ${esc(STEMS[ana.dayStem])}（${esc(ana.dayXing)}）｜旺衰 <b>${st}（${ana.strength} 分）</b>｜${esc(ana.yongNote)}</div>
  <div class="pmeta">喜用神：<b class="hi">${esc(ana.yongSet.join('、'))}</b>｜忌神：<b class="lo">${esc(ana.jiSet.join('、'))}</b>｜五行所缺：${esc(ana.missing.join('、') || '无')}</div>
  <div class="pmeta">${esc(rep.input.gender)}命｜大运${chart.plan.forward ? '顺' : '逆'}排｜${chart.plan.startVaYear} 岁上运（约公历 ${chart.plan.startYear} 年 ${chart.plan.startM} 月）｜虚岁口径（周岁≈虚岁-1）</div>`;
}

// 命局分析：组合判词 + 神煞 + 地支关系
export function renderAna(rep) {
  const a = rep.ana;
  const comboHtml = a.combos.length
    ? a.combos.map(c => `<div class="geju"><b>${esc(c.name)}</b><span class="src">${esc(c.source)}</span><p>${esc(c.text)}</p></div>`).join('')
    : '<p class="dim-line">未命中盲派组合判词清单。</p>';
  const sha = [];
  if (a.tianyi.length) sha.push(`天乙贵人：${esc(a.tianyi.map(b => BRANCHES[b]).join('、'))}——危难有救，多贵人扶助`);
  if (a.wenchang.length) sha.push(`文昌入命：${esc(a.wenchang.join('、'))}——利学业文书，气质秀雅`);
  if (a.diaohou) sha.push(`调候提示：${esc(a.diaohou)}`);
  const rel = a.relLines.map(l => `<li>${esc(l.text)}</li>`).join('');
  return `<div class="pmeta"><b>盲派组合做功（${a.combos.length} 项）</b></div>${comboHtml}
  <div class="pmeta"><b>神煞（仅取《渊海子平》可靠二项+调候）</b></div><ul>${sha.map(s => `<li>${s}</li>`).join('') || '<li>无</li>'}</ul>
  <div class="pmeta"><b>地支关系与战局</b></div><ul>${rel || '<li>四柱地支无冲合刑害破</li>'}</ul>
  <div class="pmeta"><b>命局判词（十神逐柱）</b></div>
  <details class="dim"><summary>展开 ${a.lines.length} 条逐柱判词</summary><ul>${a.lines.map(l => `<li>${esc(l.text)}</li>`).join('')}</ul></details>`;
}

// 先天八维（基调盘）
export function renderLife(rep) {
  const a = rep.ana;
  return DIMENSIONS.map(d => {
    const ls = a.lines.filter(l => l.id.startsWith('dim:' + d.id + ':')).map(l => l.text);
    const qc = a.combos.filter(c => c.dims && c.dims[d.id]).map(c => `【${c.name}】${c.text}`);
    return `<details class="dim"><summary><b>${esc(d.name)}</b> <span class="sc ${band(a.dims[d.id])}">${a.dims[d.id]} 分</span></summary>
    <ul>${[...qc, ...ls].map(t => `<li>${esc(t)}</li>`).join('') || '<li>无特别判词，看逐年运势</li>'}</ul></details>`;
  }).join('');
}

// 大运表
export function renderDayun(rep) {
  const rows = rep.table.steps.map(s => `<tr><td>${s.idx === 0 ? '—' : s.idx}</td>
    <td>${s.pre ? '童蒙限' : `<b>${esc(s.gz)}</b>`}</td>
    <td>${s.startVa}-${s.endVa} 岁</td>
    <td>${s.pre ? '—' : `${s.startYear} 年起`}</td>
    <td>${s.pre ? '人生基调由年月柱与家庭主导' : `${esc(rep.chart.plan.forward ? '顺行' : '逆行')}·看流年落此段`}</td></tr>`).join('');
  return `<table class="ytable dayun"><thead><tr><th>#</th><th>大运</th><th>虚岁区间</th><th>起始</th><th>说明</th></tr></thead><tbody>${rows}</tbody></table>
  <p class="dim-line">大运每步 10 年，起运岁数=出生距节令天数÷3（折算年月日），方向由年干阴阳与性别定（阳男阴女顺排）。</p>`;
}

export function yearRowHTML(y, i) {
  const dimCells = DIMENSIONS.map(d => {
    const s = y.dims[d.id].score;
    return `<td class="sc ${band(s)}" title="${esc(d.name)} ${s}">${s}</td>`;
  }).join('');
  return `<tr class="yrow" data-i="${i}">
    <td>${y.lunarYear}</td><td>${esc(y.ganzhi)}</td><td>${y.va}<i class="dr2">${y.zhou}</i></td>
    <td>${y.dayun.pre ? `童蒙限<i class="dr2">${y.dayun.range[0]}-${y.dayun.range[1]}</i>` : `${esc(y.dayun.gz)}<i class="dr2">${y.dayun.range[0]}-${y.dayun.range[1]}</i>`}</td>
    <td>${esc(y.yearShi)}</td>${dimCells}<td class="exp">▾</td></tr>
  <tr class="ydetail" hidden><td colspan="14"><div class="yd"></div></td></tr>`;
}

export function yearDetailHTML(y) {
  return `<div class="ytheme"><b>${y.lunarYear} 年（${esc(y.ganzhi)}）· 虚岁 ${y.va}/周岁 ${y.zhou} · ${esc(y.stage.theme)}</b>
  <p>${esc(y.theme)}</p><p class="dim-line">阶段建议：${esc(y.stage.advice)}</p></div>
  <div class="ygrid">${DIMENSIONS.map(d => {
    const x = y.dims[d.id];
    return `<div class="dimcard"><div class="dh"><b>${esc(d.name)}</b><span class="sc ${band(x.score)}">${x.score}</span></div>
    <ul>${x.sugg.map(s => `<li>${esc(s.text)}</li>`).join('')}</ul></div>`;
  }).join('')}</div>
  <div class="qtrs">${y.quarters.map(q => `<details class="qtr"><summary><b>${esc(q.name)}季（${esc(q.solar)}｜${q.monthsGZ.map(esc).join(' ')}）</b>　${DIMENSIONS.map(d => `<span class="qs ${band(q.dims[d.id].score)}" title="${esc(d.name)}">${q.dims[d.id].score}</span>`).join('')}</summary>
    <div class="qgrid">${DIMENSIONS.map(d => {
    const x = q.dims[d.id];
    return `<div class="dimcard"><div class="dh"><b>${esc(d.name)}</b><span class="sc ${band(x.score)}">${x.score}</span></div>
      <ul>${x.sugg.map(s => `<li>${esc(s.text)}</li>`).join('')}</ul></div>`;
  }).join('')}</div>
    ${q.evLines.length ? `<ul class="evl">${q.evLines.map(l => `<li>${esc(l.text)}</li>`).join('')}</ul>` : ''}</details>`).join('')}</div>`;
}

export function renderYears(rep, from = 0, to = Infinity) {
  const ys = rep.table.years;
  const rows = ys.map((y, i) => ({ y, i })).filter(({ y }) => y.va >= from && y.va <= to);
  return `<table class="ytable"><thead><tr>
    <th>农历年</th><th>干支</th><th>虚/周岁</th><th>大运</th><th>流年干十神</th>
    ${DIMENSIONS.map(d => `<th>${esc(d.name)}</th>`).join('')}<th></th></tr></thead>
    <tbody>${rows.map(({ y, i }) => yearRowHTML(y, i)).join('')}</tbody></table>`;
}

// —— DOM glue（浏览器） ——
export function initUI() {
  const $ = s => document.querySelector(s);
  $('#f').addEventListener('submit', e => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const input = {
      name: fd.get('name') || '', gender: fd.get('gender'),
      kind: fd.get('kind'), date: fd.get('date').trim().replace(/年|月/g, '-').replace(/日/, ''),
      timeIndex: +fd.get('timeIndex'), leap: fd.get('leap') === 'on',
      dayDivide: fd.get('dayDivide') === 'forward' ? 'forward' : 'current',
      years: Math.min(120, Math.max(40, +fd.get('years') || 96)),
    };
    const btn = $('#go'); btn.disabled = true; btn.textContent = '排盘中…';
    setTimeout(() => {
      try {
        window.__rep = compute(input);
        $('#pillars').innerHTML = renderPillars(window.__rep);
        $('#ana').innerHTML = renderAna(window.__rep);
        $('#dayun').innerHTML = renderDayun(window.__rep);
        $('#life').innerHTML = renderLife(window.__rep);
        $('#years').innerHTML = renderYears(window.__rep);
        $('#result').classList.remove('hidden');
        bindYears();
        $('#result').scrollIntoView?.({ behavior: 'instant' });
      } catch (err) { alert('排盘失败：' + err.message); }
      btn.disabled = false; btn.textContent = '排 盘';
    }, 30);
  });
  function bindYears() {
    document.querySelectorAll('.yrow').forEach(tr => tr.addEventListener('click', () => {
      const det = tr.nextElementSibling, box = det.querySelector('.yd');
      if (!det.hidden) { det.hidden = true; return; }
      document.querySelectorAll('.ydetail:not([hidden])').forEach(x => { if (x !== det) x.hidden = true; });
      if (!box.dataset.done) { box.innerHTML = yearDetailHTML(window.__rep.table.years[+tr.dataset.i]); box.dataset.done = '1'; }
      det.hidden = false;
    }));
  }
  document.querySelectorAll('[data-range]').forEach(b => b.addEventListener('click', () => {
    const [a, z] = b.dataset.range.split('-').map(Number);
    $('#years').innerHTML = renderYears(window.__rep, a, z);
    bindYears();
  }));
}
