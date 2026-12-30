// SPDX-License-Identifier: Apache-2.0
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';

export function validateBoard({ width, height, tiles }) {
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0) ||
      !Array.isArray(tiles) || tiles.length !== width * height ||
      tiles.some(x => !Number.isSafeInteger(x) || x < 0 || x >= tiles.length) ||
      new Set(tiles).size !== tiles.length) throw new RangeError('Invalid board');
}

// A route is always expressed in blank moves. Do not accept RLE on the wire.
export function replay(board, path) {
  validateBoard(board);
  if (typeof path !== 'string' || /[^UDLR]/.test(path)) throw new Error('Invalid direction');
  const { width: w } = board;
  const cells = board.tiles.slice();
  let i = cells.indexOf(0);
  for (const d of path) {
    const j = i + ({ U: -w, D: w, L: -1, R: 1 })[d];
    if (j < 0 || j >= cells.length || (d === 'L' && i % w === 0) ||
        (d === 'R' && i % w === w - 1)) throw new Error('Illegal move');
    [cells[i], cells[j]] = [cells[j], 0];
    i = j;
  }
  return cells;
}

function checkRoute(board, path) {
  const cells = replay(board, path);
  if (cells.some((n, i) => n !== (i + 1) % cells.length)) throw new Error('Incomplete route');
}

export class UspiClient {
  #process;
  #next = 1;
  #pending = new Map();
  #active;
  #closed = false;

  constructor(executable) {
    const file = resolve(executable);
    const proc = this.#process = spawn(file, [], {
      cwd: dirname(file), windowsHide: true, stdio: ['pipe', 'pipe', 'inherit']
    });
    const fail = error => {
      this.#closed = true;
      for (const { reject } of this.#pending.values()) reject(error);
      this.#pending.clear();
      if (proc.exitCode === null && !proc.killed) proc.kill();
    };
    proc.on('error', fail);
    proc.stdin.on('error', fail);
    proc.on('close', () => fail(new Error('Engine exited')));
    createInterface({ input: proc.stdout, crlfDelay: Infinity }).on('line', line => {
      try {
        const msg = JSON.parse(line);
        if (msg.jsonrpc !== '2.0') throw new Error('Expected JSON-RPC 2.0');
        if (msg.method) {
          if (msg.method === 'progress') {
            this.#pending.get(msg.params.requestId)?.progress?.(msg.params);
          }
          return;
        }
        const task = this.#pending.get(msg.id);
        if (!task || ('result' in msg) === ('error' in msg)) throw new Error('Invalid response');
        this.#pending.delete(msg.id);
        if (msg.error) task.reject(Object.assign(new Error(msg.error.message), msg.error));
        else task.resolve(msg.result);
      } catch (error) { fail(error); }
    });
  }

  #send(id, method, params, progress) {
    if (this.#closed) return Promise.reject(new Error('Client is closed'));
    return new Promise((resolve, reject) => {
      const line = JSON.stringify({ jsonrpc: '2.0', id, method, params });
      this.#pending.set(id, { resolve, reject, progress });
      this.#process.stdin.write(line + '\n');
    });
  }

  request(method, params = {}) { return this.#send(this.#next++, method, params); }

  async initialize() {
    const info = await this.request('initialize', { protocolVersion: '1.0' });
    if (info.protocolVersion !== '1.0' || !info.capabilities) throw new Error('Incompatible USPI engine');
    this.info = info;
    return info;
  }

  async solve(board, options = {}, onProgress) {
    if (!this.info || this.#active) throw new Error('Initialize first and run one search at a time');
    validateBoard(board);
    const { width: w, height: h } = board;
    const c = this.info.capabilities;
    if ((!c.rectangular && w !== h) || w < c.minWidth || h < c.minHeight ||
        w > (c.maxWidth ?? Infinity) || h > (c.maxHeight ?? Infinity)) throw new Error('Unsupported board');
    const { timeLimitMs, maxSolutions = 1, incumbent, deviceId, modelId } = options;
    if (timeLimitMs !== undefined && (!c.timeLimit || !Number.isSafeInteger(timeLimitMs) || timeLimitMs < 1))
      throw new Error('Unsupported time limit');
    if (!Number.isSafeInteger(maxSolutions) || maxSolutions < 1 || maxSolutions > c.maxSolutions)
      throw new Error('Invalid solution count');
    if (deviceId !== undefined && !this.info.devices?.some(d => d.id === deviceId &&
        w >= (d.minWidth ?? 1) && h >= (d.minHeight ?? 1))) throw new Error('Unsupported device');
    if (modelId !== undefined && !this.info.models?.some(m => m.id === modelId)) throw new Error('Unknown model');
    if (incumbent !== undefined) checkRoute(board, incumbent);
    let lower = 0, upper = incumbent?.length ?? Infinity, elapsed = 0;
    const validate = (snapshot, progress) => {
      const { lowerBound: lo, upperBound: hi, paths, optimal, reason, elapsedMs } = snapshot;
      if (!Number.isSafeInteger(lo) || lo < lower || (hi !== null && !Number.isSafeInteger(hi)) ||
          (hi ?? Infinity) > upper || lo > (hi ?? Infinity) || optimal !== (lo === hi) ||
          !Array.isArray(paths) || (hi === null) !== (paths.length === 0) ||
          new Set(paths).size !== paths.length || paths.length > maxSolutions ||
          !Number.isSafeInteger(elapsedMs) || elapsedMs < elapsed ||
          (progress ? reason !== 'searching' : !['completed', 'timeout', 'stopped'].includes(reason)))
        throw new Error('Invalid search snapshot');
      for (const p of paths) {
        if (p.length !== hi) throw new Error('Incorrect path length');
        checkRoute(board, p);
      }
      lower = lo; upper = hi ?? Infinity; elapsed = elapsedMs;
      return snapshot;
    };
    this.#active = this.#next++;
    try {
      const result = await this.#send(this.#active, 'solve',
        { board, incumbent, maxSolutions, timeLimitMs, deviceId, modelId },
        data => { validate(data, true); onProgress?.(data); });
      return validate(result, false);
    } finally { this.#active = undefined; }
  }

  async stop() {
    return this.#active ? this.request('stop', { requestId: this.#active }) : { accepted: false };
  }

  close() {
    this.#closed = true;
    this.#process.stdin.end();
  }
}
