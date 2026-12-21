import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setup } from '../../../../apps/api/src/harness.ts';
import { makeCase, review, plainReport, sound } from '../briefing.ts';

test('the sample game can be started, and its pile can be settled', async () => {
  const { call, state } = await setup();
  assert.equal((await call('POST', '/unlock', { password: state.note })).body.ok, true);
  const c = makeCase('x');
  assert.deepEqual(review(c, Object.fromEntries(c.disputes.map((d) => [d.id, d.right])), c.jobs.filter((j) => j.urgent).map((j) => j.id)), { figures: 0, tasks: 0 });
  assert.ok(sound(c, plainReport(c)));
});
