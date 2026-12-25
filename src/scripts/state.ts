export interface Atom<T> {
  get(): T;
  set(value: T): void;
  subscribe(listener: (value: T) => void): () => void;
}

export function atom<T>(initial: T): Atom<T> {
  let value = initial;
  const listeners = new Set<(value: T) => void>();
  return {
    get: () => value,
    set: (next: T) => {
      if (Object.is(value, next)) return;
      value = next;
      for (const fn of listeners) fn(next);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const MOTION_KEY = 'motion-preference';
const prefersReduced = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const motionAtom = atom<boolean>(false);

export const motionPreference = {
  init() {
    let reduced = prefersReduced();
    try {
      const saved = localStorage.getItem(MOTION_KEY);
      if (saved === 'reduce') reduced = true;
    } catch {}
    motionAtom.set(reduced);
    document.documentElement.toggleAttribute('data-motion-reduced', reduced);
  },
  isReduced: () => motionAtom.get(),
  toggle() {
    const next = !motionAtom.get();
    motionAtom.set(next);
    document.documentElement.toggleAttribute('data-motion-reduced', next);
    try {
      if (next) localStorage.setItem(MOTION_KEY, 'reduce');
      else localStorage.removeItem(MOTION_KEY);
    } catch {}
  },
  subscribe: (fn: (v: boolean) => void) => motionAtom.subscribe(fn),
};

export interface CrtMood {
  scanMin: number;
  noise: number;
}

export const crtMood = atom<CrtMood>({ scanMin: 0.90, noise: 0.10 });

export function moodForTheme(theme: string): CrtMood {
  switch (theme) {
    case 'bliss':
      return { scanMin: 0.92, noise: 0.08 };
    case 'artifact':
      return { scanMin: 0.92, noise: 0.09 };
    case 'paper':
      return { scanMin: 0.96, noise: 0.04 };
    case 'frame':
      return { scanMin: 0.88, noise: 0.12 };
    case 'dusk':
      return { scanMin: 0.85, noise: 0.15 };
    case 'cinema':
      return { scanMin: 0.78, noise: 0.20 };
    case 'obsidian':
      return { scanMin: 0.74, noise: 0.23 };
    case 'blue':
    default:
      return { scanMin: 0.83, noise: 0.16 };
  }
}

export const pageTransition = {
  available: atom<boolean>(false),
  shown: atom<boolean>(false),
  cover: { value: 0 },
};

let lockCount = 0;

export function updateScrollbarWidth() {
  const scroller = document.querySelector<HTMLElement>('[data-scroller]');
  const sb = scroller ? Math.max(0, scroller.offsetWidth - scroller.clientWidth) : 0;
  document.documentElement.style.setProperty('--scrollbar-width', `${sb}px`);
  return sb;
}

export const scrollLock = {
  lock(mode: 'locked' | 'transition' = 'locked') {
    lockCount += 1;
    document.body.dataset.scrollLock = mode;
    updateScrollbarWidth();
  },
  unlock() {
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) {
      delete document.body.dataset.scrollLock;
    }
  },
  isLocked: () => lockCount > 0,
};

let logoutHandler: (() => void) | null = null;
export const gateControl = {
  LOGIN_KEY: 'bruce_login',
  active: atom<boolean>(false),
  setLogoutHandler(fn: () => void) {
    logoutHandler = fn;
  },
  requestLogout() {
    logoutHandler?.();
  },
  isLoggedIn(): boolean {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('gate') === '1') return false;
      return localStorage.getItem(this.LOGIN_KEY) !== null;
    } catch {
      return false;
    }
  },
  markLoggedIn() {
    try {
      localStorage.setItem(this.LOGIN_KEY, '1');
    } catch {}
  },
  clearLogin() {
    try {
      localStorage.removeItem(this.LOGIN_KEY);
    } catch {}
  },
};

export function setChannelBadge(indexText: string, labelText: string, swatchHex: string) {
  const el = document.querySelector<HTMLElement>('[data-channel-badge]');
  if (!el) return;
  const idx = el.querySelector<HTMLElement>('[data-channel-index]');
  const label = el.querySelector<HTMLElement>('[data-channel-label]');
  const swatch = el.querySelector<HTMLElement>('[data-channel-swatch]');
  if (idx) idx.textContent = indexText;
  if (label) label.textContent = labelText;
  if (swatch) swatch.style.backgroundColor = swatchHex;
}

export const pendingHomeHash = { value: '' };

export function getScroller(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-scroller]');
}
