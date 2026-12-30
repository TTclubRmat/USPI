# USPI · Universal Sliding Puzzle Interface

**通用数字华容道引擎接口协议 · Version 1.0**

USPI connects independent sliding puzzle clients and solvers over standard input and output. Each UTF-8 line is a single JSON-RPC 2.0 message. A solver may use exact search, heuristic search, neural networks or any combination of them.

[中文协议](spec/USPI-1.0.zh-CN.md) · [English specification](spec/USPI-1.0.md) · [JSON Schema](spec/uspi.schema.json) · [SDK](sdk/README.md) · [下载](https://github.com/TTclubRmat/USPI/releases/tag/v1.0.0)

```text
  S.T Puzzle Solver         Your GUI / CLI
                \             /
                   USPI 1.0
                /      |       \
   Stellar Tide    USPI BFS    Your engine
     CPU + GPU     CPU only    Any solver
```

## 一盘棋，两条最短路线

```text
1 2 3      1 2 3
4 · 8  →   4 5 6
7 6 5      7 8 ·
```

棋盘从左到右、从上到下编号，0 代表空格。UDLR 始终表示空格方向，每移动一格计一步。这盘棋的最短步数是 6，`DRULDR` 和 `RDLURD` 都能达到。协议按路径报告等长结果，每条路线都可以独立回放。

1. 客户端启动引擎，调用 `initialize` 获取尺寸、设备、模型和时间限制等能力。
2. 调用 `solve`，可携带已验证的已有路线。引擎返回的步数不能比已有路线更长。
3. 接收可选的 `progress`。用 `stop` 停止时，仍须读取原始 `solve` 的终态。
4. 只有已证明下界等于已验证上界时，`optimal` 才能为真。最短路线可以有多条。

协议允许矩形棋盘和任意阶数。实际支持范围由引擎声明。模型完全可选，模型架构和文件格式由引擎决定。

## Try the SDK

With Node.js 20+ and the .NET 10 SDK, build the standalone BFS reference engine and run the JavaScript client. No GPU or model download is needed.

```powershell
dotnet build sdk/USPI.Bfs -c Release -o out/Bfs
node sdk/example.mjs ./out/Bfs/USPI.Bfs.exe
node sdk/test.mjs ./out/Bfs/USPI.Bfs.exe
```

On Linux or macOS use `./out/Bfs/USPI.Bfs` without the extension. The [Windows developer kit](https://github.com/TTclubRmat/USPI/releases/tag/v1.0.0) also contains a prebuilt framework-dependent reference engine.

## Implementations

| Project | Role |
|---|---|
| [S.T Puzzle Solver](https://github.com/TTclubRmat/ST-Puzzle-Solver) | Windows GUI with playback, model selection, communication logs and time limits |
| [Stellar Tide Engine](https://github.com/TTclubRmat/Stellar-Tide-Engine) | C++ engine with CPU and D3D11 inference for 3×3 through 10×10 |
| [USPI BFS](sdk/USPI.Bfs) | Small, model-free example for square and rectangular boards with sides of 2 or 3 |

## Licensing

The specification, schemas, diagrams and examples in this README and `spec/` are dedicated under [CC0-1.0](LICENSE). The SDK, client library, reference engine, SDK documentation and tests in `sdk/` are distributed under [Apache-2.0](sdk/LICENSE). Independent GUI and engine implementations have their own licenses.
