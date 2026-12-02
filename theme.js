// VerseSense appearance (phone): Midnight Gold (dark), Ivory Gold (light), or System Default (follows the phone).
// Loaded in <head> before the page is painted, so the right look shows straight away (no flash).
// The choice is remembered on this phone; Midnight Gold stays the default for anyone who hasn't chosen.
(function () {
  var KEY = 'vs-theme';                       // 'dark' | 'light' | 'system'
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  var reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var LABEL = {
    en: { to_dark: 'Switch to Midnight Gold (dark)', to_light: 'Switch to Ivory Gold (light)' },
    tl: { to_dark: 'Lumipat sa Midnight Gold (madilim)', to_light: 'Lumipat sa Ivory Gold (maliwanag)' },
  };

  function choice() {
    try { var v = localStorage.getItem(KEY); return v === 'light' || v === 'system' ? v : 'dark'; } catch (e) { return 'dark'; }
  }
  function resolved(c) { return c === 'system' ? (media && media.matches ? 'light' : 'dark') : c; }
  function lang() { try { return localStorage.getItem('vs-ui-lang') === 'tl' ? 'tl' : 'en'; } catch (e) { return 'en'; } }

  function apply(animate) {
    var root = document.documentElement;
    var theme = resolved(choice());
    if (animate && !(reduced && reduced.matches)) {
      root.classList.add('theme-anim');
      clearTimeout(apply.t);
      apply.t = setTimeout(function () { root.classList.remove('theme-anim'); }, 260);
    }
    root.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'light' ? '#F8F7F2' : '#081D3B');
    update();
    document.dispatchEvent(new CustomEvent('vs-theme', { detail: { choice: choice(), theme: theme } }));
  }
  function set(c) {
    try { localStorage.setItem(KEY, c); } catch (e) { /* storage blocked: still switch for this page */ }
    apply(true);
  }

  var SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/></svg>';

  // Sun/moon buttons (.theme-toggle) and the three-way choice (.theme-choice [data-choice])
  function update() {
    var c = choice(), theme = resolved(c), L = LABEL[lang()];
    var label = theme === 'light' ? L.to_dark : L.to_light;
    document.querySelectorAll('.theme-toggle').forEach(function (b) {
      b.innerHTML = theme === 'light' ? MOON : SUN;   // shows where a tap takes you
      b.setAttribute('aria-label', label);
      b.setAttribute('title', label);
    });
    document.querySelectorAll('.theme-choice [data-choice]').forEach(function (b) {
      var on = b.getAttribute('data-choice') === c;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.classList.toggle('on', on);
    });
  }
  document.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    if (e.target.closest('.theme-toggle')) return set(resolved(choice()) === 'light' ? 'dark' : 'light');
    var opt = e.target.closest('.theme-choice [data-choice]');
    if (opt) set(opt.getAttribute('data-choice'));
  });

  // System Default: follow the phone when it switches between light and dark
  if (media) {
    var onChange = function () { if (choice() === 'system') apply(true); };
    if (media.addEventListener) media.addEventListener('change', onChange); else if (media.addListener) media.addListener(onChange);
    setInterval(function () {   // backup for browsers that don't announce the change
      if (choice() === 'system' && document.documentElement.getAttribute('data-theme') !== resolved('system')) apply(true);
    }, 2000);
  }
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(true); });
  document.addEventListener('vs-lang', update);
  document.addEventListener('DOMContentLoaded', update);

  window.VSTheme = { choice: choice, theme: function () { return resolved(choice()); }, set: set };
  apply(false);
})();
