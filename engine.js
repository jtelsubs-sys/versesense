// VerseSense mobile search engine: runs entirely on the phone.
// Meaning search (multilingual-e5-small in the browser) + keyword search + exact-wording bonus.
import { RefDetector } from './refs.js';
import { call, onProgress as onModelProgress } from './ml.js';

const KEYWORD_WEIGHT = 0.08;   // same blend as the PC version
const EXACT_WEIGHT = 0.06;     // bonus for quoting a verse word-for-word
const POOL = 60;               // candidates that get the exact-wording check
const MEANING_MIN = 0.955;     // "Similar meaning" only at the score a Normal live suggestion needs
const KIND_ORDER = { exact: 0, quote: 1 };
const EXACT_TYPED_MAX_VERSES = 12;   // a typed phrase found word for word in at most this many verses puts them first

// Old plural verb forms in Ang Dating Biblia ("nangagkasala" = "nagkasala", "mangagsisi" = "magsisi"), made modern
// only when comparing wording, so a modern spelling still finds the exact verse. Same rule as the PC.
const OLD_PLURAL = [['nangag', 'nag'], ['mangag', 'mag'], ['nanga', 'na'], ['manga', 'ma']];
// Repeated syllable after a prefix: "mabubuting" = "mabuting", "nagsisisi" = "nagsisi" (plural/intensive forms)
const REDUP = /^(ma|na|pa|mag|nag|pag|maka|naka|ika)([bcdfghklmnprstvwyz][aeio])\2(?=\w{3})/;
export function wordRoot(tok) {
  for (const [o, n] of OLD_PLURAL) if (tok.startsWith(o) && tok.length - o.length >= 3) { tok = n + tok.slice(o.length); break; }
  return tok.replace(REDUP, '$1$2');
}
const roots = text => normalizeTokens(text).map(wordRoot);
// Conversation words: common in preaching, so sharing them with a verse says nothing about which verse it is
const TALK_WORDS = new Set(normalizeTokens(
  'natin ngayon ano anong nga doon dito diyan tayo ating atin mo niya nya din rin naman yung iyong ito kayo sila ' +
  'kami ninyo namin kanila kaniya kanya po opo lang talaga kasi eh e ba pa na ay kung para pero lahat dapat ' +
  'gagawin gagawa ginagawa gawin sabi sinabi sinasabi meron mayroon wala hindi oo sige kapatid mga ' +
  'kaya kahit yun yan ganun ganoon diba kuya ate pag kapag tapos parang sige okay so'));
const LITTLE_WORDS = new Set(normalizeTokens('ang ng sa at si ni the a an of to and in is it'));
const SHORT_DISTINCT_IDF = 3.5;   // a short phrase must share 2+ words this distinctive with a verse (unless it quotes it)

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

