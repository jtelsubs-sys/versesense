// VerseSense background worker: runs BOTH AI models (meaning search + on-device speech-to-text)
// in one place, so the phone keeps only one AI engine in memory. Tasks run one at a time.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';

env.allowLocalModels = false;
const EMBED_MODEL = 'Xenova/multilingual-e5-small';
let embedder = null;
let asr = null, asrModel = null;
let chain = Promise.resolve();

function progress(kind) {
  const files = {};
  return p => {
    if (p.status === 'progress' && p.file) {
      files[p.file] = [p.loaded || 0, p.total || 0];
      const vals = Object.values(files);
      const total = vals.reduce((s, f) => s + f[1], 0);
      if (total) self.postMessage({ type: 'progress', kind, value: vals.reduce((s, f) => s + f[0], 0) / total });
    }
  };
}

const tasks = {
  async loadEmbed() {
    if (!embedder) {
      embedder = await pipeline('feature-extraction', EMBED_MODEL, { dtype: 'q8', progress_callback: progress('embed') });
      await embedder('query: warm up', { pooling: 'mean', normalize: true });
    }
    return {};
  },
  async embed({ text }) {
    const out = await embedder('query: ' + text, { pooling: 'mean', normalize: true });
    const data = new Float32Array(out.data);
    out.dispose?.();
    return { data, transfer: [data.buffer] };
  },
  async loadAsr({ model, language }) {
    if (asr && asrModel === model) return {};
    if (asr) { await asr.dispose?.(); asr = null; }
    asr = await pipeline('automatic-speech-recognition', model, { dtype: 'q8', progress_callback: progress('asr') });
    asrModel = model;
    await asr(new Float32Array(16000), { language, task: 'transcribe' });
    return {};
  },
  async unloadAsr() {
    if (asr) { await asr.dispose?.(); asr = null; asrModel = null; }
    return {};
  },
  async transcribe({ audio, language }) {
    const t0 = performance.now();
    const out = await asr(audio, { language, task: 'transcribe' });
    return { text: (out.text || '').trim(), ms: Math.round(performance.now() - t0) };
  },
};

self.onmessage = ({ data }) => {
  // One task at a time: the phone's AI engine is not built to run two models simultaneously
  chain = chain.then(async () => {
    try {
      const { transfer = [], ...result } = await tasks[data.type](data);
      self.postMessage({ type: 'done', id: data.id, ...result }, transfer);
    } catch (err) {
      self.postMessage({ type: 'failed', id: data.id, message: String(err?.message || err) });
    }
  });
};
