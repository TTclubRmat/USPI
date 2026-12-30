# Universal Sliding Puzzle Interface 1.0

[中文版](USPI-1.0.zh-CN.md) · [Machine-readable message schema](uspi.schema.json)

This document defines the USPI 1.0 interoperability contract. MUST, SHOULD and MAY express mandatory, recommended and optional requirements. The protocol does not prescribe an algorithm, processor, network architecture or model container.

## 1. Transport and lifecycle

A client launches an executable with no arguments, using its containing directory as the working directory. One process owns a session. It may handle many sequential searches, with one outstanding solve at a time. Requests go to stdin. Only replies and notifications go to stdout. Diagnostics may go to stderr.

Use UTF-8 without a byte-order mark. Each [JSON Lines](https://jsonlines.org/) record contains one [JSON-RPC 2.0](https://www.jsonrpc.org/specification) object. Flush after each line. Accept LF and CRLF, escape line breaks within strings. USPI uses a single-message profile with named parameters. Batches and positional parameters are outside this profile.

A request carries `jsonrpc` equal to the string `2.0`, a string `method`, an object `params` (empty when omitted), and an integer or nonempty string `id` unique in the session. Return exactly one of `result` or `error` with the original id. Notifications have no id and receive no reply. Only the client’s `stop` may be sent as a notification. The engine may send `progress` notifications. Ignore unknown fields. Return -32601 for unknown methods. End of input means there will be no more requests. Finish any outstanding search and exit. Send stop before closing to interrupt a search. Wait for the terminal solve response before starting another search.

## 2. Board and path

A board has positive integer `width` and `height` (columns and rows) and an integer array `tiles`. In row-major order it contains every integer from zero through width × height − 1 exactly once. Zero is the blank. The goal is 1 through width × height − 1 followed by zero. The protocol has no maximum dimension.

Each character of a path moves the blank by one square. Uppercase U, D, L and R mean up, down, left and right. Do not wrap around rows. The number of steps is the length of the string. A display may compress consecutive moves to RUL3URD. Always send RULLLURD on the wire. The empty string solves an already solved position. Every reported path MUST replay from the original board to the goal.

## 3. Initialization

The first request MUST be `initialize`. Reinitialize only while idle. Reject incompatible versions with -32602. Use only negotiated capabilities.

```jsonl
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"1.0"}}
{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"1.0","name":"Example BFS","version":"1.0","capabilities":{"minWidth":2,"minHeight":2,"maxWidth":3,"maxHeight":3,"rectangular":true,"timeLimit":false,"maxSolutions":8,"progress":true}}}
```

The result contains `protocolVersion`, `name`, `version` and `capabilities`. Required capabilities are:

- `minWidth`, `minHeight` are positive integers. `maxWidth` and `maxHeight` are inclusive integers or null for unspecified upper limits.
- `rectangular` and `timeLimit` are booleans. When rectangular is false, width must equal height.
- `maxSolutions` is a positive integer. Supporting multiple paths means attempting to find distinct shortest paths. The requested count is a ceiling, never a guarantee.

The optional flags `progress`, `validate`, `shuffle`, `modelImport`, `modelFolder` and `modelExport` default to false. All engines must support stopping, incumbent retention and bounds.

Optional top-level `devices` entries have string id, name and type. A type can be cpu, gpu or an engine-defined value. Optional minWidth and minHeight impose additional lower bounds for a device. Do not select an ineligible device. Optional `models` entries have string id and name, and may include format. `defaultModel` is an optional model id. Omitted or empty lists leave selection to the engine. Do not require any model or device options. Treat all identifiers as opaque.

## 4. Search

`solve` takes a required board and optional `deviceId`, `modelId`, `maxSolutions` (default 1), `incumbent` and `timeLimitMs`. The solution count cannot exceed the advertised maximum. Send a positive integer time limit only for engines with timeLimit support. Omit to apply no external time limit. Zero is invalid on the wire. Use a monotonic clock starting at acceptance of a valid search, including preparation and computation. Stop scheduling new work at expiry and return as soon as in-flight work permits. An engine may finish early. Clients MUST NOT impose a solve timeout on an engine without time-limit support.

The incumbent is a complete path from the supplied board. Validate every move and the final position before accepting it. Reject invalid paths. A valid incumbent establishes an immediate upper bound, even on instant stop or timeout. All snapshots and the final result MUST retain a path no longer than that bound. Do not trust a claimed length or a lower bound supplied by another engine. The client can carry a route between engines, devices and models.

```jsonl
{"jsonrpc":"2.0","id":2,"method":"solve","params":{"board":{"width":3,"height":3,"tiles":[1,2,3,4,0,8,7,6,5]},"incumbent":"UDRDLURD","maxSolutions":2}}
{"jsonrpc":"2.0","method":"progress","params":{"requestId":2,"reason":"searching","lowerBound":6,"upperBound":8,"optimal":false,"paths":["UDRDLURD"],"elapsedMs":0}}
{"jsonrpc":"2.0","id":2,"result":{"reason":"completed","lowerBound":6,"upperBound":6,"optimal":true,"paths":["DRULDR","RDLURD"],"elapsedMs":25}}
```

Required snapshot fields:

| Field | Meaning |
|---|---|
| lowerBound | Proven nonnegative integer lower bound. Use zero if nothing stronger is known. A model estimate is not a proof. |
| upperBound | Length of the shortest verified path found so far, or null if none. |
| paths | Distinct, uncompressed paths, all of length upperBound. Use [] with a null upper bound and [""] for a solved board. |
| optimal | True exactly when the upper bound is finite and both bounds agree. No claim of uniqueness or exhaustive enumeration. |
| reason | searching in progress. Terminal values are completed, timeout or stopped. A completed algorithm can still return a feasible solution without proof. |
| elapsedMs | Nonnegative integer elapsed milliseconds from the monotonic clock. |

The lower bound never decreases. The upper bound never increases, with null ordered above all integers. A finite upper bound cannot be below the lower bound. Progress also contains `requestId` matching the solve id. Compare all verified best candidates when returning the final result. Optional statistics such as gpuStates are permitted. An empty set of candidates does not mean unsolvability. A proven unreachable board returns -32602 with message `unsolvable`.

## 5. Stop

Engines MUST keep reading stdin during search. `requestId` targets one specific solve. If sent as a request, acknowledge with `accepted` indicating whether that search was still active. A notification gets no acknowledgment. The original solve still receives exactly one terminal response with its best verified result. An acknowledgment and the result may arrive in either order, particularly when a solve completes concurrently.

```jsonl
{"jsonrpc":"2.0","id":4,"method":"stop","params":{"requestId":3}}
{"jsonrpc":"2.0","id":4,"result":{"accepted":true}}
{"jsonrpc":"2.0","id":3,"result":{"reason":"stopped","lowerBound":6,"upperBound":8,"optimal":false,"paths":["UDRDLURD"],"elapsedMs":4}}
```

## 6. Optional methods, idle only

| Method | Required capability | Parameters | Result |
|---|---|---|---|
| board.validate | validate | board, optional path | valid true or error |
| board.shuffle | shuffle | width, height | A solvable board |
| model.import | modelImport | absolute local path, directory only with modelFolder | modelId and refreshed models |
| model.export | modelExport | modelId and a new absolute local file path | saved true |

## 7. Errors and trust

An error contains integer code, string message and optional data. Use null id if the request cannot be identified. Standard codes are -32700 parse error, -32600 invalid request, -32601 unknown method, -32602 invalid parameters, board or route, and -32603 internal error. USPI uses -32001 busy, -32002 initialization required and -32010 compute, device or file failure. Never fabricate a solution in an error case.

Run only trusted executables. Paths and boards may appear in logs. Clients should verify returned paths locally. The engine is responsible for the soundness of lower-bound proofs.
