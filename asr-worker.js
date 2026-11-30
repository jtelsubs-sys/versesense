// On-device speech-to-text for VerseSense (runs in a background worker so the screen stays smooth).
// Uses Whisper through transformers.js; the model is downloaded once and then cached on the phone.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1';

env.allowLocalModels = false;
let asr = null;
let loadedModel = null;

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      if (asr && loadedModel === data.model) { self.postMessage({ type: 'ready' }); return; }
      asr = null;
      const files = {};
      asr = await pipeline('automatic-speech-recognition', data.model, {
        dtype: 'q8',
        progress_callback: p => {
          if (p.status === 'progress' && p.file) {
            files[p.file] = [p.loaded || 0, p.total || 0];
            const vals = Object.values(files);
            const total = vals.reduce((s, f) => s + f[1], 0);
            if (total) self.postMessage({ type: 'progress', value: vals.reduce((s, f) => s + f[0], 0) / total });
          }
        },
      });
      loadedModel = data.model;
      // Warm up so the first real phrase isn't slow
      await asr(new Float32Array(16000), { language: data.language, task: 'transcribe' });
      self.postMessage({ type: 'ready' });
    } else if (data.type === 'transcribe') {
      const t0 = performance.now();
      const out = await asr(data.audio, { language: data.language, task: 'transcribe' });
      self.postMessage({ type: 'text', id: data.id, text: (out.text || '').trim(), ms: Math.round(performance.now() - t0) });
    }
  } catch (err) {
    self.postMessage({ type: 'error', id: data.id, message: String(err?.message || err) });
  }
};
