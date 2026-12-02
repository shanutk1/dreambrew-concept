/* Runs before first paint: turns on the animated layout only when scripts work.
   If main.js never confirms it started, the page falls back to the plain, fully visible layout. */
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  try {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) root.classList.add('motion-ok');
  } catch (e) { /* older browsers: keep static */ }
  try {
    // The intro curtain plays once per browser tab session only.
    if (window.sessionStorage.getItem('db-intro-seen')) root.classList.add('intro-seen');
    else window.sessionStorage.setItem('db-intro-seen', '1');
  } catch (e) { root.classList.add('intro-seen'); }
  setTimeout(function () {
    if (!window.__dbReady) root.classList.remove('js', 'motion-ok');
  }, 3500);
})();
