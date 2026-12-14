// 独立古典安星法 oracle —— 依据《紫微斗数全书》安星诀独立实现（不参考 iztro 代码）
// 宫位坐标: 0=子,1=丑,2=寅,...,11=亥；天干: 0=甲,...,9=癸
export const BRANCHES = ['子','丑','寅','卯','辰','巳','午','未','申','酉','戌','亥'];
export const STEMS = ['甲','乙','丙','丁','戊','己','庚','辛','壬','癸'];

const bz = (v) => ((v % 12) + 12) % 12; // mod 12

// 安命身宫诀: 寅起正月顺数至生月；生月起子时，逆数生时=命宫，顺数=身宫
export function getSoulBody(month, timeIndex) {
  const m = month - 1;
  const t = timeIndex % 12;
  return { soul: bz(2 + m - t), body: bz(2 + m + t) };
}

// 命宫天干 = 五虎遁年干起寅首, 各宫干按地支位对应 (寅=yinFirst, 逆推子丑)
export function getPalaceStems(yearStem) {
  const yinFirst = [2, 4, 6, 8, 0][yearStem % 5]; // 甲己丙 乙庚戊 丙辛庚 丁壬壬 戊癸甲
  return Array.from({ length: 12 }, (_, i) => bz12(yinFirst + ((i - 2 + 12) % 12)));
}
const bz12 = (v) => ((v % 10) + 10) % 10;

// 五行局: 命宫干支纳音（取数巧记诀）→ 1木3局 2金4局 3水2局 4火6局 5土5局
export function getBureau(stem, branch) {
  const sn = Math.floor(stem / 2) + 1;           // 甲乙1 丙丁2 戊己3 庚辛4 壬癸5
  const bn = ([1,1,2,2,3,3,1,1,2,2,3,3])[branch]; // 子午丑未1 寅申卯酉2 辰戌巳亥3
  let s = sn + bn; if (s > 5) s -= 5;
  return { 1: 3, 2: 4, 3: 2, 4: 6, 5: 5 }[s];     // 木3 金4 水2 火6 土5
}

// 安紫微星诀: 局数除日数；无余从寅顺数商-1；有余借数补足倍数，商数宫前走，
// 余数(借出之数)奇数逆行、偶数顺行
export function getZiwei(day, bureau) {
  const q = Math.floor(day / bureau), r = day % bureau;
  if (r === 0) return bz(2 + q - 1);
  const x = bureau * (q + 1), rr = x - day;
  return rr % 2 === 1 ? bz(2 + q - rr) : bz(2 + q + rr);
}

// 十四主星: 紫微系逆行(天机-1 太阳-3 武曲-4 天同-5 廉贞-8)；
// 天府以寅申为轴对称: 天府 = 寅 + (寅 - 紫微) = (4 - 紫微) mod 12
// (实证: 紫府同宫必在寅/申, 紫破丑未, 紫贪卯酉, 紫相辰戌, 紫杀巳亥)
// 天府系顺行: 太阴+1 贪狼+2 巨门+3 天相+4 天梁+5 七杀+6 破军+10
export function getMajorStars(ziwei) {
  const m = {};
  m['紫微'] = ziwei;
  m['天机'] = bz(ziwei - 1);
  m['太阳'] = bz(ziwei - 3);
  m['武曲'] = bz(ziwei - 4);
  m['天同'] = bz(ziwei - 5);
  m['廉贞'] = bz(ziwei - 8);
  const tf = bz(4 - ziwei);
  m['天府'] = tf;
  m['太阴'] = bz(tf + 1); m['贪狼'] = bz(tf + 2); m['巨门'] = bz(tf + 3);
  m['天相'] = bz(tf + 4); m['天梁'] = bz(tf + 5); m['七杀'] = bz(tf + 6);
  m['破军'] = bz(tf + 10);
  return m;
}

