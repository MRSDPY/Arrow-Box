// Viewport manager: makes the game fit any screen (phones, tablets, desktop portals in iframes).
//
//  - Sets <body> classes:  `landscape` (wide screens: side-by-side layout)
//                          `short`     (very short screens: compact UI)
//                          `desk`      (wide screen + mouse in a browser: web portals on a computer).
//    Everything made for desktop portals hangs on `desk`: phones and tablets (touch, any direction) and the
//    store app never get it, so their layout stays exactly the same.
//  - Sets CSS var --ui on <html>: scale factor for the HTML UI (HUD, boosters, popups, home).
//  - Fires a `gameviewport` event on window after every change so canvases can re-layout.
//  - Blocks browser behaviour that breaks a game in an iframe or on mobile: page scrolling
//    with arrow keys / space, pinch zoom, long-press menus, pull-to-refresh, double-tap zoom.
(function (global) {
  'use strict';

  const root = document.documentElement;
  let lastKey = '';
  const app = !!(global.HSCORE_BUILD && /android|ios/.test(global.HSCORE_BUILD.platform));
  const mouse = global.matchMedia ? global.matchMedia('(hover: hover) and (pointer: fine)') : null;

  function measure() {
    const vv = global.visualViewport;
    const W = Math.round(vv ? vv.width : global.innerWidth);
    const H = Math.round(vv ? vv.height : global.innerHeight);
    const landscape = W > H * 1.05;
    // reference designs: portrait 390x760, landscape 900x560
    const ui = landscape ? Math.min(W / 900, H / 560) : Math.min(W / 390, H / 760);
    const short = H < 430;
    const desk = landscape && !short && !app && !!(mouse && mouse.matches);
    const scale = Math.max(0.62, Math.min(desk ? 1.9 : 1.4, ui));
    const key = W + 'x' + H + landscape + short + desk + scale.toFixed(3);
    if (key === lastKey) return;
    lastKey = key;
    root.style.setProperty('--ui', scale.toFixed(3));
    document.body.classList.toggle('landscape', landscape);
    document.body.classList.toggle('portrait', !landscape);
    document.body.classList.toggle('short', short);
    document.body.classList.toggle('desk', desk);
    global.dispatchEvent(new CustomEvent('gameviewport', { detail: { width: W, height: H, landscape, short, desk, scale } }));
  }

  let raf = 0;
  function schedule() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(measure);
  }

  function init() {
    measure();
    global.addEventListener('resize', schedule);
    global.addEventListener('orientationchange', () => {
      schedule();
      // iOS reports the new size a little after the event
      setTimeout(schedule, 250);
      setTimeout(schedule, 600);
    });
    if (global.visualViewport) global.visualViewport.addEventListener('resize', schedule);

    // Lists that scroll on their own (class "scroll-y", e.g. the Skin Shop grid) and the debug panel
    // keep their touch drag and mouse wheel; everything else is blocked below (no page bounce / zoom).
    const scrollsItself = (e) => !!(e.target && e.target.closest && e.target.closest('#dbgPanel, .scroll-y'));
    document.querySelectorAll('.scroll-y').forEach(watchScroll);

    // keep keys from scrolling the host page (portal iframes)
    global.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) {
        const tag = (e.target && e.target.tagName) || '';
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault();
      }
    }, { passive: false });
    global.addEventListener('wheel', (e) => {
      if (!scrollsItself(e)) e.preventDefault();
    }, { passive: false });
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault()); // iOS pinch
    document.addEventListener('dblclick', (e) => e.preventDefault());
    document.addEventListener('touchmove', (e) => {
      if (!scrollsItself(e)) e.preventDefault();
    }, { passive: false });
  }

  // Shows that a .scroll-y list scrolls: classes more-above / more-below (index.html fades that edge)
  // while there is more content in that direction. Updated on scroll, when the list changes size
  // (its popup opens) and when its content is rebuilt.
  function watchScroll(el) {
    let queued = false;
    const update = () => {
      queued = false;
      const max = el.scrollHeight - el.clientHeight;
      el.classList.toggle('more-above', max > 2 && el.scrollTop > 2);
      el.classList.toggle('more-below', max > 2 && el.scrollTop < max - 2);
    };
    const later = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    el.addEventListener('scroll', later, { passive: true });
    if (global.ResizeObserver) new ResizeObserver(later).observe(el);
    if (global.MutationObserver) new MutationObserver(later).observe(el, { childList: true, subtree: true });
    update();
  }

  global.GameViewport = { refresh: measure, watchScroll };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
