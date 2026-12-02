/* DreamBrew redesign — Expressive build.
   Same motion language as the Balanced build (enter 650ms ease-out, leave 300ms ease-in, pop accents),
   plus kinetic type, pinned scroll scenes and camera moves. Every scene has a static fallback:
   it only switches on when the visitor hasn't asked for reduced motion. */
(function () {
  'use strict';
  window.__dbReady = true;

  var root = document.documentElement;
  var reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var fineQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  var motionOK = function () { return !reduceQuery.matches && root.classList.contains('motion-ok'); };
  var finePointer = function () { return fineQuery.matches; };

  var EASE_IN = 'cubic-bezier(.7,0,.84,0)';
  var EASE_OUT = 'cubic-bezier(.16,1,.3,1)';
  var EASE_IO = 'cubic-bezier(.65,0,.35,1)';
  var EASE_SPRING = 'cubic-bezier(.34,1.4,.64,1)';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return Math.min(b, Math.max(a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var easeOutCubic = function (t) { return 1 - Math.pow(1 - t, 3); };
  var easeOutExpo = function (t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); };
  var easeInOut = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var money = function (n) { return '£' + n.toFixed(2); };
  var px = function (n) { return n.toFixed(1) + 'px'; };

  /* Progress of a pinned block: 0 when its top meets the viewport top, 1 when its bottom meets the viewport bottom. */
  function pinProgress(el, vh) {
    var r = el.getBoundingClientRect();
    var total = r.height - vh;
    return { p: total > 0 ? clamp(-r.top / total) : 0, r: r, near: r.bottom > -100 && r.top < vh + 100 };
  }

  /* ------------------------------------------------------------------
     Messages: the one place any text reaches the visitor.
     Technical detail goes to the console only; people see plain words.
     ------------------------------------------------------------------ */
  var Messages = (function () {
    var region = document.getElementById('toasts');
    var GENERIC = 'Something went wrong. Please try again.';
    var backgroundShown = false;
    function show(text, ms) {
      if (!region) return;
      var t = document.createElement('div');
      t.className = 'toast';
      t.textContent = String(text);
      region.appendChild(t);
      while (region.children.length > 3) region.removeChild(region.firstChild);
      setTimeout(function () {
        t.classList.add('is-leaving');
        setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 320);
      }, ms || 3400);
    }
    function fail(err, plainText) { console.error('[DreamBrew]', err); show(plainText || GENERIC); }
    function background(err) {
      console.error('[DreamBrew]', err);
      if (backgroundShown) return;
      backgroundShown = true;
      show('Part of this page didn’t load properly. Refreshing the page usually fixes it.');
    }
    return { show: show, fail: fail, background: background };
  })();
  window.addEventListener('error', function (e) { Messages.background(e.error || e.message); });
  window.addEventListener('unhandledrejection', function (e) { Messages.background(e.reason); });
  function safe(name, fn) {
    try { fn(); } catch (err) { Messages.background(name + ': ' + (err && err.stack ? err.stack : err)); }
  }

  /* ------------------------------------------------------------------
     Kinetic type: split headings into words and characters
     ------------------------------------------------------------------ */
  function splitChars(el) {
    var label = el.textContent.replace(/\s+/g, ' ').trim();
    if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', label);
    var index = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var parts = child.nodeValue.split(/(\s+)/);
          var frag = document.createDocumentFragment();
          parts.forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            var wd = document.createElement('span');
            wd.className = 'wd';
            wd.setAttribute('aria-hidden', 'true');
            Array.prototype.forEach.call(part, function (c) {
              var ch = document.createElement('span');
              ch.className = 'ch';
              ch.textContent = c;
              ch.style.setProperty('--ci', index++);
              wd.appendChild(ch);
            });
            frag.appendChild(wd);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1 && child.namespaceURI !== 'http://www.w3.org/2000/svg') {
          walk(child);
        }
      });
    })(el);
    return $$('.ch', el);
  }
  function initKinetic() {
    $$('[data-chars], [data-reveal="chars"], #converge').forEach(splitChars);
  }

  /* ------------------------------------------------------------------
     Scroll-reveal: elements stagger in the order they arrive together
     ------------------------------------------------------------------ */
  var revealHooks = [];
  function initReveal() {
    var items = $$('[data-reveal]');
    $$('.cmp-body .cmp-row').forEach(function (row, r) {
      row.style.setProperty('--r', r + 1);
      $$('.mk', row).forEach(function (mk, c) { mk.style.setProperty('--c', c); });
    });
    var head = $('.cmp-head'); if (head) head.style.setProperty('--r', 0);

    function reveal(el) {
      el.classList.add('in');
      revealHooks.forEach(function (h) { h(el); });
    }
    if (!('IntersectionObserver' in window)) { items.forEach(reveal); return; }
    var io = new IntersectionObserver(function (entries) {
      var batch = entries.filter(function (e) { return e.isIntersecting; }).map(function (e) { return e.target; });
      batch.sort(function (a, b) { return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1; });
      batch.forEach(function (el, i) {
        el.style.setProperty('--i', i);
        reveal(el);
        io.unobserve(el);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });
    revealHooks.push(function (el) { $$('[data-count]', el).forEach(function (c) { countUp(c, 200); }); });
  }

  function countUp(el, delay) {
    if (!motionOK() || el.__counted) return;
    el.__counted = true;
    var to = parseFloat(el.getAttribute('data-count')) || 0;
    var pre = el.getAttribute('data-prefix') || '';
    var suf = el.getAttribute('data-suffix') || '';
    var dur = 1500;
    el.textContent = pre + '0' + suf;
    setTimeout(function () {
      var t0 = performance.now();
      (function step(now) {
        var t = clamp((now - t0) / dur);
        el.textContent = pre + Math.round(to * easeOutExpo(t)) + suf;
        if (t < 1) requestAnimationFrame(step);
      })(t0);
    }, delay || 0);
  }

  /* ------------------------------------------------------------------
     Intro curtain + hero entrance
     ------------------------------------------------------------------ */
  var hero = $('.x-hero');
  function initIntro() {
    var intro = $('#intro');
    if (!intro) return 0;
    var playing = motionOK() && !root.classList.contains('intro-seen');
    if (!playing) { intro.remove(); return 0; }
    setTimeout(function () { intro.remove(); }, 2300);
    return 1150;
  }
  function initHero() {
    if (!hero) return;
    var wait = initIntro();
    var started = false;
    function go() {
      if (started) return;
      started = true;
      setTimeout(function () {
        hero.classList.add('is-in');
        $$('[data-count]', hero).forEach(function (el) { countUp(el, 250); });
      }, 40 + wait);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go, go);
    setTimeout(go, 700);

    // pointer parallax on the can stage
    if (!motionOK() || !finePointer()) return;
    var layers = $$('[data-depth]', hero).map(function (el) { return { el: el, d: parseFloat(el.getAttribute('data-depth')) || 1 }; });
    var target = { x: 0, y: 0 }, cur = { x: 0, y: 0 }, running = false;
    hero.addEventListener('pointermove', function (e) {
      target.x = (e.clientX / window.innerWidth - .5) * 2;
      target.y = (e.clientY / window.innerHeight - .5) * 2;
      if (!running) { running = true; requestAnimationFrame(tick); }
    });
    hero.addEventListener('pointerleave', function () { target.x = 0; target.y = 0; });
    function tick() {
      cur.x = lerp(cur.x, target.x, .08);
      cur.y = lerp(cur.y, target.y, .08);
      layers.forEach(function (l) { l.el.style.translate = px(cur.x * l.d * -16) + ' ' + px(cur.y * l.d * -12); });
      if (Math.abs(cur.x - target.x) > .001 || Math.abs(cur.y - target.y) > .001) requestAnimationFrame(tick);
      else running = false;
    }
  }

  /* Hero scene: pinned camera push-in (wide screens only) */
  var heroScene = null;
  function heroWanted() { return motionOK() && window.innerWidth > 920 && window.innerHeight >= 560; }
  function initHeroScene() {
    if (!hero) return;
    heroScene = {
      copy: $('.hero-copy', hero),
      a: $('.can-a .can-scroll', hero),
      b: $('.can-b .can-scroll', hero),
      sun: $('.sun', hero),
      rays: $('.rays', hero),
      ghost: $('.hero-ghost', hero),
      flood: $('.flood', hero),
      seal: $('.seal', hero),
      cue: $('.scroll-cue', hero),
      on: false
    };
    syncHeroScene();
  }
  function syncHeroScene() {
    if (!heroScene) return;
    var want = heroWanted();
    if (want === heroScene.on) return;
    heroScene.on = want;
    hero.classList.toggle('is-live', want);
    if (!want) {
      ['copy', 'a', 'b', 'sun', 'rays', 'ghost', 'seal', 'cue'].forEach(function (k) {
        if (heroScene[k]) { heroScene[k].style.transform = ''; heroScene[k].style.opacity = ''; }
      });
      if (heroScene.flood) heroScene.flood.style.clipPath = '';
    }
  }
  function updateHero(vh, vw) {
    if (!heroScene || !heroScene.on) return;
    var s = pinProgress(hero, vh);
    if (!s.near) return;
    var p = s.p;
    var e = easeInOut(p);
    heroScene.copy.style.transform = 'translate3d(0,' + px(-p * 160) + ',0)';
    heroScene.copy.style.opacity = clamp(1 - p * 1.9).toFixed(3);
    heroScene.a.style.transform = 'translate3d(' + px(-e * vw * .3) + ',' + px(e * vh * .14) + ',0) rotate(' + (-e * 30).toFixed(2) + 'deg) scale(' + (1 + e * .55).toFixed(3) + ')';
    heroScene.b.style.transform = 'translate3d(' + px(e * vw * .12) + ',' + px(-e * vh * .2) + ',0) rotate(' + (e * 24).toFixed(2) + 'deg) scale(' + (1 + e * .9).toFixed(3) + ')';
    heroScene.sun.style.transform = 'scale(' + (1 + e * 2.4).toFixed(3) + ')';
    heroScene.rays.style.opacity = clamp(1 - p * 1.6).toFixed(3);
    heroScene.seal.style.opacity = clamp(1 - p * 2.5).toFixed(3);
    heroScene.cue.style.opacity = clamp(1 - p * 4).toFixed(3);
    heroScene.ghost.style.transform = 'translate(-50%,-50%) scale(' + (1 + e * .9).toFixed(3) + ')';
    heroScene.ghost.style.opacity = clamp(1 - p * 1.4).toFixed(3);
    var f = easeInOut(clamp((p - .62) / .38));
    heroScene.flood.style.clipPath = 'circle(' + (f * 150).toFixed(2) + '% at 72% 56%)';
  }

  /* ------------------------------------------------------------------
     Cursor follower (desktop only)
     ------------------------------------------------------------------ */
  function initCursor() {
    var c = $('#cursor'), label = $('#cursorLabel');
    if (!c || !motionOK() || !finePointer()) return;
    var target = { x: -100, y: -100 }, cur = { x: -100, y: -100 }, running = false;
    function tick() {
      cur.x = lerp(cur.x, target.x, .18);
      cur.y = lerp(cur.y, target.y, .18);
      c.style.transform = 'translate3d(' + px(cur.x) + ',' + px(cur.y) + ',0)';
      if (Math.abs(cur.x - target.x) > .1 || Math.abs(cur.y - target.y) > .1) requestAnimationFrame(tick);
      else running = false;
    }
    document.addEventListener('pointermove', function (e) {
      target.x = e.clientX; target.y = e.clientY;
      c.classList.remove('is-away');
      if (!running) { running = true; requestAnimationFrame(tick); }
    }, { passive: true });
    document.addEventListener('pointerover', function (e) {
      var t = e.target;
      var tagged = t.closest && t.closest('[data-cursor]');
      var interactive = t.closest && t.closest('a, button, label, input, summary, [role="radio"]');
      if (tagged && !(interactive && tagged.contains(interactive) && interactive !== tagged && interactive.tagName === 'BUTTON')) {
        label.textContent = tagged.getAttribute('data-cursor');
        c.classList.add('has-label'); c.classList.remove('is-hover');
      } else if (interactive) {
        c.classList.add('is-hover'); c.classList.remove('has-label');
      } else {
        c.classList.remove('is-hover', 'has-label');
      }
    });
    document.documentElement.addEventListener('pointerleave', function () { c.classList.add('is-away'); });
  }

  /* ------------------------------------------------------------------
     Magnetic buttons
     ------------------------------------------------------------------ */
  function initMagnetic() {
    if (!motionOK() || !finePointer()) return;
    $$('.magnetic').forEach(function (btn) {
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        var dx = clamp((e.clientX - (r.left + r.width / 2)) * .35, -18, 18);
        var dy = clamp((e.clientY - (r.top + r.height / 2)) * .45, -12, 12);
        btn.style.translate = px(dx) + ' ' + px(dy);
      });
      btn.addEventListener('pointerleave', function () { btn.style.translate = '0px 0px'; });
    });
  }

  /* ------------------------------------------------------------------
     Header
     ------------------------------------------------------------------ */
  var header = $('#header');
  var lastY = window.scrollY;
  var holdHeaderUntil = 0;
  function updateHeader(y) {
    if (!header) return;
    header.classList.toggle('is-scrolled', y > 24);
    if (performance.now() < holdHeaderUntil) { header.classList.remove('is-hidden'); return; }
    if (y > 500 && y > lastY + 6) header.classList.add('is-hidden');
    else if (y < lastY - 6 || y < 200) header.classList.remove('is-hidden');
  }

  /* ------------------------------------------------------------------
     Reels: hover to preview, tap for sound; pinned horizontal travel
     ------------------------------------------------------------------ */
  var dreams = { on: false };
  function initReels() {
    var scroller = $('#reels');
    if (!scroller) return;
    var reels = $$('.reel', scroller);
    var bar = $('#reelsBar');
    dreams.section = $('.x-dreams');
    dreams.pin = $('.dreams-pin');
    dreams.track = scroller;
    dreams.bar = bar;
    dreams.distance = 0;

    function video(r) { return $('video', r); }
    function ensureSrc(r) { var v = video(r); if (!v.getAttribute('src')) v.src = r.getAttribute('data-src'); return v; }
    function setLabel(r) {
      var b = $('.sound', r);
      if (b) b.setAttribute('aria-label', r.classList.contains('has-sound') ? 'Turn sound off' : 'Play with sound');
    }
    function stop(r) {
      var v = video(r);
      if (!v.paused) v.pause();
      v.muted = true;
      r.classList.remove('has-sound', 'is-playing');
      setLabel(r);
    }
    function start(r, withSound) {
      reels.forEach(function (o) { if (o !== r) stop(o); });
      var v = ensureSrc(r);
      v.muted = !withSound;
      r.classList.toggle('has-sound', !!withSound);
      r.classList.add('is-playing');
      setLabel(r);
      var p = v.play();
      if (p && p.catch) {
        p.catch(function (err) {
          if (err && err.name === 'AbortError') return;
          console.warn('[DreamBrew] video playback', err);
          if (withSound) {
            v.muted = true; r.classList.remove('has-sound'); setLabel(r);
            v.play().catch(function () { /* poster stays visible */ });
            Messages.show('Tap the story again to turn the sound on.');
          } else {
            r.classList.remove('is-playing');
          }
        });
      }
    }
    if (finePointer()) {
      reels.forEach(function (r) {
        r.addEventListener('mouseenter', function () {
          var anySound = reels.some(function (o) { return o.classList.contains('has-sound'); });
          if (!anySound) start(r, false);
        });
        r.addEventListener('mouseleave', function () { if (!r.classList.contains('has-sound')) stop(r); });
      });
    }
    reels.forEach(function (r) {
      r.addEventListener('click', function () {
        if (r.classList.contains('has-sound')) {
          if (finePointer()) { video(r).muted = true; r.classList.remove('has-sound'); setLabel(r); }
          else stop(r);
        } else {
          start(r, true);
        }
      });
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { if (!es[0].isIntersecting) reels.forEach(stop); }, { threshold: 0 }).observe(dreams.section);
    }

    // native horizontal scroll (static mode)
    function nativeProgress() {
      if (dreams.on || !bar) return;
      var max = scroller.scrollWidth;
      var ratio = max > 0 ? clamp((scroller.scrollLeft + scroller.clientWidth) / max, .08, 1) : 1;
      bar.style.transform = 'scaleX(' + ratio.toFixed(3) + ')';
    }
    scroller.addEventListener('scroll', function () { requestAnimationFrame(nativeProgress); }, { passive: true });
    nativeProgress();

    function page(dir) {
      var card = reels[0];
      var step = card ? (card.getBoundingClientRect().width + 18) * 2 : 400;
      var behavior = motionOK() ? 'smooth' : 'auto';
      if (dreams.on) window.scrollBy({ top: dir * step, behavior: behavior });
      else scroller.scrollBy({ left: dir * step, behavior: behavior });
    }
    var prev = $('#reelsPrev'), next = $('#reelsNext');
    if (prev) prev.addEventListener('click', function () { page(-1); });
    if (next) next.addEventListener('click', function () { page(1); });

    if (motionOK()) {
      dreams.on = true;
      dreams.section.classList.add('is-live');
      measureDreams();
      window.addEventListener('load', measureDreams);
    }
  }
  function measureDreams() {
    if (!dreams.on) return;
    var t = dreams.track;
    t.style.transform = 'none';
    var last = t.lastElementChild;
    if (!last) return;
    var padRight = parseFloat(getComputedStyle(t).paddingRight) || 0;
    var contentRight = last.getBoundingClientRect().right - t.getBoundingClientRect().left + padRight;
    dreams.distance = Math.max(0, contentRight - t.clientWidth);
    dreams.section.style.setProperty('--pin-h', (dreams.distance + window.innerHeight) + 'px');
  }
  function updateDreams(vh) {
    if (!dreams.on) return;
    var s = pinProgress(dreams.pin, vh);
    if (!s.near) return;
    dreams.track.style.transform = 'translate3d(' + px(-s.p * dreams.distance) + ',0,0)';
    if (dreams.bar) dreams.bar.style.transform = 'scaleX(' + Math.max(.06, s.p).toFixed(3) + ')';
  }

  /* ------------------------------------------------------------------
     Loops + velocity: ribbons skew and reel cards lean with scroll speed
     ------------------------------------------------------------------ */
  function duplicateTrack(track) {
    Array.prototype.slice.call(track.children).forEach(function (k) {
      var c = k.cloneNode(true);
      c.setAttribute('aria-hidden', 'true');
      if (c.tagName === 'IMG') c.alt = '';
      track.appendChild(c);
    });
  }
  var marqueeRows = [];
  var skew = { cur: 0, target: 0, running: false };
  function initLoops() {
    $$('.marquee-track, .gallery-track').forEach(duplicateTrack);
    marqueeRows = $$('.marquee-row');
  }
  function kickSkew(velocity) {
    if (!motionOK()) return;
    skew.target = clamp(velocity * .22, -8, 8);
    if (!skew.running) { skew.running = true; requestAnimationFrame(skewTick); }
  }
  function skewTick() {
    skew.cur = lerp(skew.cur, skew.target, .14);
    skew.target = lerp(skew.target, 0, .08);
    marqueeRows.forEach(function (row, i) { row.style.transform = 'skewX(' + (i % 2 ? -skew.cur : skew.cur).toFixed(2) + 'deg)'; });
    if (dreams.on && dreams.track) dreams.track.style.setProperty('--tilt', (-skew.cur * .7).toFixed(2) + 'deg');
    if (Math.abs(skew.cur) > .02 || Math.abs(skew.target) > .02) requestAnimationFrame(skewTick);
    else {
      skew.running = false;
      marqueeRows.forEach(function (row) { row.style.transform = ''; });
      if (dreams.track) dreams.track.style.setProperty('--tilt', '0deg');
    }
  }

  /* ------------------------------------------------------------------
     Story: stack fans out, cards get crossed out, then flip to funded
     ------------------------------------------------------------------ */
  var story = null;
  function initStory() {
    var section = $('.x-story');
    if (!section || !motionOK()) return;
    section.classList.add('is-live');
    story = {
      track: $('.story-track', section),
      stage: $('.story-stage', section),
      words: $$('.story-a .w', section),
      a: $('.story-a', section),
      b: $('.story-b', section),
      flips: $$('.flip', section)
    };
  }
  function updateStory(vh) {
    if (!story) return;
    var s = pinProgress(story.track, vh);
    if (!s.near) return;
    var p = s.p;
    story.stage.style.setProperty('--p', p.toFixed(4));

    var n = story.words.length, span = .26 / n;
    story.words.forEach(function (w, i) {
      w.style.opacity = (.12 + .88 * clamp((p - .02 - i * span) / span)).toFixed(3);
    });

    // fan out from a stack (layout positions are unaffected by transforms, so this is stable)
    var step = story.flips.length > 1 ? story.flips[1].offsetLeft - story.flips[0].offsetLeft : 0;
    var fan = easeOutCubic(clamp(p / .18));
    story.flips.forEach(function (f, i) {
      var k = 1 - fan, d = 1 - i;
      f.style.transform = 'translate3d(' + px(d * step * k) + ',' + px((i === 1 ? -10 : 18) * k) + ',0) rotate(' + (-d * 8 * k).toFixed(2) + 'deg) scale(' + (.9 + .1 * fan).toFixed(3) + ')';
      var xt = easeOutCubic(clamp((p - .2 - i * .05) / .08));
      f.style.setProperty('--xd', (1 - xt).toFixed(3));
      f.style.setProperty('--xs', (.5 + .5 * xt).toFixed(3));
      f.style.setProperty('--xo', xt.toFixed(3));
      f.style.setProperty('--r', (180 * easeInOut(clamp((p - .5 - i * .07) / .16))).toFixed(2) + 'deg');
    });

    var h = easeInOut(clamp((p - .42) / .12));
    story.a.style.opacity = (1 - h).toFixed(3);
    story.a.style.transform = 'translateY(' + px(-50 * h) + ') scale(' + (1 - .06 * h).toFixed(3) + ')';
    story.b.style.opacity = h.toFixed(3);
    story.b.style.transform = 'translateY(' + px(50 * (1 - h)) + ') scale(' + (1.06 - .06 * h).toFixed(3) + ')';
  }

  /* ------------------------------------------------------------------
     Iris: a small card opens to fill the screen
     ------------------------------------------------------------------ */
  var iris = null;
  function initIris() {
    var section = $('.iris');
    if (!section) return;
    var video = $('video', section);
    if (video && 'IntersectionObserver' in window && motionOK()) {
      new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { var pr = video.play(); if (pr && pr.catch) pr.catch(function (e) { console.warn('[DreamBrew] iris video', e); }); }
        else video.pause();
      }, { threshold: .05 }).observe(section);
    } else if (video) {
      video.setAttribute('controls', '');
    }
    if (!motionOK()) return;
    section.classList.add('is-live');
    iris = {
      pin: $('.iris-pin', section),
      win: $('.iris-window', section),
      l: $('.iris-l', section),
      r: $('.iris-r', section),
      copy: $('.iris-copy', section)
    };
  }
  function updateIris(vh, vw) {
    if (!iris) return;
    var s = pinProgress(iris.pin, vh);
    if (!s.near) return;
    var p = s.p;
    var e = easeInOut(clamp(p / .48));
    var ch = Math.min(vh * .56, 520), cw = ch * 9 / 16;
    var it = (vh - ch) / 2 * (1 - e), il = (vw - cw) / 2 * (1 - e);
    iris.win.style.setProperty('--it', px(it));
    iris.win.style.setProperty('--il', px(il));
    iris.win.style.setProperty('--ir', px(30 * (1 - e)));
    var w = easeOutCubic(clamp((p - .3) / .3));
    iris.l.style.transform = 'translate3d(' + ((1 - w) * -70).toFixed(2) + 'vw,0,0)';
    iris.l.style.opacity = w.toFixed(3);
    iris.r.style.transform = 'translate3d(' + ((1 - w) * 70).toFixed(2) + 'vw,0,0)';
    iris.r.style.opacity = w.toFixed(3);
    iris.copy.classList.toggle('is-shown', p > .6);
  }

  /* ------------------------------------------------------------------
     Manifesto rows: scrubbed sideways at different speeds
     ------------------------------------------------------------------ */
  var manifesto = null;
  function initManifesto() {
    var section = $('.manifesto');
    if (!section || !motionOK()) return;
    manifesto = { el: section, rows: $$('.mf-row', section).map(function (r) { return { el: r, s: parseFloat(r.getAttribute('data-speed')) || .3 }; }) };
  }
  function updateManifesto(vh) {
    if (!manifesto) return;
    var r = manifesto.el.getBoundingClientRect();
    if (r.bottom < -50 || r.top > vh + 50) return;
    var travel = vh - r.top;
    manifesto.rows.forEach(function (row) {
      row.el.style.transform = 'translate3d(calc(-18% + ' + px(travel * row.s) + '),0,0)';
    });
  }

  /* ------------------------------------------------------------------
     Shop: tilt, colour wipe, ghost word, stack picker, add to basket
     ------------------------------------------------------------------ */
  var EDITIONS = {
    purpose: {
      name: 'Purpose Coffee', ghost: 'Purpose', bg: '#FFF8D6',
      desc: 'Smooth, milky, lightly sweet. Your go-to café latte.',
      facts: ['250ml', '125mg caffeine', 'Robusta + whole milk'],
      nutri: 'assets/nutri-purpose.png', nutriAlt: 'DreamBrew Purpose Coffee printed nutrition label'
    },
    focus: {
      name: 'Focus Coffee', ghost: 'Focus', bg: '#E8F5FC',
      desc: 'The same creamy café base, plus Lion’s Mane mushroom extract, Green Tea extract and a touch more caffeine.',
      facts: ['250ml', '150mg caffeine', 'Lion’s Mane + Green Tea'],
      nutri: 'assets/nutri-focus.png', nutriAlt: 'DreamBrew Focus Coffee printed nutrition label'
    }
  };
  var shop = { edition: 'purpose', price: 44.98, cart: 0, busy: false };

  function initShop() {
    var seg = $('.seg');
    var stage = $('#shopStage');
    var editionBox = $('.edition');
    var nameEl = $('#editionName'), descEl = $('#editionDesc'), factsEl = $('#editionFacts');
    var ghost = $('#shopGhost');
    var cansBox = $('.shop-cans', stage);
    var canAnims = [];
    if (!seg || !stage) return;
    seg.setAttribute('data-active', shop.edition);
    stage.setAttribute('data-bg', shop.edition);

    function renderText(ed) {
      nameEl.textContent = ed.name;
      descEl.textContent = ed.desc;
      factsEl.textContent = '';
      ed.facts.forEach(function (f) { var li = document.createElement('li'); li.textContent = f; factsEl.appendChild(li); });
    }

    function wipe(key) {
      var w = document.createElement('div');
      w.className = 'wipe';
      w.style.background = EDITIONS[key].bg;
      stage.insertBefore(w, stage.firstChild);
      var at = key === 'focus' ? '82% 50%' : '18% 50%';
      var a = w.animate([{ clipPath: 'circle(0% at ' + at + ')' }, { clipPath: 'circle(150% at ' + at + ')' }], { duration: 800, easing: EASE_IO, fill: 'forwards' });
      a.onfinish = function () { stage.setAttribute('data-bg', key); w.remove(); };
    }
    function swapGhost(key) {
      if (!ghost) return;
      var base = 'translate(-50%,-50%)';
      var out = ghost.animate([{ transform: base, opacity: 1 }, { transform: 'translate(-50%,-90%)', opacity: 0 }], { duration: 260, easing: EASE_IN, fill: 'forwards' });
      out.onfinish = function () {
        ghost.textContent = EDITIONS[key].ghost;
        out.cancel();
        ghost.animate([{ transform: 'translate(-50%,-10%)', opacity: 0 }, { transform: base, opacity: 1 }], { duration: 700, easing: EASE_OUT });
      };
    }

    function setEdition(key, focusBtn) {
      if (key === shop.edition || !EDITIONS[key]) return;
      var prevKey = shop.edition;
      shop.edition = key;
      $$('button', seg).forEach(function (b) {
        var on = b.getAttribute('data-edition') === key;
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
        if (on && focusBtn) b.focus();
      });
      seg.setAttribute('data-active', key);
      stage.setAttribute('data-edition', key);

      var outCan = $('[data-can="' + prevKey + '"]', stage);
      var inCan = $('[data-can="' + key + '"]', stage);
      canAnims.forEach(function (a) { a.cancel(); });
      canAnims = [];

      if (!motionOK() || !outCan.animate) {
        outCan.classList.remove('is-active');
        inCan.classList.add('is-active');
        stage.setAttribute('data-bg', key);
        if (ghost) ghost.textContent = EDITIONS[key].ghost;
        renderText(EDITIONS[key]);
        return;
      }
      wipe(key);
      swapGhost(key);
      var dir = key === 'focus' ? 1 : -1;
      var out = outCan.animate([
        { transform: 'none', opacity: 1 },
        { transform: 'translate(' + (-dir * 60) + '%, 6%) rotate(' + (-dir * 28) + 'deg) scale(.8)', opacity: 0 }
      ], { duration: 380, easing: EASE_IN, fill: 'forwards' });
      inCan.classList.add('is-active');
      var inn = inCan.animate([
        { transform: 'translate(' + (dir * 70) + '%, 30%) rotate(' + (dir * 30) + 'deg) scale(.8)', opacity: 0 },
        { transform: 'none', opacity: 1 }
      ], { duration: 950, delay: 160, easing: EASE_SPRING, fill: 'backwards' });
      canAnims.push(out, inn);
      out.onfinish = function () { outCan.classList.remove('is-active'); out.cancel(); };

      editionBox.classList.add('is-swapping');
      setTimeout(function () { renderText(EDITIONS[key]); editionBox.classList.remove('is-swapping'); }, 230);
    }

    $$('button', seg).forEach(function (b) {
      b.tabIndex = b.getAttribute('aria-checked') === 'true' ? 0 : -1;
      b.addEventListener('click', function () { setEdition(b.getAttribute('data-edition')); });
    });
    seg.addEventListener('keydown', function (e) {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.key) === -1) return;
      e.preventDefault();
      setEdition(shop.edition === 'purpose' ? 'focus' : 'purpose', true);
    });

    // 3D tilt of the product stage
    if (motionOK() && finePointer()) {
      var tgt = { x: 0, y: 0 }, cur = { x: 0, y: 0 }, running = false;
      stage.addEventListener('pointermove', function (e) {
        var r = stage.getBoundingClientRect();
        tgt.x = (e.clientX - r.left) / r.width - .5;
        tgt.y = (e.clientY - r.top) / r.height - .5;
        if (!running) { running = true; requestAnimationFrame(tick); }
      });
      stage.addEventListener('pointerleave', function () { tgt.x = 0; tgt.y = 0; if (!running) { running = true; requestAnimationFrame(tick); } });
      var tick = function () {
        cur.x = lerp(cur.x, tgt.x, .1);
        cur.y = lerp(cur.y, tgt.y, .1);
        stage.style.transform = 'perspective(1100px) rotateX(' + (-cur.y * 10).toFixed(2) + 'deg) rotateY(' + (cur.x * 12).toFixed(2) + 'deg)';
        cansBox.style.transform = 'translate3d(' + px(cur.x * 14) + ',' + px(cur.y * 10) + ',0)';
        if (Math.abs(cur.x - tgt.x) > .001 || Math.abs(cur.y - tgt.y) > .001) requestAnimationFrame(tick);
        else running = false;
      };
    }

    var priceEl = $('#addPrice');
    function tweenPrice(to) {
      var from = shop.price;
      shop.price = to;
      if (!motionOK()) { priceEl.textContent = money(to); return; }
      var t0 = performance.now(), dur = 450;
      (function step(now) {
        var t = clamp((now - t0) / dur);
        priceEl.textContent = money(lerp(from, to, easeOutCubic(t)));
        if (t < 1) requestAnimationFrame(step);
      })(t0);
    }
    $$('input[name="stack"]').forEach(function (inp) {
      inp.addEventListener('change', function () { if (inp.checked) tweenPrice(parseFloat(inp.getAttribute('data-price'))); });
    });

    var addBtn = $('#addBtn');
    var cartBtn = $('#cartBtn');
    var cartCount = $('#cartCount');
    function bumpCart() {
      shop.cart += 1;
      cartCount.textContent = String(shop.cart);
      cartBtn.setAttribute('aria-label', 'Open basket, ' + shop.cart + (shop.cart === 1 ? ' item' : ' items'));
      cartBtn.classList.remove('bump');
      void cartBtn.offsetWidth;
      cartBtn.classList.add('bump');
    }
    function flyToCart(done) {
      var src = $('.shop-can.is-active', stage);
      if (!motionOK() || !src || !src.animate) { done(); return; }
      holdHeaderUntil = performance.now() + 1700;
      header.classList.remove('is-hidden');
      var a = src.getBoundingClientRect();
      var b = cartBtn.getBoundingClientRect();
      var clone = src.cloneNode();
      clone.removeAttribute('data-can');
      clone.className = 'fly-can';
      clone.alt = '';
      clone.style.left = a.left + 'px';
      clone.style.top = a.top + 'px';
      clone.style.width = a.width + 'px';
      clone.style.height = a.height + 'px';
      document.body.appendChild(clone);
      var dx = (b.left + b.width / 2) - (a.left + a.width / 2);
      var dy = (b.top + b.height / 2) - (a.top + a.height / 2);
      var anim = clone.animate([
        { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
        { transform: 'translate(' + dx * .4 + 'px,' + (dy * .4 - 180) + 'px) scale(.45) rotate(-200deg)', opacity: 1, offset: .55 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.06) rotate(-380deg)', opacity: .4 }
      ], { duration: 1000, easing: EASE_IO, fill: 'forwards' });
      anim.onfinish = function () { clone.remove(); done(); };
    }
    addBtn.addEventListener('click', function () {
      if (shop.busy) return;
      shop.busy = true;
      var picked = $('input[name="stack"]:checked');
      var label = (picked ? picked.getAttribute('data-name') : 'Dream Stack') + ', ' + EDITIONS[shop.edition].name;
      addBtn.classList.add('is-added');
      flyToCart(function () { bumpCart(); Messages.show(label + ' added to the demo basket. This concept doesn’t take orders.'); });
      setTimeout(function () { addBtn.classList.remove('is-added'); shop.busy = false; }, 1900);
    });
    cartBtn.addEventListener('click', function () {
      Messages.show(shop.cart
        ? 'You have ' + shop.cart + (shop.cart === 1 ? ' item' : ' items') + ' in the demo basket. This is a design concept, so nothing is sold here. Visit dreambrew.com to buy.'
        : 'The demo basket is empty. This is a design concept, so nothing is sold here.');
    });

    var modal = $('#nutriModal');
    var nutriBtn = $('#nutriBtn');
    if (modal && nutriBtn && modal.showModal) {
      var close = function () {
        if (!modal.open || modal.classList.contains('is-closing')) return;
        if (!motionOK()) { modal.close(); return; }
        modal.classList.add('is-closing');
        setTimeout(function () { modal.classList.remove('is-closing'); modal.close(); }, 220);
      };
      nutriBtn.addEventListener('click', function () {
        var ed = EDITIONS[shop.edition];
        $('#nutriTitle').textContent = ed.name + ' nutrition';
        var img = $('#nutriImg'); img.src = ed.nutri; img.alt = ed.nutriAlt;
        modal.showModal();
      });
      $('.modal-close', modal).addEventListener('click', close);
      modal.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
      modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    } else if (nutriBtn) {
      nutriBtn.addEventListener('click', function () { window.open(EDITIONS[shop.edition].nutri, '_blank', 'noopener'); });
    }
  }

  /* ------------------------------------------------------------------
     Ritual: pinned, one word at a time
     ------------------------------------------------------------------ */
  var ritual = null;
  function initRitual() {
    var section = $('.x-ritual');
    if (!section || !motionOK()) return;
    section.classList.add('is-live');
    ritual = {
      pin: $('.ritual-pin', section),
      words: $$('.ritual-words li', section),
      card: $('.ritual-card', section),
      can: $('.ritual-can', section),
      caps: $$('.rc', section),
      step: -1
    };
  }
  function updateRitual(vh) {
    if (!ritual) return;
    var s = pinProgress(ritual.pin, vh);
    if (!s.near) return;
    var p = s.p;
    var step = Math.min(3, Math.floor(p * 4));
    if (step !== ritual.step) {
      ritual.step = step;
      ritual.words.forEach(function (w, i) {
        w.classList.toggle('is-active', i === step);
        w.classList.toggle('is-done', i < step);
      });
      ritual.caps.forEach(function (c, i) { c.classList.toggle('is-active', i === step); });
      ritual.card.setAttribute('data-step', step);
    }
    var wob = Math.sin(p * Math.PI * 4);
    ritual.can.style.transform = 'translate3d(0,' + px(-20 + wob * 14) + ',0) rotate(' + (-16 + p * 32).toFixed(2) + 'deg) scale(' + (.96 + .06 * Math.abs(wob)).toFixed(3) + ')';
  }

  /* ------------------------------------------------------------------
     CTA letters converge; footer wordmark rises; band drifts
     ------------------------------------------------------------------ */
  var converge = null;
  function initConverge() {
    var el = $('#converge');
    if (!el || !motionOK()) return;
    converge = { el: el, chars: $$('.ch', el) };
  }
  function updateConverge(vh) {
    if (!converge) return;
    var r = converge.el.getBoundingClientRect();
    if (r.bottom < -100 || r.top > vh + 100) return;
    var e = easeOutCubic(clamp((vh - r.top) / (vh * .75)));
    var k = 1 - e, n = converge.chars.length, mid = (n - 1) / 2;
    converge.chars.forEach(function (c, i) {
      var d = i - mid;
      c.style.transform = 'translate3d(' + px(d * 46 * k) + ',' + px((i % 2 ? 1 : -1) * 70 * k) + ',0) rotate(' + (d * 9 * k).toFixed(2) + 'deg)';
      c.style.opacity = (.15 + .85 * e).toFixed(3);
    });
  }
  var band = $('.wordmark-band');
  var cta = $('.x-cta');
  var footer = $('.x-footer');
  var giant = $('.footer-giant img');
  function updateParallax(vh) {
    if (!motionOK()) return;
    if (band && cta) {
      var r = cta.getBoundingClientRect();
      if (r.bottom > 0 && r.top < vh) {
        var p = clamp((vh - r.top) / (vh + r.height));
        band.style.transform = 'translate3d(' + (-8 - 60 * p).toFixed(2) + 'vw,0,0)';
      }
    }
    if (giant && footer) {
      var f = footer.getBoundingClientRect();
      if (f.top < vh) {
        var e = clamp((vh - f.top) / f.height);
        giant.style.setProperty('--fy', ((1 - easeOutCubic(e)) * 70).toFixed(2) + '%');
      }
    }
  }

  /* ------------------------------------------------------------------
     FAQ, newsletter, demo links, order bar
     ------------------------------------------------------------------ */
  function initFaq() {
    var items = $$('.qa');
    items.forEach(function (qa) {
      var btn = $('button', qa);
      btn.addEventListener('click', function () {
        var open = !qa.classList.contains('is-open');
        items.forEach(function (o) { o.classList.remove('is-open'); $('button', o).setAttribute('aria-expanded', 'false'); });
        if (open) { qa.classList.add('is-open'); btn.setAttribute('aria-expanded', 'true'); }
      });
    });
  }
  function initJoin() {
    var form = $('#joinForm');
    if (!form) return;
    var input = $('#joinEmail'), msg = $('#joinMsg');
    var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = input.value.trim();
      msg.className = 'form-msg';
      if (!EMAIL.test(v) || v.length > 254) {
        input.classList.remove('is-invalid'); void input.offsetWidth; input.classList.add('is-invalid');
        input.setAttribute('aria-invalid', 'true');
        msg.classList.add('err');
        msg.textContent = 'Please enter a valid email address, like name@example.com.';
        input.focus();
        return;
      }
      input.removeAttribute('aria-invalid');
      input.classList.remove('is-invalid');
      msg.classList.add('ok');
      msg.textContent = 'Thanks! You’re on the list. Dreamers’ stories are on their way.';
      form.reset();
    });
  }
  function initDemoLinks() {
    $$('[data-demo]').forEach(function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); Messages.show('That page isn’t part of this design preview yet.'); });
    });
  }
  var bar = { el: null, shopVisible: false, footerVisible: false };
  function initOrderBar() {
    bar.el = $('#orderBar');
    if (!bar.el || !('IntersectionObserver' in window)) return;
    var shopEl = $('#shop');
    new IntersectionObserver(function (es) { bar.shopVisible = es[0].isIntersecting; updateOrderBar(window.scrollY); }).observe(shopEl);
    new IntersectionObserver(function (es) { bar.footerVisible = es[0].isIntersecting; updateOrderBar(window.scrollY); }).observe(footer);
    // the iris scene carries its own call to action, so the bar steps aside there
    var irisEl = $('.iris');
    if (irisEl) new IntersectionObserver(function (es) { bar.irisVisible = es[0].isIntersecting; updateOrderBar(window.scrollY); }, { threshold: .3 }).observe(irisEl);
  }
  function updateOrderBar(y) {
    if (!bar.el) return;
    var pastHero = hero ? y > hero.offsetHeight * .7 : y > 500;
    bar.el.classList.toggle('is-shown', pastHero && !bar.shopVisible && !bar.footerVisible && !bar.irisVisible);
  }

  /* ------------------------------------------------------------------
     One scroll loop for everything scroll-linked
     ------------------------------------------------------------------ */
  var progressBar = $('#scrollProgress');
  function initScrollLoop() {
    var ticking = false;
    function frame() {
      ticking = false;
      var y = window.scrollY, vh = window.innerHeight, vw = window.innerWidth;
      updateHeader(y);
      updateHero(vh, vw);
      updateDreams(vh);
      updateStory(vh);
      updateIris(vh, vw);
      updateManifesto(vh);
      updateRitual(vh);
      updateConverge(vh);
      updateParallax(vh);
      updateOrderBar(y);
      if (progressBar) {
        var max = document.documentElement.scrollHeight - vh;
        progressBar.style.transform = 'scaleX(' + (max > 0 ? clamp(y / max) : 0).toFixed(4) + ')';
      }
      kickSkew(y - lastY);
      lastY = y;
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }, { passive: true });
    window.addEventListener('resize', function () {
      syncHeroScene();
      measureDreams();
      requestAnimationFrame(frame);
    });
    frame();
  }

  function watchMotionPreference() {
    if (!reduceQuery.addEventListener) return;
    reduceQuery.addEventListener('change', function () {
      if (reduceQuery.matches) window.location.reload();
    });
  }

  safe('kinetic', initKinetic);
  safe('reveal', initReveal);
  safe('hero', initHero);
  safe('hero-scene', initHeroScene);
  safe('cursor', initCursor);
  safe('magnetic', initMagnetic);
  safe('reels', initReels);
  safe('loops', initLoops);
  safe('story', initStory);
  safe('iris', initIris);
  safe('manifesto', initManifesto);
  safe('shop', initShop);
  safe('ritual', initRitual);
  safe('converge', initConverge);
  safe('faq', initFaq);
  safe('join', initJoin);
  safe('demo', initDemoLinks);
  safe('orderbar', initOrderBar);
  safe('scroll', initScrollLoop);
  safe('motion-pref', watchMotionPreference);
})();
