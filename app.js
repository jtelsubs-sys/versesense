// VerseSense mobile: screens, typed search and live listening.
import { Engine, matchPercent } from './engine.js';
import { OnDeviceListener } from './ondevice.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const engine = new Engine();
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

// Safety net: if an old saved page screen got mixed with newer program files, reload once so they match
if (['#engine', '#mic-test', '#diag'].some(sel => !$(sel))) {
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
  for (const t of ['search', 'listen']) {
    $(`#view-${t}`).hidden = t !== name;
    $(`#tab-${t}`).classList.toggle('on', t === name);
    $(`#tab-${t}`).setAttribute('aria-selected', String(t === name));
  }
  store.set('tab', name);
}
$('#tab-search').onclick = () => showTab('search');
$('#tab-listen').onclick = () => showTab('listen');

// ---------------- loading ----------------
function setLoading(text, frac, note) {
  $('#loading').hidden = false;
  $('#load-text').textContent = text;
  $('#load-pct').textContent = frac == null ? '' : `${Math.round(frac * 100)}%`;
  $('#load-bar').style.width = `${Math.round((frac ?? 0) * 100)}%`;
  if (note !== undefined) $('#load-note').textContent = note;
}

async function boot() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  setLoading('Loading the Bible…', 0);
  try {
    await engine.load(f => setLoading('Loading the Bible…', f));
  } catch (e) {
    setLoading('Could not load the Bible data. Check your internet connection and reload the page.', 0, String(e.message || e));
    return;
  }
  setLoading('Loading the meaning search (first time about 118 MB)…', 0,
    'Keyword search already works. Meaning search (paraphrases, English → Tagalog) turns on when this finishes.');
  if ($('#q').value.trim()) runSearch($('#q').value);
  try {
    await engine.loadModel(f => setLoading('Loading the meaning search (first time about 118 MB)…', f));
    $('#loading').hidden = true;
    if ($('#q').value.trim()) runSearch($('#q').value);
  } catch (e) {
    setLoading('Meaning search could not load, so only keyword search works right now.', 0,
      'Check your internet connection and reload the page to try again.');
  }
}

// ---------------- typed search ----------------
let seq = 0, timer;
async function runSearch(q) {
  if (!q.trim() || !engine.ready) return;
  const my = ++seq;
  const t0 = performance.now();
  $('#status').textContent = 'Hinahanap…';
  const r = await engine.search(q);
  if (my !== seq) return;
  const ms = Math.round(performance.now() - t0);
  const mode = engine.modelReady ? '' : ' · keyword search only (meaning search still loading)';
  const same = r.same > 1 ? `${r.same} verses have the same or similar wording, most accurate first · ` : '';
  $('#status').textContent = r.results.length ? `${same}${ms} ms${mode}` : 'Walang nahanap. Try other words.';
  $('#results').innerHTML = r.results.map((v, n) => cardHtml(v, { best: n === 0 && v.match !== null })).join('');
}

