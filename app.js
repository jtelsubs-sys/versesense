// VerseSense mobile: screens, typed search and live listening.
import { Engine, normalizeTokens } from './engine.js';
import { OnDeviceListener } from './ondevice.js';
import { t, apply as applyLang, mountToggles, getLang } from './i18n.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const engine = new Engine();

// Words of the search (or of what was heard) marked inside the verse; the verse text itself is always from the Bible data
const STOP = new Set(normalizeTokens(
  'ang ng sa at ay mga na si ni kay ko mo niya nila namin natin kami kayo tayo siya sila ako ka ikaw ito iyan iyon yaon din rin ' +
  'ba po pa man nga kung o sapagkat sapagka ngunit datapuwa nguni nang kanila kaniya kanya ating aking iyong inyo ' +
  'the and of to a an in that is was he his him it be for they them their with as not but i you ye thee thou thy my me ' +
  'unto shall will have had are were by from on this which all who what so no or at we our us hath thine'));
function highlight(text, query) {
  const want = new Set(normalizeTokens(query || '').filter(w => w.length >= 3 && !STOP.has(w)));
  if (!want.size) return esc(text);
  return String(text).split(/([A-Za-zÀ-ÿñÑ'’-]+)/).map((part, k) =>
    k % 2 && normalizeTokens(part).some(w => want.has(w)) ? `<mark>${esc(part)}</mark>` : esc(part)).join('');
}
// Match kind -> badge (no percentages: only what can be checked)
const KIND_BADGE = { reference: ['kind_reference'], exact: ['kind_exact'], quote: ['kind_quote'], partial: ['kind_partial'], meaning: ['kind_meaning'],
                     related: ['kind_related'], maybe: ['kind_maybe'] };
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

// Safety net: if an old saved page screen got mixed with newer program files, reload once so they match
if (['#engine', '#mic-test', '#diag', '#view-history', '#new-session'].some(sel => !$(sel))) {
  let tried = false;
  try { tried = sessionStorage.getItem('vs-reloaded') === '1'; sessionStorage.setItem('vs-reloaded', '1'); } catch { /* ignore */ }
  if (!tried) { location.reload(); throw new Error('VerseSense: reloading to load matching files'); }
} else {
  try { sessionStorage.removeItem('vs-reloaded'); } catch { /* ignore */ }
}
// When an app update takes over, refresh once so every file comes from the same version
if (navigator.serviceWorker?.controller) {
  let refreshed = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!refreshed) { refreshed = true; location.reload(); } });
}

// ---------------- tabs ----------------
function showTab(name) {
  for (const v of ['search', 'listen', 'history']) {
    $(`#view-${v}`).hidden = v !== name;
    $(`#tab-${v}`).classList.toggle('on', v === name);
    $(`#tab-${v}`).setAttribute('aria-selected', String(v === name));
  }
  if (name === 'history') showHistoryList();
  if (name !== 'history') store.set('tab', name);
}
$('#tab-search').onclick = () => showTab('search');
$('#tab-listen').onclick = () => showTab('listen');
$('#tab-history').onclick = () => showTab('history');
// Seek / Listen / Discover cards on the home screen
document.addEventListener('click', e => {
  const go = e.target.closest && e.target.closest('[data-go]');
  if (!go) return;
  showTab(go.dataset.go);
  if (go.dataset.go === 'search') $('#q').focus();
});

// ---------------- loading ----------------
// text and note are keys from i18n.js (so they switch language too)
function setLoading(textKey, frac, noteKey) {
  $('#loading').hidden = false;
  $('#load-text').dataset.i18n = textKey; $('#load-text').textContent = t(textKey);
  $('#load-pct').textContent = frac == null ? '' : `${Math.round(frac * 100)}%`;
  $('#load-bar').style.width = `${Math.round((frac ?? 0) * 100)}%`;
  if (noteKey !== undefined) { $('#load-note').dataset.i18n = noteKey; $('#load-note').textContent = t(noteKey); }
}

async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  setLoading('load_bible', 0);
  try {
    await engine.load(f => setLoading('load_bible', f));
  } catch (e) {
    setLoading('load_fail', 0, 'load_fail');
    return;
  }
  setLoading('load_model', 0, 'load_model_note');
  if ($('#q').value.trim()) runSearch($('#q').value);
  try {
    await engine.loadModel(f => setLoading('load_model', f));
    $('#loading').hidden = true;
    if ($('#q').value.trim()) runSearch($('#q').value);
  } catch (e) {
    setLoading('load_model_fail', 0, 'load_model_fail_note');
  }
}

