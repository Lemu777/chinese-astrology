#!/usr/bin/env node
// test-bayes.mjs —— 贝叶斯先验问卷的契约测试
import assert from 'assert';
import { SURVEY, SURVEY_META, computePrior, posteriorFor, validateAnswers, DIM_IDS } from './bayes_prior.mjs';

let pass = 0;
const ok = (name, fn) => { fn(); pass++; console.log('  ✓ ' + name); };

ok('问卷 50 题、题号唯一、每题都含「不确定/记不清」选项', () => {
  assert.strictEqual(SURVEY.length, 50);
  assert.strictEqual(SURVEY_META.total, 50);
  assert.strictEqual(new Set(SURVEY.map(q => q.id)).size, 50);
  for (const q of SURVEY) {
    assert.ok(q.options.some(o => o.key === 'unsure'), q.id + ' 缺少 unsure 选项');
    assert.strictEqual(new Set(q.options.map(o => o.key)).size, q.options.length, q.id + ' 选项 key 重复');
  }
});

ok('空卷 / 全选不确定 = 平坦先验（不改变原命书行为）', () => {
  const p0 = computePrior({});
  const unsure = Object.fromEntries(SURVEY.map(q => [q.id, 'unsure']));
  const p1 = computePrior(unsure);
  for (const d of DIM_IDS) {
    assert.strictEqual(p0.dims[d].prob, 0.5);
    assert.strictEqual(p1.dims[d].prob, 0.5);
    assert.strictEqual(p1.dims[d].logit, 0);
  }
  assert.strictEqual(p1.informative, 0);
  assert.strictEqual(p1.reliability, 0);
  assert.strictEqual(p0.skipped, 0);
});

ok('不确定选项不更新先验（LR=1）', () => {
  const a = { q01: 'unsure', q17: 'unsure', q31: 'unsure' };
  const p = computePrior(a);
  for (const d of DIM_IDS) assert.strictEqual(p.dims[d].logit, 0);
  assert.strictEqual(p.answered, 3);
  assert.strictEqual(p.informative, 0);
  assert.strictEqual(p.skipped, 3);
});

ok('正向作答抬升对应维度先验，负向作答压低', () => {
  const up = computePrior({ q17: 'gt1y' });
  const down = computePrior({ q17: 'lt1m' });
  assert.ok(up.dims.wealth.logit > 0, '宽裕应对财富先验为正');
  assert.ok(down.dims.wealth.logit < 0, '吃紧应对财富先验为负');
  assert.ok(up.dims.wealth.score > 50 && down.dims.wealth.score < 50);
});

ok('后验严格满足贝叶斯赔率关系：odds_post = odds_prior × BF', () => {
  const p = computePrior({ q17: 'gt1y', q18: 'up_big' });
  const r = posteriorFor(70, p.dims.wealth, 0.55);
  const priorOdds = Math.exp(p.dims.wealth.logit);
  const postOdds = Math.exp(r.postLogit);
  assert.ok(Math.abs(postOdds - priorOdds * r.bayesFactor) < 1e-2);
  assert.ok(r.postScore >= 0 && r.postScore <= 100);
});

ok('先验收缩有界（不会因题多给出极端概率）', () => {
  const allFirst = Object.fromEntries(SURVEY.filter(q => !q.config).map(q => [q.id, q.options[0].key]));
  const p = computePrior(allFirst);
  for (const d of DIM_IDS) {
    assert.ok(p.dims[d].prob > 0.1 && p.dims[d].prob < 0.9, d + ' 先验概率越界: ' + p.dims[d].prob);
  }
});

ok('validateAnswers 拦截未知题号与非法选项', () => {
  assert.deepStrictEqual(validateAnswers({ q01: 'employed' }), []);
  assert.ok(validateAnswers({ q99: 'x' }).length === 1);
  assert.ok(validateAnswers({ q01: 'not-an-option' }).length === 1);
});

ok('配置题只调关注权重、不改概率', () => {
  const p = computePrior({ q04: 'health' });
  assert.strictEqual(p.goal, 'health');
  for (const d of DIM_IDS) assert.strictEqual(p.dims[d].logit, 0);
  assert.ok(p.dims.health.salience > 0.5);
});

console.log(`贝叶斯先验全部通过 ✓（${pass} 组断言）`);
