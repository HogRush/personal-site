import { expect, test } from 'bun:test';
import { collapseStage, nextChargeState } from '../../src/effects/rift/rift-state.js';
import { shuffleWorlds, worlds, WORLD_LOGOS, sparkColors } from '../../src/effects/rift/worlds/rift-worlds.js';

test('wall hit, three charges and reset map to the original fracture stages', () => {
  expect(collapseStage(0, 0)).toBe(0);
  expect(collapseStage(1, 0)).toBe(1);
  for (let level = 0; level < 3; level++) {
    const step = nextChargeState(level);
    expect(step).toEqual({ nextCharge: level + 1, nextCrack: level + 2 });
    expect(collapseStage(step.nextCrack, step.nextCharge)).toBe(level + 2);
  }
  expect(nextChargeState(3)).toEqual({ nextCharge: 3, nextCrack: 4 });
  expect(collapseStage(0, 3)).toBe(0);
});

test('each jump can reach every other parallel world exactly once per shuffle', () => {
  expect(worlds.map(entry => entry[0])).toEqual(['home','crt','win','neo','bit','void','ink','manga']);
  for (let current = 0; current < worlds.length; current++) {
    const pool = shuffleWorlds(current);
    expect(pool.sort()).toEqual([1,2,3,4,5,6,7].filter(i => i !== current));
    const id = worlds[current][0];
    if (id !== 'home') expect(sparkColors[id]).toHaveLength(2);
    if (!['bit','home'].includes(id)) expect(WORLD_LOGOS[id]).toContain('/hog-' + id + '.webp');
  }
});
