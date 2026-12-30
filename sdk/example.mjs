// SPDX-License-Identifier: Apache-2.0
import { UspiClient } from './client.mjs';

if (!process.argv[2]) throw new Error('Usage: node sdk/example.mjs <engine-path>');
const engine = new UspiClient(process.argv[2]);
process.once('SIGINT', () => engine.stop().catch(console.error));
try {
  const { name, capabilities } = await engine.initialize();
  console.log(name);
  const board = { width: 3, height: 3, tiles: [1, 2, 3, 4, 0, 8, 7, 6, 5] };
  const result = await engine.solve(board, {
    incumbent: 'UDRDLURD',
    maxSolutions: Math.min(2, capabilities.maxSolutions),
    ...(capabilities.timeLimit ? { timeLimitMs: 3000 } : {})
  }, p => console.log('bounds', p.lowerBound, p.upperBound));
  console.log(result);
} finally {
  engine.close();
}
