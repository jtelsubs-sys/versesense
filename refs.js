// Bible reference detection for VerseSense mobile (port of spoken_refs.py).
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
    const alt = [...names.keys()].sort((a, b) => b.length - a.length).map(esc).join('|');
    this.pattern = new RegExp(`\\b(${alt})\\s*,?\\s*(?:${CHAPTER_WORDS}\\s*)?(\\d{1,3})\\s*(?::|,|\\.|\\s)\\s*(?:${VERSE_WORDS}\\s*)?(\\d{1,3})\\b`, 'g');
    // typed lookup: "juan 3:16", "1 cor 13:4", "psalm 23 1"
    this.typedNames = [];
    for (const [name, book] of names) this.typedNames.push([normBook(name), book]);
    this.typedNames.sort((a, b) => a[0].length - b[0].length);
  }

  // Spoken references anywhere in a sentence -> [{index, said}]
  find(text) {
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

  // A typed reference like "Juan 3:16" -> verse index, or undefined
  typed(query) {
    const m = query.match(/^\s*(.+?)\s*(\d+)\s*[:.\s]\s*(\d+)\s*$/);
    if (!m) return undefined;
    const key = normBook(m[1] + ' ');
    if (!key) return undefined;
    const exact = this.typedNames.find(([n]) => n === key);
    const hit = exact || this.typedNames.find(([n]) => n.startsWith(key));
    return hit ? this.index.get(`${hit[1]}:${+m[2]}:${+m[3]}`) : undefined;
  }
}

function normBook(name) {
  return name.toLowerCase().replace('iii ', '3').replace('ii ', '2').replace(/^i /, '1').replace(/[^a-z0-9]/g, '');
}