// 十干四化（主流: 甲廉破武阴 乙机梁紫阴 丙同机昌廉 丁阴同机巨 戊贪阴弼机
// 己武贪梁曲 庚阳武阴同 辛巨阳曲昌 壬梁紫左武 癸破巨阴贪）
const SIHUA = {
  0: ['廉贞','破军','武曲','太阴'], 1: ['天机','天梁','紫微','太阴'],
  2: ['天同','天机','文昌','廉贞'], 3: ['太阴','天同','天机','巨门'],
  4: ['贪狼','太阴','右弼','天机'], 5: ['武曲','贪狼','天梁','文曲'],
  6: ['太阳','武曲','太阴','天同'], 7: ['巨门','太阳','文曲','文昌'],
  8: ['天梁','紫微','左辅','武曲'], 9: ['破军','巨门','太阴','贪狼'],
};
export function getSihua(yearStem) { return SIHUA[yearStem]; }

// 禄存(年干); 擎羊=禄前一位, 陀罗=禄后一位
const LUCUN = [2,3,5,6,5,6,8,9,11,0];
export function getLuYangTuo(yearStem) {
  const lu = LUCUN[yearStem];
  return { 禄存: lu, 擎羊: bz(lu + 1), 陀罗: bz(lu - 1) };
}

// 天魁天钺(年干): 甲戊庚丑未 乙己子申 丙丁亥酉 辛午寅 壬癸卯巳
const KUIRUI = [[1,7],[0,8],[11,9],[11,9],[1,7],[0,8],[1,7],[6,2],[3,5],[3,5]];
export function getKuiYue(yearStem) { return { 天魁: KUIRUI[yearStem][0], 天钺: KUIRUI[yearStem][1] }; }

// 天马(年支): 申子辰→寅 寅午戌→申 巳酉丑→亥 亥卯未→巳
const TIEMA = { 0:2, 4:2, 8:2, 2:8, 6:8, 10:8, 5:11, 9:11, 1:11, 11:5, 3:5, 7:5 };
export function getTianma(yearBranch) { return TIEMA[yearBranch]; }

// 火星铃星(年支定起宫, 顺数生时)
const HUOQI = { 2:1, 6:1, 10:1, 0:2, 4:2, 8:2, 5:3, 9:3, 1:3, 11:9, 3:9, 7:9 };
const LINGQI = { 2:3, 6:3, 10:3, 0:10, 4:10, 8:10, 5:10, 9:10, 1:10, 11:10, 3:10, 7:10 };
export function getHuoLing(yearBranch, timeIndex) {
  const t = timeIndex % 12;
  return { 火星: bz(HUOQI[yearBranch] + t), 铃星: bz(LINGQI[yearBranch] + t) };
}

// 地空地劫: 亥起子时, 地劫顺数, 地空逆数
export function getKongJie(timeIndex) {
  const t = timeIndex % 12;
  return { 地劫: bz(11 + t), 地空: bz(11 - t) };
}

// 左辅右弼(月): 辰起正月顺, 戌起正月逆
export function getZuoYou(month) {
  const m = month - 1;
  return { 左辅: bz(4 + m), 右弼: bz(10 - m) };
}

// 文昌文曲(时): 戌起子时逆, 辰起子时顺
export function getChangQu(timeIndex) {
  const t = timeIndex % 12;
  return { 文昌: bz(10 - t), 文曲: bz(4 + t) };
}

// 红鸾天喜(年支): 卯起子年逆
export function getHongTian(yearBranch) {
  const hong = bz(3 - yearBranch);
  return { 红鸾: hong, 天喜: bz(hong + 6) };
}

// 天姚天刑(月): 丑/酉起正月顺
export function getYaoXing(month) {
  const m = month - 1;
  return { 天姚: bz(1 + m), 天刑: bz(9 + m) };
}

// 孤辰寡宿(年支): 亥子丑→寅/戌 寅卯辰→巳/丑 巳午未→申/辰 申酉戌→亥/未
const GUGUA = [[2,10],[5,1],[8,4],[11,7]];
export function getGuGua(yearBranch) {
  const grp = Math.floor(((yearBranch + 1) % 12) / 3);
  return { 孤辰: GUGUA[grp][0], 寡宿: GUGUA[grp][1] };
}

