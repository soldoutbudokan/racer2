import { parentPort, workerData } from 'node:worker_threads';
import { mesh } from './kernel.js';

// One worker keeps one car's forms loaded and works out slices of them.
const forms = (await import(workerData.module)).forms;
parentPort.on('message', ({ name, box, h, options }) => {
  const m = mesh(forms[name], box, h, options);
  parentPort.postMessage({ position: Float64Array.from(m.position), normal: Float64Array.from(m.normal), index: Uint32Array.from(m.index), zone: Uint8Array.from(m.zone), half: m.half });
});
