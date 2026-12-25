import { crtMood, gateControl, getScroller, moodForTheme, motionPreference, updateScrollbarWidth } from './state';
import { initCrtCanvas } from './crt-canvas';
import { initMenuController } from './menu';
import { initSwupRouter } from './swup-router';
import { pageReady } from './page-ready';

let activeCleanup: (() => void) | null = null;

function destroyCurrentPage() {
  if (activeCleanup) {
    try {
      activeCleanup();
    } catch (err) {
      console.warn('[boot] cleanup error', err);
    }
    activeCleanup = null;
  }
}

function wireCopyProtection(): () => void {
  const target = document.querySelector<HTMLElement>('[data-no-copy]');
  if (!target) return () => {};

  let toastTimer = 0;
  const showToast = () => {
    let toast = document.querySelector<HTMLElement>('.copyToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'copyToast';
      toast.textContent = '本文谢绝复制';
      document.body.appendChild(toast);
    }
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      if (toast) toast.hidden = true;
    }, 1600);
  };

  const block = (e: Event) => {
    e.preventDefault();
    showToast();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && ['c', 'x', 'a', 's', 'p'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      showToast();
    }
  };

  target.addEventListener('copy', block);
  target.addEventListener('cut', block);
  target.addEventListener('contextmenu', block);
  target.addEventListener('selectstart', block);
  target.addEventListener('dragstart', block);
  document.addEventListener('keydown', onKeyDown);

  return () => {
    target.removeEventListener('copy', block);
    target.removeEventListener('cut', block);
    target.removeEventListener('contextmenu', block);
    target.removeEventListener('selectstart', block);
    target.removeEventListener('dragstart', block);
    document.removeEventListener('keydown', onKeyDown);
    clearTimeout(toastTimer);
    document.querySelector('.copyToast')?.remove();
  };
}

async function mountCurrentPage() {
  destroyCurrentPage();
  const main = document.querySelector<HTMLElement>('main[data-page]');
  if (!main) return;

  const pageId = main.dataset.page;
  const theme = main.dataset.theme ?? 'bliss';
  crtMood.set(moodForTheme(theme));
  const pageContent = document.querySelector<HTMLElement>('[data-page-content]');
  if (pageContent) {
    pageContent.dataset.pageTheme = theme;
    if (pageId !== 'home') {
      pageContent.style.removeProperty('--page-bg');
    }
  }

  const copyCleanup = wireCopyProtection();
  let pageCleanup: (() => void) | null = null;

  try {
    if (pageId === 'home') {
      const mod = await import('./home-canvas');
      pageCleanup = mod.mountHomePage();
    } else if (pageId === 'tools') {
      const mod = await import('./tools-console');
      pageCleanup = mod.mountToolsConsole();
    } else if (pageId === 'writing') {
      const mod = await import('./writing-ascii');
      pageCleanup = mod.mountWritingPage();
    } else if (pageId === 'cinema') {
      const mod = await import('./cinema-monitor');
      pageCleanup = mod.mountCinemaPage();
    } else if (pageId === 'gallery') {
      const mod = await import('./gallery-frame');
      pageCleanup = mod.mountFrameGallery();
    } else if (pageId === 'guestbook') {
      const mod = await import('./guestbook-form');
      pageCleanup = mod.mountGuestbookPage();
    } else if (pageId === 'contact') {
      const mod = await import('./contact-form');
      pageCleanup = mod.mountContactPage();
    }
  } catch (err) {
    console.warn('[boot] page module load failed', err);
  }

  activeCleanup = () => {
    copyCleanup();
    pageCleanup?.();
  };
}

async function bootstrap() {
  motionPreference.init();
  updateScrollbarWidth();
  window.addEventListener('resize', updateScrollbarWidth);

  initCrtCanvas();

  if (!gateControl.isLoggedIn()) {
    gateControl.active.set(true);
    const { initLoginGate } = await import('./login-gate');
    initLoginGate();
  } else {
    gateControl.active.set(false);
    const scroller = getScroller();
    if (scroller) scroller.inert = false;
    gateControl.setLogoutHandler(() => {
      void import('./login-gate').then((m) => {
        m.initLoginGate();
        gateControl.requestLogout();
      });
    });
  }

  const menu = initMenuController();
  initSwupRouter({
    onBeforeSwap: () => {
      destroyCurrentPage();
    },
    onAfterSwap: () => {
      menu.rebind();
      void mountCurrentPage();
    },
  });

  await mountCurrentPage();
  await pageReady(document.querySelector('#swup'), 900);
  document.documentElement.removeAttribute('data-page-pending');
  document.documentElement.removeAttribute('data-scanlines-pending');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => void bootstrap(), { once: true });
} else {
  void bootstrap();
}
