import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const BASE = process.argv[2] ?? 'http://127.0.0.1:5173';
const OUT_DIR = path.resolve('shots/demo-v6');
mkdirSync(OUT_DIR, { recursive: true });

const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const port = 9400 + Math.floor(Math.random() * 400);
const userDir = mkdtempSync(path.join(tmpdir(), 'demo-v4-'));

const proc = spawn(
  edge,
  [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDir}`,
    '--no-first-run',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-dev-shm-usage',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch {}
    await sleep(250);
  }
  throw new Error('Edge CDP not ready');
}

const errors = [];

try {
  const page = await waitTarget();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });

  let seq = 0;
  const pending = new Map();
  const waiters = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(`EXCEPTION: ${msg.params?.exceptionDetails?.text ?? 'unknown'}`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
      const text = (msg.params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ');
      errors.push(`CONSOLE_ERROR: ${text}`);
    } else if (msg.method && waiters.has(msg.method)) {
      waiters.get(msg.method)(msg.params);
      waiters.delete(msg.method);
    }
  };

  const send = (method, params = {}) =>
    new Promise((res) => {
      const id = ++seq;
      pending.set(id, res);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const once = (method) => new Promise((res) => waiters.set(method, res));
  const evalVal = async (expression) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
      ?.result?.value;

  const snap = async (filename) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(OUT_DIR, filename), Buffer.from(r.result.data, 'base64'));
    console.log('SNAP', filename);
  };

  const goto = async (urlPath, waitMs = 1300) => {
    const loaded = once('Page.loadEventFired');
    await send('Page.navigate', { url: `${BASE}${urlPath}` });
    await loaded;
    await evalVal('document.fonts.ready.then(() => true)');
    await sleep(waitMs);
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });

  // 1. Login Gate with Bliss screen
  await goto('/', 2000);
  await snap('01_gate_bliss.png');
  await evalVal(`document.querySelector('[data-login-enter]')?.click()`);
  await sleep(2600);
  await snap('02_home_bliss.png');

  // 2. Smooth wheel inertia test
  const wheelTest = await evalVal(`(async () => {
    const sc = document.querySelector('[data-scroller]');
    if (!sc) return null;
    sc.scrollTo({ top: 0, behavior: 'instant' });
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const ev = new WheelEvent('wheel', { deltaY: 360, cancelable: true, bubbles: true });
    sc.dispatchEvent(ev);
    await new Promise(r => setTimeout(r, 80));
    const mid = sc.scrollTop;
    await new Promise(r => setTimeout(r, 320));
    const end = sc.scrollTop;
    return { prevented: ev.defaultPrevented, mid: Math.round(mid), end: Math.round(end) };
  })()`);
  console.log('SMOOTH_WHEEL:', JSON.stringify(wheelTest));

  // 3. Home 6 monotonic consciousness descent stages
  const maxScroll = await evalVal(`(() => { const s = document.querySelector('[data-scroller]'); return s ? s.scrollHeight - s.clientHeight : 0; })()`);
  const stops = [
    ['03_home_counter_fading.png', 0.06],
    ['04_home_artifact_warhol.png', 0.21],
    ['05_home_frame.png', 0.385],
    ['06_home_writing.png', 0.55],
    ['07_home_cinema.png', 0.715],
    ['08_home_signal.png', 0.885],
  ];
  for (const [name, frac] of stops) {
    await evalVal(`document.querySelector('[data-scroller]')?.scrollTo({ top: ${Math.round(maxScroll * frac)}, behavior: 'instant' })`);
    if (name === '04_home_artifact_warhol.png') {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1120, y: 260 });
    }
    await sleep(850);
    const info = await evalVal(`({
      ch: document.querySelector('[data-channel-label]')?.textContent,
      bg: getComputedStyle(document.querySelector('.homeCanvasWrap') || document.querySelector('[data-page-content]')).backgroundColor,
      counterOp: document.querySelector('[data-counter-fade]')?.style.opacity || getComputedStyle(document.querySelector('[data-counter-fade]')).opacity
    })`);
    console.log('STOP', frac, '=>', JSON.stringify(info));
    await snap(name);
  }

  // 3. Restored MORIMICHI Menu overlay
  await evalVal(`document.querySelector('[data-menu-button="open"]')?.click()`);
  await sleep(450);
  await snap('09_menu.png');
  await evalVal(`document.querySelector('[data-menu-button="close"]')?.click()`);
  await sleep(250);

  // 4. Sub-pages (Desktop 1440×900)
  await goto('/about/', 1100);
  await snap('10_about.png');

  await goto('/tools/', 1100);
  await snap('11_tools_artifact.png');

  await goto('/gallery/', 1900);
  await snap('12_gallery_pickup.png');

  await evalVal(`document.querySelector('[data-scroller]')?.scrollTo({ top: 920, behavior: 'instant' })`);
  await sleep(700);
  await snap('13_gallery_grid.png');

  await evalVal(`document.querySelector('[data-photo-card]')?.click()`);
  await sleep(1500);
  await snap('14_gallery_modal.png');

  await goto('/writing/', 1800);
  await snap('16_writing_index.png');

  // 5. Smart Back-to-Section verification (Writing → click [data-back-btn] → lands on Home #writing!)
  await evalVal(`document.querySelector('[data-back-btn]')?.click()`);
  await sleep(1400);
  const backInfo = await evalVal(`({
    hash: window.location.hash,
    ch: document.querySelector('[data-channel-label]')?.textContent,
    scrollTop: document.querySelector('[data-scroller]')?.scrollTop ?? 0
  })`);
  console.log('BACK_TO_WRITING:', JSON.stringify(backInfo));
  await snap('23_back_to_writing_section.png');

  // 6. Essay detail & copy protection
  await goto('/writing/from-daylight-to-darkroom/', 1100);
  const copyBlocked = await evalVal(`(() => {
    const el = document.querySelector('[data-no-copy]');
    if (!el) return null;
    const ev = new Event('copy', { bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  })()`);
  console.log('COPY_BLOCKED:', copyBlocked);
  await snap('17_writing_article.png');

  // 7. Cinema, Guestbook, Contact
  await goto('/cinema/', 1100);
  await snap('18_cinema.png');

  await goto('/guestbook/', 1000);
  await snap('19_guestbook.png');

  await goto('/contact/', 1000);
  await snap('20_contact.png');

  // 8. Side-pane / Tablet 800×900 (matches exact width where user saw Writing & Warhol issues!)
  await send('Emulation.setDeviceMetricsOverride', {
    width: 800,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await goto('/#artifact', 1500);
  await snap('24_pane800_artifact.png');

  await goto('/writing/', 1600);
  await snap('25_pane800_writing.png');

  // 9. Mobile 390×844
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await goto('/', 1400);
  await snap('21_mobile_bliss.png');

  await goto('/writing/', 1500);
  await snap('22_mobile_writing.png');

  console.log('ERRORS_COUNT:', errors.length);
  if (errors.length > 0) console.log(errors.join('\n'));

  ws.close();
} finally {
  proc.kill();
}