const DISTINCT_IDF = 3.0;   // a word this rare is "distinctive" (same as the PC)
// Longest run of words a (in order) found unbroken in b
function runOf(a, b) {
  let best = 0, prev = new Uint16Array(b.length + 1);
  for (const x of a) {
    const cur = new Uint16Array(b.length + 1);
    for (let j = 1; j <= b.length; j++) if (x === b[j - 1]) { cur[j] = prev[j - 1] + 1; if (cur[j] > best) best = cur[j]; }
    prev = cur;
  }
  return best;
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
    const [vbytes, a, k, rbytes] = await Promise.all([
      fetchWithProgress('data/verses.json', tick),
      fetchWithProgress('data/adb.i8', tick),
      fetchWithProgress('data/kjv.i8', tick),
      fetchWithProgress('data/rare.json', tick).catch(() => null),   // rare words: optional extra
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
    this._buildRare(rbytes);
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
    this.rootForms = new Map();   // "nagkasala" -> ["nagkasala", "nangagkasala"]
    for (const w of this.postings.keys()) {
      const r = wordRoot(w);
      if (!this.rootForms.has(r)) this.rootForms.set(r, []);
      this.rootForms.get(r).push(w);
    }
  }

  // Verses containing the whole query (2+ words) as one unbroken run, in ADB or KJV, old spellings included
  // ("lahat ay nagkasala" -> Roma 3:23 "lahat ay nangagkasala"). [] when in more than maxHits verses (too common).
  exactPhraseVerses(query, maxHits = EXACT_TYPED_MAX_VERSES) {
    const q = roots(query);
    if (q.length < 2) return [];
    const sets = [];
    for (const w of new Set(q)) {
      const forms = this.rootForms.get(w);
      if (!forms) return [];
      const set = new Set();
      for (const f of forms) { const p = this.postings.get(f); for (let j = 0; j < p.length; j += 2) set.add(p[j]); }
      sets.push(set);
    }
    sets.sort((a, b) => a.size - b.size);
    const found = [];
    for (const i of [...sets[0]].sort((a, b) => a - b)) {
      if (!sets.every(st => st.has(i))) continue;
      for (const text of [this.verses[i][3], this.verses[i][4]]) {
        const t = roots(text);
        let ok = false;
        for (let k = 0; k + q.length <= t.length && !ok; k++) ok = q.every((w, n) => t[k + n] === w);
        if (ok) { found.push(i); if (found.length > maxHits) return []; break; }
      }
    }
    return found;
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
    qTokens = qTokens.map(wordRoot);
    for (const t of [roots(this.verses[i][3]), roots(this.verses[i][4])]) {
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
    const refs = this.refs.parse(query) || this.refs.spokenTyped(query);   // "Jn 3:16-18", "Awit 23", "Singko, bente otso ng Mateo"
    if (refs) return { results: refs.map(i => ({ ...this.verse(i, null), kind: 'reference' })), same: 0, reference: refs.length };
    // A short search with a rare word: those verses go first, marked
    const rare = query.split(/\s+/).length <= 3 ? this.rareHits(query) : [];
    const rareIds = new Set(rare.map(r => r.i));
    const top = rare.map(r => ({ ...this.verse(r.i, null), rare: r.word }));
    // Verses that contain the whole search word for word (old spellings included) always come first
    const exactIds = this.exactPhraseVerses(query).filter(i => !rareIds.has(i));
    const all = await this.rank(query, POOL);
    const pos = new Map(all.map((r, k) => [r.i, k]));
    exactIds.sort((a, b) => (pos.get(a) ?? 1e9) - (pos.get(b) ?? 1e9));   // best-fitting first
    const exact = exactIds.map(i => ({ ...this.verse(i, null), kind: 'exact' }));
    const skip = new Set([...rareIds, ...exactIds]);
    const ranked = all.slice(0, 30).filter(r => !skip.has(r.i) && r.score > 0);
    if (!top.length && !exact.length && (!ranked.length || ranked[0].score <= 0)) return { results: [], same: 0 };
    const same = this.modelReady && ranked.length ? samePhraseGroup(ranked) : [];
    const take = Math.max(5 - exact.length, Math.min(same.length, 12));
    const qt = normalizeTokens(query);
    const found = ranked.slice(0, take).map(r => ({ ...this.verse(r.i, r.score), kind: this._kind(qt, r) }));
    found.sort((a, b) => (KIND_ORDER[a.kind] ?? 2) - (KIND_ORDER[b.kind] ?? 2));   // exact words, then quotations
    return { results: top.concat(exact, found), same: same.length, rare: top.length, exact: exact.length };
  }

  // What kind of match a result is, from what can be checked (no made-up percentages):
  // exact = every word of the search in order; quote = a long unbroken run of them;
  // meaning = a clear meaning match (scored like a Normal live suggestion); otherwise related.
  _kind(qTokens, r) {
    const run = this._longestRun(qTokens, r.i);
    if (qTokens.length >= 2 && run === qTokens.length) return 'exact';     // one word alone is not a "phrase"
    const distinct = this._sharedDistinct(qTokens, r.i);
    if (run >= Math.max(4, 0.6 * qTokens.length) && (distinct >= 1 || run >= 6)) return 'quote';
    if (run >= 3 && qTokens.length >= 4 && distinct >= 2) return 'partial';   // a few words word for word
    return this.modelReady && qTokens.length >= 3 && r.score >= MEANING_MIN ? 'meaning' : 'related';
  }

  // Live: a short phrase ("Anong lahat na gagawin mo?") counts only if it (almost) quotes the verse
  // or shares 2+ distinctive Bible words with it. Same rule as the PC.
  shortPhraseFits(q, i) {
    const qt = normalizeTokens(q);
    if (qt.length >= 3 && this._longestRun(qt, i) >= Math.max(3, qt.length - 1)) return true;
    const vt = new Set(roots(this.verses[i][3] + ' ' + this.verses[i][4]));
    const shared = new Set(qt.filter(t => !TALK_WORDS.has(t) && (this.idf.get(t) || 0) >= SHORT_DISTINCT_IDF && vt.has(wordRoot(t))).map(wordRoot));
    return shared.size >= 2;
  }

  // Live: how many different distinctive words (not conversation words) a phrase has
  contentWords(text) {
    return new Set(normalizeTokens(text).filter(t => !TALK_WORDS.has(t) && (this.idf.get(t) || 0) >= SHORT_DISTINCT_IDF).map(wordRoot)).size;
  }

  // Live: most of the phrase is in the verse word for word (a "likely quotation")
  quotes(q, i) {
    const qt = normalizeTokens(q);
    return qt.length >= 4 && this._longestRun(qt, i) >= Math.max(4, 0.6 * qt.length);
  }

  _longestRun(qTokens, i) {
    qTokens = qTokens.map(wordRoot);
    return Math.max(runOf(qTokens, roots(this.verses[i][3])), runOf(qTokens, roots(this.verses[i][4])));
  }

  // How many distinctive (not common) words of the search are in verse i (ADB or KJV)
  _sharedDistinct(qTokens, i) {
    const vt = new Set([...roots(this.verses[i][3]), ...roots(this.verses[i][4])]);
    return new Set(qTokens.filter(t => (this.idf.get(t) || 0) >= DISTINCT_IDF).map(wordRoot).filter(r => vt.has(r))).size;
  }

  // Live verification (same measures as the PC's verify.py): how the words heard after a reference relate to
  // verse i: longest unbroken run (and in which translation), distinctive words shared, share of the verse covered
  evidence(text, i) {
    const q = normalizeTokens(text), qr = q.map(wordRoot);
    const distinct = new Set(q.filter(t => (this.idf.get(t) || 0) >= DISTINCT_IDF).map(wordRoot));
    let best = { run: 0, shared: 0, coverage: 0, heard: q.length, tr: null };
    for (const [tr, txt] of [['ADB', this.verses[i][3]], ['KJV', this.verses[i][4]]]) {
      const t = roots(txt), set = new Set(t);
      const run = runOf(qr, t), shared = [...distinct].filter(x => set.has(x)).length;
      if (run > best.run || (run === best.run && shared > best.shared))
        best = { run, shared, coverage: run / Math.max(1, t.length), heard: q.length, tr };
    }
    return best;
  }

  // ---------- rare words ----------
  // A distinctive word found in only 1-3 verses points straight at them ("mangaglingkuran" -> Galacia 5:13).
  // The list (made on the PC: names and words under 7 letters left out) maps a smoothed spelling to verses.
  _buildRare(bytes) {
    this.rare = new Map();
    this.rareDel = new Map();
    if (!bytes) return;
    try {
      const obj = JSON.parse(new TextDecoder().decode(bytes));
      for (const [w, ids] of Object.entries(obj)) {
        this.rare.set(w, ids);
        if (w.length >= RARE_NEAR_MIN - 1) for (const d of deletes(w).add(w)) {
          let s = this.rareDel.get(d);
          if (!s) this.rareDel.set(d, s = []);
          s.push(w);
        }
      }
    } catch { this.rare.clear(); this.rareDel.clear(); }
  }

  // The rare Bible word this word stands for: same spelling, or (near) one letter off when the word
  // isn't in the Bible at all and only one rare word is that close
  _rareLookup(w, near) {
    if (this.rare.has(w)) return w;
    if (!near || w.length < RARE_NEAR_MIN || this.postings.has(w)) return null;
    const found = new Set();
    for (const d of deletes(w).add(w)) for (const r of this.rareDel.get(d) || []) if (oneEdit(w, r)) found.add(r);
    return found.size === 1 ? [...found][0] : null;
  }

  // [{i, words: [rare words], unique}] for the rare words in the text, verses with the most rare words first
  rareHits(text, { near = true, onlyUnique = false } = {}) {
    if (!this.rare?.size) return [];
    const hits = new Map();
    for (const tok of new Set(normalizeTokens(text))) {
      const r = this._rareLookup(tok, near);
      if (!r) continue;
      const ids = this.rare.get(r);
      if (onlyUnique && ids.length > 1) continue;
      for (const i of ids) { if (!hits.has(i)) hits.set(i, []); hits.get(i).push(r); }
    }
    return [...hits].map(([i, words]) => ({ i, words, word: this.rareWord(i, words[0]) }))
      .sort((a, b) => b.words.length - a.words.length || a.i - b.i);
  }

  // The word as written in the verse (for the card label)
  rareWord(i, rare) {
    for (const text of [this.verses[i][3], this.verses[i][4]])
      for (const w of text.match(/[A-Za-zÀ-ÿñÑ'’\-]+/g) || []) {
        const n = normalizeTokens(w);
        if (n.length === 1 && n[0] === rare) return w.toLowerCase();
      }
    return rare;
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
  // Mostly little words ("na kung saan", "ay ang pag-ibig", "gagawa ng masama"): a fragment, not a saying
  if (q.filter(w => TALK_WORDS.has(w) || LITTLE_WORDS.has(w)).length * 2 > q.length) return [];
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
const RARE_NEAR_MIN = 8;   // one-letter differences are only trusted on long words
function deletes(w) { const s = new Set(); for (let k = 0; k < w.length; k++) s.add(w.slice(0, k) + w.slice(k + 1)); return s; }
function oneEdit(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) { let d = 0; for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) d++; return d === 1; }
  if (a.length > b.length) [a, b] = [b, a];
  for (let k = 0; k < b.length; k++) if (b.slice(0, k) + b.slice(k + 1) === a) return true;
  return false;
}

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
