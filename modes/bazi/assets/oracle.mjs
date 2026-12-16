// oracle.mjs —— 独立干支算术实现（不依赖历法库，仅用于交叉验证与引擎核心算术）
// 干支序号约定：甲子=0 … 癸亥=59；天干 甲=0…癸=9；地支 子=0…亥=11
export const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
export const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const GANZHI60 = Array.from({ length: 60 }, (_, i) => STEMS[i % 10] + BRANCHES[i % 12]);
// 十二节（月柱分界）：立春起寅月，惊蛰卯月……小寒丑月
export const JIE_NAMES = ['立春', '惊蛰', '清明', '立夏', '芒种', '小暑', '立秋', '白露', '寒露', '立冬', '大雪', '小寒'];

// 格里历 → 儒略日数（当日正午；独立天文历算公式）
export function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
// 日柱序号：标准公式 (JDN+49) mod 60。锚点：2000-01-01=戊午(54)，2451545+49=2451594≡54 (mod 60)
export function dayGZIndex(y, m, d) { return ((jdn(y, m, d) + 49) % 60 + 60) % 60; }
export const dayGZ = (y, m, d) => GANZHI60[dayGZIndex(y, m, d)];

// 年柱（立春后）：(年-4) mod 10/12，公元4年=甲子
export const yearGZIndex = y => ({ stem: ((y - 4) % 10 + 10) % 10, branch: ((y - 4) % 12 + 12) % 12 });
export const yearGZ = y => STEMS[yearGZIndex(y).stem] + BRANCHES[yearGZIndex(y).branch];

// 五虎遁：年干 → 寅月天干（甲己年丙寅、乙庚戊寅、丙辛庚寅、丁壬壬寅、戊癸甲寅）
const HU_START = [2, 4, 6, 8, 0];
export const monthStemOf = (yearStemIdx, jieIdx) => (HU_START[yearStemIdx % 5] + jieIdx) % 10;
// 月柱：第 jieIdx 个节（0=立春）→ 地支 (2+jieIdx)%12，天干五虎遁
export const monthGZOf = (yearStemIdx, jieIdx) => STEMS[monthStemOf(yearStemIdx, jieIdx)] + BRANCHES[(2 + jieIdx) % 12];

// 五鼠遁：日干 → 子时天干（甲己还加甲、乙庚丙作初、丙辛从戊起、丁壬庚子居、戊癸壬子）
export const hourStemOf = (dayStemIdx, hourBranchIdx) => ((dayStemIdx % 5) * 2 + hourBranchIdx) % 10;
export const hourGZOf = (dayStemIdx, hourBranchIdx) => STEMS[hourStemOf(dayStemIdx, hourBranchIdx)] + BRANCHES[hourBranchIdx];

// 大运干支序列：从月柱顺/逆排 n 步（阳男阴女顺、阴男阳女逆）
export function dayunGZList(monthGZIdx, forward, n) {
  return Array.from({ length: n }, (_, i) => GANZHI60[((monthGZIdx + (forward ? 1 : -1) * (i + 1)) % 60 + 60) % 60]);
}
// 十二长生（评分用）：日干 → 五行局起点（长生在何支）
// 表：甲亥、丙寅、戊寅、庚巳、壬申（阳干）；阴干逆行由引擎处理（乙午、丁酉、己酉、辛子、癸卯）
export const CHANGSHENG_ANCHOR = { 0: 11, 1: 6, 2: 2, 3: 9, 4: 2, 5: 9, 6: 5, 7: 0, 8: 8, 9: 3 };
export const TWELVE_STAGES = ['长生', '沐浴', '冠带', '临官', '帝旺', '衰', '病', '死', '墓', '绝', '胎', '养'];
export function twelveStage(dayStemIdx, branchIdx) {
  const anchor = CHANGSHENG_ANCHOR[dayStemIdx];
  const yang = dayStemIdx % 2 === 0;
  const d = ((branchIdx - anchor) % 12 + 12) % 12;
  return TWELVE_STAGES[yang ? d : (12 - d) % 12];
}// 地支藏干（本气/中气/余气）——通行人元司事表（《渊海子平》）
// 地支藏干（本气/中气/余气）——通行人元司事表（《渊海子平》）
// 干索引：甲0乙1丙2丁3戊4己5庚6辛7壬8癸9
// 修复记录：原表 8 支的干索引与其自身注释矛盾（如未写作[5,2,7]己丙辛，注释却称己丁乙），
// 会凭空造出日主余气根、系统性抬高身强判定。2026-12 校正为通行藏干表。
export const CANGGAN = {
  0: [9],          // 子：癸
  1: [5, 9, 7],    // 丑：己癸辛
  2: [0, 2, 4],    // 寅：甲丙戊
  3: [1],          // 卯：乙
  4: [4, 1, 8],    // 辰：戊乙癸
  5: [2, 4, 6],    // 巳：丙戊庚
  6: [3, 5],       // 午：丁己
  7: [5, 3, 1],    // 未：己丁乙
  8: [6, 8, 4],    // 申：庚壬戊
  9: [7],          // 酉：辛
  10: [4, 7, 3],   // 戌：戊辛丁
  11: [8, 0],      // 亥：壬甲
};
// 五行归属：干→五行，支→五行（本气）
export const STEM_WUXING = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
export const BRANCH_WUXING = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'];
export const WUXING = ['木', '火', '土', '金', '水'];
// 五行相生：木→火→土→金→水→木
export const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
export const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
// 十神：日干 vs 目标干（同阴阳=偏，异阴阳=正）
export function shiShen(dayStemIdx, otherStemIdx) {
  const dx = STEM_WUXING[dayStemIdx], ox = STEM_WUXING[otherStemIdx];
  const same = dayStemIdx % 2 === otherStemIdx % 2;
  if (ox === dx) return same ? '比肩' : '劫财';
  if (SHENG[dx] === ox) return same ? '食神' : '伤官';
  if (KE[dx] === ox) return same ? '偏财' : '正财';
  if (KE[ox] === dx) return same ? '七杀' : '正官';
  return same ? '偏印' : '正印';
}

