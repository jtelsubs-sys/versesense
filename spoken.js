// Spoken Bible references in a transcript (the phone's copy of spoken_refs.py on the PC; keep the two the same).
// Both orders people use are understood, with or without "chapter/verse" or "kabanata/talata":
//   Book -> chapter -> verse:  "Mateo singko, bente otso", "Matthew five twenty-eight", "Mateo 5:28"
//   Chapter -> verse -> book:  "Singko, bente otso ng Mateo", "Chapter five, verse twenty-eight of Matthew"
//   Verse -> chapter -> book:  "talata bente otso ng kabanata singko ng Mateo"
// "bente otso" is ONE number (28), never chapter 20 verse 8. Every reference is checked against the Bible data;
// the verse text always comes from the data, never from this parser.

const ONES = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11,
  twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  isa: 1, isang: 1, dalawa: 2, dalawang: 2, tatlo: 3, tatlong: 3, apat: 4, lima: 5, limang: 5, anim: 6, pito: 7,
  pitong: 7, walo: 8, walong: 8, siyam: 9, syam: 9, sampu: 10, sampung: 10,
  uno: 1, una: 1, dos: 2, tres: 3, kuwatro: 4, kwatro: 4, kuatro: 4, cuatro: 4, singko: 5, sinko: 5, singku: 5,
  cinco: 5, sais: 6, seis: 6, sayis: 6, siyete: 7, syete: 7, siete: 7, otso: 8, otse: 8, ocho: 8, oco: 8,
  nuwebe: 9, nwebe: 9, nueve: 9, diyes: 10, dyes: 10, dies: 10, diez: 10, onse: 11, once: 11, dose: 12, doce: 12,
  trese: 13, trece: 13, katorse: 14, catorce: 14, kinse: 15, quince: 15, disisais: 16, diesisais: 16,
  dieciseis: 16, disisiyete: 17, disisyete: 17, diecisiete: 17, disiotso: 18, disiocho: 18, dieciocho: 18,
  disinuwebe: 19, diecinueve: 19,
};
const TENS = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  dalawampu: 20, dalawampung: 20, tatlumpu: 30, tatlumpung: 30, apatnapu: 40, apatnapung: 40, limampu: 50,
  limampung: 50, animnapu: 60, animnapung: 60, pitumpu: 70, pitumpung: 70, walumpu: 80, walumpung: 80,
  siyamnapu: 90, siyamnapung: 90,
  bente: 20, beinte: 20, veinte: 20, binte: 20, benti: 20, beinti: 20, veinti: 20, trenta: 30, treinta: 30,
  trentay: 30, kuwarenta: 40, kwarenta: 40, cuarenta: 40, singkuwenta: 50, singkwenta: 50, sinkuwenta: 50,
  sinkwenta: 50, cincuenta: 50, sesenta: 60, sisenta: 60, setenta: 70, sitenta: 70, otsenta: 80, ochenta: 80,
  otsinta: 80, nobenta: 90, noventa: 90, nubenta: 90,
};
const HUNDREDS = { hundred: 100, daan: 100, raan: 100, sandaan: 100, isandaan: 100, cien: 100, sien: 100,
  siyen: 100, ciento: 100, siyento: 100, siento: 100 };
const TEEN_PREFIX = new Set(['labing', 'labin', 'labi', 'labim']);
const CONNECT = new Set(['y', 'i', 'at', 'and', 't', 'n']);
const NUMBER_WORDS = new Set([...Object.keys(ONES), ...Object.keys(TENS), ...Object.keys(HUNDREDS), ...TEEN_PREFIX]);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

const LANG_OF = {};
for (const w of ('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen ' +
  'seventeen eighteen nineteen twenty thirty forty fourty fifty sixty seventy eighty ninety hundred').split(' ')) LANG_OF[w] = 'english';
for (const w of ('isa isang dalawa dalawang tatlo tatlong apat lima limang anim pito pitong walo walong siyam syam sampu ' +
  'sampung dalawampu dalawampung tatlumpu tatlumpung apatnapu apatnapung limampu limampung animnapu ' +
  'animnapung pitumpu pitumpung walumpu walumpung siyamnapu siyamnapung daan raan sandaan isandaan ' +
  'labing labin labi labim').split(' ')) LANG_OF[w] = 'filipino';
