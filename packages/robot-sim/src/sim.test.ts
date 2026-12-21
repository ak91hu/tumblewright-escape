import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiPrompt, blockedSet, foreignLanguage, generateHidden, PREVIEW, replay, report, run, shortestPath } from './index.ts';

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

test('reports of impossible runs are refused', () => {
  const claim = (path: string, outcome = 'goal') => replay(PREVIEW, { path, outcome, message: '' } as never);
  for (const path of ['', 'F', 'RFF', 'RFX', 'RX', 'FQ', 'F'.repeat(400), 'L'.repeat(10001)]) assert.equal(claim(path), undefined, path.slice(0, 9));
  assert.equal(claim('F', 'collision'), undefined);
  assert.equal(claim('F', 'won'), undefined);
  assert.equal(claim('LX', 'collision')!.cell!.x, -1);
});

test('the task for an AI tool holds the map, and other languages are recognised', () => {
  assert.match(aiPrompt(), /y=0 {2}S \. #/);
  assert.equal(foreignLanguage('while not at_goal():\n    forward()'), 'python');
});

test('the server sees the same steps as the browser', async () => {
  for (const course of [PREVIEW, ...generateHidden('replay')]) for (const code of ['turnRight(); forward(); forward(); forward();', 'forward();', 'throw new Error("x")', 'while (true) turnLeft();']) {
    const own = await run(code, course, 100), again = replay(course, report(own))!;
    assert.deepEqual([again.steps, again.outcome], [own.steps.slice(0, 2000), own.outcome], code);
  }
});
