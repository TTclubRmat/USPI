# USPI · Universal Sliding Puzzle Interface

**简体中文** · [English](README.en.md)

**通用数字华容道引擎接口协议 · 1.0**

[中文规范](spec/USPI-1.0.zh-CN.md) · [JSON Schema](spec/uspi.schema.json) · [SDK 使用说明](sdk/README.md) · [下载开发包](https://github.com/TTclubRmat/USPI/releases/tag/v1.0.0)

USPI 让不同的数字华容道界面和求解引擎通过标准输入输出通信。双方使用 UTF-8 编码，每行传输一条 JSON-RPC 2.0 消息。引擎可以采用精确搜索、启发式算法、神经网络或这些方法的组合。

```text
  S.T Puzzle Solver         第三方界面或命令行
                \             /
                   USPI 1.0
                /      |       \
   Stellar Tide    USPI BFS    第三方引擎
     CPU + GPU     纯 CPU      自定义算法
```

## 一盘棋，两条最短路线

```text
1 2 3      1 2 3
4 · 8  →   4 5 6
7 6 5      7 8 ·
```

棋盘按行展开，从左到右、从上到下，`0` 代表空格。`U`、`D`、`L`、`R` 分别表示空格上、下、左、右移动一格，每次移动计一步。这盘棋的最短步数是 6，`DRULDR` 和 `RDLURD` 都能达到。每条路线都可以独立回放。

## 一次求解

1. 客户端启动引擎，调用 `initialize` 获取尺寸、设备、模型和时间限制等能力。
2. 客户端调用 `solve`，可传入已有的合法路线。引擎返回的路线不能更长。
3. 搜索期间，引擎可以发送 `progress` 通知。客户端发出 `stop` 后，仍须读取原 `solve` 请求的最终结果。
4. 只有已证明的下界等于已验证的上界，`optimal` 才能为真。最短路线可以有多条。

协议允许矩形棋盘和任意阶数，实际范围由引擎声明。模型完全可选，架构和文件格式由引擎决定。

## 试用 SDK

安装 Node.js 20 或更高版本及 .NET 10 SDK。在仓库根目录构建 BFS 参考引擎，再运行 JavaScript 示例和测试。示例无需显卡或模型。

```powershell
dotnet build sdk/USPI.Bfs -c Release -o out/Bfs
node sdk/example.mjs ./out/Bfs/USPI.Bfs.exe
node sdk/test.mjs ./out/Bfs/USPI.Bfs.exe
```

Linux 和 macOS 使用不带扩展名的 `./out/Bfs/USPI.Bfs`。[Windows 开发包](https://github.com/TTclubRmat/USPI/releases/tag/v1.0.0) 内含预编译的参考引擎，需要 .NET 10 运行时。

## 现有实现

| 项目 | 用途 |
|---|---|
| [S.T Puzzle Solver](https://github.com/TTclubRmat/ST-Puzzle-Solver) | Windows 桌面界面，支持回放、选择模型、通信日志和限时搜索 |
| [Stellar Tide Engine](https://github.com/TTclubRmat/Stellar-Tide-Engine) | C++ 引擎，支持 3×3 至 10×10 方阵，提供 CPU 和 Direct3D 11 推理 |
| [USPI BFS](sdk/USPI.Bfs) | 无需模型的参考引擎，支持宽、高各为 2 或 3 的方形和矩形棋盘 |

## 许可

两种语言的项目 README、`spec/` 中的协议规范、模式、图示和示例均采用 [CC0-1.0](LICENSE)。`sdk/` 中的客户端、参考引擎、SDK 文档和测试采用 [Apache-2.0](sdk/LICENSE)。独立的界面和引擎各自适用其项目许可证。
