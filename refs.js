// Bible reference detection for VerseSense mobile. Spoken references: spoken.js (same parser as the PC's
// spoken_refs.py, both orders, Spanish-derived numbers). Typed references: parse() below.
import { SpokenRefs } from './spoken.js';
// Understands typed refs ("Juan 3:16", "1 cor 13:4") and spoken ones in English, Tagalog
// and Spanish-style numbers ("John chapter three verse sixteen", "Juan kapitulo tres talata dies y seis").

const ONES = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  isa: 1, isang: 1, dalawa: 2, dalawang: 2, tatlo: 3, tatlong: 3, apat: 4, lima: 5, limang: 5, anim: 6, pito: 7,
  pitong: 7, walo: 8, walong: 8, siyam: 9, sampu: 10, sampung: 10,
  uno: 1, dos: 2, tres: 3, kuwatro: 4, kwatro: 4, cuatro: 4, singko: 5, cinco: 5, sais: 6, seis: 6, siyete: 7,
  syete: 7, siete: 7, otso: 8, ocho: 8, nuwebe: 9, nueve: 9, diyes: 10, dies: 10, diez: 10, onse: 11, once: 11,
  dose: 12, doce: 12, trese: 13, trece: 13, katorse: 14, catorce: 14, kinse: 15, quince: 15,
};
const TENS = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  dalawampu: 20, tatlumpu: 30, apatnapu: 40, limampu: 50, animnapu: 60, pitumpu: 70, walumpu: 80, siyamnapu: 90,
  beinte: 20, bente: 20, veinte: 20, trenta: 30, treinta: 30, kuwarenta: 40, cuarenta: 40, singkuwenta: 50, cincuenta: 50,
};
const HUNDREDS = { hundred: 100, daan: 100, raan: 100, sandaan: 100, isandaan: 100 };
const TEEN_PREFIX = new Set(['labing', 'labin', 'labi']);
const SKIP = new Set(['and', 'y', 'at', 'na', 'ng', '-']);
const ORDINALS = {
  first: '1', '1st': '1', una: '1', unang: '1', i: '1',
  second: '2', '2nd': '2', ikalawa: '2', ikalawang: '2', ii: '2',
  third: '3', '3rd': '3', ikatlo: '3', ikatlong: '3', iii: '3',
};
const EXTRA_BOOK_NAMES = {
  psalm: 19, psalms: 19, salmo: 19, salmos: 19, 'mga awit': 19, awit: 19,
  'song of solomon': 22, 'song of songs': 22, 'awit ni solomon': 22,
  proverbs: 20, 'mga kawikaan': 20, acts: 44, gawa: 44, 'mga gawa': 44,
  revelation: 66, revelations: 66, pahayag: 66, apocalipsis: 66,
  romans: 45, 'mga taga roma': 45, roma: 45, galatians: 48, 'mga taga galacia': 48,
  ephesians: 49, 'mga taga efeso': 49, philippians: 50, 'mga taga filipos': 50,
  colossians: 51, 'mga taga colosas': 51, hebrews: 58, 'mga hebreo': 58, james: 59,
  santiago: 59, judges: 7, 'mga hukom': 7, lamentations: 25, panaghoy: 25,
  ecclesiastes: 21, mangangaral: 21, numbers: 4, 'mga bilang': 4, kings: 11,
  'mga hari': 11, chronicles: 13, 'mga cronica': 13, corinthians: 46, 'mga taga corinto': 46,
  thessalonians: 52, 'mga taga tesalonica': 52, jeremias: 24, isaias: 23, mateo: 40,
  marcos: 41, markos: 41, lucas: 42, lukas: 42, juan: 43,
};
const NUMBERED = { 9: 2, 11: 2, 13: 2, 46: 2, 52: 2, 54: 2, 60: 2, 62: 3 };
const CHAPTER_WORDS = '(?:chapter|kapitulo|kabanata|capitulo|kap)';
const VERSE_WORDS = '(?:verses?|talata|bersikulo|versikulo|bersikolo|vs|v)';

