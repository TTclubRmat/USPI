// SPDX-License-Identifier: Apache-2.0
// Interoperability tests for the examples and the two Stellar Tide engines.
import { strict as assert } from 'node:assert';
import { UspiClient, replay } from './client.mjs';

const board = { width: 3, height: 3, tiles: [1, 2, 3, 4, 0, 8, 7, 6, 5] };
const goal = { ...board, tiles: [1, 2, 3, 4, 5, 6, 7, 8, 0] };
for (const route of ['RDLURD', 'DRULDR', 'UDRDLURD']) assert.deepEqual(replay(board, route), goal.tiles);
assert.throws(() => replay(goal, 'R'));
assert.throws(() => replay(board, 'R2'));
assert.throws(() => replay(board, 'RR'));
assert.throws(() => replay({ ...board, tiles: [1, 1, 0] }, ''));
assert.deepEqual(replay({ width: 3, height: 2, tiles: [0, 1, 2, 4, 5, 3] }, 'RRD'), [1, 2, 3, 4, 5, 0]);
console.log('Board and replay checks passed');

for (const file of process.argv.slice(2)) {
  const engine = new UspiClient(file);
  try {
    const { name, capabilities: c } = await engine.initialize();
    assert.equal((await engine.stop()).accepted, false);
    const { paths, lowerBound, upperBound, optimal } = await engine.solve(board, {
      incumbent: 'UDRDLURD', maxSolutions: 2
    });
    assert.equal(lowerBound, 6);
    assert.equal(upperBound, 6);
    assert.equal(optimal, true);
    assert.deepEqual(paths.sort(), ['DRULDR', 'RDLURD']);
    // Immediately reuse a single connection, including after a last-line reply.
    for (let n = 0; n < 24; n++) assert.deepEqual((await engine.solve(goal)).paths, ['']);
    await assert.rejects(engine.solve(board, { incumbent: 'U' }), /Incomplete route/);
    await assert.rejects(engine.request('solve', { board, incumbent: 'U' }), { code: -32602 });
    await assert.rejects(engine.request('not.a.method'), { code: -32601 });
    const rectangle = { width: 3, height: 2, tiles: [1, 2, 3, 4, 0, 5] };
    if (c.rectangular) assert.deepEqual((await engine.solve(rectangle)).paths, ['R']);
    else await assert.rejects(engine.solve(rectangle), /Unsupported board/);
    if (!c.timeLimit) await assert.rejects(engine.solve(board, { timeLimitMs: 1 }), /Unsupported time limit/);
    console.log(name + ' passed');
  } finally {
    engine.close();
  }
}
