import Swup from 'swup';
import SwupHeadPlugin from '@swup/head-plugin';
import SwupPreloadPlugin from '@swup/preload-plugin';
import gsap from 'gsap';
import { getScroller, motionPreference, pageTransition, pendingHomeHash, scrollLock } from './state';
import { pageReady, waitTwoFrames } from './page-ready';
import { scheduleCrt } from './crt-canvas';

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

let swupInstance: Swup | null = null;

export function getSwup(): Swup | null {
  return swupInstance;
}

export function initSwupRouter(callbacks: {
  onBeforeSwap: () => void;
  onAfterSwap: () => void;
}) {
  if (swupInstance) return swupInstance;

  if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }

  const swup = new Swup({
    containers: ['#swup'],
    animateHistoryBrowsing: false,
    timeout: 6000,
    ignoreVisit(url, { el, event }) {
      if (event?.defaultPrevented) return true;
      if (
        event instanceof MouseEvent &&
        (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      ) {
        return true;
      }
      if (el?.closest('[data-no-swup]')) return true;
      if (el?.matches('[target],[download],[rel~="external"]')) return true;
      if (url.startsWith('/api/')) return true;
      return false;
    },
    plugins: [
      new SwupHeadPlugin({ awaitAssets: true }),
      new SwupPreloadPlugin(),
    ],
  });

  swup.hooks.before('visit:start', (visit) => {
    const rawHash = visit?.to?.hash ?? '';
    const urlHashMatch = typeof visit?.to?.url === 'string' ? visit.to.url.match(/#[^?]+$/) : null;
    pendingHomeHash.value = rawHash || (urlHashMatch ? urlHashMatch[0] : '');
    scrollLock.lock('transition');
    const swupEl = document.querySelector<HTMLElement>('#swup');
    if (swupEl) swupEl.inert = true;
    callbacks.onBeforeSwap();
  });

  swup.hooks.replace('animation:out:await', async () => {
    const swupEl = document.querySelector<HTMLElement>('#swup');
    if (motionPreference.isReduced() || !pageTransition.available.get()) {
      if (swupEl) {
        await gsap.to(swupEl, { opacity: 0, duration: 0.25, ease: 'none' });
      }
    } else {
      pageTransition.cover.value = 1;
      pageTransition.shown.set(true);
      scheduleCrt();
      await waitTwoFrames();
    }
  });

  swup.hooks.on('content:replace', async () => {
    const scroller = getScroller();
    const swupEl = document.querySelector<HTMLElement>('#swup');
    const pageContent = document.querySelector<HTMLElement>('[data-page-content]');
    const main = swupEl?.querySelector<HTMLElement>('main[data-page]');
    if (pageContent && main) {
      const theme = main.dataset.theme ?? 'blue';
      pageContent.dataset.pageTheme = theme;
      pageContent.style.removeProperty('--page-bg');
    }
    if (scroller && !pendingHomeHash.value && !window.location.hash) {
      scroller.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    callbacks.onAfterSwap();
    await pageReady(swupEl, 900);
  });

  swup.hooks.replace('animation:in:await', async () => {
    const swupEl = document.querySelector<HTMLElement>('#swup');
    if (pageTransition.cover.value > 0) {
      await wait(80);
      await gsap.to(pageTransition.cover, {
        value: 0,
        duration: 0.3,
        ease: 'none',
        onUpdate: () => scheduleCrt(),
        onComplete: () => {
          pageTransition.shown.set(false);
          scheduleCrt();
        },
      });
    } else if (swupEl) {
      await gsap.to(swupEl, { opacity: 1, duration: 0.25, ease: 'none' });
      gsap.set(swupEl, { clearProps: 'opacity' });
    }
  });

  swup.hooks.on('visit:end', () => {
    // Safety guarantee: never leave the blue CRT glitch cover stuck on screen after any visit
    gsap.killTweensOf(pageTransition.cover);
    pageTransition.cover.value = 0;
    pageTransition.shown.set(false);
    scheduleCrt();
    const swupEl = document.querySelector<HTMLElement>('#swup');
    if (swupEl) {
      swupEl.inert = false;
      gsap.set(swupEl, { clearProps: 'opacity' });
    }
    if (scrollLock.isLocked()) scrollLock.unlock();
    const scroller = getScroller();
    scroller?.focus({ preventScroll: true });
  });

  swupInstance = swup;
  return swup;
}