export function wordsToNumbers(text) {
  const tokens = text.toLowerCase().replace(/'t\b/g, ' ').match(/\d+|[a-zñ]+|[^\sa-zñ\d]/g) || [];
  const out = [];
  let cur = 0, active = false, teen = false;
  for (const tok of tokens) {
    if (TEEN_PREFIX.has(tok)) {
      if (active) out.push(String(cur));
      cur = 10; active = true; teen = true;
    } else if (tok in ONES && (!active || teen || cur % 10 === 0)) {
      cur += ONES[tok]; active = true; teen = false;
    } else if (tok in TENS && (!active || cur % 100 === 0)) {
      cur += TENS[tok]; active = true; teen = false;
    } else if (tok in HUNDREDS && active && cur < 10) {
      cur *= 100;
    } else if (tok in HUNDREDS && !active) {
      cur = 100; active = true;
    } else if (SKIP.has(tok) && active) {
      continue;
    } else {
      if (active) { out.push(String(cur)); cur = 0; active = false; teen = false; }
      if (tok in ONES || tok in TENS) { cur = ONES[tok] ?? TENS[tok]; active = true; }
      else out.push(tok);
    }
  }
  if (active) out.push(String(cur));
  return out.join(' ');
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class RefDetector {
  // books: [[tagalogName, englishName], ...] for book ids 1..66; index: Map "b:c:v" -> verse index
  constructor(books, index) {
    this.index = index;
    const names = new Map();
    books.forEach(([tl, en], k) => {
      for (const n of [tl, en]) { const key = n.toLowerCase(); if (!names.has(key)) names.set(key, k + 1); }
    });
    for (const [name, book] of [...names]) {
      const m = name.match(/^(iii|ii|i|1|2|3) (.+)$/);
      if (m) names.set(`${ORDINALS[m[1]] ?? m[1]} ${m[2]}`, book);
    }
    for (const [name, book] of Object.entries(EXTRA_BOOK_NAMES)) {
      if (!names.has(name)) names.set(name, book);
      if (NUMBERED[book]) for (let k = 0; k < NUMBERED[book]; k++) names.set(`${k + 1} ${name}`, book + k);
    }
    this.names = names;
    this.spoken = new SpokenRefs(books, index);
    const alt = [...names.keys()].sort((a, b) => b.length - a.length).map(esc).join('|');
    this.pattern = new RegExp(`\\b(${alt})\\s*,?\\s*(?:${CHAPTER_WORDS}\\s*)?(\\d{1,3})\\s*(?::|,|\\.|\\s)\\s*(?:${VERSE_WORDS}\\s*)?(\\d{1,3})\\b`, 'g');
    // typed lookup: full names (book number first) and each book's chapters
    this.typedMap = new Map();
    for (const [name, book] of names) { const k = typedKey(name); if (k && !this.typedMap.has(k)) this.typedMap.set(k, book); }
    this.chapters = new Map();
    for (const key of index.keys()) {
      const [b, c] = key.split(':').map(Number);
      if (!this.chapters.has(b)) this.chapters.set(b, new Set());
      this.chapters.get(b).add(c);
    }
  }

  // Spoken references anywhere in a sentence -> [{index, said, start, weak, pattern, alternatives}]
  // (only verses that exist; "weak" = the book name is also an everyday word, or the numbers were split)
  find(text, contextBook = null) {
    const out = [];
    for (const d of this.spoken.detect(text, contextBook)) {
      if (!d.valid || d.chapter_only) continue;
      const i = this.index.get(`${d.book}:${d.chapter}:${d.verse}`);
      if (i !== undefined && !out.some(f => f.index === i))
        out.push({ index: i, book: d.book, bookMatch: d.book_match, said: d.spoken, start: d.start, end: d.end, weak: d.everyday, pattern: d.pattern, ref: d.ref,
                   alternatives: d.alternatives.map(a => this.index.get(a.join(':'))).filter(x => x !== undefined) });
    }
    return out;
  }

  // The older pattern-based finder (kept for comparison; no longer used by the app)
  findOld(text) {
    let t = wordsToNumbers(text);
    t = t.replace(new RegExp(`\\b(${Object.keys(ORDINALS).join('|')})\\s+`, 'g'), (_, w) => ORDINALS[w] + ' ');
    t = t.replace(/\b(sa|ang|kay|in|of|the)\s+/g, ' ').replace(/\s+/g, ' ');
    const found = [];
    for (const m of t.matchAll(this.pattern)) {
      const i = this.index.get(`${this.names.get(m[1])}:${+m[2]}:${+m[3]}`);
      if (i !== undefined && !found.some(f => f.index === i)) found.push({ index: i, said: m[0] });
    }
    return found;
  }

  // A typed reference -> verse indices in order, or undefined. Same rules as the PC (references.py):
  // "Juan 3:16", "Jn 3:16", "John 3 16", "1 Cor 13:4-7", "Awit 23" (whole chapter), "Jude 24", "Pslam 23:1"
  parse(query) {
    const m = query.match(TYPED_REF);
    if (!m) return undefined;
    const book = this.book(m[1]);
    if (!book) return undefined;
    let ch = +m[2], vs = m[3], ve = m[4];
    const chapters = this.chapters.get(book);
    if (!chapters.has(ch) && chapters.size === 1 && vs === undefined) { vs = String(ch); ch = 1; }   // "Jude 24"
    if (!chapters.has(ch)) return undefined;
    const out = [];
    if (vs === undefined) {   // whole chapter
      for (let v = 1; out.length < MAX_VERSES; v++) { const i = this.index.get(`${book}:${ch}:${v}`); if (i === undefined) break; out.push(i); }
    } else {
      const first = +vs, last = Math.max(first, ve ? +ve : first);
      for (let v = first; v <= Math.min(last, first + MAX_VERSES - 1); v++) {
        const i = this.index.get(`${book}:${ch}:${v}`); if (i !== undefined) out.push(i);
      }
    }
    return out.length ? out : undefined;
  }
  typed(query) { return this.parse(query)?.[0]; }

  // A reference typed the way it is said ("Singko, bente otso ng Mateo"): only when it is (nearly) all that was typed
  spokenTyped(query) {
    const found = this.spoken.detect(query).filter(d => d.valid && !d.chapter_only);
    if (found.length !== 1 || found[0].end - found[0].start < 0.6 * query.trim().length) return undefined;
    const d = found[0], out = [];
    for (let v = d.verse; v <= (d.verse_end || d.verse); v++) { const i = this.index.get(`${d.book}:${d.chapter}:${v}`); if (i !== undefined) out.push(i); }
    return out.length ? out : undefined;
  }

  // Book id for a typed name, abbreviation, start of a name or small misspelling
  book(text) {
    const key = typedKey(text);
    if (!key || !/[a-z]/.test(key)) return undefined;
    if (this.typedMap.has(key)) return this.typedMap.get(key);
    if (ABBREV.has(key)) return ABBREV.get(key);
    if (key.replace(/\d/g, '').length >= 3) {   // start of a name: "Deuter", "Corin" (one book only)
      const found = new Set(); for (const [n, b] of this.typedMap) if (n.startsWith(key)) found.add(b);
      if (found.size === 1) return [...found][0];
    }
    const digits = key.match(/^\d*/)[0], letters = key.slice(digits.length);
    if (letters.length < 4) return undefined;
    const limit = letters.length <= 5 ? 1 : 2;   // "Jhon", "Mathew", "Pslam", "Galations"
    let best = new Set(), bestD = limit + 1;
    for (const [n, b] of this.typedMap) {
      const nd = n.match(/^\d*/)[0];
      if (nd !== digits || n.length - nd.length < 4) continue;
      const d = edits(letters, n.slice(nd.length), limit);
      if (d < bestD) { best = new Set([b]); bestD = d; } else if (d === bestD) best.add(b);
    }
    return bestD <= limit && best.size === 1 ? [...best][0] : undefined;
  }
}

const MAX_VERSES = 60;
const TYPED_REF = /^\s*((?:[1-3]|i{1,3}|first|second|third|1st|2nd|3rd|una|unang|ikalawang?|ikatlong?)?\s*[a-zñ][a-zñ .']*?)\.?\s*(\d{1,3})(?:\s*(?:[:.,]|\s)\s*(\d{1,3})(?:\s*[-–—]\s*(\d{1,3}))?)?\s*$/i;
const TYPED_ORDINALS = { first: '1', '1st': '1', una: '1', unang: '1', second: '2', '2nd': '2', ikalawa: '2',
  ikalawang: '2', third: '3', '3rd': '3', ikatlo: '3', ikatlong: '3' };
// Common abbreviations (same table as the PC); a leading digit is the book number
const ABBREV = new Map(Object.entries({
  1: 'gn ge gen', 2: 'ex exo exod', 3: 'lv lev levit', 4: 'nm nu num bil', 5: 'dt deut deu',
  6: 'jos josh', 7: 'jdg jgs judg huk hukom', 8: 'ru rth rut', 9: '1sa 1sm 1sam', 10: '2sa 2sm 2sam',
  11: '1ki 1kgs 1kin 1kings 1ha 1hari', 12: '2ki 2kgs 2kin 2kings 2ha 2hari',
  13: '1ch 1chr 1chron 1cr 1cro 1cron', 14: '2ch 2chr 2chron 2cr 2cro 2cron', 15: 'ezr', 16: 'ne neh',
  17: 'es est esth', 18: 'jb', 19: 'ps psa psm pss psalm salmo salmos aw', 20: 'pr prv prov pro kaw',
  21: 'ec ecc eccl eccles qoh ecl mangangaral', 22: 'sos song ss cant songofsolomon awitnisolomon',
  23: 'is isa', 24: 'je jer jr', 25: 'la lam pan', 26: 'eze ezk ezek', 27: 'dn dan da', 28: 'ho hos os',
  29: 'jl joe', 30: 'am', 31: 'ob oba obad abd', 32: 'jnh jon', 33: 'mi mic mik', 34: 'na nah', 35: 'hab hb',
  36: 'zep zeph zef sof', 37: 'hg hag', 38: 'zec zech zc zac zach', 39: 'ml mal', 40: 'mt mat matt',
  41: 'mk mr mrk mar mc', 42: 'lk lu luk luc', 43: 'jn jhn joh jo', 44: 'ac act acts hch',
  45: 'ro rm rom', 46: '1co 1cor', 47: '2co 2cor', 48: 'ga gal', 49: 'eph ep efe ef',
  50: 'php phil pp flp fil', 51: 'col', 52: '1th 1thes 1thess 1tes', 53: '2th 2thes 2thess 2tes',
  54: '1ti 1tim', 55: '2ti 2tim', 56: 'ti tit', 57: 'phm phlm flm filem', 58: 'he heb',
  59: 'jas jm ja stgo sant', 60: '1pe 1pet 1pt 1ped', 61: '2pe 2pet 2pt 2ped',
  62: '1jn 1jo 1jhn 1joh 1jua', 63: '2jn 2jo 2jhn 2joh 2jua', 64: '3jn 3jo 3jhn 3joh 3jua',
  65: 'jud jude jd', 66: 're rev rv apoc apo ap pah pahayag revelations',
}).flatMap(([b, s]) => s.split(' ').map(a => [a, +b])));

function typedKey(name) {
  const words = name.toLowerCase().trim().split(/\s+/);
  if (words[0] in TYPED_ORDINALS) words[0] = TYPED_ORDINALS[words[0]];
  else if (/^i{1,3}$/.test(words[0]) && words.length > 1) words[0] = String(words[0].length);
  return words.join(' ').replace(/[^a-z0-9ñ]/g, '');
}

// Typing distance (changed, added, dropped letter, or two letters swapped = 1); limit + 1 when larger
function edits(a, b, limit) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      cur.push(d);
    }
    if (Math.min(...cur) > limit) return limit + 1;
    prev2 = prev; prev = cur;
  }
  return prev[b.length];
}
