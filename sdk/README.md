# USPI SDK

**简体中文** · [English](README.en.md)

[Apache-2.0](LICENSE) · 版权所有 © 2026 TTclubRmat 及贡献者

[客户端库](client.mjs) · [命令行示例](example.mjs) · [测试](test.mjs) · [参考引擎](USPI.Bfs/Program.cs) · [协议规范](../spec/USPI-1.0.zh-CN.md)

## 快速开始

JavaScript 客户端只依赖 Node.js 20 或更高版本，无需安装 npm 包。请在仓库或解压后的开发包根目录运行命令。Windows x64 开发包已包含 `Bfs/USPI.Bfs.exe`，安装 .NET 10 运行时后可跳过第一行构建命令。从源码构建需要 .NET 10 SDK。

```powershell
dotnet build sdk/USPI.Bfs -c Release -o Bfs
node sdk/example.mjs ./Bfs/USPI.Bfs.exe
node sdk/test.mjs ./Bfs/USPI.Bfs.exe
```

在 Linux 和 macOS 上，请去掉路径末尾的 `.exe`。要同时测试官方引擎，可在 `test.mjs` 后追加其他可执行文件路径。测试使用有两条最短路线的 3×3 棋盘，要求引擎至少能返回两条路径。这个条件只适用于该示例。

## 使用客户端库

将下面的代码保存为根目录下的 `demo.mjs`，然后运行 `node demo.mjs`。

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

- `initialize()` 返回引擎信息与支持的能力。
- `solve(board, options, onProgress)` 返回最终结果。客户端校验棋盘尺寸、请求参数和已有路线，逐条回放结果，确保步数不超过已有解。下界的证明由引擎负责。
- `stop()` 返回停止确认，随后还要等待原 `solve` 的结果。命令行示例用 Ctrl+C 发送停止请求。
- `request(method, params)` 可调用 `board.shuffle` 或 `model.import` 等方法。导入模型后再次调用 `initialize()` 刷新能力缓存。
- `close()` 关闭引擎的标准输入。请只运行来源可信的程序。

## 参考引擎

独立的 C# 参考引擎使用反向广度优先搜索计算距离，再沿距离递减的分支收集不同的最短路线。它无需模型、显卡或额外的数据文件。参考引擎不声明限时能力，客户端不会向它传入时限。
