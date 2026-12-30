# USPI developer kit

Apache-2.0 · Copyright © 2026 TTclubRmat and contributors

[Client library](client.mjs) · [CLI example](example.mjs) · [Tests](test.mjs) · [Reference engine](USPI.Bfs/Program.cs)

The JavaScript client needs Node.js 20 or later. It has no npm dependencies. Run the examples from the root of the repository or the extracted developer kit. The bundled `Bfs/USPI.Bfs.exe` needs the .NET 10 runtime on Windows x64. From source, build with the .NET 10 SDK instead.

```powershell
dotnet build sdk/USPI.Bfs -c Release -o Bfs
node sdk/example.mjs ./Bfs/USPI.Bfs.exe
node sdk/test.mjs ./Bfs/USPI.Bfs.exe
```

To test the same example with the official engines, pass additional executable paths to `test.mjs`. The integration tests exercise a 3×3 board with two different optimal paths and require at least two result slots. These are example-specific checks, not requirements for every USPI engine.

## Library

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

- `initialize()` returns the capability object and engine metadata.
- `solve(board, options, onProgress)` resolves with the final snapshot. It validates the incumbent, checks dimensions and capabilities, enforces non-regression, and replays every returned path. It cannot verify the engine's proof of a lower bound.
- `stop()` resolves with the acknowledgment. Keep awaiting the original solve promise. The CLI example sends stop on Ctrl+C.
- `request(method, params)` exposes named RPC methods such as `board.shuffle` or `model.import`. After importing a model, call `initialize()` again to refresh the client's capability cache.
- `close()` signals EOF. Do not pass executables from untrusted sources.

## 参考实现

客户端示例只用 Node.js 标准库。引擎示例完全独立，使用反向 BFS 求出距离，沿距离递减的所有分支收集不同的最短路线。它不需要模型、显卡或额外数据文件。它不声明限时能力，客户端不会强制计时。编写自己的引擎时，请先阅读 [中文规范](../spec/USPI-1.0.zh-CN.md)。
