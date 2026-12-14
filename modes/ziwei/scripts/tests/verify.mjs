// 全矩阵交叉验证: 独立oracle × iztro（双流派）
import { byLunar } from 'iztro/lib/astro/index.js';
import { config } from 'iztro/lib/astro/config.js';
import { buildChart, getMajorStars } from './oracle.mjs';
import { solar2lunar } from 'lunar-lite/lib/convertor.js';

// 对比核心: 命宫/身宫/五行局/主星/吉煞星/四化/大限
const STAR_KEYS = ['紫微','天机','太阳','武曲','天同','廉贞','天府','太阴','贪狼','巨门','天相','天梁','七杀','破军',
  '左辅','右弼','文昌','文曲','天魁','天钺','擎羊','陀罗','火星','铃星','地空','地劫','禄存','天马','红鸾','天喜','天姚','天刑'];

function diffOne(input) {
  const iz = byLunar(`${input.lunarYear}-${input.lunarMonth}-${input.lunarDay}`, input.timeIndex, input.gender, input.isLeap, true, 'zh-CN');
  if (!iz || !iz.palaces) return ['iztro返回空(可能超出支持年份)'];
  const orc = buildChart(input);
  const errs = [];
  const cmp = (label, a, b) => { if (a !== b) errs.push(`${label}: oracle=${a} iztro=${b}`); };
  const bi = (name) => (iz.palaces.find(p=>p.name===name)?.index + 2) % 12;

  cmp('命宫', orc.soul, bi('命宫'));
  const bodyPal = iz.palaces.find(p=>p.isBodyPalace);
  cmp('身宫', orc.body, bodyPal ? (bodyPal.index+2)%12 : -99);
  const CN_NUM = {二:2,三:3,四:4,五:5,六:6};
  const izBureau = CN_NUM[(iz.fiveElementsClass.match(/二|三|四|五|六/)||[''])[0]] || -1;
  cmp('五行局', orc.bureau, izBureau);

  // 星曜位置
  const starPos = {};
  for (const p of iz.palaces) {
    const br = (p.index + 2) % 12;
    for (const s of [...p.majorStars, ...p.minorStars, ...p.adjectiveStars]) {
      (starPos[s.name] ??= []).push(br);
    }
  }
  for (const k of STAR_KEYS) {
    const mine = orc.pos[k];
    const theirs = starPos[k] ?? [];
    if (theirs.length === 0) { errs.push(`${k}: iztro未返回`); continue; }
    if (!theirs.includes(mine)) errs.push(`${k}: oracle=${mine} iztro=${theirs}`);
  }
  // 四化
  const izMut = {};
  for (const p of iz.palaces) for (const s of [...p.majorStars, ...p.minorStars]) {
    const tag = { '禄':'禄','权':'权','科':'科','忌':'忌' }[s.mutagen];
    if (tag) izMut[tag] = s.name;
  }
  const ORC_SI = {
    0:['廉贞','破军','武曲','太阴'],1:['天机','天梁','紫微','太阴'],2:['天同','天机','文昌','廉贞'],
    3:['太阴','天同','天机','巨门'],4:['贪狼','太阴','右弼','天机'],5:['武曲','贪狼','天梁','文曲'],
    6:['太阳','武曲','太阴','天同'],7:['巨门','太阳','文曲','文昌'],8:['天梁','紫微','左辅','武曲'],9:['破军','巨门','太阴','贪狼']};
  ['禄','权','科','忌'].forEach((tag,i) => cmp(`四化${tag}`, ORC_SI[orc.yearStem][i], izMut[tag]));

  // 大限: 首限起点岁 + 第二限方向
  const orcFirst = orc.decadal[0];
  cmp('起限岁', orcFirst.from, iz.palaces.find(p=>p.name==='命宫').decadal.range[0]);
  const iz2 = iz.palaces.find(p=>p.decadal.range[0]===orcFirst.from+10);
  cmp('二限宫', orc.decadal[1].branch, iz2 ? (iz2.index+2)%12 : -99);

  return errs;
}

