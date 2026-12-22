import gsap from 'gsap';
import { gateControl, motionPreference, scrollLock } from './state';

const EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';

export function initMenuController(onBeforeNavigate?: () => void) {
  const bind = () => {
    const dialog = document.querySelector<HTMLElement>('[data-menu]');
    const openBtn = document.querySelector<HTMLButtonElement>('[data-menu-button="open"]');
    const closeBtn = document.querySelector<HTMLButtonElement>('[data-menu-button="close"]');
    const logoutBtn = document.querySelector<HTMLButtonElement>('[data-logout]');
    const motionBtn = document.querySelector<HTMLButtonElement>('[data-motion-toggle]');
    if (!dialog || !openBtn || !closeBtn) return;

    // Avoid duplicate binding across Swup swaps
    if (dialog.dataset.bound === '1') return;
    dialog.dataset.bound = '1';

    let anim: gsap.core.Tween | null = null;

    const isOpen = () => !dialog.hidden;

    const setInert = (inert: boolean) => {
      document.querySelectorAll<HTMLElement>('[data-menu-inert]').forEach((el) => {
        el.inert = inert;
      });
    };

    const setState = (state: 'open' | 'closed') => {
      dialog.dataset.state = state;
      openBtn.dataset.state = state;
      openBtn.setAttribute('aria-expanded', String(state === 'open'));
      closeBtn.dataset.state = state;
    };

    const completeClose = (restoreFocus: boolean) => {
      anim?.kill();
      anim = null;
      dialog.hidden = true;
      setInert(false);
      if (scrollLock.isLocked()) scrollLock.unlock();
      gsap.set(dialog, { clearProps: 'opacity' });
      if (restoreFocus) openBtn.focus();
    };

    const close = (immediate = false, restoreFocus = true) => {
      if (!isOpen()) return;
      setState('closed');
      if (immediate || motionPreference.isReduced()) {
        completeClose(restoreFocus);
        return;
      }
      anim?.kill();
      anim = gsap.to(dialog, {
        opacity: 0,
        duration: 0.2,
        ease: EASE,
        onComplete: () => completeClose(restoreFocus),
      });
    };

    const open = () => {
      if (isOpen()) return;
      dialog.hidden = false;
      setState('open');
      scrollLock.lock('locked');
      setInert(true);
      if (motionPreference.isReduced()) {
        gsap.set(dialog, { opacity: 1 });
      } else {
        anim?.kill();
        anim = gsap.fromTo(dialog, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: EASE });
      }
      closeBtn.focus();
    };

    openBtn.addEventListener('click', open);
    closeBtn.addEventListener('click', () => close(false, true));
    logoutBtn?.addEventListener('click', () => {
      close(true, false);
      gateControl.requestLogout();
    });

    if (motionBtn) {
      const syncMotionLabel = () => {
        motionBtn.textContent = motionPreference.isReduced() ? 'MOTION: REDUCED' : 'MOTION: FULL';
      };
      syncMotionLabel();
      motionBtn.addEventListener('click', () => {
        motionPreference.toggle();
        syncMotionLabel();
      });
    }

    dialog.addEventListener(
      'click',
      (e) => {
        const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
        if (link) {
          onBeforeNavigate?.();
          close(true, link.matches('[aria-current="page"]'));
        }
      },
      { capture: true },
    );

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isOpen()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close(false, true);
        return;
      }
      if (e.key !== 'Tab') return;
      const focusables = [...dialog.querySelectorAll<HTMLElement>('a[href], button, [tabindex]')].filter(
        (el) => el.tabIndex >= 0 && !el.hasAttribute('disabled') && !el.closest('[hidden], [inert]') && el.getClientRects().length > 0,
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !dialog.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !dialog.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
  };

  bind();
  return { rebind: bind };
}