for (const w of ('uno una dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete ' +
  'dieciocho diecinueve veinte veinti treinta cuarenta cincuenta noventa ochenta cien ciento').split(' ')) LANG_OF[w] = 'spanish';
for (const w of [...Object.keys(ONES), ...Object.keys(TENS), ...Object.keys(HUNDREDS)]) if (!has(LANG_OF, w)) LANG_OF[w] = 'spanish_filipino';

const CHAPTER_WORDS = new Set(['chapter', 'chapters', 'kapitulo', 'kabanata', 'capitulo', 'kap', 'chap', 'kab']);
const VERSE_WORDS = new Set(['verse', 'verses', 'talata', 'bersikulo', 'versikulo', 'bersikolo', 'versiculo', 'bersiculo',
  'vs', 'v', 'berso', 'verso', 'bersikulong', 'talatang', 'ayat']);
const NUMBER_LABEL = new Set(['number', 'numero', 'no', 'bilang']);
const TO_BOOK = new Set(['ng', 'nang', 'sa', 'of', 'in', 'from', 'ni', 'kay', 'the', 'ang', 'aklat', 'sulat', 'libro', 'book',
  'gospel', 'ebanghelyo', 'mga', 'taga', 'letter', 'epistle', 'according', 'to', 'ayon', 'de', 'del',
  'po', 'ho', 'yung', 'iyong', 'nung', 'noong']);   // "1-20 po ng Santiago"
const RANGE_WORDS = new Set(['to', 'through', 'hanggang', 'until', 'hasta', '-', '–', '—']);
const DASHES = new Set(['-', '–', '—']);   // speech-to-text often writes "4-1 ng Filipos" for chapter 4, verse 1
const ORDINAL_WORDS = { first: 1, '1st': 1, una: 1, unang: 1, primera: 1, primero: 1, i: 1, second: 2, '2nd': 2,
  ikalawa: 2, ikalawang: 2, segunda: 2, segundo: 2, ii: 2, third: 3, '3rd': 3, ikatlo: 3, ikatlong: 3, tercera: 3,
  tercero: 3, iii: 3 };

