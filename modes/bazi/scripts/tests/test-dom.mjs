// test-dom.mjs —— jsdom 端到端：单文件 HTML 表单→排盘→年表展开→季度
import { buildHtml } from '../../assets/bundle.mjs';
import { JSDOM } from 'jsdom';
import { tmpdir } from 'os';
import { join } from 'path';

const p = join(tmpdir(), `bazi-dom-${Date.now()}.html`);
const s = await buildHtml(p);
const html = (await import('fs')).readFileSync(p, 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'http://localhost/', pretendToBeVisual: true });
const { window } = dom;
const doc = window.document;
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FAIL:', m); } };
const wait = ms => new Promise(r => setTimeout(r, ms));

await wait(150);
ok(typeof window.BaZi?.initUI === 'function', 'BaZi.initUI 存在');

doc.querySelector('[name=name]').value = '测试';
doc.querySelector('[name=gender]').value = '男';
doc.querySelector('[name=date]').value = '1987-10-31';
doc.querySelector('[name=timeIndex]').value = '3';
doc.querySelector('#go').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
await wait(4000); // setTimeout 30ms + 计算 ~0.3s，留足余量

ok(!doc.querySelector('#result').classList.contains('hidden'), '结果区显示');
const pcs = doc.querySelectorAll('.pcell');
ok(pcs.length === 4, `四柱卡 ${pcs.length}`);
ok(doc.querySelector('#pillars').textContent.includes('丁卯') && doc.querySelector('#pillars').textContent.includes('癸丑'), '四柱干支正确');
ok(doc.querySelector('#pillars').textContent.includes('身弱'), '旺衰结论显示');
ok(doc.querySelector('#ana').textContent.includes('杀印相生'), '组合判词渲染');
ok(doc.querySelectorAll('#dayun tbody tr').length === 13, `大运13步 ${doc.querySelectorAll('#dayun tbody tr').length}`);
ok(doc.querySelectorAll('#life details').length === 8, `先天八维 ${doc.querySelectorAll('#life details').length}`);

const rows = doc.querySelectorAll('.yrow');
ok(rows.length === 96, `年表96行 ${rows.length}`);

rows[30].dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await wait(150);
const det = rows[30].nextElementSibling;
ok(!det.hidden, '年详情展开');
const box = det.querySelector('.yd');
ok(box.querySelectorAll('.ygrid .dimcard').length === 8, `年详情八维卡`);
ok(box.querySelectorAll('details.qtr').length === 4, `四季卡 ${box.querySelectorAll('details.qtr').length}`);
ok(box.textContent.includes('春') && box.textContent.includes('冬'), '四季名渲染');
ok(!/NaN|undefined/.test(box.innerHTML), '年详情无 NaN/undefined');
const texts = [...box.querySelectorAll('li')].map(x => x.textContent);
ok(texts.length >= 40, `建议 ${texts.length} 条`);
// id 去重已在引擎层验证；DOM 层验证单卡内文本不重复
ok([...box.querySelectorAll('.dimcard')].every(c => {
  const t = [...c.querySelectorAll('li')].map(x => x.textContent);
  return new Set(t).size === t.length && t.length >= 1;
}), '单卡内建议无重复且非空');
ok(box.querySelector('.ygrid .dimcard li') && box.querySelector('.ygrid .dimcard li').textContent.length > 8, '建议非空文本');

// 季度展开抽验
const q0 = box.querySelectorAll('details.qtr')[0];
q0.dispatchEvent(new window.Event('toggle'));
await wait(50);
ok(q0.querySelectorAll('.dimcard').length === 8, `季度八维卡 ${q0.querySelectorAll('.dimcard').length}`);

// 年段筛选
doc.querySelector('[data-range="73-96"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await wait(50);
ok(doc.querySelectorAll('.yrow').length === 24, `筛选73-96 ${doc.querySelectorAll('.yrow').length}`);

doc.querySelector('[data-range="0-9999"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
await wait(50);
for (const i of [5, 40, 70, 94]) {
  const r = doc.querySelectorAll('.yrow')[i];
  r.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  await wait(120);
  const b = r.nextElementSibling.querySelector('.yd');
  ok(b.querySelectorAll('.ygrid .dimcard').length === 8, `行${i} 八维`);
  ok([...b.querySelectorAll('.dimcard')].every(c => {
    const t = [...c.querySelectorAll('li')].map(x => x.textContent);
    return new Set(t).size === t.length && t.length >= 1;
  }), `行${i} 单卡建议无重复`);
}
ok(!/undefined/.test(doc.querySelector('#years').innerHTML), '年表无 undefined');
console.log(`HTML ${s.htmlKB}KB，`);
console.log(fails ? `FAILED ${fails}` : 'DOM 端到端全部通过');
process.exit(fails ? 1 : 0);
