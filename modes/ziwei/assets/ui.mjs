// ui.mjs —— 渲染层（可测纯函数 + DOM glue）
import { fullReport } from './engine.mjs';
import { DIMENSIONS } from './kb.mjs';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const band = s => s >= 70 ? 'hi' : s >= 40 ? 'md' : 'lo';
const mutTag = m => `<span class="mt mt-${({ '禄': 'l', '权': 'q', '科': 'k', '忌': 'j' })[m]}">${m}</span>`;

const CELL_POS = { '寅': [3, 0], '卯': [2, 0], '辰': [1, 0], '巳': [0, 0], '午': [0, 1], '未': [0, 2], '申': [0, 3], '酉': [1, 3], '戌': [2, 3], '亥': [3, 3], '子': [3, 2], '丑': [3, 1] };

export function compute(input) {
  const rep = fullReport(input, { endVirtual: input.endVirtual || 82 });
  return rep;
}

export function renderChart(rep) {
  const a = rep.chart, ana = rep.ana;
  const cells = [];
  for (const p of ana.palaces) {
    const [r, c] = CELL_POS[p.branch];
    const stars = p.major.map(s => `<div class="star">${esc(s.name)}<i>${esc(s.brightness || '')}</i>${s.mutagen ? mutTag(s.mutagen) : ''}</div>`).join('');
    const minors = p.minor.map(s => `<div class="mstar">${esc(s.name)}${s.mutagen ? mutTag(s.mutagen) : ''}</div>`).join('') +
      p.adj.filter(n => !p.minor.some(m => m.name === n)).slice(0, 6).map(n => `<div class="astar">${esc(n)}</div>`).join('');
    cells.push(`<div class="cell" style="grid-row:${r + 1};grid-column:${c + 1}" data-palace="${p.name}">
      <div class="ph"><b>${p.name}</b>${p.isBody ? '<em class="body-tag">身</em>' : ''}<span>${esc(p.stem)}${esc(p.branch)}</span><span class="dr">${p.decadal[0]}-${p.decadal[1]}</span></div>
      ${stars}${minors}</div>`);
  }
  const center = `<div class="center">
    <div class="cname">${esc(rep.input.name || '盘主')} · ${esc(rep.input.gender)}命</div>
    <div>公历 ${esc(ana.solarDate)}｜农历 ${esc(ana.lunarDate)}｜${esc(ana.time)}</div>
    <div>八字 ${esc(ana.chineseDate)}</div>
    <div class="hl">命宫 ${esc(ana.soul)} ｜ 身宫 ${esc(ana.body)} ｜ ${esc(ana.fiveElements)}</div>
    <div>${esc(ana.zodiac)}肖 · ${esc(ana.sign)}座</div>
    <div class="mutline">生年四化：${ana.natalMut.join('、')}</div>
    <div class="tip">点击宫位查看逐宫详解</div>
  </div>`;
  return `<div class="grid">${cells.join('')}${center}</div>
  <div id="palace-detail" class="panel hidden"></div>`;
}

export function renderPalaceDetail(p) {
  return `<h3>${esc(p.name)}宫（${esc(p.stem)}${esc(p.branch)}）· 宫分 ${p.score}</h3>
  <p class="dim-line">大限 ${p.decadal[0]}–${p.decadal[1]} 岁${p.isBody ? ' · 身宫' : ''}</p>
  <ul>${p.lines.map(l => `<li>${esc(l.text)}</li>`).join('')}</ul>`;
}

export function renderGeju(rep) {
  const g = rep.ana.geju;
  if (!g.length) return '<p>本盘未命中下列经典格局清单（格局判定基于命宫三方四正与生年四化）。</p>';
  return g.map(x => `<div class="geju"><b>${esc(x.name)}</b><span class="src">${esc(x.source)}</span><p>${esc(x.text)}</p></div>`).join('');
}

export function renderLife(rep) {
  return DIMENSIONS.map(d => {
    const ls = rep.ana.life[d.id];
    return `<details class="dim"><summary><b>${esc(d.name)}</b> <span class="s">${esc(rep.table.dimBase[d.id])}分</span></summary>
    <p class="dim-line">${esc(d.palaces.map(([n, w]) => n + '宫' + Math.round(w * 100) + '%').join(' + '))}</p>
    <ul>${ls.map(l => `<li>${esc(l.text)}</li>`).join('')}</ul></details>`;
  }).join('');
}

export function yearRowHTML(y, i) {
  const dimCells = DIMENSIONS.map(d => {
    const s = y.dims[d.id].score;
    return `<td class="sc ${band(s)}" title="${esc(d.name)} ${s}">${s}</td>`;
  }).join('');
  const muts = ['禄', '权', '科', '忌'].map(m => y.mutagen[m] ? `${esc(y.mutagen[m])}${mutTag(m)}` : '').join('');
  return `<tr class="yrow" data-i="${i}">
    <td>${y.lunarYear}</td><td>${esc(y.ganzhi)}</td><td>${y.virtualAge}</td>
    <td>${y.decade.childhood ? '童限' : `${esc(y.decade.palace)}<i class="dr2">${y.decade.range[0]}-${y.decade.range[1]}</i>`}</td>
    <td>${esc(y.yearPalace.name)}</td><td class="mutcell">${muts}</td>${dimCells}
    <td class="exp">▾</td></tr>
  <tr class="ydetail" hidden><td colspan="15"><div class="yd"></div></td></tr>`;
}

