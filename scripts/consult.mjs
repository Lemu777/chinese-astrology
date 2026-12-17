#!/usr/bin/env node
// consult.mjs —— 贝叶斯先验问诊入口：先问 50 题，再按先验 + 命盘后验生成命书。
//
// 用法:
//   node scripts/consult.mjs --solar 1990-5-6 --time 4 --gender 男
//   node scripts/consult.mjs --solar ... --answers prior-answers.json   # 非交互
//   node scripts/consult.mjs --print-survey                            # 只看问卷
//
// 交互指令: 输入选项序号；n=不确定/记不清；p=上一题；s=保存退出；q=保存退出
// 进度逐题落盘（默认 ./prior-answers.json），中断后可 --resume 续答。

import { createInterface } from 'readline';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { spawnSync } from 'child_process';
import { SURVEY, SURVEY_META, validateAnswers, printSurveyText, computePrior } from './bayes_prior.mjs';

const argv = process.argv.slice(2);
const A = {};
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    A[argv[i].slice(2)] = (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) ? true : argv[++i];
  }
}

if (A.help || argv.includes('-h')) {
  console.log(`贝叶斯先验问诊（50 题问卷 → 先验 → 命盘似然 → 后验命书）

用法:
  node scripts/consult.mjs --solar YYYY-M-D --time 0-12 --gender 男|女 [选项]

选项:
  --answers FILE     已有答案 JSON（非交互，直接生成）
  --save FILE        作答保存/续答文件（默认 ./prior-answers.json）
  --resume           从 --save 文件续答
  --print-survey     打印全部 50 题问卷后退出
  --out-dir DIR      命书输出目录
  --end-age N        批到周岁 N（默认 100）
  --k 0.55           命盘似然权重（0–1，默认 0.55）
  --no-consult       不问卷、无先验直接生成（等价 quarter-book）

逐题回答时输入选项序号；也可输入：
  n = 不确定 / 记不清（不更新先验）
  p = 返回上一题
  s = 保存并退出（下次 --resume 续答）
  q = 保存并退出`);
  process.exit(0);
}

if (A['print-survey']) {
  console.log(printSurveyText());
  process.exit(0);
}

const savePath = resolve(String(A.save || './prior-answers.json'));

function loadAnswers() {
  if (A.answers) {
    const p = resolve(String(A.answers));
    if (!existsSync(p)) { console.error('找不到答案文件: ' + p); process.exit(1); }
    return JSON.parse(readFileSync(p, 'utf8'));
  }
  if ((A.resume || A.save) && existsSync(savePath)) {
    try { return JSON.parse(readFileSync(savePath, 'utf8')); } catch { return {}; }
  }
  return {};
}
let answers = loadAnswers();
const errs = validateAnswers(answers);
if (errs.length) { console.error('答案文件有误:\n  ' + errs.join('\n  ')); process.exit(1); }

function persist() {
  try { writeFileSync(savePath, JSON.stringify(answers, null, 2)); } catch {}
}

function callQuarterBook() {
  const args = ['scripts/quarter-book.mjs'];
  for (const k of ['solar', 'lunar', 'leap', 'time', 'gender', 'name', 'end-age', 'out-dir', 'school', 'day-divide', 'brief']) {
    if (A[k] !== undefined) {
      args.push('--' + k);
      if (A[k] !== true) args.push(String(A[k]));
    }
  }
  args.push('--prior', savePath);
  if (A.k !== undefined) args.push('--prior-k', String(A.k));
  const r = spawnSync(process.execPath, args, { stdio: 'inherit' });
  process.exit(r.status ?? 0);
}

// 非交互：已有答案（--answers）直接生成
if (A.answers) {
  persist();
  const p = computePrior(answers);
  console.log(`已读取答案 ${p.answered}/${p.total} 题（有效信息 ${p.informative} 题，跳过/不确定 ${p.skipped} 题），先验可靠度 ${(p.reliability * 100).toFixed(0)}%`);
  if (!A.solar && !A.lunar) { console.log('缺少 --solar/--lunar，仅保存答案，未生成命书。'); process.exit(0); }
  callQuarterBook();
}

if (!A.solar && !A.lunar) {
  console.error('需要提供 --solar YYYY-M-D（或 --lunar）才能生成命书；只想填问卷可加 --save 并用 --answers 二次调用。');
  process.exit(1);
}

// ── 交互式逐题 ──
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
let idx = 0;
// 跳到第一道未答题
while (idx < SURVEY.length && answers[SURVEY[idx].id] !== undefined) idx++;

// 行队列：兼容管道/文件输入（readline 会把多行一次性吐出，必须缓冲，否则后面的题收不到）
const lineQueue = [];
let pendingResolve = null;
let inputClosed = false;
rl.on('line', line => {
  if (pendingResolve) { const r = pendingResolve; pendingResolve = null; r(line); }
  else lineQueue.push(line);
});
rl.on('close', () => {
  inputClosed = true;
  if (pendingResolve) { const r = pendingResolve; pendingResolve = null; r('__eof__'); }
});
const ask = () => {
  if (lineQueue.length) return Promise.resolve(lineQueue.shift());
  if (inputClosed) return Promise.resolve('__eof__');
  process.stdout.write('请输入序号 > ');
  return new Promise(res => { pendingResolve = res; });
};

function render(q) {
  console.log('\n' + '─'.repeat(62));
  console.log(`【${q.group}】 ${idx + 1}/${SURVEY.length}  ${q.id}`);
  console.log(q.text);
  console.log(`  （为什么问：${q.why}）`);
  q.options.forEach((o, i) => console.log(`  ${String(i + 1).padStart(2)}. ${o.label}`));
}

async function loop() {
  if (idx >= SURVEY.length) {
    rl.close();
    persist();
    const p = computePrior(answers);
    console.log('\n' + '═'.repeat(62));
    console.log(`问卷完成：${p.answered}/${p.total} 题，有效信息 ${p.informative} 题，不确定/跳过 ${p.skipped} 题。`);
    console.log(`先验可靠度：${(p.reliability * 100).toFixed(0)}%`);
    console.log('先验概率（本季偏顺）：' + Object.entries(p.dims).map(([d, v]) => `${d}=${(v.prob * 100).toFixed(0)}%`).join('  '));
    console.log('答案已保存：' + savePath + '\n');
    callQuarterBook();
    return;
  }
  const q = SURVEY[idx];
  render(q);
  const input = (await ask()).trim().toLowerCase();
  if (input === 'n') { answers[q.id] = 'unsure'; persist(); idx++; return loop(); }
  if (input === 'q' || input === 's' || input === '__eof__') {
    persist();
    console.log('\n已保存进度到 ' + savePath + (input === '__eof__' ? '（输入结束；可用 --resume 续答）' : '，可用 --resume 续答。'));
    rl.close(); return;
  }
  if (input === 'p') { if (idx > 0) idx--; return loop(); }
  const n = parseInt(input, 10);
  if (!Number.isInteger(n) || n < 1 || n > q.options.length) {
    console.log('  输入无效：请输入 1–' + q.options.length + ' 的序号，或 n/p/s/q。');
    return loop();
  }
  answers[q.id] = q.options[n - 1].key;
  persist();
  idx++;
  return loop();
}

console.log('贝叶斯先验问诊：共 50 题，约 6–8 分钟。每题都可选「不确定 / 记不清」，选了不更新先验。');
console.log('输入 n=不确定，p=上一题，s/q=保存退出；进度会自动保存到 ' + savePath);
loop();
