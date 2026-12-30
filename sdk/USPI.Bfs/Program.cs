// SPDX-License-Identifier: Apache-2.0
// Model-free USPI engine. No native solver, GPU or GUI dependency.
using System.Diagnostics;
using System.Text;
using System.Text.Json;

Console.InputEncoding = Console.OutputEncoding = new UTF8Encoding(false);
var output = new object();
CancellationTokenSource? cancel = null;
JsonElement active = default;
Task? worker = null;
int searching = 0;
bool initialized = false;

void Send(object message)
{
    lock (output)
    {
        Console.WriteLine(JsonSerializer.Serialize(message));
        Console.Out.Flush();
    }
}

void Reply(JsonElement id, object result) => Send(new { jsonrpc = "2.0", id, result });
void Error(JsonElement id, int code, string message) => Send(new
{
    jsonrpc = "2.0",
    id = id.ValueKind == JsonValueKind.Undefined ? null : (object)id,
    error = new { code, message }
});

bool ValidId(JsonElement id) => id.ValueKind switch
{
    JsonValueKind.String => id.GetString()!.Length > 0,
    JsonValueKind.Number => id.TryGetInt64(out _),
    _ => false
};

void Solve(JsonElement id, JsonElement p, CancellationToken token)
{
    // Mark the slot idle before writing the final line. A fast client can
    // already have sent its next request before this Task has returned.
    void Finish(object response)
    {
        lock (output)
        {
            Volatile.Write(ref searching, 0);
            Send(response);
        }
    }
    void Reject(string message) => Finish(new { jsonrpc = "2.0", id, error = new { code = -32602, message } });
    var clock = Stopwatch.StartNew();
    try
    {
        var board = p.GetProperty("board");
        int width = board.GetProperty("width").GetInt32();
        int height = board.GetProperty("height").GetInt32();
        if (width is < 2 or > 3 || height is < 2 or > 3 ||
            p.TryGetProperty("timeLimitMs", out _) || p.TryGetProperty("deviceId", out _) ||
            p.TryGetProperty("modelId", out _)) throw new ArgumentException();

        var tiles = board.GetProperty("tiles").Deserialize<int[]>() ?? throw new ArgumentException();
        if (!tiles.Order().SequenceEqual(Enumerable.Range(0, width * height))) throw new ArgumentException();
        // Each tile fits in one decimal digit on these boards.
        string start = string.Concat(tiles);
        string goal = string.Concat(Enumerable.Range(1, width * height - 1)) + "0";
        IEnumerable<(string state, char direction)> Edges(string state)
        {
            int i = state.IndexOf('0');
            for (int d = 0; d < 4; d++)
            {
                int j = i + (d switch { 0 => -width, 1 => width, 2 => -1, _ => 1 });
                if (j < 0 || j >= state.Length ||
                    Math.Abs(i % width - j % width) + Math.Abs(i / width - j / width) != 1) continue;
                var a = state.ToCharArray();
                (a[i], a[j]) = (a[j], a[i]);
                yield return (new string(a), "UDLR"[d]);
            }
        }

        var paths = new List<string>();
        int cap = p.TryGetProperty("maxSolutions", out var c) ? c.GetInt32() : 1;
        if (cap is < 1 or > 8) throw new ArgumentException();
        if (p.TryGetProperty("incumbent", out var inc))
        {
            string route = inc.GetString() ?? throw new ArgumentException();
            var state = start;
            foreach (char direction in route)
                state = Edges(state).Single(e => e.direction == direction).state;
            if (state != goal) throw new ArgumentException();
            paths.Add(route);
        }

        // Reverse BFS fixes the shortest distance at first discovery.
        var distance = new Dictionary<string, int> { [goal] = 0 };
        var queue = new Queue<string>();
        queue.Enqueue(goal);
        while (!token.IsCancellationRequested && !distance.ContainsKey(start) && queue.TryDequeue(out var node))
        {
            foreach (var (next, _) in Edges(node))
                if (distance.TryAdd(next, distance[node] + 1)) queue.Enqueue(next);
        }

        // Follow all downhill edges, keeping at least one route if distance is known.
        void Collect(string state, string route)
        {
            if (paths.Count >= cap || (token.IsCancellationRequested && paths.Count > 0)) return;
            if (state == goal)
            {
                if (!paths.Contains(route)) paths.Add(route);
                return;
            }
            foreach (var (next, direction) in Edges(state))
                if (distance.TryGetValue(next, out int depth) && depth == distance[state] - 1)
                    Collect(next, route + direction);
        }

        int lowerBound = 0;
        if (distance.TryGetValue(start, out int cost))
        {
            lowerBound = cost;
            paths.RemoveAll(path => path.Length > cost);
            Collect(start, "");
        }
        else if (!token.IsCancellationRequested)
        {
            Reject("unsolvable");
            return;
        }
        int? upperBound = paths.FirstOrDefault()?.Length;
        var result = new
        {
            paths, lowerBound, upperBound, optimal = lowerBound == upperBound,
            elapsedMs = clock.ElapsedMilliseconds,
            reason = token.IsCancellationRequested ? "stopped" : "completed"
        };
        Finish(new { jsonrpc = "2.0", id, result });
    }
    catch (Exception ex) when (ex is ArgumentException or KeyNotFoundException or InvalidOperationException
        or FormatException or JsonException)
    {
        Reject("Invalid parameters");
    }
}