// ---------------- typed search ----------------
let seq = 0, timer;
async function runSearch(q) {
  if (!q.trim() || !engine.ready) return;
  const my = ++seq;
  const t0 = performance.now();
  $('#status').textContent = t('searching');
  let r;
  try { r = await engine.search(q); } catch (e) {
    console.error('VerseSense search failed', e);
    if (my === seq) { $('#status').textContent = t('search_error'); $('#results').innerHTML = ''; }
    return;
  }
  if (my !== seq) return;
  const ms = Math.round(performance.now() - t0);
  const mode = engine.modelReady ? '' : t('keyword_only');
  const same = (r.reference ? t('ref_found', { n: r.reference }) : '') + (r.rare ? t('rare_found', { n: r.rare }) : '') + (r.same > 1 ? t('same', { n: r.same }) : '');
  $('#status').textContent = r.results.length ? `${same}${ms} ms${mode}` : t('none');
  $('#results').innerHTML = r.results.map((v, n) => cardHtml(v, { best: (n === 0 && !r.reference) || !!v.rare,
    badge: v.rare ? ['rare', { w: v.rare }] : KIND_BADGE[v.kind], mark: r.reference ? '' : q })).join('');
}

// badge: [key, vars] from i18n.js (what kind of match it is); mark: words to highlight
function cardHtml(v, { best = false, extra = '', badge = null, mark = '' } = {}) {
  const [bk, bv] = badge || [];
  const b = bk ? `<span class="badge${bk.startsWith('st_') ? ` st-${bk.slice(3)}` : ''}" ${i18nAttrs(bk, bv)}>${esc(t(bk, bv))}</span>` : '';
  return `
  <div class="card ${best ? 'best' : ''}" data-id="${v.id}">
    <div class="head"><span class="ref">${esc(v.ref)}</span><span class="eng">${esc(v.eng_ref)}</span>
      ${b}</div>
    <p class="text">${highlight(v.adb, mark)}</p>
    <p class="kjv">KJV: ${highlight(v.kjv, mark)}</p>
    ${extra}
    <div class="actions">
      <button class="ghost" data-act="copy" data-i18n="copy">${t('copy')}</button>
      <button class="ghost" data-act="ctx" data-i18n="context">${t('context')}</button>
      <button class="ghost" data-act="kjv" data-i18n="english">${t('english')}</button>
    </div>
  </div>`;
}

$('#search-form').addEventListener('submit', e => { e.preventDefault(); clearTimeout(timer); $('#q').blur(); runSearch($('#q').value); });
$('#q').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => runSearch($('#q').value), 500); });
$('#results').addEventListener('click', e => {
  const chip = e.target.closest('.chip');
  if (chip) { $('#q').value = chip.textContent; runSearch(chip.textContent); }
});

// Card buttons (both screens)
document.addEventListener('click', async e => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const card = b.closest('.card');
  const act = b.dataset.act;
  if (act === 'kjv') card.classList.toggle('show-kjv');
  else if (act === 'copy' || act === 'copy-alt') {
    const box = act === 'copy' ? card : b.closest('.alt');
    const text = `${box.querySelector('.ref, .alt-ref').textContent} — ${box.querySelector('.text, .alt-text').textContent}`;
    try { await navigator.clipboard.writeText(text); b.textContent = t('copied'); }
    catch { const r = document.createRange(); r.selectNodeContents(box.querySelector('.text, .alt-text')); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = t('selected'); }
    setTimeout(() => { b.textContent = t('copy'); }, 1500);
  } else if (act === 'ctx') {
    const open = card.querySelector('.ctx');
    if (open) { open.remove(); return; }
    const div = document.createElement('div');
    div.className = 'ctx';
    div.innerHTML = engine.context(+card.dataset.id).map(v => `<p><sup>${v.verse}</sup><span class="${v.current ? 'cur' : ''}">${esc(v.adb)}</span></p>`).join('');
    card.querySelector('.actions').before(div);
  }
});