// —— 生成测试矩阵: 跨世纪年份、闰月、年界、各时辰 ——
function makeCases() {
  const cases = [];
  const yearSamples = [1900, 1912, 1936, 1950, 1963, 1984, 1987, 1995, 2000, 2004, 2009, 2014, 2020, 2023, 2025, 2033, 2049, 2075, 2098];
  for (const y of yearSamples) {
    for (const md of [[1,15],[2,20],[4,7],[5,30],[7,1],[8,22],[9,3],[11,25],[12,10]]) {
      const s = solar2lunar(`${y}-${md[0]}-${md[1]}`);
      cases.push({ lunarYear: s.lunarYear, lunarMonth: s.lunarMonth, lunarDay: s.lunarDay, isLeap: s.isLeap, timeIndex: 6, gender: '男' });
    }
  }
  // 闰月专项样本（2023闰二月/2020闰四月/2025闰六月/2004闰二月/2033闰冬月）
  const leapCases = [[2004,2,10,true],[2009,5,26,true],[2020,4,8,true],[2023,2,20,true],[2025,6,5,true],[2033,11,3,true]];
  for (const [y,m,d,le] of leapCases) {
    for (const di of [1, 7, 15, 16, 29]) cases.push({ lunarYear:y, lunarMonth:m, lunarDay:di, isLeap:le, timeIndex:3, gender:'女' });
  }
  // 晚子时专项: 含年界/月界/闰月界边界
  const t12Cases = [
    { lunarYear:1987, lunarMonth:9, lunarDay:9, isLeap:false },   // 平日
    { lunarYear:2000, lunarMonth:11, lunarDay:30, isLeap:false }, // 月末
    { lunarYear:1998, lunarMonth:12, lunarDay:29, isLeap:false }, // 除夕→跨年
    { lunarYear:2020, lunarMonth:4, lunarDay:29, isLeap:true },   // 闰月末
    { lunarYear:2023, lunarMonth:2, lunarDay:1, isLeap:true },    // 闰月初
  ];
  for (const c of t12Cases) {
    cases.push({ ...c, timeIndex: 12, gender: '男' });
    cases.push({ ...c, timeIndex: 0, gender: '女' });
  }
  // 全时辰专项
  for (let t = 0; t <= 12; t++) {
    cases.push({ lunarYear:1987, lunarMonth:9, lunarDay:9, isLeap:false, timeIndex:t, gender:'男' });
    cases.push({ lunarYear:1998, lunarMonth:1, lunarDay:2, isLeap:false, timeIndex:t, gender:'女' });
  }
  // 全30日 × 5局覆盖
  for (let d = 1; d <= 30; d++) cases.push({ lunarYear:2000, lunarMonth:11, lunarDay:d, isLeap:false, timeIndex:4, gender:'男' });
  return cases;
}

// 经典格局不变量（理论验证, 与十二基本盘一致）
function invariantTests() {
  const errs = [];
  const EXP_TF = {0:4,1:3,2:2,3:1,4:0,5:11,6:10,7:9,8:8,9:7,10:6,11:5}; // 紫微x→天府(4-x)
  for (let z = 0; z < 12; z++) {
    const m = getMajorStars(z);
    if (m['天府'] !== EXP_TF[z]) errs.push(`紫微${z}: 天府应为${EXP_TF[z]}`);
    // 紫府同宫必在寅申
    if ((m['紫微'] === m['天府']) && m['紫微'] !== 2 && m['紫微'] !== 8) errs.push(`紫府同宫越界: ${z}`);
    // 破军=天府+10, 七杀=天府+6, 天梁=天府+5
    if (m['破军'] !== (m['天府']+10)%12) errs.push(`破军错: 紫微${z}`);
    if (m['七杀'] !== (m['天府']+6)%12) errs.push(`七杀错: 紫微${z}`);
  }
  return errs;
}

// —— 双流派运行 ——
const cases = makeCases();
const inv = invariantTests();
console.log(`矩阵样本: ${cases.length}, 经典格局断言: ${inv.length === 0 ? '全部通过(12盘天府对称/紫府寅申/杀破狼间距)' : inv.join('; ')}`);

async function runMatrix(label, iztroSetup) {
  iztroSetup?.();
  let pass = 0, fail = 0; const failLog = [];
  for (const c of cases) {
    try {
      const errs = diffOne(c);
      if (errs.length === 0) pass++;
      else { fail++; failLog.push({ c, errs: errs.slice(0,3) }); }
    } catch (e) { fail++; failLog.push({ c, errs: ['EXC: ' + e.message] }); }
  }
  console.log(`[${label}] PASS: ${pass}  FAIL: ${fail}`);
  const uniq = {};
  for (const f of failLog) for (const e of f.errs) uniq[e.split(':')[0]] = (uniq[e.split(':')[0]]||0)+1;
  console.log(`[${label}] 差异分类:`, JSON.stringify(uniq));
  for (const f of failLog.filter(x=>x.errs[0].startsWith('EXC')).slice(0, 4)) console.log('  EXC:', JSON.stringify(f.c), '=>', f.errs.join(' | '));
  for (const f of failLog.filter(x=>!x.errs[0].startsWith('EXC')).slice(0, 4)) console.log('  ', JSON.stringify(f.c), '=>', f.errs.join(' | '));
}

// 流派A: iztro默认(中州派, 甲忌太阳)
await runMatrix('中州派-iztro默认', null);
// 流派B: 三合通行本(甲忌太阴, 即《全书》通行四化表) — 配置iztro与oracle同表
config({ mutagens: { jia: ['lianzhenMaj', 'pojunMaj', 'wuquMaj', 'taiyinMaj'] } });
await runMatrix('三合通行-甲廉破武阴', null);
