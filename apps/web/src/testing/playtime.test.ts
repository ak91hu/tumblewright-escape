import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Playtime } from '../game/playtime';
import { set } from '../game/store';

let sent: number[] = [], online = true;
const wait = (time: Playtime, seconds: number, visible = true, active = true) => { for (let i = 0; i < seconds; i++) time.tick(1, visible, active); };
const make = () => new Playtime((n) => online && sent.push(n) > 0);
beforeEach(() => { sent = []; online = true; set({ started: true, menu: '' }); });

test('only real play counts, and it is reported every minute', () => {
  const time = make();
  wait(time, 130);
  assert.deepEqual(sent, [60, 60]);
  set({ menu: 'pause' });
  wait(time, 100);
  assert.deepEqual(sent, [60, 60, 10], 'a pause reports the rest and counts nothing');
  set({ menu: 'casefile' });
  wait(time, 5);
  wait(time, 500, false);
  assert.deepEqual(sent, [60, 60, 10, 5], 'the case file counts, a hidden page does not');
  set({ started: false, menu: 'title' });
  wait(time, 100);
  assert.equal(sent.length, 4);
});

test('a player who walked away stops counting after three minutes', () => {
  const time = make();
  wait(time, 600, true, false);
  assert.equal(sent.reduce((a, b) => a + b, 0), 179);
  wait(time, 60);
  assert.equal(sent.at(-1), 60);
});

test('what could not be sent is sent later', () => {
  const time = make();
  online = false;
  wait(time, 90);
  online = true;
  wait(time, 1);
  assert.deepEqual(sent, [91]);
});
