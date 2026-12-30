import { cpus } from 'node:os';
import { Worker } from 'node:worker_threads';
import { depth, weld } from './kernel.js';

/** Workers that mesh one car's `forms` side by side. */
export class Crew {
  constructor(module, hands = Math.min(4, cpus().length)) { this.idle = Array.from({ length: hands }, () => new Worker(new URL('./worker.js', import.meta.url), { workerData: { module } })); this.queue = []; this.all = [...this.idle]; }
  run(job) { return new Promise((done, fail) => { this.queue.push({ job, done, fail }); this.next(); }); }
  next() {
    while (this.idle.length && this.queue.length) {
      const w = this.idle.pop(), { job, done, fail } = this.queue.shift();
      const end = (fn) => (v) => { w.removeAllListeners('message'); w.removeAllListeners('error'); this.idle.push(w); fn(v); this.next(); };
      w.once('message', end(done)); w.once('error', end(fail)); w.postMessage(job);
    }
  }
  async mesh(name, box, h, options = {}) {
    const n = depth(box, h), parts = Math.min(n, Math.max(1, Math.round((n * h) / 0.12))), cut = (i) => Math.round(i * n / parts);
    return weld(await Promise.all(Array.from({ length: parts }, (_, i) => this.run({ name, box, h, options: { ...options, blocks: [cut(i), cut(i + 1)] } }))));
  }
  leave() { for (const w of this.all) w.terminate(); }
}
