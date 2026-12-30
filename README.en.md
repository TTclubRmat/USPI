# USPI · Universal Sliding Puzzle Interface

[简体中文](README.md) · **English**

**Universal Sliding Puzzle Interface · 1.0**

[Specification](spec/USPI-1.0.md) · [JSON Schema](spec/uspi.schema.json) · [SDK guide](sdk/README.en.md) · [Download the developer kit](https://github.com/TTclubRmat/USPI/releases/tag/v1.0.0)

USPI connects independent sliding puzzle clients and solvers over standard input and output. Each UTF-8 line carries one JSON-RPC 2.0 message. A solver may use exact search, heuristics, neural networks or any combination of them.

```text
  S.T Puzzle Solver         Your GUI / CLI
                \             /
                   USPI 1.0
                /      |       \
   Stellar Tide    USPI BFS    Your engine
     CPU + GPU     CPU only    Any solver
```

## One board, two shortest paths

```text
1 2 3      1 2 3
4 · 8  →   4 5 6
7 6 5      7 8 ·
```

List tiles in row-major order, starting at the top left. Use `0` for the blank. Each `U`, `D`, `L` or `R` moves the blank one cell up, down, left or right and counts as one move. This board takes at least six moves. Both `DRULDR` and `RDLURD` reach the goal in six. A client can replay each path independently.

## A solve request

1. Start the engine and call `initialize` to discover board sizes, devices, models and time controls.
2. Call `solve`. You can pass an existing legal solution. The returned path must be at least as short.
3. The engine may send `progress` notifications. After calling `stop`, keep listening for the final response to the original `solve` request.
4. The engine can set `optimal` to true only when the proven lower bound equals the verified upper bound. Several paths may share this length.

USPI permits rectangular boards of any size. Each engine advertises the dimensions it supports. Models are optional. Each engine chooses its own architecture and file format.

## Try the SDK

Install Node.js 20 or later and the .NET 10 SDK. From the repository root, build the BFS reference engine, then run the JavaScript example and tests. The example runs without a GPU or model files.

```powershell
dotnet build sdk/USPI.Bfs -c Release -o out/Bfs
node sdk/example.mjs ./out/Bfs/USPI.Bfs.exe
node sdk/test.mjs ./out/Bfs/USPI.Bfs.exe
```

On Linux and macOS, use `./out/Bfs/USPI.Bfs` without the extension. The [Windows developer kit](https://github.com/TTclubRmat/USPI/releases/tag/v1.0.0) includes a prebuilt reference engine that requires the .NET 10 runtime.

## Implementations

| Project | Role |
|---|---|
| [S.T Puzzle Solver](https://github.com/TTclubRmat/ST-Puzzle-Solver/blob/main/README.en.md) | Windows GUI with playback, model selection, communication logs and time controls |
| [Stellar Tide Engine](https://github.com/TTclubRmat/Stellar-Tide-Engine/blob/main/README.en.md) | C++ engine with CPU and Direct3D 11 inference for square boards from 3×3 to 10×10 |
| [USPI BFS](sdk/USPI.Bfs) | Model-free reference engine for square and rectangular boards with each side measuring two or three cells |

## Licensing

Both project READMEs and the specifications, schemas, diagrams and examples in `spec/` are dedicated under [CC0-1.0](LICENSE). The client library, reference engine, SDK documentation and tests in `sdk/` are distributed under [Apache-2.0](sdk/LICENSE). Independent GUI and engine projects use their own licenses.
