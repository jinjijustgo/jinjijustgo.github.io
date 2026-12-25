import { getScroller, motionPreference, scrollLock } from './state';

/**
 * Lightweight, zero-dependency inertial wheel smoothing for [data-scroller].
 * Stays 0% CPU when idle and cleanly yields to native behavior for modals,
 * menus, zoom gestures, reduced motion, and inner scrollable elements.
 */
export function initSmoothWheel(): () => void {
  const scroller = getScroller();
  if (!scroller) return () => {};

  let current = scroller.scrollTop;
  let target = current;
  let rafId = 0;
  let lastNow = 0;
  let applyingFrame = false;

  const stop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const hasScrollableAncestor = (el: EventTarget | null): boolean => {
    let node = el instanceof Element ? el : null;
    while (node && node !== scroller) {
      if (node.tagName === 'TEXTAREA' || node.tagName === 'SELECT') return true;
      const style = getComputedStyle(node);
      const oy = style.overflowY;
      if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 1) {
        return true;
      }
      node = node.parentElement;
    }
    return false;
  };

  const tick = (now: number) => {
    rafId = 0;
    const dt = lastNow ? Math.min((now - lastNow) / 1000, 0.05) : 1 / 60;
    lastNow = now;

    if (motionPreference.isReduced() || scrollLock.isLocked()) {
      current = scroller.scrollTop;
      target = current;
      return;
    }

    const factor = 1 - Math.exp(-16 * dt);
    current += (target - current) * factor;

    const done = Math.abs(target - current) < 0.35;
    if (done) current = target;

    applyingFrame = true;
    scroller.scrollTop = current;
    applyingFrame = false;

    // External jump happened during scroll (e.g. Home infinite loop wrap self.scroll(0))
    if (Math.abs(scroller.scrollTop - current) > 3) {
      current = scroller.scrollTop;
      target = current;
      return;
    }

    if (!done) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const onWheel = (e: WheelEvent) => {
    if (motionPreference.isReduced() || scrollLock.isLocked()) return;
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (document.querySelector('[data-menu]:not([hidden])')) return;
    if (hasScrollableAncestor(e.target)) return;

    // Only intercept primarily vertical wheel gestures
    if (Math.abs(e.deltaY) < 0.01 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

    let delta = e.deltaY;
    if (e.deltaMode === 1) delta *= 32;
    else if (e.deltaMode === 2) delta *= scroller.clientHeight;

    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    if (maxScroll <= 0) return;

    e.preventDefault();

    if (!rafId) {
      current = scroller.scrollTop;
      target = current;
      lastNow = performance.now();
    }

    target = Math.max(0, Math.min(maxScroll, target + delta));

    if (!rafId) {
      rafId = requestAnimationFrame(tick);
    }
  };

  const onScroll = () => {
    if (applyingFrame) return;
    if (Math.abs(scroller.scrollTop - current) > 2) {
      current = scroller.scrollTop;
      target = current;
    }
  };

  scroller.addEventListener('wheel', onWheel, { passive: false });
  scroller.addEventListener('scroll', onScroll, { passive: true });

  return () => {
    stop();
    scroller.removeEventListener('wheel', onWheel);
    scroller.removeEventListener('scroll', onScroll);
  };
}