export const EXTRA_BOOK_NAMES = {
  psalm: 19, psalms: 19, salmo: 19, salmos: 19, 'mga awit': 19, awit: 19,
  'song of solomon': 22, 'song of songs': 22, 'awit ni solomon': 22, 'awit ni salomon': 22,
  proverbs: 20, 'mga kawikaan': 20, acts: 44, gawa: 44, 'mga gawa': 44,
  revelation: 66, revelations: 66, pahayag: 66, apocalipsis: 66, apokalipsis: 66,
  romans: 45, 'mga taga roma': 45, roma: 45, romanos: 45, galatians: 48, 'mga taga galacia': 48,
  galasya: 48, galatas: 48, ephesians: 49, 'mga taga efeso': 49, epeso: 49, efesios: 49,
  philippians: 50, 'mga taga filipos': 50, pilipos: 50, filipenses: 50,
  colossians: 51, 'mga taga colosas': 51, kolosas: 51, colosenses: 51,
  hebrews: 58, 'mga hebreo': 58, hebreos: 58, james: 59, santiago: 59,
  judges: 7, 'mga hukom': 7, lamentations: 25, panaghoy: 25,
  ecclesiastes: 21, mangangaral: 21, 'ang mangangaral': 21, numbers: 4, 'mga bilang': 4, kings: 11,
  'mga hari': 11, hari: 11, reyes: 11, chronicles: 13, 'mga cronica': 13, cronicas: 13, kronika: 13,
  corinthians: 46, 'mga taga corinto': 46, korinto: 46, corintios: 46,
  thessalonians: 52, 'mga taga tesalonica': 52, tesalonika: 52, tesalonicenses: 52,
  timothy: 54, timoteo: 54, peter: 60, pedro: 60, samuel: 9,
  jeremias: 24, isaias: 23, mateo: 40, matthew: 40, mattew: 40, matteo: 40,
  marcos: 41, markos: 41, mark: 41, lucas: 42, lukas: 42, luke: 42, juan: 43, john: 43,
  genesis: 1, henesis: 1, exodo: 2, eksodo: 2, exodus: 2, levitico: 3, levitikus: 3,
  deuteronomio: 5, josue: 6, joshua: 6, rut: 8, ruth: 8, esdras: 15, nehemias: 16,
  ester: 17, esther: 17, kawikaan: 20, proverbios: 20, eclesiastes: 21, isaiah: 23,
  jeremiah: 24, ezekiel: 26, ezequiel: 26, daniel: 27, hosea: 28, oseas: 28, joel: 29,
  amos: 30, obadiah: 31, abdias: 31, obadias: 31, jonah: 32, jonas: 32, micah: 33, mikas: 33,
  miqueas: 33, nahum: 34, habakkuk: 35, habacuc: 35, habakuk: 35, zephaniah: 36, sofonias: 36,
  zefanias: 36, haggai: 37, hagai: 37, hageo: 37, zechariah: 38, zacarias: 38, malachi: 39,
  malakias: 39, malaquias: 39, titus: 56, tito: 56, philemon: 57, filemon: 57, jude: 65,
  judas: 65, efeso: 49, filipos: 50, colosas: 51, galacia: 48, hebreo: 58, corinto: 46,
  tesalonica: 52, cronica: 13, ephesus: 49, efesus: 49, proverbio: 20, galasia: 48,
};
// Abbreviations heard (or written by speech-to-text) before a number: "1 Cor. 13:4", "Rom 12:9" (same as the PC)
const ABBREVIATIONS = {
  gen: 1, exo: 2, exod: 2, lev: 3, num: 4, deut: 5, josh: 6, judg: 7, huk: 7, sam: 9, kgs: 11, chr: 13, chron: 13,
  cron: 13, neh: 16, esth: 17, psa: 19, prov: 20, eccl: 21, jer: 24, lam: 25, ezek: 26, obad: 31, mic: 33, nah: 34,
  hab: 35, zeph: 36, zech: 38, mal: 39, matt: 40, mat: 40, mrk: 41, luk: 42, jhn: 43, rom: 45, cor: 46, kor: 46,
  gal: 48, eph: 49, efe: 49, phil: 50, fil: 50, col: 51, kol: 51, thess: 52, thes: 52, tes: 52, tim: 54, tit: 56,
  phlm: 57, heb: 58, jas: 59, pet: 60, ped: 60, rev: 66, apoc: 66, apok: 66,
};
// Before chapter and verse said without a book ("dun sa 12.9"), when the book was named a little earlier
const CONTEXT_CUES = new Set(['sa', 'ang', 'ng', 'yung', 'iyong', 'nung', 'po', 'ni', 'in', 'at', 'verse', 'talata',
  'basahin', 'tingnan', 'sabi', 'read', 'ayon']);
const NUMBERED = { 9: 2, 11: 2, 13: 2, 46: 2, 52: 2, 54: 2, 60: 2, 62: 3 };
const EVERYDAY_BOOK_WORDS = new Set(['gawa', 'awit', 'bilang', 'hukom', 'mangangaral', 'pahayag', 'hari', 'job', 'mark',
  'acts', 'numbers', 'judges', 'kings', 'james', 'juan', 'john', 'amos', 'joel', 'daniel']);
const NOT_BOOKS = new Set(['matao', 'tito', 'titos', 'roman', 'romas', 'lucas', 'lukas', 'marco', 'awitin', 'gawain',
  'gawin', 'kawikaan', 'hari', 'haring', 'amoy', 'amo', 'joel', 'jonas', 'mateo', 'judas', 'dinggin', 'galak', 'tita',
  'tila', 'pedro', 'lukso', 'mamaya', 'mamatay', 'romero', 'sabado', 'salamat']);

export const stripAccents = s => s.normalize('NFKD').replace(/\p{M}/gu, '');
const isAlpha = c => /[a-z]/.test(c || '');

// 'bentenotso' -> ['bente', 'otso'] (only when the whole word is number words, y/i/n/t joining letters allowed)
function segmentGlued(word) {
  if (word.length < 6 || NUMBER_WORDS.has(word)) return null;
  let best = null;
  const walk = (pos, parts) => {
    if (best) return;
    if (pos === word.length) {
      if (parts.length >= 2 && !(parts.length === 2 && parts[0] === parts[1])) best = parts.slice();
      return;
    }
    for (let end = word.length; end > pos; end--) {
      const piece = word.slice(pos, end);
      if (NUMBER_WORDS.has(piece)) {
        walk(end, [...parts, piece]);
        if ('yint'.includes(word[end] || '#') && end + 1 < word.length) walk(end + 1, [...parts, piece]);
      }
    }
  };
  walk(0, []);
  return best;
}

