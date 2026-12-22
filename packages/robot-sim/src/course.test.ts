import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asciiMap, blockedSet, evaluate, foreignLanguage, generateHidden, GOAL, HEIGHT, inside, isFixedSequence, key, MAX_STEPS, PREVIEW, replay, report, run, shortestPath, START, stripFence, WIDTH, type RunResult } from './index.ts';

const EMPTY = { id: 'empty', obstacles: [] };

test('every hidden course is fair: inside the room, free at both ends and solvable', () => {
  for (let s = 0; s < 400; s++) {
    const courses = generateHidden(`fair-${s}`);
    assert.equal(courses.length, 4);
    for (const { obstacles, id } of courses) {
      const cells = obstacles.map((o) => key(o.x, o.y)), blocked = new Set(cells), way = shortestPath(blocked);
      assert.ok(obstacles.every((o) => inside(o.x, o.y)), id);
      assert.equal(blocked.size, cells.length, 'one object per cell');
      for (const o of obstacles.filter((x) => x.kind !== 'stack' && x.kind !== 'carton')) assert.ok(!(o.x <= 1 && o.y <= 1) && !(o.x >= 8 && o.y >= 5), `${s} ${id}: a ${o.kind} crowds the start or the goal`);
      assert.ok(!blocked.has(key(START.x, START.y)) && !blocked.has(key(GOAL.x, GOAL.y)));
      assert.ok(way >= 15 && way * 1.5 <= MAX_STEPS, `${s} ${id}: ${way} steps`);
    }
  }
  assert.deepEqual(generateHidden('same'), generateHidden('same'));
});

test('the shortest way is known', () => {
  assert.equal(shortestPath(new Set()), 15);
  assert.equal(shortestPath(new Set(Array.from({ length: HEIGHT }, (_, y) => key(4, y)))), -1);
  assert.equal(shortestPath(new Set([key(START.x, START.y)])), -1);
});

test('the sensors tell the truth', async () => {
  const at = async (code: string, course = PREVIEW) => { const r = await run(code, course); return JSON.parse(r.steps.filter((s) => s.op === 'log').map((s) => (s as { msg: string }).msg).at(-1)!); };
  const free = (x: number, y: number) => inside(x, y) && !blockedSet(PREVIEW).has(key(x, y));
  assert.deepEqual(await at('console.log({ s: sense(), p: position(), h: heading(), g: atGoal() })'), { s: { front: !free(0, 1), left: true, right: !free(1, 0) }, p: { x: 0, y: 0 }, h: 'N', g: false });
  assert.deepEqual(await at('turnRight(); console.log({ s: sense(), h: heading() })'), { s: { front: !free(1, 0), left: !free(0, 1), right: true }, h: 'E' });
  assert.deepEqual(await at('console.log(scan())', EMPTY), [['out', 'free', 'free'], ['out', 'free', 'free'], ['out', 'out', 'out']], 'the first row lies in the north');
  assert.equal(await at('turnLeft(); turnLeft(); turnLeft(); turnLeft(); console.log(heading() === "N")'), true);
  assert.equal(await at('turnRight(); for (let i = 0; i < 9; i++) forward(); turnLeft(); for (let i = 0; i < 6; i++) forward(); console.log(atGoal())', EMPTY), true);
});

test('the map for the player shows every obstacle', () => {
  for (const course of [PREVIEW, ...generateHidden('map')]) {
    const rows = asciiMap(course).split('\n').slice(0, HEIGHT).map((r) => r.slice(5).split(' ')).reverse();
    for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (rows[y][x] === '#' || blockedSet(course).has(key(x, y))) assert.ok(rows[y][x] === '#' && blockedSet(course).has(key(x, y)), `${x},${y}`);
    assert.deepEqual([rows[0][0], rows[HEIGHT - 1][WIDTH - 1]], ['S', 'G']);
  }
});

test('answers are unpacked however an assistant wraps them', () => {
  const code = 'forward();\n';
  for (const [text, language] of [[`Here you go:\n\`\`\`js\n${code}\`\`\`\nGood luck!`, 'js'], [`\`\`\`JavaScript title="x"\n${code}\`\`\``, 'javascript'], [`\`\`\`\n${code}\`\`\``, undefined], [`\`\`\`js\n${code}`, 'js']] as const) {
    const r = stripFence(text);
    assert.deepEqual([r.code.trim(), r.stripped, r.language], ['forward();', true, language], text);
  }
  assert.deepEqual(stripFence(code), { code, stripped: false });
  assert.equal(stripFence('```js\r\nforward();\r\n```').code.trim(), 'forward();', 'copied on Windows');
});

test('a paste in another language is named, JavaScript is not', () => {
  assert.equal(foreignLanguage('x', 'python'), 'python');
  assert.equal(foreignLanguage('#include <stdio.h>'), 'another language');
  for (const fence of ['js', 'ts', 'typescript', undefined]) assert.equal(foreignLanguage('while (!atGoal()) { if (sense().front) turnLeft(); else forward(); }', fence), undefined);
});

test('a program without sensors is a fixed sequence, whatever its comments say', () => {
  assert.equal(isFixedSequence('forward(); turnLeft(); // sense() would be better\n/* scan() */ forward();'), true);
  for (const code of ['if (sense().front) turnLeft();', 'while (!atGoal()) forward();', 'const p = position ();', 'scan()']) assert.equal(isFixedSequence(code), false, code);
});

test('the bonus needs all four goals and no long detours', () => {
  const result = (moves: number, outcome: RunResult['outcome'] = 'goal') => ({ outcome, moves, optimal: 20, steps: [], message: '' });
  assert.deepEqual([evaluate([result(20), result(30)]).bonus, evaluate([result(20), result(31)]).bonus], [true, false]);
  const failed = evaluate([result(20), result(5, 'collision')]);
  assert.deepEqual([failed.passed, failed.bonus, failed.reached, failed.collisions], [false, false, 1, 1]);
});

test('whatever a program does, the server can drive it again', async () => {
  const moves = ['forward();', 'turnLeft();', 'turnRight();', 'if (!sense().front) forward();', 'if (sense().front) turnRight();', 'try { forward(); } catch {}'];
  let seed = 1;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let n = 0; n < 60; n++) {
    const course = generateHidden(`fuzz-${n}`)[n % 4], code = `for (let i = 0; i < ${1 + Math.floor(next() * 40)}; i++) { ${Array.from({ length: 1 + Math.floor(next() * 6) }, () => moves[Math.floor(next() * moves.length)]).join(' ')} }`;
    const own = await run(code, course), again = replay(course, report(own));
    assert.ok(again, `${n}: ${code}`);
    assert.deepEqual([again.outcome, again.moves, again.optimal, again.cell], [own.outcome, own.moves, own.optimal, own.cell], code);
  }
});

test('one run leaves nothing behind for the next one', async () => {
  await run('globalThis.secret = 1; forward = () => {}; Array.prototype.map = null;', PREVIEW);
  assert.equal((await run('if (typeof secret !== "undefined" || !Array.prototype.map) throw new Error("leak"); turnRight(); forward();', PREVIEW)).outcome, 'not-at-goal');
});
