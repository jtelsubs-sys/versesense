// VerseSense mobile search engine: runs entirely on the phone.
// Meaning search (multilingual-e5-small in the browser) + keyword search + exact-wording bonus.
import { RefDetector } from './refs.js';
import { call, onProgress as onModelProgress } from './ml.js';

const KEYWORD_WEIGHT = 0.08;   // same blend as the PC version
const EXACT_WEIGHT = 0.06;     // bonus for quoting a verse word-for-word
const POOL = 60;               // candidates that get the exact-wording check

// ---------- text normalization (same rules as the PC version) ----------
export function normalizeTokens(text) {
  const t = text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’`\-]/g, '');
  return (t.match(/[a-z]+/g) || []).map(w => w.replace(/iy/g, 'y').replace(/io/g, 'yo').replace(/ngl/g, 'nl').replace(/u/g, 'o'));
}

// Bible data is stored on the phone after the first download (Cache Storage), so it loads offline.
const DATA_CACHE = 'versesense-data-v1';
async function fetchWithProgress(url, onBytes) {
  let cache = null;
  try { cache = await caches.open(DATA_CACHE); } catch { /* storage blocked: just download */ }
  const hit = cache && await cache.match(url);
  if (hit) { const b = new Uint8Array(await hit.arrayBuffer()); onBytes?.(b.length); return b; }
  const bytes = await download(url, onBytes);
  cache?.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}

async function download(url, onBytes) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  if (!res.body || !onBytes) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader();
  const chunks = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value); got += value.length; onBytes(value.length);
  }
  const out = new Uint8Array(got); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

export class Engine {
  constructor() {
    this.ready = false;        // Bible data loaded (keyword search works)
    this.modelReady = false;   // meaning search works
  }

  // Loads the Bible data. onProgress(fraction 0..1) for the data download.
  async load(onProgress) {
    const meta = await (await fetch('data/meta.json')).json();
    const total = 9.5e6 + 2 * meta.count * meta.dims;  // rough, compressed transfers are smaller
    let got = 0;
    const tick = n => { got += n; onProgress?.(Math.min(1, got / total)); };
    const [vbytes, a, k] = await Promise.all([
      fetchWithProgress('data/verses.json', tick),
      fetchWithProgress('data/adb.i8', tick),
      fetchWithProgress('data/kjv.i8', tick),
    ]);
    const doc = JSON.parse(new TextDecoder().decode(vbytes));
    this.books = doc.books;
    this.verses = doc.verses;  // [book, chapter, verse, adb, kjv]
    this.dims = meta.dims;
    this.embA = new Int8Array(a.buffer, a.byteOffset, a.length);
    this.embK = new Int8Array(k.buffer, k.byteOffset, k.length);
    this.scaleA = 1 / meta.scale.adb;
    this.scaleK = 1 / meta.scale.kjv;
    this.index = new Map(this.verses.map((v, i) => [`${v[0]}:${v[1]}:${v[2]}`, i]));
    this.refs = new RefDetector(this.books, this.index);
    this._buildKeywordIndex();
    this.ready = true;
    onProgress?.(1);
  }

  // Loads the meaning model (about 118 MB the first time, then cached on the phone).
  // The meaning model runs in the shared AI worker (ml-worker.js), not on the page itself
  async loadModel(onProgress) {
    const off = onModelProgress('embed', v => onProgress?.(v));
    try { await call('loadEmbed'); } finally { off(); }
    this.modelReady = true;
    onProgress?.(1);
  }

  // Keyword index kept compact (phones have little memory): verse numbers and counts in typed arrays,
  // and no per-verse word lists (the exact-wording check re-reads only the ~60 candidate verses).
  _buildKeywordIndex() {
    const postings = new Map();
    const lens = new Float32Array(this.verses.length);
    this.verses.forEach((v, i) => {
      const adb = normalizeTokens(v[3]), kjv = normalizeTokens(v[4]);
      const counts = new Map();
      for (const w of adb.concat(kjv)) counts.set(w, (counts.get(w) || 0) + 1);
      lens[i] = adb.length + kjv.length;
      for (const [w, c] of counts) {
        let p = postings.get(w);
        if (!p) postings.set(w, p = []);
        p.push(i, c);
      }
    });
    let sum = 0; for (const l of lens) sum += l;
    this.avgLen = sum / lens.length;
    this.lens = lens;
    const n = this.verses.length;
    this.idf = new Map();
    this.postings = new Map();
    for (const [w, p] of postings) {
      this.idf.set(w, Math.log(1 + (n - p.length / 2 + 0.5) / (p.length / 2 + 0.5)));
      this.postings.set(w, Int32Array.from(p));
    }
  }

  _bm25(query) {
    const scores = new Float32Array(this.verses.length);
    const k1 = 1.4, b = 0.75;
    for (const w of new Set(normalizeTokens(query))) {
      const idf = this.idf.get(w);
      if (!idf || idf < 1) continue;           // skip unknown and very common words
      const p = this.postings.get(w);
      for (let j = 0; j < p.length; j += 2) {
        const i = p[j], tf = p[j + 1];
        scores[i] += idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * this.lens[i] / this.avgLen));
      }
    }
    let max = 0; for (const s of scores) if (s > max) max = s;
    if (max > 0) for (let i = 0; i < scores.length; i++) scores[i] /= max;
    return scores;
  }

  // Longest unbroken run of the query's words found in the verse, as a share of the query (0..1)
  _exactRun(qTokens, i) {
    if (qTokens.length < 3) return 0;
    let best = 0;
    for (const t of [normalizeTokens(this.verses[i][3]), normalizeTokens(this.verses[i][4])]) {
      let prev = new Uint16Array(t.length + 1);
      for (const a of qTokens) {
        const cur = new Uint16Array(t.length + 1);
        for (let j = 1; j <= t.length; j++) if (a === t[j - 1]) { cur[j] = prev[j - 1] + 1; if (cur[j] > best) best = cur[j]; }
        prev = cur;
      }
    }
    return best >= 3 ? best / qTokens.length : 0;
  }

  async _embed(query) {
    return (await call('embed', { text: query })).data;
  }

  // Ranked [{i, score}] for a query: score ~0.85 (weak) .. 1.1 (word-for-word quote)
  async rank(query, keep = 30) {
    const kw = this._bm25(query);
    const n = this.verses.length;
    const hybrid = new Float32Array(n);
    if (this.modelReady) {
      const q = await this._embed(query);
      const d = this.dims, A = this.embA, K = this.embK, sa = this.scaleA, sk = this.scaleK;
      for (let i = 0, o = 0; i < n; i++, o += d) {
        let x = 0, y = 0;
        for (let j = 0; j < d; j++) { x += A[o + j] * q[j]; y += K[o + j] * q[j]; }
        hybrid[i] = Math.max(x * sa, y * sk) + KEYWORD_WEIGHT * kw[i];
      }
    } else {
      hybrid.set(kw);  // keyword-only until the meaning model has loaded
    }
    const pool = topIndices(hybrid, POOL);
    const qt = normalizeTokens(query);
    const weight = this.modelReady ? EXACT_WEIGHT : 0.5;
    const ranked = pool.map(i => ({ i, score: hybrid[i] + weight * this._exactRun(qt, i) }));
    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, keep);
  }

  // Typed search: up to 5 results, more when several verses share the same wording
  async search(query) {
    query = query.trim();
    if (!query) return { results: [], same: 0 };
    const ref = this.refs.typed(query);
    if (ref !== undefined) return { results: [this.verse(ref, null)], same: 0, reference: true };
    const ranked = await this.rank(query);
    if (!ranked.length || ranked[0].score <= 0) return { results: [], same: 0 };
    const same = this.modelReady ? samePhraseGroup(ranked) : [];
    const take = Math.max(5, Math.min(same.length, 12));
    return { results: ranked.slice(0, take).map(r => this.verse(r.i, r.score)), same: same.length };
  }

  verse(i, score) {
    const [b, c, v, adb, kjv] = this.verses[i];
    return { id: i, ref: `${this.books[b - 1][0]} ${c}:${v}`, eng_ref: `${this.books[b - 1][1]} ${c}:${v}`, adb, kjv,
             match: score === null ? null : matchPercent(score), score };
  }

  context(i, span = 3) {
    const [b, c] = this.verses[i];
    const out = [];
    for (let j = Math.max(0, i - span); j <= Math.min(this.verses.length - 1, i + span); j++) {
      const v = this.verses[j];
      if (v[0] === b && v[1] === c) out.push({ verse: v[2], adb: v[3], current: j === i });
    }
    return out;
  }
}

// Everyday church words that alone shouldn't trigger a verse ("amen amen", "praise God")
const COMMON_CHURCH_WORDS = new Set(normalizeTokens(
  'amen hallelujah alleluia praise lord god jesus christ dios diyos panginoon hesus jesucristo salamat siya nawa'));

// For 2-4 word phrases ("Jesus wept", "Ang Dios ay pagibig"): verses containing the phrase word for word.
// Returns [] when the phrase is too common (in more than 4 verses, or only everyday church words).
Engine.prototype.shortPhraseVerses = function (query, maxHits = 4) {
  const q = normalizeTokens(query);
  if (q.length < 2 || q.length > 4) return [];
  if (!q.some(w => (this.idf.get(w) || 0) >= 4 && !COMMON_CHURCH_WORDS.has(w))) return [];
  // verses that contain every word (start from the rarest word)
  const lists = q.map(w => this.postings.get(w));
  if (lists.some(p => !p)) return [];
  lists.sort((a, b) => a.length - b.length);
  let cand = new Set(); for (let j = 0; j < lists[0].length; j += 2) cand.add(lists[0][j]);
  for (const p of lists.slice(1)) {
    const has = new Set(); for (let j = 0; j < p.length; j += 2) if (cand.has(p[j])) has.add(p[j]);
    cand = has;
  }
  const found = [];
  for (const i of [...cand].sort((a, b) => a - b)) {
    for (const text of [this.verses[i][3], this.verses[i][4]]) {
      const t = normalizeTokens(text);
      let ok = false;
      for (let k = 0; k + q.length <= t.length && !ok; k++) ok = q.every((w, n) => t[k + n] === w);
      if (ok) { found.push(i); break; }
    }
    if (found.length > maxHits) return [];
  }
  return found;
};

// Verses whose score is close to the best: the same saying found in several places
export function samePhraseGroup(ranked, max = 12) {
  const best = ranked[0].score;
  return ranked.slice(0, max).filter(r => r.score >= best - 0.02 && r.score >= 0.955);
}

// Display percentage: 0.88 or less = 0%, a word-for-word quote = 100%
export function matchPercent(score) {
  return Math.round(100 * Math.min(1, Math.max(0, (score - 0.88) / 0.14)));
}

function topIndices(scores, k) {
  const idx = [];
  let min = -Infinity;
  for (let i = 0; i < scores.length; i++) {
    const s = scores[i];
    if (idx.length < k) { idx.push(i); if (idx.length === k) { idx.sort((a, b) => scores[b] - scores[a]); min = scores[idx[k - 1]]; } }
    else if (s > min) {
      let p = k - 1;
      while (p > 0 && scores[idx[p - 1]] < s) { idx[p] = idx[p - 1]; p--; }
      idx[p] = i; min = scores[idx[k - 1]];
    }
  }
  if (idx.length < k) idx.sort((a, b) => scores[b] - scores[a]);
  return idx;
}