// Tokens: {k: 'w'|'n'|'p', v, s, e, info?}; number words become one number token
export function tokenize(text) {
  const low = stripAccents(text.toLowerCase()).replace(/[’‘]/g, "'");
  const raw = [];
  for (const m of low.matchAll(/\d+|[a-zñ]+(?:'[a-z]+)?|[:,.;!?–—-]/g)) {
    const tok = m[0], s = m.index, e = s + tok.length;
    if (isAlpha(tok[0]) && tok.includes("'")) {      // dalawampu't -> dalawampu + at
      const k = tok.indexOf("'"), head = tok.slice(0, k), tail = tok.slice(k + 1);
      raw.push({ k: 'w', v: head, s, e: s + head.length });
      raw.push({ k: 'w', v: tail === 't' ? 'at' : tail, s: s + head.length + 1, e });
      continue;
    }
    if ('-–—'.includes(tok) && raw.length && raw[raw.length - 1].k === 'w' && e < low.length && isAlpha(low[e])) continue;
    if (isAlpha(tok[0]) && !NUMBER_WORDS.has(tok)) {
      const parts = segmentGlued(tok);
      if (parts) {
        let pos = s;
        for (const p of parts) {
          let k = low.indexOf(p, pos);
          if (k < 0 || k + p.length > e) k = pos;
          raw.push({ k: 'w', v: p, s: k, e: k + p.length });
          pos = k + p.length;
        }
        continue;
      }
    }
    raw.push({ k: isAlpha(tok[0]) ? 'w' : (/^\d+$/.test(tok) ? 'n' : 'p'), v: tok, s, e });
  }
  return assembleNumbers(raw);
}

function assembleNumbers(raw) {
  const out = [];
  let cur = null;        // {value, s, e, words, part}
  let pending = [];
  const flush = () => {
    if (cur) {
      const systems = [...new Set(cur.words.filter(w => !CONNECT.has(w)).map(w => LANG_OF[w] || 'spanish_filipino'))];
      out.push({ k: 'n', v: cur.value, s: cur.s, e: cur.e,
        info: { words: cur.words, systems, compound: cur.words.filter(w => !CONNECT.has(w)).length > 1 } });
    }
    out.push(...pending);
    cur = null; pending = [];
  };
  for (const tok of raw) {
    if (tok.k === 'n') {
      flush();
      out.push({ k: 'n', v: parseInt(tok.v, 10), s: tok.s, e: tok.e, info: { words: [tok.v], systems: ['digits'], compound: false } });
      continue;
    }
    if (tok.k === 'p') { flush(); out.push(tok); continue; }
    const w = tok.v;
    if (CONNECT.has(w) && cur) { pending.push(tok); continue; }
    const joined = pending.map(p => p.v);
    const take = (value, part) => { cur = { value, s: cur.s, e: tok.e, words: [...cur.words, ...joined, w], part }; pending = []; };
    const start = (value, part) => { flush(); cur = { value, s: tok.s, e: tok.e, words: [w], part }; };
    if (TEEN_PREFIX.has(w)) {
      if (cur && cur.part === 'hundreds') take(cur.value + 10, 'teen'); else start(10, 'teen');
    } else if (has(ONES, w)) {
      const v = ONES[w];
      if (cur && cur.part === 'teen' && v < 10) take(cur.value + v, 'ones');
      else if (cur && cur.part === 'tens' && v < 10) take(cur.value + v, 'ones');
      else if (cur && cur.part === 'ones' && cur.value === 10 && v < 10 && joined[joined.length - 1] === 'y') take(10 + v, 'ones');
      else if (cur && cur.part === 'hundreds' && v < 100) take(cur.value + v, 'ones');
      else start(v, 'ones');
    } else if (has(TENS, w)) {
      if (cur && cur.part === 'hundreds') take(cur.value + TENS[w], 'tens'); else start(TENS[w], 'tens');
    } else if (has(HUNDREDS, w)) {
      if (cur && cur.part === 'ones' && cur.value >= 1 && cur.value <= 9 && !joined.length) take(cur.value * 100, 'hundreds');
      else start(100, 'hundreds');
    } else {
      flush();
      out.push(tok);
    }
  }
  flush();
  return out;
}

// A dash right after a number, then another number: "4-1"
const dashNumber = (toks, k) => k + 1 < toks.length && toks[k].k === 'p' && DASHES.has(toks[k].v) && toks[k + 1].k === 'n' && toks[k - 1]?.k === 'n';

function edits(a, b, limit = 2) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0)));
    prev = cur;
  }
  return prev[b.length];
}

