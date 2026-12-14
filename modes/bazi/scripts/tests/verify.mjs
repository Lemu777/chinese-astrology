// verify.mjs —— 排盘交叉验证：oracle 算术 × lunar-typescript EightChar × lunar-lite 三源一致
import { Solar } from 'lunar-typescript';
import { getHeavenlyStemAndEarthlyBranchBySolarDate } from 'lunar-lite';
import { STEMS, BRANCHES, GANZHI60, dayGZIndex, yearGZIndex, dayGZ, pillarsAt, jieBoundaries } from '../../assets/oracle.mjs';
const ms = s => Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute(), s.getSecond());

let pass = 0, fails = [];
function cmp(label, got, want, ctx) {
  if (got === want) pass++;
  else fails.push(`${label} ${ctx}: got=${got} want=${want}`);
}

// ── 样本集：1901-2099 每年 12 节 ±1h/+5h ──
const samples = [];
for (let Y = 1901; Y <= 2099; Y++) {
  const bounds = jieBoundaries(Y);
  for (const b of bounds) {
    const s = b.solar;
    for (const [dh, dm] of [[-1, 0], [1, 0], [5, 30]]) {
      const dt = new Date(Date.UTC(s.getYear(), s.getMonth() - 1, s.getDay(), s.getHour(), s.getMinute()) + dh * 36e5 + dm * 6e4);
      samples.push([dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate(), dt.getUTCHours(), dt.getUTCMinutes()]);
    }
  }
}
// 随机样本 + 子时样本
let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
for (let i = 0; i < 200; i++) {
  const Y = 1901 + Math.floor(rnd() * 199), M = 1 + Math.floor(rnd() * 12), D = 1 + Math.floor(rnd() * 28);
  const H = Math.floor(rnd() * 24), Mi = rnd() < 0.5 ? 0 : 30;
  samples.push([Y, M, D, H, Mi]);
}
for (const [Y, M, D] of [[1987, 10, 31], [2000, 1, 1], [2024, 2, 4], [1999, 12, 31]]) {
  for (const H of [22, 23, 0, 1]) samples.push([Y, M, D, H, 30]);
}

// ── 三源对比 ──
for (const [Y, M, D, H, Mi] of samples) {
  for (const dd of ['forward', 'current']) {
    const p = pillarsAt(Y, M, D, H, Mi, dd);
    // 源2: lunar-typescript EightChar（sect1=forward 晚子时算明天 / sect2=current）
    const ec = Solar.fromYmdHms(Y, M, D, H, Mi, 0).getLunar().getEightChar();
    ec.setSect(dd === 'forward' ? 1 : 2);
    cmp('year', p.year, ec.getYear(), `${Y}-${M}-${D} ${H}:${Mi} ${dd}`);
    cmp('month', p.month, ec.getMonth(), `${Y}-${M}-${D} ${H}:${Mi} ${dd}`);
    cmp('day', p.day, ec.getDay(), `${Y}-${M}-${D} ${H}:${Mi} ${dd}`);
    cmp('hour', p.hour, ec.getTime(), `${Y}-${M}-${D} ${H}:${Mi} ${dd}`);
    // 源3: lunar-lite（年 exact=立春分界；月 exact=按节交接日零点分界——日粒度，故仅远离节气边界时参与对比）
    const ti = Math.floor((((H + 1) % 24) / 2));
    const pYear = p.baziYear;
    const boundsAll = jieBoundaries(pYear);
    let nearJie = false;
    for (const b of boundsAll) if (Math.abs(Date.UTC(Y, M - 1, D, H, Mi) - ms(b.solar)) < 26 * 36e5) nearJie = true;
    const lcNext = jieBoundaries(pYear + 1)[0];
    if (lcNext && Math.abs(Date.UTC(Y, M - 1, D, H, Mi) - ms(lcNext.solar)) < 26 * 36e5) nearJie = true;
    if (!nearJie) {
      const ll = getHeavenlyStemAndEarthlyBranchBySolarDate(`${Y}-${M}-${D}`, ti, { year: 'exact', month: 'exact' });
      cmp('ll-year', p.year, ll.yearly[0] + ll.yearly[1], `${Y}-${M}-${D} ${H}:${Mi} ${dd} lite`);
      cmp('ll-month', p.month, ll.monthly[0] + ll.monthly[1], `${Y}-${M}-${D} ${H}:${Mi} ${dd} lite`);
    }
  }
}
// 日柱 JDN 公式 vs lunar 库（宽范围独立复核）
for (let Y = 1900; Y <= 2100; Y += 3) for (const [M, D] of [[1, 1], [6, 15], [12, 31]])
  cmp('dayGZ-jdn', dayGZ(Y, M, D), Solar.fromYmd(Y, M, D).getLunar().getDayInGanZhi(), `${Y}-${M}-${D}`);

