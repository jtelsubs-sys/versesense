// VerseSense phone site: interface language, English or Tagalog (the Bible text is always ADB + KJV).
// Static texts use data-i18n / data-i18n-html / data-i18n-ph attributes; code uses t('key', {vars}).
const S = {
  en: {
    tab_search: '⌕ Search', tab_listen: '🎙 Listen', tab_history: '🕘 History',
    load_bible: 'Loading the Bible…', load_fail: 'Could not load the Bible data. Check your internet connection and reload the page.',
    load_note: 'First time only: about 40–60 MB download. After that VerseSense opens instantly, even offline.',
    load_model: 'Loading the meaning search (first time about 118 MB)…',
    load_model_note: 'Keyword search already works. Meaning search (paraphrases, English → Tagalog) turns on when this finishes.',
    load_model_fail: 'Meaning search could not load, so only keyword search works right now.',
    load_model_fail_note: 'Check your internet connection and reload the page to try again.',
    ph: 'e.g. God loved the world so he gave his son', search: 'Search', search_aria: 'Search the Bible',
    tips: 'Type a word, a phrase or a paraphrase in Tagalog, Taglish or English. Try:',
    searching: 'Searching…', none: 'No verses found. Try other words.',
    same: '{n} verses have the same or similar wording, most accurate first · ', keyword_only: ' · keyword search only (meaning search still loading)',
    copy: 'Copy', copied: 'Copied ✓', selected: 'Selected', context: 'Context', english: 'English',
    unsupported: 'This browser can\'t do speech recognition. Please use <b>Chrome</b>.',
    start_listening: 'Start listening', stop_listening: 'Stop listening',
    language: 'Language', sensitivity: 'Sensitivity', strict: 'Strict', normal: 'Normal', loose: 'Loose',
    speech: 'Speech', eng_auto: 'Auto (best for this phone)', eng_phone: 'Phone\'s speech service (fast, online)',
    eng_light: 'On-device, Light (40 MB, fastest)', eng_standard: 'On-device, Standard (77 MB, offline)', eng_accurate: 'On-device, Accurate (250 MB, slower)',
    note_phone: 'Using the phone’s speech service: fast, needs internet.',
    note_device: 'Using on-device speech ({size} the first time): works offline; a phrase takes a few seconds.',
    size_light: 'Light, about 40 MB', size_standard: 'Standard, about 77 MB', size_accurate: 'Accurate, about 250 MB',
    test_mic: 'Test microphone',
    hint: 'Uses your phone\'s microphone. Verses pop up when someone cites or quotes the Bible. Please tell people you\'re listening.',
    help_listen: 'Help with listening', help_link: 'How to use & install (Android)', footer: 'Ang Dating Biblia (1905) · KJV · runs on your phone',
    empty_suggest: 'Suggested verses appear here.', what_heard: 'What it heard', order_top: '↑ Newest at top', order_bottom: '↓ Newest at bottom',
    listening: 'Listening…', listening_device: 'Listening (on-device)…',
    new_session: '🗘 New session', session_saved: 'New session started. The previous one is saved in History.',
    ref_heard: 'Reference heard', exact: 'Exact words', maybe: 'Maybe · {m}%', match: '{m}% match',
    heard: 'Heard: “{t}”', heard_again: 'Heard again (×{n})', also: 'Same or similar wording also in {n} other verse(s), most accurate first:',
    help_net: '<b>Listening needs internet.</b> Your phone’s speech recognition works online. Connect to Wi-Fi or mobile data and tap Start listening again.',
    help_blocked: '<b>The microphone is blocked for this site.</b> Check these, then reload this page:<ol><li>Tap the icon left of the web address → <b>Permissions</b> (or Site settings) → <b>Microphone → Allow</b>.</li><li>Phone <b>Settings → Apps → Chrome → Permissions → Microphone → Allow only while using the app</b>.</li><li>Make sure the <b>Google</b> app is installed and allowed to use the microphone (Chrome uses it for speech).</li></ol>',
    st_mic_fail: 'Status: the microphone could not start ({e}).', st_started: 'Status: started ({l})…', st_mic_on: 'Status: microphone on, waiting for speech…',
    st_hearing: 'Status: hearing speech…', st_words: 'Status: receiving words ✓', st_paused: 'Status: paused by the phone after a silence. Tap “Start listening” to continue.',
    st_stopped: 'Status: stopped. The phone reported “{e}”.', st_restarts: 'Status: stopped after many restarts. Tap “Start listening” again.',
    st_cant_start: 'Status: could not start ({e}). Tap again.', log_stopped: 'Listening stopped: {e}', log_net: 'Speech recognition needs an internet connection.',
    mt_nobrowser: 'This browser cannot use the microphone here. Please use Chrome.', mt_testing: 'Testing… say something for 4 seconds.',
    mt_failed: 'Microphone test failed: {why}.', mt_blocked: 'the microphone is blocked for this site or for the browser (see the steps below)',
    mt_nomic: 'no microphone was found', mt_busy: 'another app is using the microphone (close calls or recorders)',
    mt_ok: 'Microphone works ✓ (it heard you).', mt_ok_sr: ' If listening still fails, make sure the Google app is installed and up to date, or set Speech to On-device.',
    mt_ok_nosr: ' But this browser has no speech recognition: please use Chrome, or set Speech to On-device.',
    mt_silent: 'The microphone opened but heard almost nothing. Check that nothing covers the mic, the phone isn’t on a Bluetooth headset, and speak closer.',
    od_nosound: 'Problem: no sound is reaching VerseSense (audio is “{s}”). Tap Stop listening, then Start listening again.',
    od_silence: 'Microphone is on but hears only silence. Speak closer, or check that no Bluetooth headset is connected.',
    od_sound_ok: 'Status: on-device listening, sound is coming in ✓ (waiting for a pause to read the phrase)',
    od_loading: 'Loading the on-device speech model…', od_download: 'Downloading the on-device speech model (first time only)… {p}%',
    od_waiting: 'Status: on-device listening, waiting for speech…', od_ok: 'Status: on-device ✓ (last phrase took {s} s)', od_error: 'Status: on-device speech error: {e}',
    hist_title: 'History', hist_sub: 'Every listening session on this phone is saved here: the verses that were suggested and what was heard.',
    hist_empty: 'No sessions yet. They appear here after you use Listen.', hist_back: '← Back to all sessions', hist_verses: '{n} verse(s)',
    hist_now: 'current', hist_copy_all: 'Copy all verses', hist_delete: 'Delete this session', hist_confirm: 'Delete this session for good?',
    hist_yes: 'Yes, delete', hist_no: 'Cancel', hist_no_verses: 'No verses were suggested in this session.', hist_again: 'heard again {n}×',
    ui_lang: 'Interface language',
    seek: 'Seek', seek_d: 'Find Scripture beyond exact words.', listen: 'Listen', listen_d: 'Recognize Scripture through spoken words.',
    discover: 'Discover', discover_d: 'Explore and connect with biblical passages.',
    philosophy: 'Technology is the instrument, but Scripture remains the foundation.',
    appearance: 'Appearance', th_dark: 'Midnight Gold', th_light: 'Ivory Gold', th_system: 'System',
    kind_reference: 'Exact reference', kind_exact: 'Exact phrase', kind_quote: 'Likely quotation', kind_partial: 'Partial match', kind_meaning: 'Semantic match',
    st_possible: 'Possible reference', st_verifying: 'Verifying verse…', st_confirmed: 'Reference confirmed', st_review: 'Needs review', st_uncertain: 'Uncertain match',
    st_note_tr: 'Confirmed by the words that followed ({tr})', st_note_match: 'The words that followed match {r}',
    st_note_some: 'Some words that followed agree, but it was not read word for word',
    kind_related: 'Related Scripture', kind_maybe: 'Possible match', ref_found: 'Reference: {n} verse(s) · ',
    search_error: 'Search did not work. Reload the page and try again.',
    rare: 'Rare word: “{w}”', rare_maybe: 'Rare word? “{w}”', rare_found: 'Rare word: only in {n} verse(s) · ',
  },
  tl: {
    tab_search: '⌕ Hanapin', tab_listen: '🎙 Makinig', tab_history: '🕘 Kasaysayan',
    load_bible: 'Nilo-load ang Biblia…', load_fail: 'Hindi ma-load ang Biblia. Suriin ang internet at i-reload ang page.',
    load_note: 'Sa unang beses lang: mga 40–60 MB na download. Pagkatapos, mabilis nang bumubukas ang VerseSense, kahit offline.',
    load_model: 'Nilo-load ang paghahanap ayon sa kahulugan (mga 118 MB sa unang beses)…',
    load_model_note: 'Gumagana na ang paghahanap ayon sa salita. Gagana ang paghahanap ayon sa kahulugan (paraphrase, English → Tagalog) pagkatapos nito.',
    load_model_fail: 'Hindi ma-load ang paghahanap ayon sa kahulugan; paghahanap ayon sa salita lang muna ang gumagana.',
    load_model_fail_note: 'Suriin ang internet at i-reload ang page para subukan ulit.',
    ph: 'hal. mahal ng Diyos ang mundo', search: 'Hanapin', search_aria: 'Maghanap sa Biblia',
    tips: 'Mag-type ng salita, parirala, o paraphrase sa Tagalog, Taglish o English. Subukan:',
    searching: 'Hinahanap…', none: 'Walang nahanap na talata. Subukan ang ibang salita.',
    same: '{n} talata ang may pareho o katulad na pananalita, pinakatumpak muna · ', keyword_only: ' · paghahanap ayon sa salita lang (nilo-load pa ang ayon sa kahulugan)',
    copy: 'Kopyahin', copied: 'Nakopya ✓', selected: 'Napili', context: 'Konteksto', english: 'English',
    unsupported: 'Hindi kaya ng browser na ito ang speech recognition. Gamitin ang <b>Chrome</b>.',
    start_listening: 'Simulan ang pakikinig', stop_listening: 'Ihinto ang pakikinig',
    language: 'Wika', sensitivity: 'Pagkasensitibo', strict: 'Mahigpit', normal: 'Karaniwan', loose: 'Maluwag',
    speech: 'Pagkilala ng boses', eng_auto: 'Auto (pinakamainam sa phone na ito)', eng_phone: 'Speech service ng phone (mabilis, online)',
    eng_light: 'Sa phone, Light (40 MB, pinakamabilis)', eng_standard: 'Sa phone, Standard (77 MB, offline)', eng_accurate: 'Sa phone, Accurate (250 MB, mas mabagal)',
    note_phone: 'Gamit ang speech service ng phone: mabilis, kailangan ng internet.',
    note_device: 'Gamit ang pagkilala ng boses sa phone ({size} sa unang beses): gumagana offline; ilang segundo bawat parirala.',
    size_light: 'Light, mga 40 MB', size_standard: 'Standard, mga 77 MB', size_accurate: 'Accurate, mga 250 MB',
    test_mic: 'Subukan ang mikropono',
    hint: 'Ginagamit ang mikropono ng phone. Lalabas ang mga talata kapag may bumanggit o sumipi ng Biblia. Ipaalam sa mga kasama na nakikinig ka.',
    help_listen: 'Tulong sa pakikinig', help_link: 'Paano gamitin at i-install (Android)', footer: 'Ang Dating Biblia (1905) · KJV · tumatakbo sa iyong phone',
    empty_suggest: 'Dito lalabas ang mga mungkahing talata.', what_heard: 'Mga narinig', order_top: '↑ Pinakabago sa itaas', order_bottom: '↓ Pinakabago sa ibaba',
    listening: 'Nakikinig…', listening_device: 'Nakikinig (sa phone)…',
    new_session: '🗘 Bagong session', session_saved: 'Nagsimula ang bagong session. Naka-save sa Kasaysayan ang nauna.',
    ref_heard: 'Narinig ang reperensiya', exact: 'Eksaktong salita', maybe: 'Siguro · {m}%', match: '{m}% tugma',
    heard: 'Narinig: “{t}”', heard_again: 'Narinig ulit (×{n})', also: 'Pareho o katulad na pananalita sa {n} pang talata, pinakatumpak muna:',
    help_net: '<b>Kailangan ng internet sa pakikinig.</b> Online gumagana ang speech recognition ng phone. Kumonekta sa Wi-Fi o mobile data at pindutin ulit ang Simulan.',
    help_blocked: '<b>Naka-block ang mikropono para sa site na ito.</b> Suriin ang mga ito, saka i-reload ang page:<ol><li>I-tap ang icon sa kaliwa ng web address → <b>Permissions</b> (o Site settings) → <b>Microphone → Allow</b>.</li><li>Sa phone: <b>Settings → Apps → Chrome → Permissions → Microphone → Allow only while using the app</b>.</li><li>Siguraduhing naka-install ang <b>Google</b> app at pinapayagang gumamit ng mikropono (ginagamit ito ng Chrome sa speech).</li></ol>',
    st_mic_fail: 'Status: hindi masimulan ang mikropono ({e}).', st_started: 'Status: nagsimula ({l})…', st_mic_on: 'Status: bukas ang mikropono, naghihintay ng salita…',
    st_hearing: 'Status: may naririnig…', st_words: 'Status: tumatanggap ng mga salita ✓', st_paused: 'Status: huminto ang phone pagkatapos ng katahimikan. Pindutin ang “Simulan ang pakikinig” para magpatuloy.',
    st_stopped: 'Status: huminto. Iniulat ng phone: “{e}”.', st_restarts: 'Status: huminto matapos ang maraming pag-restart. Pindutin ulit ang “Simulan ang pakikinig”.',
    st_cant_start: 'Status: hindi masimulan ({e}). Pindutin ulit.', log_stopped: 'Huminto ang pakikinig: {e}', log_net: 'Kailangan ng internet ang speech recognition.',
    mt_nobrowser: 'Hindi magamit ng browser na ito ang mikropono. Gamitin ang Chrome.', mt_testing: 'Sinusubukan… magsalita nang 4 na segundo.',
    mt_failed: 'Hindi pumasa ang pagsubok sa mikropono: {why}.', mt_blocked: 'naka-block ang mikropono para sa site o sa browser (tingnan ang mga hakbang sa ibaba)',
    mt_nomic: 'walang nakitang mikropono', mt_busy: 'may ibang app na gumagamit ng mikropono (isara ang mga tawag o recorder)',
    mt_ok: 'Gumagana ang mikropono ✓ (narinig ka).', mt_ok_sr: ' Kung hindi pa rin gumagana ang pakikinig, siguraduhing naka-install at updated ang Google app, o piliin ang Sa phone sa Pagkilala ng boses.',
    mt_ok_nosr: ' Pero walang speech recognition ang browser na ito: gamitin ang Chrome, o piliin ang Sa phone sa Pagkilala ng boses.',
    mt_silent: 'Bumukas ang mikropono pero halos walang narinig. Siguraduhing walang nakatakip, hindi naka-Bluetooth headset, at magsalita nang mas malapit.',
    od_nosound: 'Problema: walang tunog na umaabot sa VerseSense (audio ay “{s}”). Pindutin ang Ihinto, saka Simulan ulit.',
    od_silence: 'Bukas ang mikropono pero katahimikan lang ang naririnig. Magsalita nang mas malapit, o tingnan kung may nakakonektang Bluetooth headset.',
    od_sound_ok: 'Status: nakikinig sa phone, may pumapasok na tunog ✓ (naghihintay ng tigil para basahin ang parirala)',
    od_loading: 'Nilo-load ang speech model sa phone…', od_download: 'Dina-download ang speech model (sa unang beses lang)… {p}%',
    od_waiting: 'Status: nakikinig sa phone, naghihintay ng salita…', od_ok: 'Status: sa phone ✓ ({s} s ang huling parirala)', od_error: 'Status: error sa pagkilala ng boses: {e}',
    hist_title: 'Kasaysayan', hist_sub: 'Naka-save dito ang bawat session ng pakikinig sa phone na ito: ang mga iminungkahing talata at ang mga narinig.',
    hist_empty: 'Wala pang session. Lalabas dito pagkatapos gamitin ang Makinig.', hist_back: '← Bumalik sa lahat ng session', hist_verses: '{n} talata',
    hist_now: 'kasalukuyan', hist_copy_all: 'Kopyahin lahat ng talata', hist_delete: 'Burahin ang session na ito', hist_confirm: 'Burahin nang tuluyan ang session na ito?',
    hist_yes: 'Oo, burahin', hist_no: 'Huwag', hist_no_verses: 'Walang iminungkahing talata sa session na ito.', hist_again: 'narinig ulit nang {n}×',
    ui_lang: 'Wika ng interface',
    seek: 'Hanapin', seek_d: 'Hanapin ang Kasulatan higit sa eksaktong salita.', listen: 'Makinig', listen_d: 'Kilalanin ang Kasulatan sa mga binibigkas na salita.',
    discover: 'Tuklasin', discover_d: 'Tuklasin at iugnay ang mga talata ng Biblia.',
    philosophy: 'Ang teknolohiya ay kasangkapan, ngunit ang Kasulatan ang nananatiling pundasyon.',
    appearance: 'Itsura', th_dark: 'Midnight Gold', th_light: 'Ivory Gold', th_system: 'Sistema',
    kind_reference: 'Eksaktong reperensiya', kind_exact: 'Eksaktong parirala', kind_quote: 'Malamang na sipi', kind_partial: 'Bahagyang tugma', kind_meaning: 'Katulad na kahulugan',
    st_possible: 'Posibleng reperensiya', st_verifying: 'Sinusuri ang talata…', st_confirmed: 'Kumpirmadong reperensiya', st_review: 'Kailangang suriin', st_uncertain: 'Hindi tiyak na tugma',
    st_note_tr: 'Kinumpirma ng mga kasunod na salita ({tr})', st_note_match: 'Ang mga kasunod na salita ay tugma sa {r}',
    st_note_some: 'May ilang kasunod na salitang tugma, pero hindi ito binasa nang salita-sa-salita',
    kind_related: 'Kaugnay na Kasulatan', kind_maybe: 'Posibleng tugma', ref_found: 'Reperensiya: {n} talata · ',
    search_error: 'Hindi gumana ang paghahanap. I-reload ang page at subukan ulit.',
    rare: 'Bihirang salita: “{w}”', rare_maybe: 'Bihirang salita? “{w}”', rare_found: 'Bihirang salita: nasa {n} talata lang · ',
  },
};

