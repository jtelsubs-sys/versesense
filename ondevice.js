// On-device listening: microphone -> phrase cutting -> Whisper (in asr-worker.js) -> text.
// Works in home-screen apps on iPhone (where Apple's speech service is blocked) and offline.

const RATE = 16000;
const FRAME = 480;          // 30 ms
const END_SILENCE = 0.6;    // seconds of quiet that ends a phrase
const MAX_CHUNK = 10;       // never wait longer than this before transcribing
const MIN_SPEECH = 0.7;     // ignore blips shorter than this

export const MODELS = {
  standard: { id: 'Xenova/whisper-base', label: 'Standard (77 MB)' },
  accurate: { id: 'Xenova/whisper-small', label: 'Accurate (250 MB, slower)' },
};

// Whisper sometimes "hears" these on silence or music, or loops on one phrase
const NOISE = /^(thank you\.?|thanks for watching!?|salamat po\.?|you|music|\[.*\]|\(.*\)|\W*)$/i;
export function isNoise(text) {
  if (NOISE.test(text.trim())) return true;
  const w = (text.toLowerCase().match(/[\p{L}\d]+/gu) || []);
  if (w.length >= 6) {
    const pairs = new Map();
    for (let i = 0; i + 1 < w.length; i++) { const k = w[i] + ' ' + w[i + 1]; pairs.set(k, (pairs.get(k) || 0) + 1); }
    if (Math.max(...pairs.values()) >= 3 && new Set(w).size <= w.length / 2) return true;
  }
  return false;
}

// Cuts a stream of 16 kHz audio into phrases with a simple adaptive loudness detector
class Segmenter {
  constructor(onChunk) {
    this.onChunk = onChunk;
    this.buf = []; this.pending = new Float32Array(0);
    this.noise = 0.003; this.speech = 0; this.silence = 0; this.level = 0;
  }
  feed(audio) {
    const all = new Float32Array(this.pending.length + audio.length);
    all.set(this.pending); all.set(audio, this.pending.length);
    let o = 0;
    for (; o + FRAME <= all.length; o += FRAME) {
      const frame = all.subarray(o, o + FRAME);
      let sum = 0; for (let i = 0; i < FRAME; i++) sum += frame[i] * frame[i];
      const rms = Math.sqrt(sum / FRAME) + 1e-9;
      this.level = 0.9 * this.level + 0.1 * rms;
      const speaking = rms > Math.max(0.006, this.noise * 3);
      if (!speaking) this.noise = 0.995 * this.noise + 0.005 * rms;
      if (speaking || this.buf.length) this.buf.push(frame.slice());
      if (speaking) { this.speech++; this.silence = 0; } else if (this.buf.length) this.silence++;
      const len = this.buf.length * FRAME / RATE;
      if (this.buf.length && (this.silence * FRAME / RATE >= END_SILENCE || len >= MAX_CHUNK)) {
        if (this.speech * FRAME / RATE >= MIN_SPEECH) {
          const out = new Float32Array(this.buf.length * FRAME);
          this.buf.forEach((f, k) => out.set(f, k * FRAME));
          this.onChunk(out);
        }
        this.buf = []; this.speech = 0; this.silence = 0;
      }
    }
    this.pending = all.slice(o);
  }
}

function resample(input, fromRate) {
  if (fromRate === RATE) return input;
  const n = Math.floor(input.length * RATE / fromRate);
  const out = new Float32Array(n);
  const step = fromRate / RATE;
  for (let i = 0; i < n; i++) {
    const x = i * step, k = Math.floor(x), f = x - k;
    out[i] = input[k] * (1 - f) + (input[k + 1] ?? input[k]) * f;
  }
  return out;
}

export class OnDeviceListener {
  // callbacks: onText(text), onStatus(message), onLevel(0..1)
  constructor({ onText, onStatus, onLevel }) {
    this.onText = onText; this.onStatus = onStatus; this.onLevel = onLevel;
    this.worker = null; this.ready = false; this.model = null; this.language = 'tagalog';
    this.queue = []; this.busy = false; this.nextId = 1; this.running = false;
  }

  _ensureWorker() {
    if (this.worker) return;
    this.worker = new Worker(new URL('./asr-worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }) => {
      if (data.type === 'progress') this.onStatus(`Downloading the on-device speech model (first time only)… ${Math.round(data.value * 100)}%`);
      else if (data.type === 'ready') { this.ready = true; this.onStatus(this.running ? 'Status: on-device listening, waiting for speech…' : 'On-device speech model ready.'); this._pump(); }
      else if (data.type === 'text') {
        this.busy = false;
        if (data.text && !isNoise(data.text)) { this.onStatus(`Status: on-device ✓ (last phrase took ${(data.ms / 1000).toFixed(1)} s)`); this.onText(data.text); }
        this._pump();
      } else if (data.type === 'error') {
        this.busy = false;
        this.onStatus(`Status: on-device speech error: ${data.message}`);
        this._pump();
      }
    };
  }

  // Must be called from a tap (the phone only opens the microphone after a tap)
  async start({ model = 'standard', language = 'tagalog' } = {}) {
    this.language = language;
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    await this.ctx.resume();
    const source = this.ctx.createMediaStreamSource(this.stream);
    const proc = this.ctx.createScriptProcessor(4096, 1, 1);
    const mute = this.ctx.createGain(); mute.gain.value = 0;
    this.seg = new Segmenter(chunk => this._enqueue(chunk));
    proc.onaudioprocess = e => {
      if (!this.running) return;
      this.seg.feed(resample(e.inputBuffer.getChannelData(0), this.ctx.sampleRate));
      this.onLevel?.(Math.min(1, this.seg.level * 20));
    };
    source.connect(proc); proc.connect(mute); mute.connect(this.ctx.destination);
    this.nodes = [source, proc, mute];
    this.running = true;
    this._ensureWorker();
    const id = MODELS[model]?.id || MODELS.standard.id;
    if (!this.ready || this.model !== id) {
      this.ready = false; this.model = id;
      this.onStatus('Loading the on-device speech model…');
      this.worker.postMessage({ type: 'load', model: id, language: this.language });
    } else {
      this.onStatus('Status: on-device listening, waiting for speech…');
    }
  }

  stop() {
    this.running = false;
    this.nodes?.forEach(n => { try { n.disconnect(); } catch { /* ignore */ } });
    this.stream?.getTracks().forEach(t => t.stop());
    this.ctx?.close().catch(() => {});
    this.queue = [];
    this.onLevel?.(0);
  }

  // For tests: push already-recorded 16 kHz audio through the same phrase cutting
  feed16k(audio) {
    if (!this.seg) this.seg = new Segmenter(chunk => this._enqueue(chunk));
    this.seg.feed(audio);
  }

  _enqueue(chunk) {
    this.queue.push(chunk);
    // Falling behind: merge waiting phrases instead of lagging further and further
    while (this.queue.length > 2) {
      const a = this.queue.shift(), b = this.queue.shift();
      const m = new Float32Array(a.length + b.length); m.set(a); m.set(b, a.length);
      this.queue.unshift(m);
    }
    this._pump();
  }

  _pump() {
    if (!this.ready || this.busy || !this.queue.length) return;
    this.busy = true;
    const audio = this.queue.shift();
    this.worker.postMessage({ type: 'transcribe', id: this.nextId++, audio, language: this.language }, [audio.buffer]);
  }
}
