# USPI SDK

[简体中文](README.md) · **English**

[Apache-2.0](LICENSE) · Copyright © 2026 TTclubRmat and contributors

[Client library](client.mjs) · [CLI example](example.mjs) · [Tests](test.mjs) · [Reference engine](USPI.Bfs/Program.cs) · [Specification](../spec/USPI-1.0.md)

## Quick start

The JavaScript client needs Node.js 20 or later and has no npm dependencies. Run these commands from the root of the repository or the extracted developer kit. The Windows x64 kit includes `Bfs/USPI.Bfs.exe`. Install the .NET 10 runtime and skip the first command when using that executable. Building from source requires the .NET 10 SDK.

```powershell
dotnet build sdk/USPI.Bfs -c Release -o Bfs
node sdk/example.mjs ./Bfs/USPI.Bfs.exe
node sdk/test.mjs ./Bfs/USPI.Bfs.exe
```

On Linux and macOS, omit the `.exe` extension. To test the official engines alongside BFS, pass additional executable paths to `test.mjs`. The tests use a 3×3 board with two optimal paths and require an engine that can return at least two paths. This condition applies only to the example.

## Use the client library

Save the following example as `demo.mjs` in the root directory and run `node demo.mjs`.

```js
import { UspiClient, replay } from './sdk/client.mjs';

const engine = new UspiClient('./Bfs/USPI.Bfs.exe');
try {
  const info = await engine.initialize();
  const board = { width: 3, height: 3, tiles: [1, 2, 3, 4, 0, 8, 7, 6, 5] };
  const result = await engine.solve(board, {
    incumbent: 'UDRDLURD',
    maxSolutions: Math.min(2, info.capabilities.maxSolutions),
    ...(info.capabilities.timeLimit ? { timeLimitMs: 1000 } : {})
  }, progress => console.log(progress.upperBound));
  for (const route of result.paths) console.log(route, replay(board, route));
} finally {
  engine.close();
}
```

- `initialize()` returns engine metadata and capabilities.
- `solve(board, options, onProgress)` resolves with the final result. The client checks dimensions, options and the incumbent, replays each returned path and enforces the incumbent length limit. The engine is responsible for proving the lower bound.
- `stop()` resolves with the acknowledgment. Keep awaiting the original `solve` promise. The CLI example sends a stop request on Ctrl+C.
- `request(method, params)` calls methods such as `board.shuffle` and `model.import`. After importing a model, call `initialize()` again to refresh the capability cache.
- `close()` closes the engine's standard input. Only run executables from trusted sources.

## Reference engine

The standalone C# engine computes distances by breadth-first search from the goal. It follows branches of decreasing distance to collect distinct shortest paths. It runs without a model, GPU or external data files. The reference engine does not advertise time limits, so the client omits them.