// ---------------- live listening ----------------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const MAYBE_MIN_SCORE = 0.93;           // "Maybe" suggestions: at least this score...
const MAYBE_MIN_LEAD = 0.04;            // ...and this far ahead of the next-best verse
const MIN_WORDS = 3;                    // phrases this long or longer are checked for quotes/paraphrases
// Everyday filler words: a short phrase made mostly of these ("wait lang po", "ready na ba kayo") is just talk
const FILLER = new Set('po opo lang naman ba na yung nga sige okay ok yes oo hindi wait ready sorry teka ano eh ah uh um kasi din rin pala talaga diba ha hm hmm yeah yup nope mm'.split(' '));
const fillerHeavy = q => { const w = q.toLowerCase().split(/\s+/).map(x => x.replace(/[.,!?;:"']/g, '')).filter(Boolean); return w.length < 8 && w.filter(x => FILLER.has(x)).length * 2 >= w.length; };
const REPEAT_WINDOW = 10 * 60 * 1000;   // same verse again within 10 min: move its card up, no duplicate
const live = { on: false, rec: null, hadAudio: false, restarts: 0, lastError: '', prev: '', prevHits: new Set(), verifying: [], ctxBook: null, recent: new Map(), lastBump: new Map(), carded: new Map(), queue: Promise.resolve(), wake: null };

$('#lang').value = store.get('lang', 'fil-PH');
$('#sens').value = store.get('sens', '0.955');
if (!$('#sens').value) $('#sens').value = '0.955';   // an older saved setting that no longer exists
$('#lang').onchange = () => { store.set('lang', $('#lang').value); if (live.on) stopListening(); };
$('#sens').onchange = () => store.set('sens', $('#sens').value);
if (!SR && !navigator.mediaDevices?.getUserMedia) { $('#listen-unsupported').hidden = false; $('#mic').disabled = true; }

// ---- which speech-to-text to use ----
// "phone": the phone's own speech service (fast, needs internet)
// "standard"/"accurate": Whisper running on the phone itself (works anywhere, offline, slower)
$('#engine').value = store.get('engine', 'auto');
$('#engine').onchange = () => { store.set('engine', $('#engine').value); if (live.on) { stopListening(); } explainEngine(); };
function chosenEngine() {
  const v = $('#engine').value;
  if (v !== 'auto') return v;
  return SR ? 'phone' : 'standard';
}
function explainEngine() {
  const e = chosenEngine();
  $('#engine-note').textContent = e === 'phone' ? t('note_phone') : t('note_device', { size: t('size_' + e) });
}
const ondev = new OnDeviceListener({
  t,
  onText: text => { live.queue = live.queue.then(() => processPhrase(text)).catch(() => {}); },
  onStatus: msg => diag(msg),
  onLevel: lv => { $('#mic-meter').style.width = `${Math.round(lv * 100)}%`; },
});

// Clear, phone-specific help when the microphone or speech recognition is blocked
function showMicHelp(kind) {
  const box = $('#mic-help');
  box.dataset.i18nHtml = kind === 'network' ? 'help_net' : 'help_blocked';
  box.innerHTML = t(box.dataset.i18nHtml);
  box.hidden = false;
  box.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

$('#mic').onclick = () => {
  if (live.on) { stopListening(); return; }
  const engine = chosenEngine();
  if (engine === 'phone') startListening(true); else startOnDevice(engine);
};

async function startOnDevice(model) {
  $('#mic-help').hidden = true;
  live.on = true; live.mode = 'ondevice';
  $('#mic').classList.add('on'); $('#mic').setAttribute('aria-pressed', 'true');
  setMicLabel('stop_listening');
  $('#heard-now').hidden = false; $('#interim').textContent = t('listening_device');
  navigator.wakeLock?.request('screen').then(w => { live.wake = w; }).catch(() => {});
  try {
    await ondev.start({ model, language: $('#lang').value === 'en-US' ? 'english' : 'tagalog' });
  } catch (err) {
    stopListening();
    diag(t('st_mic_fail', { e: err.name || err }));
    if (err.name === 'NotAllowedError') showMicHelp('mic');
  }
}

// Small status line under the button: what the phone's speech recognition is actually doing
function diag(msg) {
  const el = $('#diag');
  el.hidden = false;
  el.textContent = msg;
}

function startListening(fromTap = true) {
  if (!SR) return;
  $('#mic-help').hidden = true;
  live.on = true; live.mode = 'phone';
  $('#mic').classList.add('on'); $('#mic').setAttribute('aria-pressed', 'true');
  setMicLabel('stop_listening');
  $('#heard-now').hidden = false; $('#interim').textContent = t('listening');
  navigator.wakeLock?.request('screen').then(w => { live.wake = w; }).catch(() => {});
  if (fromTap) { live.hadAudio = false; live.restarts = 0; }
  const rec = new SR();
  rec.lang = $('#lang').value;
  rec.continuous = true;
  rec.interimResults = true;
  rec.onstart = () => diag(t('st_started', { l: rec.lang }));
  rec.onaudiostart = () => { live.hadAudio = true; diag(t('st_mic_on')); };
  rec.onspeechstart = () => diag(t('st_hearing'));
  rec.onresult = e => {
    let interim = '';
    for (let k = e.resultIndex; k < e.results.length; k++) {
      const r = e.results[k];
      if (r.isFinal) {
        const text = r[0].transcript.trim();
        // Some Android phones send the same finished phrase again: skip it if just heard (within 8 seconds)
        const same = live.lastFinal && Date.now() - live.lastFinal.at < 8000 &&
          live.lastFinal.text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        if (text && !same) {
          live.lastFinal = { text, at: Date.now() };
          live.queue = live.queue.then(() => processPhrase(text)).catch(() => {});
        }
      }
      else interim += r[0].transcript;
    }
    $('#interim').textContent = interim || t('listening');
    diag(t('st_words'));
  };
  rec.onerror = e => {
    live.lastError = e.error;
    if (e.error === 'no-speech' || e.error === 'aborted') return;  // silence or our own stop: keep going
    if ((e.error === 'not-allowed' || e.error === 'service-not-allowed') && live.hadAudio && !fromTap) {
      // Some phones won't restart listening after a pause without a new tap. Not a permission problem.
      diag(t('st_paused'));
      stopListening();
      return;
    }
    diag(t('st_stopped', { e: e.error + (e.message ? ` (${e.message})` : '') }));
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') {
      logLine(t('log_stopped', { e: e.error }), 'sys');
      stopListening();
      showMicHelp('blocked');
    } else if (e.error === 'network') {
      logLine(t('log_net'), 'sys');
      stopListening();
      showMicHelp('network');
    }
  };
  rec.onend = () => {
    if (!live.on) return;
    // The phone ends listening after a pause; start again (some phones refuse without a tap: handled in onerror)
    if (++live.restarts > 50) { diag(t('st_restarts')); stopListening(); return; }
    setTimeout(() => { if (live.on) startListening(false); }, 300);
  };
  live.rec = rec;
  try { rec.start(); }
  catch (err) { diag(t('st_cant_start', { e: err.name || err })); stopListening(); }
}

// "Test microphone": checks the microphone itself, separately from speech recognition
$('#mic-test').onclick = async () => {
  const out = $('#mic-test-result');
  out.hidden = false;
  if (!navigator.mediaDevices?.getUserMedia) { out.textContent = t('mt_nobrowser'); return; }
  out.textContent = t('mt_testing');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (err) {
    const why = { NotAllowedError: t('mt_blocked'), NotFoundError: t('mt_nomic'), NotReadableError: t('mt_busy') }[err.name] || err.name;
    out.textContent = t('mt_failed', { why });
    if (err.name === 'NotAllowedError') showMicHelp('blocked');
    return;
  }
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const an = ctx.createAnalyser(); an.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Float32Array(an.fftSize);
  let peak = 0;
  const t0 = performance.now();
  await new Promise(done => {
    const tick = () => {
      an.getFloatTimeDomainData(buf);
      let sum = 0; for (const x of buf) sum += x * x;
      const level = Math.min(1, Math.sqrt(sum / buf.length) * 12);
      peak = Math.max(peak, level);
      $('#mic-meter').style.width = `${Math.round(level * 100)}%`;
      if (performance.now() - t0 < 4000) requestAnimationFrame(tick); else done();
    };
    tick();
  });
  stream.getTracks().forEach(t => t.stop()); ctx.close();
  $('#mic-meter').style.width = '0%';
  out.textContent = peak > 0.05 ? t('mt_ok') + t(SR ? 'mt_ok_sr' : 'mt_ok_nosr') : t('mt_silent');
};

function stopListening() {
  live.on = false;
  if (live.mode === 'ondevice') ondev.stop();
  try { live.rec?.stop(); } catch { /* ignore */ }
  live.wake?.release?.().catch(() => {});
  $('#mic').classList.remove('on'); $('#mic').setAttribute('aria-pressed', 'false');
  setMicLabel('start_listening');
  $('#heard-now').hidden = true;
}
function setMicLabel(key) { $('#mic-label').dataset.i18n = key; $('#mic-label').textContent = t(key); }

// Newest line at the top (default) or the bottom, kept on this phone
let newestTop = store.get('hears-order', 'top') !== 'bottom';
function showOrder() { const b = $('#order-btn'); b.dataset.i18n = newestTop ? 'order_top' : 'order_bottom'; b.textContent = t(b.dataset.i18n); }
$('#order-btn').onclick = () => {
  newestTop = !newestTop; store.set('hears-order', newestTop ? 'top' : 'bottom');
  const box = $('#transcript'); [...box.children].reverse().forEach(p => box.append(p));
  showOrder();
};
showOrder();
function logLine(text, cls = '') {
  const box = $('#transcript');
  const p = document.createElement('p');
  if (cls) p.className = cls;
  p.innerHTML = `<span class="t">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>`;
  p.append(document.createTextNode(text));
  if (newestTop) box.prepend(p); else box.append(p);
  if (!cls) { session.transcript.push({ time: clock(), text }); saveSession(); }
  return p;
}

const words = s => s.split(/\s+/).filter(Boolean).length;
// Words a preacher says right before quoting: "sinasabi ngayon,", "sabi niya,", "sabi ni Pablo,", "nakasulat", "it says"
const LEAD_IN = /\b(?:sinasabi|sinabi|sabi|nakasulat|isinulat|winika|wika|it says|says|said|it is written|written)\b(?:\s+(?:niya|nya|ni\s+\S+|ng\s+(?:panginoon|dios|diyos|biblia|kasulatan)|po|ngayon|dito|doon|dyan|diyan|na|nga|rin|din|daw|raw|that|here|there)\b)*\s*[,:;]?\s*/gi;
function afterLeadIn(text) {
  let end = -1;
  for (const m of text.matchAll(LEAD_IN)) end = m.index + m[0].length;
  if (end < 0) return '';
  const rest = text.slice(end).replace(/^[\s,.:;"'“”‘’]+|[\s,.:;"'“”‘’]+$/g, '');
  return words(rest) >= MIN_WORDS && rest !== text.trim() ? rest : '';
}
const recentlyShown = i => Date.now() - (live.recent.get(i) || 0) < REPEAT_WINDOW;
const hasCard = i => Date.now() - (live.carded.get(i) || 0) < REPEAT_WINDOW;   // shown on a card of its own, not just "also"

async function processPhrase(text) {
  if (!engine.ready || !text.trim()) return;
  const line = logLine(text);
  const hits = new Set();
  const need = +$('#sens').value;
  if (words(text) < 2) {   // a single word: only a rare word can mean a verse
    rareWords(text, hits, line);
    live.prev = text;
    live.prevHits = hits;
    return;
  }

  // 1) spoken references: "Juan 3:16", "Singko, bente otso ng Mateo", "John chapter three verse sixteen"
  //    Each one is then checked with the words that follow (Possible reference -> Reference confirmed).
  //    "Dun sa 12.9" (no book): read in the book named in the last 10 minutes. That book is only a guess (the
  //    speaker may have moved on), so no card shows until the words read after it are that verse.
  const named = engine.refs.spoken.bookMentions(`${live.prev} ${text}`);
  if (named.length) live.ctxBook = { book: named[named.length - 1], at: Date.now() };
  const ctx = live.ctxBook && Date.now() - live.ctxBook.at < CONTEXT_BOOK_MS ? live.ctxBook.book : null;
  const own = engine.refs.find(text, ctx);
  feedVerifications(own.length ? text.slice(0, own[0].start) : text, own.length > 0);
  const offset = live.prev.length + 1;     // where this phrase starts in "previous + this"
  for (const r of engine.refs.find(`${live.prev} ${text}`, ctx)) {
    if (r.end <= offset) continue;           // all in the previous phrase: already handled there (as on the PC)
    if (!(r.weak && (r.bookMatch === 'name' || r.bookMatch === 'learned'))) live.ctxBook = { book: r.book, at: Date.now() };   // not "ako bilang isang"
    hits.add(r.index);
    if (live.prevHits.has(r.index)) continue;
    const mine = own.find(o => o.index === r.index);      // said in this phrase: the words after it count too
    if (r.bookMatch === 'context') { startVerification(r, mine ? text.slice(mine.start) : '', line); continue; }
    suggest(r.index, { heard: r.said, badge: ['st_possible'], how: 'reference', line });
    startVerification(r, mine ? text.slice(mine.start) : '');
  }

  // 2) quotes and paraphrases: this phrase alone, and joined with the previous one
  if (engine.modelReady) {
    // Also try only the words after a lead-in ("Kaya sinasabi ngayon, bayang masikap sa mabuting gawa"):
    // the lead-in words are not Scripture and pull the match away from the verse being quoted.
    const tries = [text, afterLeadIn(text), live.prev ? `${live.prev} ${text}` : ''].filter(q => q && words(q) >= MIN_WORDS && !fillerHeavy(q));
    let best = null, repeat = null;
    for (const q of tries) {
      const ranked = await engine.rank(q, 15);
      for (const r of ranked) if (r.score >= need - 0.03) hits.add(r.i);
      const top = ranked[0];
      if (!top || live.prevHits.has(top.i)) continue;
      // Short everyday phrases look like many verses: they count only if they (almost) quote the verse or share
      // 2+ distinctive Bible words with it (judged by the newest phrase, like the score bar)
      // (also the words after a lead-in when short, and longer phrases that are nearly all talk)
      if ((words(text) < 8 || (q === afterLeadIn(text) && words(q) < 8) || engine.contentWords(text) < 3)
          && !engine.shortPhraseFits(q, top.i)) continue;
      // "Maybe": a misheard quote scores lower, but one verse still stands clearly ahead of the rest.
      // Only for the newest phrase on its own, and not in Strict mode.
      const lead = top.score - (ranked[1]?.score ?? 0);
      const maybe = top.score < need && q === text && +$('#sens').value < 0.98 && words(text) >= 4
        && top.score >= MAYBE_MIN_SCORE && lead >= MAYBE_MIN_LEAD;
      if (top.score < need && !maybe) continue;
      // A verse listed only under "also" on another card gets its own card once it is quoted word for word
      if (recentlyShown(top.i) && (hasCard(top.i) || !engine.quotes(q, top.i))) { if (!repeat || top.score > repeat.score) repeat = { ...top, q }; }
      else if (!best || top.score > best.score) best = { ...top, q, ranked, maybe };
    }
    if (best) {
      const also = best.maybe ? [] : best.ranked.filter(r => r.i !== best.i && r.score >= best.score - 0.025 && r.score >= need - 0.03).slice(0, 10);
      also.forEach(r => hits.add(r.i));
      // A likely quotation when a long run of the heard words is in the verse word for word; otherwise similar meaning
      const qt = normalizeTokens(best.q);
      const how = best.maybe ? 'maybe' : qt.length >= 2 && engine._longestRun(qt, best.i) === qt.length ? 'exact'
        : engine.quotes(best.q, best.i) ? 'quote' : 'meaning';
      if (how === 'exact' || how === 'quote') otherVerseQuoted(best.i);
      suggest(best.i, { heard: best.q, score: best.score, also, line, how, badge: KIND_BADGE[how], maybe: best.maybe });
    } else if (repeat) bump(repeat.i, line);
    else if (words(text) >= 2 && words(text) < 5 && !fillerHeavy(text)) {
      // 3) Short famous phrases ("Jesus wept", "Pray without ceasing"): only when the words appear
      //    word for word in a few verses, so everyday short chatter can't trigger anything.
      const exact = engine.shortPhraseVerses(text).filter(i => !live.prevHits.has(i));
      exact.forEach(i => hits.add(i));
      if (exact.length) {
        if (exact.every(i => recentlyShown(i))) bump(exact[0], line);
        else suggest(exact[0], { heard: text, badge: ['exact'], how: 'exact', also: exact.slice(1).map(i => ({ i, score: null })), line });
      }
    }
  }
  // 4) Rare words: a distinctive word found in only 1-3 verses ("mangaglingkuran" -> Galacia 5:13)
  rareWords(text, hits, line);
  live.prev = text;
  live.prevHits = hits;
}

// Everyday words can be rare in the Bible too ("everyone"), so on the phone a rare word shows its verse only
// when the phrase is (nearly) just that word, or two rare words point to the same verse.
// (The PC version can check longer phrases with its accurate model; the phone can't, so it stays careful.)
const RARE_SAID_ALONE = 3;
function rareWords(text, hits, line) {
  const strict = +$('#sens').value >= 0.98;
  const alone = words(text) <= RARE_SAID_ALONE;
  const pick = engine.rareHits(text, { near: !strict, onlyUnique: strict })
    .filter(r => !hits.has(r.i) && !live.prevHits.has(r.i) && (alone || r.words.length >= 2));
  if (!pick.length) return;
  pick.forEach(r => hits.add(r.i));
  if (pick.every(r => recentlyShown(r.i))) { bump(pick[0].i, line); return; }
  suggest(pick[0].i, { heard: text, how: 'rare', badge: ['rare', { w: pick[0].word }],
                       also: pick.slice(1, 6).map(r => ({ i: r.i, score: null })), line });
}

function suggest(i, { heard, score = null, badge = null, how = 'quote', also = [], line, maybe = false }) {
  // Already shown: bring it back. But a verse only listed under "also" gets its own card when cited or quoted.
  const sure = ['reference', 'exact', 'quote', 'rare'].includes(how);
  if (recentlyShown(i) && (hasCard(i) || !sure)) { bump(i, line); return; }
  const now = Date.now();
  live.carded.set(i, now);
  for (const j of [i, ...also.map(a => a.i)]) { live.recent.set(j, now); live.lastBump.set(j, now); }
  const v = engine.verse(i, score);
  const alsoHtml = !also.length ? '' : `
    <div class="also"><div class="also-title" ${i18nAttrs('also', { n: also.length })}>${esc(t('also', { n: also.length }))}</div>
    ${also.map(a => { const x = engine.verse(a.i, a.score); return `
      <div class="alt"><div class="head"><span class="alt-ref">${esc(x.ref)}</span><span class="eng">${esc(x.eng_ref)}</span>
<button class="ghost" data-act="copy-alt" data-i18n="copy" style="margin-left:auto;padding:1px 9px;font-size:12px">${t('copy')}</button></div>
        <p class="alt-text">${highlight(x.adb, heard)}</p><p class="kjv">KJV: ${highlight(x.kjv, heard)}</p></div>`; }).join('')}</div>`;
  const extra = `<div class="heard" ${i18nAttrs('heard', { t: heard })}>${esc(t('heard', { t: heard }))}</div><div class="again meta" hidden></div>${alsoHtml}`;
  const box = $('#suggestions');
  if (box.querySelector('.empty')) box.innerHTML = '';
  box.querySelectorAll('.card.new').forEach(c => c.classList.remove('new'));
  box.insertAdjacentHTML('afterbegin', cardHtml(v, { extra, badge: badge ?? KIND_BADGE[how], mark: how === 'reference' ? '' : heard }));
  const card = box.firstElementChild;
  if (maybe) card.classList.add('maybe');
  card.dataset.ids = [i, ...also.map(a => a.i)].join(' ');
  card.classList.add('new');
  line?.classList.add('hit');
  navigator.vibrate?.(40);
  session.verses.push({ i, ref: v.ref, eng_ref: v.eng_ref, adb: v.adb, kjv: v.kjv, heard, how, time: clock(),
                        also: also.map(a => engine.verse(a.i, null).ref) });
  saveSession();
}

// ---------- checking a spoken reference with the words that follow (same rules as the PC's verify.py) ----------
const VERIFY_PHRASES = 6, VERIFY_MS = 75000, CONTEXT_BOOK_MS = 600000;
function strength(ev) {
  if (!ev) return null;
  const { run, heard, coverage, shared } = ev;
  if (run >= 7 || (run >= 4 && run >= 0.4 * Math.max(1, heard)) || (run >= 3 && (coverage >= 0.5 || heard <= 4))) return 'strong';
  return shared >= 2 || run >= 3 ? 'partial' : null;
}
function startVerification(r, after, hiddenLine = null) {
  if (live.verifying.some(v => v.i === r.index)) return;
  const card = hiddenLine ? null : document.querySelector(`#suggestions .card[data-ids~="${r.index}"]`);
  if (!card && !hiddenLine) return;
  // hidden: "dun sa 12.9" in the book named earlier, followed without a card until its words are read
  const v = { i: r.index, card, heard: '', phrases: 0, until: Date.now() + VERIFY_MS, status: 'possible',
              hidden: hiddenLine ? { said: r.said, line: hiddenLine } : null };
  if (card) card.dataset.status = 'possible';
  live.verifying.push(v);
  // the reference and the reading in one phrase: "Juan 3:16, sapagka't gayon na lamang..."
  const rest = after ? after.replace(r.said, '') : '';
  if (rest.trim()) feedOne(v, rest, false);
}
function feedVerifications(text, closing) {
  const now = Date.now();
  for (const v of [...live.verifying]) {
    if (text.trim()) feedOne(v, text, true);
    if (closing || v.phrases >= VERIFY_PHRASES || now > v.until) endVerification(v);
  }
}
function feedOne(v, text, counts) {
  v.heard = `${v.heard} ${text}`.trim();
  if (counts) v.phrases++;
  const ev = engine.evidence(v.heard, v.i);
  const s = strength(ev);
  if (v.hidden) {                                   // shown only once the verse itself is read
    if (s !== 'strong') return;
    suggest(v.i, { heard: v.hidden.said, badge: ['st_possible'], how: 'reference', line: v.hidden.line });
    v.card = document.querySelector(`#suggestions .card[data-ids~="${v.i}"]`);
    v.hidden = null;
    if (!v.card) { endVerification(v); return; }
  }
  if (s === 'strong') { setStatus(v, 'confirmed', ev.tr); endVerification(v); }
  else if (s === 'partial' && v.status === 'possible') setStatus(v, 'verifying');
}
function endVerification(v) {
  live.verifying = live.verifying.filter(x => x !== v);
  if (v.status === 'verifying') setStatus(v, 'uncertain');
}
// The words that followed a reference match a different verse (quoted word for word): needs review
function otherVerseQuoted(i) {
  for (const v of [...live.verifying]) {
    if (v.i === i) continue;
    if (v.hidden) { endVerification(v); continue; }        // a guess with no card: another verse is read, drop it
    const ev = engine.evidence(v.heard, v.i);
    if (strength(ev) === 'strong') continue;
    setStatus(v, 'review', null, engine.verse(i, null).ref);
    endVerification(v);
  }
}
function setStatus(v, status, tr = null, other = null) {
  v.status = status;
  const card = v.card;
  card.dataset.status = status;
  const badge = card.querySelector('.head .badge');
  if (badge) {
    badge.className = `badge st-${status}`;
    badge.dataset.i18n = `st_${status}`; delete badge.dataset.i18nVars;
    badge.textContent = t(`st_${status}`);
  }
  let note = card.querySelector('.st-note');
  if (!note) { card.querySelector('.heard')?.insertAdjacentHTML('afterend', '<div class="st-note"></div>'); note = card.querySelector('.st-note'); }
  const [key, vars] = status === 'confirmed' ? ['st_note_tr', { tr: tr === 'KJV' ? 'KJV' : 'Ang Dating Biblia' }]
    : status === 'review' ? ['st_note_match', { r: other }] : status === 'uncertain' ? ['st_note_some', null] : [null, null];
  if (note) {
    note.className = `st-note${status === 'review' || status === 'uncertain' ? ' warn' : ''}`;
    note.hidden = !key;
    if (key) { note.dataset.i18n = key; note.dataset.i18nVars = JSON.stringify(vars || {}); note.textContent = t(key, vars || {}); }
  }
  const rec = session.verses.find(x => x.i === v.i && x.how === 'reference');
  if (rec) { rec.status = status; if (other) rec.matches = other; saveSession(); }
}

function bump(i, line) {
  if (live.verifying.some(v => v.i === i)) return;   // the verse being read after its reference: not "heard again"
  if (Date.now() - (live.lastBump.get(i) || 0) < 10000) return;
  live.lastBump.set(i, Date.now());
  const card = document.querySelector(`#suggestions .card[data-ids~="${i}"]`);
  if (!card) return;
  card.dataset.times = (+card.dataset.times || 1) + 1;
  const again = card.querySelector('.again');
  again.hidden = false;
  again.dataset.i18n = 'heard_again'; again.dataset.i18nVars = JSON.stringify({ n: card.dataset.times });
  again.textContent = t('heard_again', { n: card.dataset.times });
  const rec = session.verses.find(x => card.dataset.ids.split(' ').includes(String(x.i)));
  if (rec) { rec.again = (rec.again || 0) + 1; saveSession(); }
  document.querySelectorAll('#suggestions .card.new').forEach(c => c.classList.remove('new'));
  $('#suggestions').prepend(card);
  void card.offsetWidth;
  card.classList.add('new');
  line?.classList.add('hit');
}

// ---------------- sessions and history (kept on this phone) ----------------
const SESS_KEY = 'vs-sessions', MAX_SESSIONS = 60;
const clock = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const newSession = () => ({ id: Date.now().toString(36), started: Date.now(), verses: [], transcript: [] });
let session = newSession();
function loadSessions() { try { return JSON.parse(localStorage.getItem(SESS_KEY) || '[]'); } catch { return []; } }
function saveSession() {
  if (!session.verses.length && !session.transcript.length) return;   // nothing happened: don't keep it
  const list = loadSessions().filter(x => x.id !== session.id);
  list.unshift(session);
  try { localStorage.setItem(SESS_KEY, JSON.stringify(list.slice(0, MAX_SESSIONS))); } catch { /* storage full or blocked */ }
}
function i18nAttrs(key, vars) { return `data-i18n="${key}" data-i18n-vars='${esc(JSON.stringify(vars || {}))}'`; }

// New session: the current one is already saved in History; start with an empty screen
$('#new-session').onclick = () => {
  saveSession();
  session = newSession();
  live.prev = ''; live.prevHits = new Set(); live.verifying = []; live.ctxBook = null; live.recent.clear(); live.lastBump.clear(); live.carded.clear();
  $('#suggestions').innerHTML = `<div class="empty" data-i18n="empty_suggest">${esc(t('empty_suggest'))}</div>`;
  $('#transcript').innerHTML = '';
  const toast = $('#toast'); toast.textContent = t('session_saved'); toast.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { toast.hidden = true; }, 4000);
};

let viewing = null;   // the history session being viewed, or null for the list
function when(ms) {
  return new Date(ms).toLocaleString(getLang() === 'tl' ? 'fil-PH' : 'en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
function showHistoryList() {
  viewing = null;
  const list = loadSessions();
  $('#history').innerHTML = !list.length ? `<div class="empty">${esc(t('hist_empty'))}</div>` : list.map(x => `
    <button class="card session" data-sid="${esc(x.id)}">
      <div class="head"><span class="ref">${esc(when(x.started))}</span>
        ${x.id === session.id ? `<span class="eng">${esc(t('hist_now'))}</span>` : ''}
        <span class="badge">${esc(t('hist_verses', { n: x.verses.length }))}</span></div>
      <div class="eng">${esc(x.verses.slice(0, 6).map(v => v.ref).join(' · '))}${x.verses.length > 6 ? ' …' : ''}</div>
    </button>`).join('');
}
function showHistorySession(id) {
  const x = loadSessions().find(y => y.id === id);
  if (!x) return showHistoryList();
  viewing = x;
  $('#history').innerHTML = `
    <div class="hist-bar"><button class="ghost" id="h-back">${esc(t('hist_back'))}</button><b>${esc(when(x.started))}</b></div>
    <div class="hist-bar">
      ${x.verses.length ? `<button class="ghost" id="h-copy">${esc(t('hist_copy_all'))}</button>` : ''}
      <button class="ghost danger" id="h-del">${esc(t('hist_delete'))}</button>
      <span id="h-confirm" hidden>${esc(t('hist_confirm'))} <button class="ghost danger" id="h-yes">${esc(t('hist_yes'))}</button> <button class="ghost" id="h-no">${esc(t('hist_no'))}</button></span>
    </div>
    ${x.verses.map(v => `
      <div class="card">
        <div class="head"><span class="ref">${esc(v.ref)}</span><span class="eng">${esc(v.eng_ref)} · ${esc(v.time)}${v.again ? ' · ' + esc(t('hist_again', { n: v.again })) : ''}</span></div>
        <p class="text">${esc(v.adb)}</p><p class="kjv">KJV: ${esc(v.kjv)}</p>
        <div class="heard">${esc(t('heard', { t: v.heard }))}</div>
        ${v.also?.length ? `<div class="eng">+ ${esc(v.also.join(', '))}</div>` : ''}
        <div class="actions"><button class="ghost" data-act="copy">${esc(t('copy'))}</button><button class="ghost" data-act="kjv">${esc(t('english'))}</button></div>
      </div>`).join('') || `<div class="empty">${esc(t('hist_no_verses'))}</div>`}
    <details class="transcript-box"><summary>${esc(t('what_heard'))} (${x.transcript.length})</summary>
      ${x.transcript.map(l => `<p><span class="t">${esc(l.time)}</span>${esc(l.text)}</p>`).join('')}</details>`;
  window.scrollTo(0, 0);
}
$('#history').addEventListener('click', async e => {
  const card = e.target.closest('.session');
  if (card) return showHistorySession(card.dataset.sid);
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'h-back') return showHistoryList();
  if (b.id === 'h-del') { $('#h-confirm').hidden = false; return; }
  if (b.id === 'h-no') { $('#h-confirm').hidden = true; return; }
  if (b.id === 'h-yes') {
    try { localStorage.setItem(SESS_KEY, JSON.stringify(loadSessions().filter(y => y.id !== viewing.id))); } catch { /* ignore */ }
    if (viewing.id === session.id) session = newSession();
    return showHistoryList();
  }
  if (b.id === 'h-copy') {
    try { await navigator.clipboard.writeText(viewing.verses.map(v => `${v.ref} — ${v.adb}`).join('\n\n')); b.textContent = t('copied'); } catch { /* ignore */ }
    setTimeout(() => { b.textContent = t('hist_copy_all'); }, 1500);
  }
});

// Switching English/Tagalog: re-label everything, redraw what depends on language
document.addEventListener('vs-lang', () => {
  explainEngine();
  if (!$('#view-history').hidden) (viewing ? showHistorySession(viewing.id) : showHistoryList());
  if ($('#q').value.trim() && engine.ready) runSearch($('#q').value);
});

mountToggles();
explainEngine();
showTab(location.hash === '#listen' ? 'listen' : store.get('tab', 'search'));
boot();

// Test hook, only on a local test server (never on the real website)
if (location.hostname === '127.0.0.1') window.__test = { processPhrase, engine, showMicHelp, ondev, live, getSession: () => session };

// Local testing only (http://127.0.0.1): lets a test feed phrases as if they were heard
if (location.hostname === '127.0.0.1') window.vsTest = { processPhrase, live };