// ── 节气边界与四柱合成（节气时刻取 lunar-typescript 历表，干支算术为本文件独立实现）──
import { Lunar } from 'lunar-typescript';
const jieCache = new Map();
function jieTable(gregYear) {
  if (!jieCache.has(gregYear)) {
    const t = Lunar.fromYmdHms(gregYear, 6, 15, 12, 0, 0).getJieQiTable();
    const m = {};
    for (const [k, v] of Object.entries(t)) if (JIE_NAMES.includes(k) || k === 'LI_CHUN' || k === 'XIAO_HAN') m[k] = v;
    jieCache.set(gregYear, m);
  }
  return jieCache.get(gregYear);
}
const jms = s => Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute(), s.getSecond());
// 八字年（立春→立春）的 12 节边界，升序：0=立春…11=次年小寒
export function jieBoundaries(baziYear) {
  const t = jieTable(baziYear);
  const list = [];
  for (let i = 0; i < 11; i++) list.push({ name: JIE_NAMES[i], solar: t[JIE_NAMES[i]] });
  list.push({ name: '小寒', solar: t['XIAO_HAN'] });
  return list;
}
// 任意时刻 → 四柱（dayDivide: forward=晚子时日柱与子时俱进次日 / current=夜子时归当日、子时干按次日日干起遁）
export function pillarsAt(y, mo, d, h, mi, dayDivide = 'forward') {
  const t = Date.UTC(y, mo - 1, d, h, mi);
  let baziYear = y;
  if (t < jms(jieTable(y)['立春'])) baziYear = y - 1;
  const bounds = jieBoundaries(baziYear);
  let jieIdx = -1;
  for (let i = 0; i < bounds.length; i++) if (t >= jms(bounds[i].solar)) jieIdx = i;
  const yg = yearGZIndex(baziYear);
  const yearGZStr = STEMS[yg.stem] + BRANCHES[yg.branch];
  const month = monthGZOf(yg.stem, jieIdx);
  const natural = dayGZIndex(y, mo, d);
  const lateZi = h >= 23;
  let dayIdx = natural;
  if (lateZi && dayDivide === 'forward') dayIdx = (natural + 1) % 60;
  const hourBranch = Math.floor((((h + 1) % 24) / 2)) % 12;
  // 子时干支按子时所属自然日起遁：23-24 时属次日；0-1 时属当日（两流派皆然）
  const hour = hourGZOf(((natural + (lateZi ? 1 : 0)) % 60) % 10, hourBranch);
  return { year: yearGZStr, month, day: GANZHI60[dayIdx], hour, dayDivide, baziYear, jieIdx, jieName: bounds[jieIdx].name };
}
// 大运起运折算：距节天数÷3=年，余×4=月，再余×30=天（3天1岁、1天4月、1时辰10天）
export function dayunPlan(Y, M, D, H, Mi, gender, dayDivide = 'forward') {
  const p = pillarsAt(Y, M, D, H, Mi, dayDivide);
  const yg = yearGZIndex(p.baziYear);
  const forward = (yg.stem % 2 === 0) === (gender === 1);
  const birth = Date.UTC(Y, M - 1, D, H, Mi);
  const bounds = jieBoundaries(p.baziYear);
  let ref;
  if (forward) {
    const next = p.jieIdx === 11 ? jieBoundaries(p.baziYear + 1)[0] : bounds[p.jieIdx + 1];
    ref = jms(next.solar) - birth;
  } else {
    ref = birth - jms(bounds[p.jieIdx].solar);
  }
  const distDays = ref / 864e5;
  const y = Math.floor(distDays / 3), mF = (distDays - 3 * y) * 4, m = Math.floor(mF), d = Math.round((mF - m) * 30);
  const dt = new Date(birth);
  dt.setUTCFullYear(dt.getUTCFullYear() + y);
  dt.setUTCMonth(dt.getUTCMonth() + m);
  dt.setUTCDate(dt.getUTCDate() + d);
  const dayunStart = [];
  const mIdx = GANZHI60.indexOf(p.month);
  for (let i = 1; i <= 12; i++) dayunStart.push(GANZHI60[((mIdx + (forward ? i : -i)) % 60 + 60) % 60]);
  return {
    pillars: p, forward, birthMs: birth,
    startY: y, startM: m, startD: d, startMs: dt.getTime(),
    startYear: dt.getUTCFullYear(),          // 起运公历年
    startVaYear: dt.getUTCFullYear() - p.baziYear + 1, // 起运年式虚岁（出生年=1岁）
    monthIdx: mIdx, dayunStart,
  };
}
