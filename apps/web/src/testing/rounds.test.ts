import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Builder, inTheWay, STAGES, type StageName } from '@tumblewright/scene';
import { route } from '../game/route.ts';
import { STOPS, workplace } from '../game/rounds.ts';
import { en } from '../i18n/en.ts';

test('every stop of the three people can be reached from every other one, and is where it is meant to be', () => {
  for (const [place, { floor, stops }] of Object.entries(STOPS)) {
    const b = new Builder();
    STAGES[place as StageName].build(b);
    const solids = [...b.solids, ...inTheWay(place as StageName)], all = Object.entries(stops).flatMap(([who, list]) => list.map((at) => ({ who, at })));
    for (const { who, at } of all) {
      const way = route(solids, all[0].at, at, floor), end = way?.at(-1);
      assert.ok(end && Math.hypot(end[0] - at[0], end[1] - at[1]) < 0.75, `${place}, ${who}: ${at} ends at ${end}`);
    }
  }
});

test('whoever is there has something to say about the task', () => {
  for (const step of ['unlock', 'helpdesk', 'email', 'pickup', 'door', 'robot', 'sorting', 'briefing', 'key', 'dispatch', 'studio', 'canteen', 'lobby'] as const) {
    for (const who of Object.keys(STOPS[workplace(step)]!.stops)) assert.ok(`talk.${who}.${step}` in en, `${who}: ${step}`);
  }
});