// 大限: 命宫起, 阳男阴女顺行, 阴男阳女逆行; 起限岁=局数
export function getDecadal(yearStem, gender, soul, bureau) {
  const yangStem = yearStem % 2 === 0;
  const forward = yangStem ? gender === '男' : gender !== '男';
  const start = bureau;
  const palaces = [];
  for (let i = 0; i < 12; i++) {
    const branch = forward ? bz(soul + i) : bz(soul - i);
    palaces.push({ branch, from: start + i * 10, to: start + i * 10 + 9 });
  }
  return palaces;
}

// —— 总装: 由农历(含闰月修正)+时辰序号+性别 排盘, 返回星曜→宫位映射与宫干支 ——
import { getHeavenlyStemAndEarthlyBranchByLunarDate } from 'lunar-lite/lib/ganzhi.js';
import { solar2lunar, lunar2solar } from 'lunar-lite/lib/convertor.js';

// 晚子时(t12)属次日: 公历日+1 后重新换算农历 (传统以子时为日界; 与iztro默认一致)
function shiftNextDay(lunarYear, lunarMonth, lunarDay, isLeap) {
  const sol = lunar2solar(`${lunarYear}-${lunarMonth}-${lunarDay}`, isLeap);
  const dt = new Date(Date.UTC(sol.solarYear, sol.solarMonth - 1, sol.solarDay + 1));
  const back = solar2lunar(`${dt.getUTCFullYear()}-${dt.getUTCMonth() + 1}-${dt.getUTCDate()}`);
  return { lunarYear: back.lunarYear, lunarMonth: back.lunarMonth, lunarDay: back.lunarDay, isLeap: back.isLeap };
}

export function buildChart({ lunarYear, lunarMonth, lunarDay, isLeap, timeIndex, gender, dayDivide = 'next' }) {
  if (timeIndex === 12 && dayDivide === 'next') {
    ({ lunarYear, lunarMonth, lunarDay, isLeap } = shiftNextDay(lunarYear, lunarMonth, lunarDay, isLeap));
  }
  const t = timeIndex === 12 ? 0 : timeIndex;
  // 闰月 fixLeap: 闰前半月算本月, 后半月算下月 (与 iztro 同规则)
  let month = lunarMonth;
  if (isLeap && lunarDay > 15) month += 1;
  const g = getHeavenlyStemAndEarthlyBranchByLunarDate(
    `${lunarYear}-${lunarMonth}-${lunarDay}`, t, isLeap);
  const yearStem = STEMS.indexOf(g.yearly[0]);
  const yearBranch = BRANCHES.indexOf(g.yearly[1]);

  const { soul, body } = getSoulBody(month, t);
  const stems = getPalaceStems(yearStem);
  const bureau = getBureau(stems[soul], soul);
  const ziwei = getZiwei(lunarDay, bureau);
  const majors = getMajorStars(ziwei);

  // 星→宫映射表
  const pos = { ...majors };
  const sihua = getSihua(yearStem);
  const add = (dict) => { for (const [k, v] of Object.entries(dict)) pos[k] = v; };
  add(getLuYangTuo(yearStem));
  add(getKuiYue(yearStem));
  pos['天马'] = getTianma(yearBranch);
  add(getHuoLing(yearBranch, t));
  add(getKongJie(t));
  add(getZuoYou(month));
  add(getChangQu(t));
  add(getHongTian(yearBranch));
  add(getYaoXing(month));
  add(getGuGua(yearBranch));

  // 四化归星: {禄星, 权星, 科星, 忌星} → 宫位
  const mutagens = {
    禄: pos[sihua[0]], 权: pos[sihua[1]], 科: pos[sihua[2]], 忌: pos[sihua[3]],
  };

  // 十二宫名 (命宫起逆布)
  const palaceNames = ['命宫','兄弟','夫妻','子女','财帛','疾厄','迁移','仆役','官禄','田宅','福德','父母'];
  const palaces = {};
  palaceNames.forEach((name, i) => { palaces[name] = bz(soul - i); });

  const decadal = getDecadal(yearStem, gender, soul, bureau);
  return { yearStem, yearBranch, soul, body, bureau, ziwei, pos, mutagens, palaces, stems, decadal };
}