const ORD_OFFSET = { i: 0, 1: 0, ii: 1, 2: 1, iii: 2, 3: 2 };

export class SpokenRefs {
  // books: [[tagalogName, englishName], ...] for book ids 1..66; index: Map "b:c:v" -> verse index
  constructor(books, index) {
    this.books = books;
    this.index = index;
    this.chapters = new Map();
    for (const key of index.keys()) {
      const [b, c] = key.split(':').map(Number);
      if (!this.chapters.has(b)) this.chapters.set(b, new Set());
      this.chapters.get(b).add(c);
    }
    const names = new Map(), numbered = new Map();
    const setDefault = (m, k, v) => { if (!m.has(k)) m.set(k, v); };
    books.forEach(([adb, eng], n) => {
      const book = n + 1;
      for (const full of [adb, eng]) {
        const words = stripAccents(full.toLowerCase()).split(/\s+/).filter(Boolean);
        if (words.length && has(ORD_OFFSET, words[0])) {
          const first = book - ORD_OFFSET[words[0]];
          setDefault(numbered, words.slice(1).join(' '), first);
          setDefault(names, words.slice(1).join(' '), first);
        } else setDefault(names, words.join(' '), book);
      }
    });
    for (const [name, book] of Object.entries(EXTRA_BOOK_NAMES)) {
      setDefault(names, name, book);
      if (NUMBERED[book]) setDefault(numbered, name, book);
    }
    this.baseNames = names;
    this.numberedBase = numbered;
    this.singleWords = new Map([...names].filter(([n]) => !n.includes(' ') && n.length >= 5));
    this.closeNames = [[...this.singleWords], [...this.singleWords].filter(([, b]) => NUMBERED[b])];   // all / numbered books
  }

  valid(b, c, v) { return this.index.has(`${b}:${c}:${v}`); }
  bookName(b) { return this.books[b - 1][0]; }

  bookAt(toks, k, fuzzy = true) {
    let ordinal = null, j = k;
    const t = toks[k];
    if (t.k === 'n' && t.v >= 1 && t.v <= 3 && !t.info.compound) { ordinal = t.v; j = k + 1; }
    else if (t.k === 'w' && has(ORDINAL_WORDS, t.v) && k + 1 < toks.length && toks[k + 1].k === 'w') { ordinal = ORDINAL_WORDS[t.v]; j = k + 1; }
    for (const start of (ordinal ? [j, k] : [k])) {
      for (const size of [4, 3, 2, 1]) {
        const words = toks.slice(start, start + size);
        if (words.length < size || words.some(w => w.k !== 'w')) continue;
        const key = words.map(w => w.v).join(' ');
        const book = (start === j && ordinal ? this.numberedBase : this.baseNames).get(key);
        if (book === undefined) continue;
        if (start === j && ordinal) {
          if (ordinal > (NUMBERED[book] || 0)) continue;
          return { book: book + ordinal - 1, after: start + size, span: [toks[k].s, words[words.length - 1].e], how: 'name' };
        }
        return { book, after: start + size, span: [words[0].s, words[words.length - 1].e], how: 'name' };
      }
    }
    for (const start of (ordinal ? [j, k] : [k])) {               // "Cor. 13:4", "1 Cor 13:4"
      const w = toks[start];
      if (!w || w.k !== 'w' || !has(ABBREVIATIONS, w.v)) continue;
      let after = start + 1;
      if (after < toks.length && toks[after].k === 'p' && toks[after].v === '.') after++;
      if (after < toks.length && toks[after].k === 'n') {
        const book = ABBREVIATIONS[w.v];
        if (start === j && ordinal) {
          if (ordinal > (NUMBERED[book] || 0)) continue;
          return { book: book + ordinal - 1, after, span: [toks[k].s, w.e], how: 'abbreviation' };
        }
        return { book, after, span: [w.s, w.e], how: 'abbreviation' };
      }
    }
    if (!fuzzy) return null;
    for (const start of (ordinal ? [j, k] : [k])) {               // "Purinto" / "unang Purinto", "Korintosis"
      const w = toks[start];
      if (!w || w.k !== 'w' || w.v.length < 5 || NOT_BOOKS.has(w.v) || NUMBER_WORDS.has(w.v)) continue;
      const book = this.closeBook(w.v, !!(ordinal && start === j));
      if (book === null) continue;
      if (start === j && ordinal) {
        if (ordinal > (NUMBERED[book] || 0)) continue;
        return { book: book + ordinal - 1, after: start + 1, span: [toks[k].s, w.e], how: 'close_spelling' };
      }
      return { book, after: start + 1, span: [w.s, w.e], how: 'close_spelling' };
    }
    return null;
  }

