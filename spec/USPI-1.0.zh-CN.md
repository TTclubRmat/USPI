# USPI 1.0 · Universal Sliding Puzzle Interface

通用数字华容道引擎接口协议。关键词“必须”“应”“可”分别表示强制、推荐、可选。本协议只规定局面、结果语义和通信，不规定算法、处理器、神经网络或模型文件格式。

## 1　传输与生命周期

GUI 直接启动一个引擎可执行文件，工作目录为其所在目录，无启动参数。每进程一个会话，支持连续多局和一个在途求解。stdin 接收请求，stdout 只发送响应及通知，stderr 可写诊断。双向采用 UTF-8 无 BOM，按 [JSON Lines](https://jsonlines.org/) 封装 [JSON-RPC 2.0](https://www.jsonrpc.org/specification) 的单消息子集。每行一个对象，发送后立即换行并刷新。接受 LF 和 CRLF。字符串内的换行必须转义。不支持批处理或位置参数。

每条请求含 jsonrpc 字符串 2.0、method 字符串、params 对象及本会话唯一的非空字符串或整数 id。响应原样回传 id，result 和 error 二选一。通知省略 id，不得响应。只有 stop 允许由客户端作为通知发出。服务端 progress 是通知。新字段应忽略，不认识的方法返回 -32601。关闭 stdin 表示不再发送消息，服务端处理完在途请求后退出。需提前结束搜索时先发 stop。客户端只有在收到 solve 终态后才可发起下一局。

## 2　棋盘与路线

board 为对象，width 表示列数，height 表示行数，二者均为正整数。tiles 是长度等于 width × height 的整数数组，按从左到右、从上到下排列，恰含 0 至格数减一各一次，0 是唯一空位。标准目标为 1、2、…、格数减一、0。协议无最大阶数限制。

路线是仅由大小写敏感的 U、D、L、R 组成的字符串，表示空格分别向上、下、左、右移动，不能越界或跨行。一格一步，步数等于字符串长度。压缩标记仅用于显示，例如 RUL3URD 在传输时必须展开成 RULLLURD。空串是已复原棋盘的零步解。所有返回的路线必须从请求的原始局面完整回放到标准目标。

## 3　握手与能力协商

第一个请求必须为 initialize。仅在空闲时可再次请求以刷新能力。客户端仅使用已声明的功能。协议版本不相容时返回 -32602。

```jsonl
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"1.0"}}
{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"1.0","name":"Example BFS","version":"1.0","capabilities":{"minWidth":2,"minHeight":2,"maxWidth":3,"maxHeight":3,"rectangular":true,"timeLimit":false,"maxSolutions":8,"progress":true}}}
```

- 必填名称 name、版本 version、protocolVersion 和 capabilities。能力中的 minWidth、minHeight 为正整数，maxWidth、maxHeight 为包含边界的正整数或 null，null 表示未声明上限。rectangular 为 false 时只接受正方形。timeLimit 为布尔值。maxSolutions 为至少 1 的整数，表示一次响应允许的路径条数上限。支持多解的引擎应尝试寻找不同的最优路线，不承诺能找到请求的条数。
- 可选能力 progress、validate、shuffle、modelImport、modelFolder、modelExport 默认 false。停止、继承、报告上下界为所有引擎的基础要求。
- 可选 devices 是包含 id、name、type 的对象数组。id 是引擎内不透明字符串，type 可取 cpu、gpu 或引擎自定义类型。设备可声明 minWidth、minHeight 作为该设备的额外尺寸下限。不满足时客户端不得请求该设备。可选 models 是含 id、name 和可选 format 的对象数组，defaultModel 是默认模型 id。设备、模型缺省或空数组时由引擎自行处理，客户端不得强制提供。模型文件由引擎自行解释。纯算法不需要模型接口。

## 4　搜索、进度和停止

solve 必填 board。可选 deviceId、modelId 从握手结果选取。可选 maxSolutions 默认为 1，上限由能力给出。仅 timeLimit 为 true 时可传正整数 timeLimitMs，单位毫秒。省略即不设外部时限，0 不是合法值。计时从接受有效请求开始，使用单调时钟，包含引擎准备和计算。应在到期时停止发起新计算并尽快返回，允许在途设备调用和收尾造成延迟。时限是上限而不是最低等待时间。无时限的引擎可在其算法完成时自行返回，GUI 不得给 solve 强加超时。

incumbent 可选，表示从同一初始局面出发的已有解。引擎必须先逐步校验，拒绝无效路线。合法时以它建立首个上界，包括立即停止或超时的情况，后续任何 progress 或最终响应均不得比它更长，不能丢失已有路线而返回空集合。调用方不得用自报步数或未经证明的下界代替路径。允许跨引擎、设备和模型继续探索。

```jsonl
{"jsonrpc":"2.0","id":2,"method":"solve","params":{"board":{"width":3,"height":3,"tiles":[1,2,3,4,0,8,7,6,5]},"incumbent":"UDRDLURD","maxSolutions":2}}
{"jsonrpc":"2.0","method":"progress","params":{"requestId":2,"reason":"searching","lowerBound":6,"upperBound":8,"optimal":false,"paths":["UDRDLURD"],"elapsedMs":0}}
{"jsonrpc":"2.0","id":2,"result":{"reason":"completed","lowerBound":6,"upperBound":6,"optimal":true,"paths":["DRULDR","RDLURD"],"elapsedMs":25}}
```

结果中必须包含以下字段。

| 字段 | 语义 |
|---|---|
| lowerBound | 非负整数，已证明的最短步数下界。没有更强证明可填 0。禁止使用未经证明的模型预测。|
| upperBound | 已验证的当前最好步数。尚无路线时为 null。|
| paths | 不重复的路线数组，每条长度必须等于 upperBound。没有解记录时为空数组，已复原时包含一个空串。|
| optimal | 当且仅当上界非空且等于下界时为 true，表示这些路线均已证明最短。不表示最短路线唯一，也不表示已穷举。|
| reason | 终态为 completed、timeout 或 stopped。进度为 searching。算法正常结束仍可能只是可行解。|
| elapsedMs | 单调时钟累计用时，非负整数毫秒。|

同一请求的下界只能上升，上界只能下降或保持。有限上界不得低于下界。进度快照还需包含 requestId，与 solve 的 id 相同。所有已发现的最好合法路径必须参与最终比较。可附加统计字段，例如 gpuStates。无可行路线时返回空数组不等于证明无解。已判定无解返回 -32602 和 unsolvable。

引擎必须在搜索期间并行接收 stop。stop 的 requestId 指向 solve，不得取消其他请求。请求形式立即回复 accepted，表示是否接受停止。已经结束或没有匹配时为 false。通知形式无确认。确认不是搜索结果，原 solve 必须且只能返回一次终态。若已完成与停止发生竞争，客户端按各自 id 匹配，不依赖抵达顺序。

```jsonl
{"jsonrpc":"2.0","id":4,"method":"stop","params":{"requestId":3}}
{"jsonrpc":"2.0","id":4,"result":{"accepted":true}}
{"jsonrpc":"2.0","id":3,"result":{"reason":"stopped","lowerBound":6,"upperBound":8,"optimal":false,"paths":["UDRDLURD"],"elapsedMs":4}}
```

## 5　空闲时的可选方法

| 方法 | params | result |
|---|---|---|
| board.validate | board 和可选 path | valid 为 true，失败返回错误 |
| board.shuffle | width、height | 可解的 board 对象 |
| model.import | path 为本机绝对路径，只有声明 modelFolder 才允许传目录 | modelId 和更新后的 models |
| model.export | modelId、path 为新的绝对文件路径 | saved 为 true |

## 6　错误及实现限制

error 包含整数 code、字符串 message，可附加 data。解析失败 -32700，无效消息 -32600，未知方法 -32601，参数、棋盘或路线无效 -32602，内部错误 -32603。无法获知 id 时用 null。引擎忙 -32001，未握手 -32002，计算、设备或文件错误 -32010。错误不得伪装为有效解。外部程序以用户权限运行，只载入可信的引擎文件。通信日志可能包含棋盘、路径与本地文件名。

Stellar Tide Engine 5.4 与 5.5 只支持 3 至 10 阶方阵。各自支持最多 16 条等长路径，时间上限为 1～2147483647 毫秒。3、4 阶用 CPU 精确搜索。大棋盘的可选多解枚举有独立节点预算。支持 CPU 与 GPU 协作及本版本兼容的权重文件，这些限制不属于 USPI。