let lang = 'en';
try { lang = localStorage.getItem('vs-ui-lang') === 'tl' ? 'tl' : 'en'; } catch { /* storage blocked */ }

export function t(key, vars = {}) {
  const s = S[lang]?.[key] ?? S.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
}
export const getLang = () => lang;

export function apply(root = document) {
  document.documentElement.lang = lang === 'tl' ? 'tl' : 'en';
  root.querySelectorAll('[data-i18n],[data-i18n-html],[data-i18n-ph],[data-i18n-aria]').forEach(el => {
    let vars = {};
    try { vars = JSON.parse(el.dataset.i18nVars || '{}'); } catch { /* ignore */ }
    if (el.dataset.i18n) el.textContent = t(el.dataset.i18n, vars);
    if (el.dataset.i18nHtml) el.innerHTML = t(el.dataset.i18nHtml, vars);
    if (el.dataset.i18nPh) el.placeholder = t(el.dataset.i18nPh, vars);
    if (el.dataset.i18nAria) el.setAttribute('aria-label', t(el.dataset.i18nAria, vars));
  });
  document.querySelectorAll('.lang-toggle button').forEach(b => b.classList.toggle('on', b.dataset.lang === lang));
}

export function setLang(newLang) {
  lang = newLang === 'tl' ? 'tl' : 'en';
  try { localStorage.setItem('vs-ui-lang', lang); } catch { /* ignore */ }
  apply();
  document.dispatchEvent(new CustomEvent('vs-lang', { detail: lang }));
}

// Elements with class "lang-toggle" become an English | Tagalog switch
export function mountToggles() {
  document.querySelectorAll('.lang-toggle').forEach(box => {
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', t('ui_lang'));
    box.innerHTML = '<button type="button" data-lang="en">English</button><button type="button" data-lang="tl">Tagalog</button>';
    box.addEventListener('click', e => { const b = e.target.closest('button'); if (b) setLang(b.dataset.lang); });
  });
  apply();
}