  // A book name heard with a small mistake ("Pilipus", "unang Purinto") or extra letters at the end ("Korintosis").
  // After "unang/ikalawang" only the numbered books are possible, so 2 mistakes are allowed there.
  closeBook(word, numberedOnly = false) {
    const limit = numberedOnly || word.length >= 8 ? 2 : 1;
    const names = this.closeNames[numberedOnly ? 1 : 0];
    let best = new Set(), bestD = limit + 1;
    for (const [name, book] of names) {
      const d = edits(word, name, limit);
      if (d < bestD) { best = new Set([book]); bestD = d; } else if (d === bestD) best.add(book);
    }
    if (bestD <= limit && best.size === 1) return [...best][0];
    const longer = new Set(names.filter(([n]) => n.length >= 6 && word.startsWith(n) && word.length <= n.length + 4).map(([, b]) => b));
    return longer.size === 1 ? [...longer][0] : null;
  }

  // Chapter and verse without a book at token k ("12.9", "15-2", "4 versikulo 31"): only after a cue word or at the
  // start of a sentence, not for amounts or times, and only when that verse exists in the book
  contextNumbers(text, toks, k, book) {
    const prev = k ? toks[k - 1] : null;
    if (prev && !(prev.k === 'p' || (prev.k === 'w' && (CONTEXT_CUES.has(prev.v) || CHAPTER_WORDS.has(prev.v))))) return null;
    const [first, j, label1] = this.number(toks, k, CHAPTER_WORDS);
    if (!first || (label1 === null && !(first.info.systems.length === 1 && first.info.systems[0] === 'digits'))) return null;
    let second, end, label2 = null;
    if (j < toks.length && toks[j].k === 'p' && (toks[j].v === ':' || toks[j].v === '.' || DASHES.has(toks[j].v)) &&
        j + 1 < toks.length && toks[j + 1].k === 'n' && toks[j].e === toks[j + 1].s && toks[j].s === first.e) {
      second = toks[j + 1]; end = j + 2;                       // "12.9" written together
    } else {
      [second, end, label2] = this.number(toks, j, VERSE_WORDS);
      if (!second || label2 === null) return null;            // two numbers alone ("13 at 9", "3, 2, 1") are not enough
    }
    const after = text.slice(second.e, second.e + 12).toLowerCase();
    if (/^\s*(%|percent|porsyento|am\b|pm\b|o'clock|dollars?|pesos?|na\s+lang)/.test(after)) return null;
    if (!this.valid(book, first.v, second.v)) return null;
    return [first, second, end, !!(label1 || label2)];
  }

  // Books named by a full name ("ng Roma"), for the context of a later "dun sa 12.9" (not everyday words)
  bookMentions(text) {
    const toks = tokenize(text), out = [];
    for (let k = 0; k < toks.length; k++) {
      if (toks[k].k !== 'w') continue;
      const b = this.bookAt(toks, k, false);
      if (b && b.how === 'name') {
        const said = stripAccents(text.slice(b.span[0], b.span[1]).toLowerCase()).split(/\s+/).filter(Boolean);
        if (said.length && !EVERYDAY_BOOK_WORDS.has(said[said.length - 1])) out.push(b.book);
      }
    }
    return out;
  }

  static skip(toks, k, allowed, most) {
    let n = 0;
    while (k < toks.length && n < most && (toks[k].k === 'w' || toks[k].k === 'p') && allowed.has(toks[k].v)) { k++; n++; }
    return k;
  }

  number(toks, k, labels) {
    let label = null;
    if (k < toks.length && toks[k].k === 'w' && labels.has(toks[k].v)) {
      label = toks[k].v; k++;
      k = SpokenRefs.skip(toks, k, new Set([...NUMBER_LABEL, ':', ',']), 2);
    }
    if (k < toks.length && toks[k].k === 'n') return [toks[k], k + 1, label];
    return [null, k, label];
  }

  rangeEnd(toks, k) {
    let j = SpokenRefs.skip(toks, k, new Set([',', 'at', 'and']), 1);
    if (j < toks.length && ((toks[j].k === 'w' && RANGE_WORDS.has(toks[j].v)) || (toks[j].k === 'p' && '-–—'.includes(toks[j].v)))) {
      j++;
      j = SpokenRefs.skip(toks, j, new Set([...VERSE_WORDS, 'sa']), 1);
      if (j < toks.length && toks[j].k === 'n') return [toks[j].v, j + 1];
    }
    return [null, k];
  }

  // Every reference in the text, in order (see spoken_refs.py detect() for the fields)
  detect(text, contextBook = null) {
    const toks = tokenize(text);
    const found = [], used = new Set(), books = new Map();
    for (let k = 0; k < toks.length; k++) if (toks[k].k === 'w' || toks[k].k === 'n') { const b = this.bookAt(toks, k); if (b) books.set(k, b); }
    const add = (book, chTok, vsTok, pattern, markers, [s, e], binfo, vsEnd = null) => {
      for (let i = s; i < e; i++) if (used.has(i)) return;
      const item = this.make(text, toks, book, chTok.v, vsTok ? vsTok.v : null, vsEnd, pattern, markers, s, e, binfo,
        vsTok ? [chTok, vsTok] : [chTok]);
      if (item) { for (let i = s; i < e; i++) used.add(i); found.push(item); }
    };
    const chapterOnly = [];
    const S1 = new Set([',', ':', 'sa', 'ang', 'the', 'in', 'ng']), S2 = new Set([':', ',', '.', 'at', 'and', 'y']);
    for (const k of [...books.keys()].sort((a, b) => a - b)) {
      const b = books.get(k);
      let j = SpokenRefs.skip(toks, b.after, S1, 2);
      const [chTok, jj, chLabel] = this.number(toks, j, CHAPTER_WORDS);
      j = jj;
      if (!chTok) continue;
      let j2 = SpokenRefs.skip(toks, j, S2, 2);
      if (dashNumber(toks, j) && this.valid(b.book, chTok.v, toks[j + 1].v)) j2 = j + 1;   // "Filipos 4-1" = 4:1
      const [vsTok, j3, vsLabel] = this.number(toks, j2, VERSE_WORDS);
      if (vsTok && (j2 === j || [':', ',', '.'].includes(toks[j2 - 1].v) || vsLabel || DASHES.has(toks[j2 - 1].v))) {
        const [end, j4] = this.rangeEnd(toks, j3);
        add(b.book, chTok, vsTok, 'book_chapter_verse', !!(chLabel || vsLabel), [k, j4], b, end);
      } else chapterOnly.push([b.book, chTok, !!chLabel, [k, j], b]);
    }
    const CV = new Set([...CHAPTER_WORDS, ...VERSE_WORDS]);
    const S3 = new Set([':', ',', '.', 'at', 'and', 'y', 'ng', 'of', 'sa', 'in']), S4 = new Set([...TO_BOOK, ',']);
    for (let k = 0; k < toks.length; k++) {
      if (used.has(k)) continue;
      const [first, j, label1] = this.number(toks, k, CV);
      if (!first || (label1 === null && toks[k].k !== 'n')) continue;
      let j2 = SpokenRefs.skip(toks, j, S3, 2);
      const dash = (label1 === null || CHAPTER_WORDS.has(label1)) && dashNumber(toks, j);
      if (dash) j2 = j + 1;                     // "4-1 ng Filipos" (checked below: the verse must exist)
      const labels2 = label1 === null || CHAPTER_WORDS.has(label1) ? VERSE_WORDS : CHAPTER_WORDS;
      const [second, j3a, label2] = this.number(toks, j2, labels2);
      if (!second || (label1 !== null && VERSE_WORDS.has(label1) && label2 === null)) continue;
      const [vsEnd, j3] = this.rangeEnd(toks, j3a);
      const j4 = SpokenRefs.skip(toks, j3, S4, 5);
      if (!books.has(j4)) continue;
      const b = books.get(j4);
      if (dash && !this.valid(b.book, first.v, second.v)) continue;
      if (label1 !== null && VERSE_WORDS.has(label1)) add(b.book, second, first, 'verse_chapter_book', true, [k, b.after], b);
      else add(b.book, first, second, 'chapter_verse_book', !!(label1 || label2), [k, b.after], b, vsEnd);
    }
    for (const [book, chTok, markers, span, info] of chapterOnly) add(book, chTok, null, 'book_chapter_verse', markers, span, info);
    if (contextBook !== null && this.chapters.has(contextBook)) {   // "dun sa 12.9": in the book named earlier
      for (let k = 0; k < toks.length; k++) {
        if (used.has(k) || used.has(k + 1) || used.has(k + 2)) continue;
        const hit = this.contextNumbers(text, toks, k, contextBook);
        if (hit) {
          const [chTok, vsTok, end, markers] = hit;
          add(contextBook, chTok, vsTok, 'chapter_verse_context', markers, [k, end],
            { book: contextBook, after: end, span: [toks[k].s, toks[k].s], how: 'context' });
        }
      }
    }
    found.sort((a, b) => a.start - b.start);
    return found;
  }

  make(text, toks, book, ch, vs, vsEnd, pattern, markers, s, e, binfo, numToks) {
    const start = toks[s].s, end = toks[e - 1].e, spoken = text.slice(start, end);
    const spokenBook = text.slice(binfo.span[0], binfo.span[1]);
    const chs = this.chapters.get(book) || new Set();
    const numbers = numToks.map(t => ({ value: t.v, words: t.info.words, systems: [...t.info.systems].sort() }));
    let alternatives = [], splitReading = false, chapterOnly = vs === null;
    if (chapterOnly) {
      if (chs.size === 1) { vs = ch; ch = 1; chapterOnly = false; }      // "Judas bente singko" = Jude 1:25
      else {
        const info = numToks[0].info;
        if (info.compound && ch >= 20 && ch % 10) alternatives.push([book, ch - ch % 10, ch % 10]);
        if (info.systems.length === 1 && info.systems[0] === 'digits' && ch >= 100) {
          const d = String(ch);
          for (let cut = 1; cut < d.length; cut++) alternatives.push([book, +d.slice(0, cut), +d.slice(cut)]);
        }
        alternatives = alternatives.filter(a => this.valid(...a));
        if (chs.has(ch) || !alternatives.length) {
          return { book, chapter: ch, verse: null, verse_end: null, ref: `${this.bookName(book)} ${ch}`, pattern, markers,
            spoken, spoken_book: spokenBook, book_match: binfo.how, numbers, start, end, valid: chs.has(ch),
            everyday: false, alternatives, chapter_only: true };
        }
        [, ch, vs] = alternatives.shift();                              // "John 316" -> 3:16
        splitReading = true;
      }
    }
    const valid = this.valid(book, ch, vs);
    for (const other of this.similarBooks(book)) if (this.valid(other, ch, vs)) alternatives.push([other, ch, vs]);
    if (!valid) alternatives = alternatives.filter(a => this.valid(...a));
    const bookWords = stripAccents(spokenBook.toLowerCase()).split(/\s+/).filter(Boolean);
    const everyday = !bookWords.length || EVERYDAY_BOOK_WORDS.has(bookWords[bookWords.length - 1])
      || ['close_spelling', 'abbreviation', 'context'].includes(binfo.how);
    const endV = vsEnd && vsEnd > vs && this.valid(book, ch, vsEnd) ? vsEnd : null;
    return { book, chapter: ch, verse: vs, verse_end: endV, ref: `${this.bookName(book)} ${ch}:${vs}${endV ? `-${endV}` : ''}`,
      pattern, markers, spoken, spoken_book: spokenBook, book_match: binfo.how, numbers, start, end, valid,
      everyday: everyday || splitReading, alternatives: alternatives.slice(0, 6), chapter_only: false, split_reading: splitReading };
  }

  similarBooks(book) {
    const out = [];
    for (const [first, n] of Object.entries(NUMBERED).map(([a, b]) => [+a, b])) {
      if (book >= first && book < first + n) for (let b = first; b < first + n; b++) if (b !== book) out.push(b);
    }
    if ([43, 62, 63, 64].includes(book)) for (const b of [43, 62, 63, 64]) if (b !== book && !out.includes(b)) out.push(b);
    for (const [a, b] of [[50, 57], [51, 50], [28, 29], [32, 43], [40, 41], [24, 23]]) {
      if (book === a) out.push(b); else if (book === b) out.push(a);
    }
    return out;
  }
}
