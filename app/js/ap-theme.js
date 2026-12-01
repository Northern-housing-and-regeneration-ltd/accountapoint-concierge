/* AccountaPoint theme for the inner pages: same ap-theme key and data-theme attribute as the home page (app.js).
   A saved choice wins; otherwise follow the device setting until the visitor picks. Loaded in <head> so the page never flashes light. */
(function () {
  var root = document.documentElement;
  function get() { try { return localStorage.getItem('ap-theme'); } catch (e) { return null; } }
  function set(v) { try { localStorage.setItem('ap-theme', v); } catch (e) { /* storage blocked: the choice lasts for this page only */ } }
  function prefersDark() { try { return matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; } }
  function apply(t) {
    root.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', t === 'dark' ? '#09131F' : '#F4F8FD');
  }
  var saved = get();
  apply(saved === 'dark' || saved === 'light' ? saved : 'dark'); /* galaxy look: dark unless the visitor picked light */
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) { /* default stays dark */ }); } catch (e) { /* older browsers */ }
  /* a choice made in another tab or on the home page applies here too */
  window.addEventListener('storage', function (e) { if (e.key === 'ap-theme' && (e.newValue === 'dark' || e.newValue === 'light')) apply(e.newValue); });

  function toggle() { var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; apply(next); set(next); }
  function mount() {
    if (document.getElementById('apThemeBtn')) return;
    var host = document.querySelector('.topline') || document.querySelector('header .wrap') || document.querySelector('header');
    if (!host) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'apThemeBtn'; b.className = 'ap-theme-btn';
    b.setAttribute('aria-label', 'Switch light or dark theme'); b.title = 'Theme';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
    b.addEventListener('click', toggle);
    host.appendChild(b);
    if (host.tagName === 'HEADER') host.classList.add('ap-has-theme');
    /* only where the header has room: never push anything past the right edge (the saved or device theme still applies without the button) */
    function fit() {
      b.hidden = false;
      var hostEl = host.closest('header') || host;
      if (b.getBoundingClientRect().right > document.documentElement.clientWidth - 8 || hostEl.scrollWidth > hostEl.clientWidth + 1) b.hidden = true;
    }
    fit(); window.addEventListener('resize', fit); window.addEventListener('load', fit);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