function cardHtml(v, { best = false, extra = '', badge = null } = {}) {
  const b = badge ?? (v.match === null ? '' : `${v.match}%`);
  return `
  <div class="card ${best ? 'best' : ''}" data-id="${v.id}">
    <div class="head"><span class="ref">${esc(v.ref)}</span><span class="eng">${esc(v.eng_ref)}</span>
      ${b ? `<span class="badge">${esc(b)}</span>` : ''}</div>
    <p class="text">${esc(v.adb)}</p>
    <p class="kjv">KJV: ${esc(v.kjv)}</p>
    ${extra}
    <div class="actions">
      <button class="ghost" data-act="copy">Kopyahin</button>
      <button class="ghost" data-act="ctx">Konteksto</button>
      <button class="ghost" data-act="kjv">English</button>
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
    try { await navigator.clipboard.writeText(text); b.textContent = 'Nakopya ✓'; }
    catch { const r = document.createRange(); r.selectNodeContents(box.querySelector('.text, .alt-text')); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = 'Selected'; }
    setTimeout(() => { b.textContent = 'Kopyahin'; }, 1500);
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
const MAYBE_MIN_SCORE = 0.94;           // "Maybe" suggestions: at least this score...
const MAYBE_MIN_LEAD = 0.035;           // ...and this far ahead of the next-best verse
const REPEAT_WINDOW = 10 * 60 * 1000;   // same verse again within 10 min: move its card up, no duplicate
const live = { on: false, rec: null, hadAudio: false, restarts: 0, lastError: '', prev: '', prevHits: new Set(), recent: new Map(), lastBump: new Map(), queue: Promise.resolve(), wake: null };

$('#lang').value = store.get('lang', 'fil-PH');
$('#sens').value = store.get('sens', '0.965');
$('#lang').onchange = () => { store.set('lang', $('#lang').value); if (live.on) stopListening(); };
$('#sens').onchange = () => store.set('sens', $('#sens').value);
if (!SR && !navigator.mediaDevices?.getUserMedia) { $('#listen-unsupported').hidden = false; $('#mic').disabled = true; }

// ---- iPhone/iPad: speech recognition is blocked in web apps opened from the home screen ----
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const SITE_URL = new URL('./#listen', location.href).href;
if (IOS && STANDALONE) {
  $('#ios-home').hidden = false;
  $('#open-safari').href = SITE_URL;
}
// ---- which speech-to-text to use ----
// "phone": the phone's own speech service (fast, needs internet; blocked in iPhone home-screen apps)
// "standard"/"accurate": Whisper running on the phone itself (works anywhere, offline, slower)
$('#engine').value = store.get('engine', 'auto');
$('#engine').onchange = () => { store.set('engine', $('#engine').value); if (live.on) { stopListening(); } explainEngine(); };
function chosenEngine() {
  const v = $('#engine').value;
  if (v !== 'auto') return v;
  return (!SR || (IOS && STANDALONE)) ? 'standard' : 'phone';
}
function explainEngine() {
  const e = chosenEngine();
  $('#engine-note').textContent = e === 'phone'
    ? 'Using the phone’s speech service: fast, needs internet.'
    : `Using on-device speech (${{ light: 'Light, about 40 MB', standard: 'Standard, about 77 MB', accurate: 'Accurate, about 250 MB' }[e]} the first time): works offline and in home-screen apps; a phrase takes a few seconds.`;
}
const ondev = new OnDeviceListener({
  onText: text => { live.queue = live.queue.then(() => processPhrase(text)).catch(() => {}); },
  onStatus: msg => diag(msg),
  onLevel: lv => { $('#mic-meter').style.width = `${Math.round(lv * 100)}%`; },
});

$('#copy-link').onclick = async () => {
  try { await navigator.clipboard.writeText(SITE_URL); $('#copy-link').textContent = 'Link copied ✓'; }
  catch { $('#copy-link').textContent = SITE_URL; }
};

// Clear, phone-specific help when the microphone or speech recognition is blocked
function showMicHelp(kind) {
  const box = $('#mic-help');
  let html;
  if (kind === 'network') {
    html = '<b>Listening needs internet.</b> Your phone’s speech recognition works online. Connect to Wi-Fi or mobile data and tap Start listening again.';
  } else if (IOS && STANDALONE && kind === 'blocked') {
    html = '<b>iPhone blocks the phone’s speech service in home-screen apps.</b> Set <b>Speech</b> to <b>On-device</b> (or Auto), or open VerseSense in <b>Safari</b>. Typed search still works here.';
  } else if (IOS) {
    html = `<b>The iPhone blocked the microphone or speech recognition.</b> Check these, then reload this page:
      <ol>
        <li><b>Settings → General → Keyboard → Enable Dictation</b>: turn it on.</li>
        <li><b>Settings → Apps → Safari → Microphone</b>: set to <b>Ask</b> or <b>Allow</b>. (Older iOS: Settings → Safari → Microphone.)</li>
        <li>In Safari on this page: tap <b>aA</b> in the address bar → <b>Website Settings → Microphone → Allow</b>.</li>
        <li>If Screen Time is on: <b>Settings → Screen Time → Content &amp; Privacy Restrictions → Microphone → Allow Changes</b>.</li>
      </ol>`;
  } else {
    html = `<b>The microphone is blocked for this site.</b> Check these, then reload this page:
      <ol>
        <li>Tap the icon left of the web address → <b>Permissions</b> (or Site settings) → <b>Microphone → Allow</b>.</li>
        <li>Phone <b>Settings → Apps → Chrome → Permissions → Microphone → Allow only while using the app</b>.</li>
        <li>Make sure the <b>Google</b> app is installed and allowed to use the microphone (Chrome uses it for speech).</li>
      </ol>`;
  }
  box.innerHTML = html;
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
  $('#mic-label').textContent = 'Stop listening';
  $('#heard-now').hidden = false; $('#interim').textContent = 'Listening (on-device)…';
  navigator.wakeLock?.request('screen').then(w => { live.wake = w; }).catch(() => {});
  try {
    await ondev.start({ model, language: $('#lang').value === 'en-US' ? 'english' : 'tagalog' });
  } catch (err) {
    stopListening();
    diag(`Status: the microphone could not start (${err.name || err}).`);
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
  $('#mic-label').textContent = 'Stop listening';
  $('#heard-now').hidden = false; $('#interim').textContent = 'Listening…';
  navigator.wakeLock?.request('screen').then(w => { live.wake = w; }).catch(() => {});
  if (fromTap) { live.hadAudio = false; live.restarts = 0; }
  const rec = new SR();
  rec.lang = $('#lang').value;
  rec.continuous = true;
  rec.interimResults = true;
  rec.onstart = () => diag(`Status: started (${rec.lang})…`);
  rec.onaudiostart = () => { live.hadAudio = true; diag('Status: microphone on, waiting for speech…'); };
  rec.onspeechstart = () => diag('Status: hearing speech…');
  rec.onresult = e => {
    let interim = '';
    for (let k = e.resultIndex; k < e.results.length; k++) {
      const r = e.results[k];
      if (r.isFinal) { const text = r[0].transcript.trim(); if (text) live.queue = live.queue.then(() => processPhrase(text)).catch(() => {}); }
      else interim += r[0].transcript;
    }
    $('#interim').textContent = interim || 'Listening…';
    diag('Status: receiving words ✓');
  };
  rec.onerror = e => {
    live.lastError = e.error;
    if (e.error === 'no-speech' || e.error === 'aborted') return;  // silence or our own stop: keep going
    if ((e.error === 'not-allowed' || e.error === 'service-not-allowed') && live.hadAudio && !fromTap) {
      // iPhone: after a pause, Safari won't restart listening without a new tap. Not a permission problem.
      diag('Status: paused by the phone after a silence. Tap “Start listening” to continue.');
      stopListening();
      return;
    }
    diag(`Status: stopped. The phone reported “${e.error}”${e.message ? ` (${e.message})` : ''}.`);
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') {
      logLine(`Listening stopped: ${e.error}`, 'sys');
      stopListening();
      showMicHelp('blocked');
    } else if (e.error === 'network') {
      logLine('Speech recognition needs an internet connection.', 'sys');
      stopListening();
      showMicHelp('network');
    }
  };
  rec.onend = () => {
    if (!live.on) return;
    // The phone ends listening after a pause; start again (iPhone may refuse without a tap: handled in onerror)
    if (++live.restarts > 50) { diag('Status: stopped after many restarts. Tap “Start listening” again.'); stopListening(); return; }
    setTimeout(() => { if (live.on) startListening(false); }, 300);
  };
  live.rec = rec;
  try { rec.start(); }
  catch (err) { diag(`Status: could not start (${err.name || err}). Tap again.`); stopListening(); }
}

// "Test microphone": checks the microphone itself, separately from speech recognition
$('#mic-test').onclick = async () => {
  const out = $('#mic-test-result');
  out.hidden = false;
  if (!navigator.mediaDevices?.getUserMedia) { out.textContent = 'This browser cannot use the microphone here. On iPhone use Safari; on Android use Chrome.'; return; }
  out.textContent = 'Testing… say something for 4 seconds.';
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (err) {
    const why = { NotAllowedError: 'the microphone is blocked for this site or for the browser (see the steps below)',
                  NotFoundError: 'no microphone was found', NotReadableError: 'another app is using the microphone (close calls or recorders)' }[err.name] || err.name;
    out.textContent = `Microphone test failed: ${why}.`;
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
  out.textContent = peak > 0.05
    ? `Microphone works ✓ (it heard you). ${SR ? 'If listening still fails, the problem is the phone’s speech recognition: on iPhone turn on Settings → General → Keyboard → Enable Dictation, and use Safari (not the home-screen icon).' : 'But this browser has no speech recognition: on iPhone use Safari, on Android use Chrome.'}`
    : 'The microphone opened but heard almost nothing. Check that nothing covers the mic, the phone isn’t on a Bluetooth headset, and speak closer.';
};

function stopListening() {
  live.on = false;
  if (live.mode === 'ondevice') ondev.stop();
  try { live.rec?.stop(); } catch { /* ignore */ }
  live.wake?.release?.().catch(() => {});
  $('#mic').classList.remove('on'); $('#mic').setAttribute('aria-pressed', 'false');
  $('#mic-label').textContent = 'Start listening';
  $('#heard-now').hidden = true;
}

function logLine(text, cls = '') {
  const box = $('#transcript');
  const p = document.createElement('p');
  if (cls) p.className = cls;
  p.innerHTML = `<span class="t">${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>`;
  p.append(document.createTextNode(text));
  box.append(p);
  return p;
}

const words = s => s.split(/\s+/).filter(Boolean).length;
const recentlyShown = i => Date.now() - (live.recent.get(i) || 0) < REPEAT_WINDOW;

async function processPhrase(text) {
  if (!engine.ready || words(text) < 2) return;
  const line = logLine(text);
  const hits = new Set();
  const need = +$('#sens').value + (words(text) < 8 ? 0.015 : 0);  // short phrases need a stronger match

  // 1) spoken references: "Juan 3:16", "John chapter three verse sixteen"
  for (const r of engine.refs.find(`${live.prev} ${text}`)) {
    hits.add(r.index);
    if (!live.prevHits.has(r.index)) suggest(r.index, { heard: r.said, badge: 'Reference heard', line });
  }

  // 2) quotes and paraphrases: this phrase alone, and joined with the previous one
  if (engine.modelReady) {
    const tries = [text, live.prev ? `${live.prev} ${text}` : ''].filter(q => q && words(q) >= 5);
    let best = null, repeat = null;
    for (const q of tries) {
      const ranked = await engine.rank(q, 15);
      for (const r of ranked) if (r.score >= need - 0.03) hits.add(r.i);
      const top = ranked[0];
      if (!top || live.prevHits.has(top.i)) continue;
      // "Maybe": a misheard quote scores lower, but one verse still stands clearly ahead of the rest.
      // Only for the newest phrase on its own, and not in Strict mode.
      const lead = top.score - (ranked[1]?.score ?? 0);
      const maybe = top.score < need && q === text && +$('#sens').value < 0.98
        && top.score >= MAYBE_MIN_SCORE && lead >= MAYBE_MIN_LEAD;
      if (top.score < need && !maybe) continue;
      if (recentlyShown(top.i)) { if (!repeat || top.score > repeat.score) repeat = { ...top, q }; }
      else if (!best || top.score > best.score) best = { ...top, q, ranked, maybe };
    }
    if (best) {
      const also = best.maybe ? [] : best.ranked.filter(r => r.i !== best.i && r.score >= best.score - 0.025 && r.score >= need - 0.03).slice(0, 10);
      also.forEach(r => hits.add(r.i));
      suggest(best.i, { heard: best.q, score: best.score, also, line,
                        badge: best.maybe ? `Maybe · ${matchPercent(best.score)}%` : null, maybe: best.maybe });
    } else if (repeat) bump(repeat.i, line);
    else if (words(text) >= 2 && words(text) < 5) {
      // 3) Short famous phrases ("Jesus wept", "Pray without ceasing"): only when the words appear
      //    word for word in a few verses, so everyday short chatter can't trigger anything.
      const exact = engine.shortPhraseVerses(text).filter(i => !live.prevHits.has(i));
      exact.forEach(i => hits.add(i));
      if (exact.length) {
        if (exact.every(i => recentlyShown(i))) bump(exact[0], line);
        else suggest(exact[0], { heard: text, badge: 'Exact words', also: exact.slice(1).map(i => ({ i, score: null })), line });
      }
    }
  }
  live.prev = text;
  live.prevHits = hits;
}

function suggest(i, { heard, score = null, badge = null, also = [], line, maybe = false }) {
  if (recentlyShown(i)) { bump(i, line); return; }
  const now = Date.now();
  for (const j of [i, ...also.map(a => a.i)]) { live.recent.set(j, now); live.lastBump.set(j, now); }
  const v = engine.verse(i, score);
  const alsoHtml = !also.length ? '' : `
    <div class="also"><div class="also-title">Same or similar wording also in ${also.length} other verse${also.length > 1 ? 's' : ''}, most accurate first:</div>
    ${also.map(a => { const x = engine.verse(a.i, a.score); return `
      <div class="alt"><div class="head"><span class="alt-ref">${esc(x.ref)}</span><span class="eng">${esc(x.eng_ref)}</span>
        <span class="eng">${x.match === null ? "" : x.match + "%"}</span><button class="ghost" data-act="copy-alt" style="margin-left:auto;padding:1px 9px;font-size:12px">Kopyahin</button></div>
        <p class="alt-text">${esc(x.adb)}</p><p class="kjv">KJV: ${esc(x.kjv)}</p></div>`; }).join('')}</div>`;
  const extra = `<div class="heard">Narinig: “${esc(heard)}”</div><div class="again meta" hidden></div>${alsoHtml}`;
  const box = $('#suggestions');
  if (box.querySelector('.empty')) box.innerHTML = '';
  box.querySelectorAll('.card.new').forEach(c => c.classList.remove('new'));
  box.insertAdjacentHTML('afterbegin', cardHtml(v, { extra, badge: badge ?? `${matchPercent(score)}% match` }));
  const card = box.firstElementChild;
  if (maybe) card.classList.add('maybe');
  card.dataset.ids = [i, ...also.map(a => a.i)].join(' ');
  card.classList.add('new');
  line?.classList.add('hit');
  navigator.vibrate?.(40);
}

function bump(i, line) {
  if (Date.now() - (live.lastBump.get(i) || 0) < 10000) return;
  live.lastBump.set(i, Date.now());
  const card = document.querySelector(`#suggestions .card[data-ids~="${i}"]`);
  if (!card) return;
  card.dataset.times = (+card.dataset.times || 1) + 1;
  const again = card.querySelector('.again');
  again.hidden = false;
  again.textContent = `Narinig ulit (×${card.dataset.times})`;
  document.querySelectorAll('#suggestions .card.new').forEach(c => c.classList.remove('new'));
  $('#suggestions').prepend(card);
  void card.offsetWidth;
  card.classList.add('new');
  line?.classList.add('hit');
}

explainEngine();
showTab(location.hash === '#listen' ? 'listen' : store.get('tab', 'search'));
boot();

// Test hook, only on a local test server (never on the real website)
if (location.hostname === '127.0.0.1') window.__test = { processPhrase, engine, showMicHelp, ondev, live };