export function yearDetailHTML(y) {
  const muts = ['禄', '权', '科', '忌'].filter(m => y.mutagen[m]).map(m => `${esc(y.mutagen[m])}<b class="mt mt-${({ '禄': 'l', '权': 'q', '科': 'k', '忌': 'j' })[m]}">化${m}</b>`).join('　');
  return `<div class="ytheme"><b>农历${y.lunarYear}年（${esc(y.ganzhi)}）· 虚岁${y.virtualAge}</b><p>${esc(y.theme)}</p><p>流年四化：${muts}</p></div>
  <div class="ygrid">${DIMENSIONS.map(d => {
    const x = y.dims[d.id];
    return `<div class="dimcard"><div class="dh"><b>${esc(d.name)}</b><span class="sc ${band(x.score)}">${x.score}</span></div>
    <ul>${x.sugg.map(s => `<li class="${s.tag || ''}">${esc(s.text)}</li>`).join('')}</ul></div>`;
  }).join('')}</div>
  <div class="qtrs">${y.quarters.map(q => `<details class="qtr"><summary><b>${esc(q.name)}</b>　${DIMENSIONS.map(d => `<span class="qs ${band(q.dims[d.id].score)}" title="${esc(d.name)}">${q.dims[d.id].score}</span>`).join('')}</summary>
    <div class="qgrid">${DIMENSIONS.map(d => {
    const x = q.dims[d.id];
    return `<div class="dimcard"><div class="dh"><b>${esc(d.name)}</b><span class="sc ${band(x.score)}">${x.score}</span></div>
      <ul>${x.sugg.map(s => `<li>${esc(s.text)}</li>`).join('')}</ul></div>`;
  }).join('')}</div></details>`).join('')}</div>`;
}

export function renderYears(rep, from = 0, to = Infinity) {
  const ys = rep.table.years;
  const rows = ys.map((y, i) => ({ y, i })).filter(({ y }) => y.virtualAge >= from && y.virtualAge <= to);
  return `<table class="ytable"><thead><tr>
    <th>农历年</th><th>干支</th><th>虚岁</th><th>大限</th><th>流年命宫</th><th>流年四化</th>
    ${DIMENSIONS.map(d => `<th>${esc(d.name.slice(0, 2))}</th>`).join('')}<th></th></tr></thead>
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
      school: fd.get('school'), dayDivide: fd.get('dayDivide') === 'current' ? 'current' : 'next',
      endVirtual: Math.min(120, Math.max(40, +fd.get('endVirtual') || 82)),
    };
    const btn = $('#go'); btn.disabled = true; btn.textContent = '排盘中…';
    setTimeout(() => {
      try {
        window.__rep = compute(input);
        $('#chart').innerHTML = renderChart(window.__rep);
        $('#geju').innerHTML = renderGeju(window.__rep);
        $('#life').innerHTML = renderLife(window.__rep);
        $('#years').innerHTML = renderYears(window.__rep);
        $('#result').classList.remove('hidden');
        bindChart(); bindYears();
        $('#result').scrollIntoView?.({ behavior: 'instant' });
      } catch (err) { alert('排盘失败：' + err.message); }
      btn.disabled = false; btn.textContent = '排 盘';
    }, 30);
  });
  function bindChart() {
    document.querySelectorAll('.cell').forEach(c => c.addEventListener('click', () => {
      const p = window.__rep.ana.palaces.find(x => x.name === c.dataset.palace);
      const d = $('#palace-detail');
      d.innerHTML = renderPalaceDetail(p);
      d.classList.remove('hidden');
      document.querySelectorAll('.cell.sel').forEach(x => x.classList.remove('sel'));
      c.classList.add('sel');
    }));
  }
  function bindYears() {
    document.querySelectorAll('.yrow').forEach(tr => tr.addEventListener('click', () => {
      const det = tr.nextElementSibling, box = det.querySelector('.yd');
      if (!det.hidden) { det.hidden = true; return; }
      document.querySelectorAll('.ydetail:not([hidden])').forEach(x => { if (x !== det) x.hidden = true; });
      if (!box.dataset.done) { box.innerHTML = yearDetailHTML(window.__rep.table.years[+tr.dataset.i]); box.dataset.done = '1'; }
      det.hidden = false;
    }));
  }
  // 年段快筛
  document.querySelectorAll('[data-range]').forEach(b => b.addEventListener('click', () => {
    const [a, z] = b.dataset.range.split('-').map(Number);
    $('#years').innerHTML = renderYears(window.__rep, a, z);
    bindYears();
  }));
}
