// report.mjs —— 互证交付物生成（CSV 年表 + 互证详批 MD）。Node 专用。
import { writeFileSync } from 'fs';
import { DIM_IDS, DIM_NAMES, VERDICT_TEXT, synthYear } from './engine.mjs';

export function writeHybridCsv(p, hybrid) {
  const head = ['农历年', '干支', '虚岁', '紫微大限', '八字大运',
    ...DIM_IDS.flatMap(id => [`${DIM_NAMES[id]}·紫微`, `${DIM_NAMES[id]}·八字`, `${DIM_NAMES[id]}·分差`, `${DIM_NAMES[id]}·档位`])];
  const cn = { same: '一致', adjacent: '相邻', conflict: '背离' };
  const rows = hybrid.align.years.map(y => [
    y.lunarYear, y.ganzhi, y.va,
    y.zwDecade.range ? `${y.zwDecade.palace}(${y.zwDecade.range.join('-')})` : y.zwDecade.palace,
    y.bzDayun.gz === '童蒙限' ? '童蒙限' : `${y.bzDayun.gz}(${y.bzDayun.range.join('-')})`,
    ...DIM_IDS.flatMap(id => {
      const d = y.dims[id];
      return [d.zw.score, d.bz.score, d.gap, cn[d.consensus]];
    }),
  ]);
  writeFileSync(p, '\uFEFF' + [head, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n'));
  return `${rows.length}年×${head.length}列`;
}

// 宫名去重：'命宫' 不再拼成 '命宫宫'
function palN(n){ return !n ? n : (n.endsWith('宫') ? n : n + '宫'); }

export function writeHybridMd(p, hybrid, focusYear, zwRep, bzRep) {
  const L = [`# 双盘互证 · 紫微斗数 × 八字命理（${hybrid.align.name || ''}）`, '',
    `- 覆盖：农历 ${hybrid.meta.yearsRange[0]}-${hybrid.meta.yearsRange[1]} 年（虚岁 ${hybrid.align.years[0].va}-${hybrid.align.years[hybrid.align.years.length - 1].va}，共 ${hybrid.meta.span} 年）`,
    `- 紫微：命宫 ${hybrid.ziwei.soul}｜身宫 ${hybrid.ziwei.body}｜${hybrid.ziwei.fiveElements}｜八字 ${hybrid.ziwei.chineseDate}`,
    `- 八字：${Object.values(hybrid.bazi.pillars).join(' ')}｜日主 ${hybrid.bazi.dayXing}·${hybrid.bazi.strengthLabel}（${hybrid.bazi.strength}）｜喜用 ${hybrid.bazi.yongSet.join('、')}`,
    '', '## 一致性总览', '',
    '| 维度 | Pearson r | 档位一致率 | 平均分差 | 判定 |', '|---|---|---|---|---|',
    ...DIM_IDS.map(id => {
      const m = hybrid.metrics.perDim[id];
      return `| ${DIM_NAMES[id]} | ${m.r} | ${(m.bandAgree * 100).toFixed(0)}% | ${m.meanGap} | ${m.verdict === 'corroborated' ? '互证' : m.verdict === 'divergent' ? '分歧' : '独立'} |`;
    }), '',
    `整体：平均 r=${hybrid.metrics.overall.avgR}，档位一致率 ${(hybrid.metrics.overall.agreeRate * 100).toFixed(0)}%，平均分差 ${hybrid.metrics.overall.avgGap}。`, ''];

  L.push('## 逐维判定', '');
  for (const id of DIM_IDS) {
    const m = hybrid.metrics.perDim[id];
    L.push(`### ${DIM_NAMES[id]}（${m.verdict === 'corroborated' ? '互证' : m.verdict === 'divergent' ? '分歧' : '独立'}）`, '', VERDICT_TEXT[m.verdict], '');
  }

  const ev = hybrid.events;
  const fmt = list => list.length ? list.map(e => `- ${e.lunarYear} 年（${e.va} 岁）· ${DIM_NAMES[e.dim]}`).join('\n') : '- 无';
  L.push('## 共振与冲突年份', '', '### 双引擎共振高峰（一致看旺，强信号）', '', fmt(ev.resonanceHigh), '',
    '### 双引擎共振低谷（一致看弱，需防守）', '', fmt(ev.resonanceLow), '',
    '### 冲突年（一旺一弱，置信度低）', '', fmt(ev.conflicts), '');

  L.push('## 大限 × 大运对齐', '', '| 虚岁 | 紫微大限 | 八字大运 | 覆盖农历年 |', '|---|---|---|---|',
    ...hybrid.timeline.map(s => `| ${s.from}-${s.to} | ${s.zwRange ? `${palN(s.zwPalace)}(${s.zwRange.join('-')})` : s.zwPalace} | ${s.bzGZ === '童蒙限' ? '童蒙限' : `${s.bzGZ}(${s.bzRange.join('-')})`} | ${s.years[0]}-${s.years[s.years.length - 1]} |`), '');

  const y = hybrid.align.years.find(v => v.lunarYear === focusYear) || hybrid.align.years[hybrid.align.years.length - 1];
  const sy = synthYear(y, hybrid.metrics.perDim);
  L.push(`## ${y.lunarYear} 年合成详批（虚岁 ${sy.va}·${y.ganzhi}年）`, '',
    `本年紫微大限：${y.zwDecade.range ? `${palN(y.zwDecade.palace)}（${y.zwDecade.range.join('-')} 岁）` : y.zwDecade.palace}｜八字大运：${y.bzDayun.gz === '童蒙限' ? '未上运' : y.bzDayun.gz}`, '');
  const zy = zwRep && zwRep.table.years.find(v => v.lunarYear === y.lunarYear);
  const by = bzRep && bzRep.table.years.find(v => v.lunarYear === y.lunarYear);
  for (const id of DIM_IDS) {
    const d = sy.dims[id];
    L.push(`### ${DIM_NAMES[id]}（合成 ${d.blended} 分·${d.blendedBand === 'hi' ? '旺' : d.blendedBand === 'mid' ? '平' : '弱'}｜置信度 ${d.confidence}）`, '', d.summary, '');
    if (zy) L.push('**紫微本维建议**：', ...zy.dims[id].sugg.map(s => `- ${s.text}`), '');
    if (by) L.push('**八字本维建议**：', ...by.dims[id].sugg.map(s => `- ${s.text}`), '');
  }
  L.push('---', '',
    '> 免责声明：本报告为紫微斗数与八字两套独立古典体系的工程化模型交叉比对，共振不等于必然、分歧不代表出错，全部内容仅供自我反思与规划参考，不构成医疗、投资、法律或心理建议。', '');
  writeFileSync(p, L.join('\n'));
  return y.lunarYear;
}
