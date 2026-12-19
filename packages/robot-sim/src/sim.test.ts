import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aiPrompt, blockedSet, foreignLanguage, generateHidden, isFixedSequence, PREVIEW, REFERENCE, run, shortestPath, stripFence, type Step,
} from './index.ts';

const asFixed = (steps: Step[]) =>
  steps.map((s) => ({ forward: 'forward();', left: 'turnLeft();', right: 'turnRight();', log: '', collision: '' })[s.op]).join('\n');

test('reference solution passes the preview and 100 x 4 hidden courses', async () => {
  assert.equal((await run(REFERENCE, PREVIEW)).outcome, 'goal');
  for (let s = 0; s < 100; s++)
    for (const c of generateHidden(`seed-${s}`)) assert.equal((await run(REFERENCE, c)).outcome, 'goal');
});

test('no fixed path is valid on two hidden courses, and preview optimum is blocked', () => {
  const optimum = shortestPath(blockedSet(PREVIEW));
  for (let s = 0; s < 200; s++) {
    const cs = generateHidden(`x${s}`);
    for (let i = 0; i < 4; i++) {
      const u = shortestPath(blockedSet(PREVIEW, cs[i]));
      assert.ok(u < 0 || u > optimum);
      for (let j = 0; j < i; j++) assert.equal(shortestPath(blockedSet(cs[i], cs[j])), -1);
    }
  }
});

test('a recorded fixed sequence fails on at least three hidden courses', async () => {
  const cs = generateHidden('abc');
  for (const source of [PREVIEW, ...cs]) {
    const fixed = asFixed((await run(REFERENCE, source)).steps);
    assert.ok(isFixedSequence(fixed));
    const ok = (await Promise.all(cs.map((c) => run(fixed, c)))).filter((r) => r.outcome === 'goal').length;
    assert.ok(ok <= 1);
  }
});

test('collision reports the line and cell', async () => {
  const r = await run('turnRight();\nforward();\nforward();\nforward();', PREVIEW);
  assert.equal(r.outcome, 'collision');
  assert.deepEqual(r.cell, { x: 2, y: 0 });
  assert.equal(r.line, 3);
});

test('limits and isolation', async () => {
  assert.equal((await run('while (true) {}', PREVIEW, 100)).outcome, 'limit');
  assert.equal((await run('while (true) sense();', PREVIEW)).outcome, 'limit');
  assert.equal((await run('while (true) try { forward() } catch {}', PREVIEW, 300)).outcome, 'limit');
  assert.equal((await run('try { turnLeft(); forward() } catch {}', PREVIEW)).outcome, 'collision');
  for (const g of ['fetch', 'setTimeout', 'process', 'window', 'Date', '__host'])
    assert.equal((await run(`if (typeof ${g} !== 'undefined') throw new Error('leak')`, PREVIEW)).outcome, 'not-at-goal', g);
  assert.equal((await run('const a = []; while (true) a.push(new Array(1e5).fill(1));', PREVIEW)).outcome, 'error');
  assert.equal((await run('def f():', PREVIEW)).line, 1);
  const noisy = await run('for (let i = 0; i < 10000; i++) log(i);', PREVIEW);
  assert.equal(noisy.steps.filter((s) => s.op === 'log').length, 50);
});

test('pasted AI answers', async () => {
  const { code, stripped } = stripFence('Sure!\n```javascript\n' + REFERENCE + '```\nGood luck');
  assert.ok(stripped);
  assert.equal((await run(code, PREVIEW)).outcome, 'goal');
  assert.equal(foreignLanguage('while not at_goal():\n    forward()'), 'python');
  assert.equal(foreignLanguage(REFERENCE), undefined);
  assert.match(aiPrompt(), /y=0 {2}S \. #/);
});