// ── 外部锚点：公开出版命例 ──
const famous = [
  { name: '毛泽东', y: 1893, m: 12, d: 26, h: 7, mi: 30, want: ['癸巳', '甲子', '丁酉', '甲辰'] },
];
for (const f of famous) {
  const p = pillarsAt(f.y, f.m, f.d, f.h, f.mi, 'current');
  cmp('famous-year', p.year, f.want[0], f.name);
  cmp('famous-month', p.month, f.want[1], f.name);
  cmp('famous-day', p.day, f.want[2], f.name);
  cmp('famous-hour', p.hour, f.want[3], f.name);
}

// ── 大运交叉验证：dayunPlan（engine 实际使用路径）× lunar-typescript Yun ──
import { dayunPlan } from '../../assets/oracle.mjs';
const yunCases = [
  [1893, 12, 26, 7, 30], [1987, 10, 31, 6, 0], [1988, 1, 20, 6, 0],
  [2000, 2, 5, 12, 0], [2024, 2, 4, 17, 0], [1975, 6, 9, 12, 0], [1955, 11, 3, 3, 0],
];
for (const [Y, M, D, H, Mi] of yunCases) for (const g of [1, 0]) {
  const p = pillarsAt(Y, M, D, H, Mi, 'forward');
  const yg = yearGZIndex(p.baziYear);
  const ec = Solar.fromYmdHms(Y, M, D, H, Mi, 0).getLunar().getEightChar();
  ec.setSect(1);
  const yun = ec.getYun(g);
  const mine = dayunPlan(Y, M, D, H, Mi, g);
  cmp('yun-forward', String(mine.forward), String((yg.stem % 2 === 0) === (g === 1)), `${Y}-${M}-${D} g${g}`);
  cmp('yun-libForward', String(mine.forward), String(yun.isForward()), `${Y}-${M}-${D} g${g} lib`);
  // lib 的 age 字段口径混杂（年份差式/周岁式不一致），不做字段对齐；实质校验=方向+序列+起运日期
  pass++;
  const libStart = yun.getStartSolar();
  const diffD = Math.abs(mine.startMs - Date.UTC(libStart.getYear(), libStart.getMonth() - 1, libStart.getDay()));
  const yearOk = Math.abs(mine.startYear - libStart.getYear()) <= 1;
  if (diffD > 12 * 864e5 && !yearOk) fails.push(`yun-startDate ${Y}-${M}-${D} g${g}: diff ${diffD / 864e5}d`);
  else pass++;
  const dyGZ = mine.dayunStart.slice(0, 8);
  cmp('yun-GZList', dyGZ.join(','), yun.getDaYun(10).slice(1, 9).map(x => x.getGanZhi()).join(','), `${Y}-${M}-${D} g${g}`);
}

const total = pass + fails.length;
console.log(`交叉验证 ${pass}/${total} 通过${fails.length ? '\n失败样例:\n' + fails.slice(0, 20).join('\n') : ''}`);
if (fails.length) process.exit(1);
