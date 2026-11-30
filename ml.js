// Talks to the shared AI worker (ml-worker.js). Every call returns a promise.
let worker = null;
let nextId = 1;
const pending = new Map();
const progressListeners = { embed: new Set(), asr: new Set() };

function ensure() {
  if (worker) return worker;
  worker = new Worker(new URL('./ml-worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.type === 'progress') { progressListeners[data.kind]?.forEach(fn => fn(data.value)); return; }
    const p = pending.get(data.id);
    if (!p) return;
    pending.delete(data.id);
    if (data.type === 'failed') p.reject(new Error(data.message)); else p.resolve(data);
  };
  worker.onerror = e => {
    for (const p of pending.values()) p.reject(new Error(e.message || 'The AI worker stopped'));
    pending.clear();
  };
  return worker;
}

export function call(type, payload = {}, transfer = []) {
  ensure();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({ type, id, ...payload }, transfer);
  });
}

export function onProgress(kind, fn) {
  progressListeners[kind].add(fn);
  return () => progressListeners[kind].delete(fn);
}