while (Console.ReadLine() is { } line)
{
    JsonElement message;
    try { message = JsonSerializer.Deserialize<JsonElement>(line); }
    catch (JsonException) { Error(default, -32700, "Parse error"); continue; }

    if (message.ValueKind != JsonValueKind.Object ||
        !message.TryGetProperty("jsonrpc", out var version) || version.ToString() != "2.0" ||
        version.ValueKind != JsonValueKind.String ||
        !message.TryGetProperty("method", out var method) || method.ValueKind != JsonValueKind.String ||
        (message.TryGetProperty("id", out var id) && !ValidId(id)))
    {
        Error(default, -32600, "Invalid request");
        continue;
    }

    bool request = id.ValueKind != JsonValueKind.Undefined;
    var p = message.TryGetProperty("params", out var arguments) ? arguments : JsonSerializer.SerializeToElement(new { });
    if (p.ValueKind != JsonValueKind.Object)
    {
        if (request) Error(id, -32602, "Expected named parameters");
        continue;
    }

    if (method.GetString() == "stop")
    {
        if (!p.TryGetProperty("requestId", out var target) || !ValidId(target))
        {
            if (request) Error(id, -32602, "Invalid requestId");
            continue;
        }
        bool accepted = Volatile.Read(ref searching) == 1 && active.ValueKind == target.ValueKind &&
                        active.ToString() == target.ToString();
        if (accepted) cancel!.Cancel();
        if (request) Reply(id, new { accepted });
        continue;
    }

    if (!request) continue;
    if (Volatile.Read(ref searching) == 1) { Error(id, -32001, "busy"); continue; }
    if (method.GetString() == "initialize")
    {
        if (!p.TryGetProperty("protocolVersion", out var v) || v.ValueKind != JsonValueKind.String || v.GetString() != "1.0")
        {
            Error(id, -32602, "protocol_version");
            continue;
        }
        initialized = true;
        Reply(id, new
        {
            protocolVersion = "1.0", name = "USPI BFS", version = "1.0",
            capabilities = new
            {
                minWidth = 2, minHeight = 2, maxWidth = 3, maxHeight = 3,
                rectangular = true, timeLimit = false, maxSolutions = 8
            }
        });
    }
    else if (!initialized) Error(id, -32002, "initialize_required");
    else if (method.GetString() != "solve") Error(id, -32601, "Method not found");
    else
    {
        cancel?.Dispose();
        cancel = new();
        active = id;
        Volatile.Write(ref searching, 1);
        var token = cancel.Token;
        worker = Task.Run(() => Solve(id, p, token));
    }
}
worker?.Wait();
cancel?.Dispose();
