export function waitTwoFrames(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function waitPendingMarkers(root: Element, timeoutMs: number): Promise<void> {
  return new Promise((resolve) => {
    const check = () => !root.querySelector('[data-cover-pending]');
    if (check()) {
      resolve();
      return;
    }
    const timer = window.setTimeout(() => {
      observer.disconnect();
      resolve();
    }, timeoutMs);
    const observer = new MutationObserver(() => {
      if (check()) {
        clearTimeout(timer);
        observer.disconnect();
        resolve();
      }
    });
    observer.observe(root, { subtree: true, childList: true, attributes: true });
  });
}

function waitImages(root: Element): Promise<void> {
  const imgs = [...root.querySelectorAll('img')].filter((img) => {
    if (img.closest('[hidden], dialog:not([open])') !== null) return false;
    if (img.offsetParent === null) return false;
    const rect = img.getBoundingClientRect();
    return img.loading !== 'lazy' || (rect.bottom > 0 && rect.top < window.innerHeight);
  });
  return Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return img.decode().catch(() => {});
    }),
  ).then(() => {});
}

export async function pageReady(root: Element | null, timeoutMs = 3800): Promise<void> {
  if (!root) return;
  const raceTimeout = new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs));
  const fontsCap = Promise.race([
    document.fonts.ready,
    new Promise<void>((resolve) => window.setTimeout(resolve, 300)),
  ]);
  const work = (async () => {
    await Promise.all([waitPendingMarkers(root, timeoutMs), fontsCap]);
    await waitImages(root);
    await waitTwoFrames();
  })();
  await Promise.race([work, raceTimeout]);
}
