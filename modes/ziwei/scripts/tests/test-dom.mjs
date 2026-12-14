import { readFileSync } from 'fs';
import { JSDOM } from 'jsdom';
import { fileURLToPath } from 'url';

const html = readFileSync(process.argv[2] || fileURLToPath(new URL('../../dist/紫微斗数排盘器.html', import.meta.url)), 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'http://localhost/', pretendToBeVisual: true });
const { window } = dom;
const doc = window.document;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL:', m); } };
const wait = ms => new Promise(r => setTimeout(r, ms));

await wait(150);
ok(typeof window.ZiWei?.initUI === 'function', 'ZiWei.initUI 存在');

// 填表单并提交
doc.querySelector('[name=name]').value = '测试';
doc.querySelector('[name=gender]').value = '女';
doc.querySelector('[name=date]').value = '1987-10-31';
doc.querySelector('[name=timeIndex]').value = '6';
doc.querySelector('#go').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
await wait(12000); // 排盘为 setTimeout 30ms + 计算 ~2s，留足余量

ok(!doc.querySelector('#result').classList.contains('hidden'), '结果区显示');
const cells = doc.querySelectorAll('.cell');
ok(cells.length === 12, `十二宫格 ${cells.length}`);
ok(doc.querySelector('.grid').textContent.includes('火六局'), '五行局显示');
ok(doc.querySelector('.grid').textContent.includes('命宫'), '命宫显示');

// 点击宫位 → 详情
doc.querySelector('.cell[data-palace=夫妻]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await wait(50);
const pd = doc.querySelector('#palace-detail');
ok(!pd.classList.contains('hidden') && pd.textContent.includes('夫妻宫'), '逐宫解释面板');

// 格局/生涯
ok(doc.querySelector('#geju').textContent.length > 20, '格局区非空');
const dimN = doc.querySelectorAll('#life details').length;
ok(dimN === 8, `生涯八维 ${dimN}`);

// 年表
const rows = doc.querySelectorAll('.yrow');
ok(rows.length === 82, `年表82行 ${rows.length}`);

// 展开第30行（虚岁31）
rows[30].dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await wait(100);
const det = rows[30].nextElementSibling.querySelector('.yd');
ok(!rows[30].nextElementSibling.hidden, '年详情展开');
ok(det.textContent.includes('流年四化'), '年详情含四化');
ok(det.querySelector('.ygrid').querySelectorAll('.dimcard').length === 8, `年详情八维卡 ${det.querySelectorAll('.dimcard').length}`);
ok(det.textContent.includes('本季') && det.textContent.includes('评分'), '含季度评分');
ok(!/NaN|undefined/.test(det.innerHTML), '年详情无NaN/undefined');

// 季度展开
det.querySelectorAll('details.qtr')[0].dispatchEvent(new window.Event('toggle'));
await wait(50);

// 年段筛选
doc.querySelector('[data-range="37-48"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await wait(50);
ok(doc.querySelectorAll('.yrow').length === 12, `筛选37-48 ${doc.querySelectorAll('.yrow').length}`);

// 全部展开抽3行验证建议非空且不重复
doc.querySelector('[data-range="0-9999"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await wait(50);
for (const i of [5, 40, 70]) {
  const r = doc.querySelectorAll('.yrow')[i];
  r.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(80);
  const b = r.nextElementSibling.querySelector('.yd');
  ok(b.querySelectorAll('.ygrid .dimcard').length === 8, `行${i} 八维`);
  const texts = [...b.querySelectorAll('li')].map(x => x.textContent);
  ok(texts.length >= 8 && new Set(texts).size === texts.length, `行${i} 建议${texts.length}条无重复`);
}
ok(!/undefined/.test(doc.querySelector('#years').innerHTML), '年表无undefined');

console.log(fails ? `FAILED ${fails}` : 'DOM 端到端全部通过');
process.exit(fails ? 1 : 0);
