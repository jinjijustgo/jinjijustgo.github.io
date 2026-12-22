// 用无头 Edge + CDP 截图：node scripts/shoot.mjs <url> <out.png> [width] [height] [hoverSelector]
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [url, out, w = '1440', h = '900', hover, clip, mode] = process.argv.slice(2);
const width = Number(w);
const height = Number(h);
const port = 9333 + Math.floor(Math.random() * 500);
const dir = mkdtempSync(path.join(tmpdir(), 'shoot-'));
const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const proc = spawn(
  edge,
  [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${dir}`,
    '--no-first-run',
    '--disable-gpu',
    '--hide-scrollbars',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch {}
    await sleep(250);
  }
  throw new Error('browser not ready');
}

try {
  const page = await target();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });

  let id = 0;
  const pending = new Map();
  const waiters = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method && waiters.has(msg.method)) {
      waiters.get(msg.method)(msg.params);
      waiters.delete(msg.method);
    }
  };
  const send = (method, params = {}) =>
    new Promise((res) => {
      const n = ++id;
      pending.set(n, res);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  const once = (method) => new Promise((res) => waiters.set(method, res));
  const evaluate = async (expression) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result
      ?.result?.value;

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: width < 700,
  });

  const loaded = once('Page.loadEventFired');
  await send('Page.navigate', { url });
  await loaded;
  await evaluate('document.fonts.ready.then(() => true)');
  await sleep(600);

  // 逐屏滚动，触发入场动画
  const total = await evaluate('document.documentElement.scrollHeight');
  for (let y = 0; y < total; y += Math.round(height * 0.8)) {
    await evaluate(`window.scrollTo(0, ${y})`);
    await sleep(350);
  }
  await evaluate('window.scrollTo(0, 0)');
  await sleep(1200);

  if (hover) {
    const sel = hover.replace('click:', '');
    await evaluate(
      `document.querySelector(${JSON.stringify(sel)}).scrollIntoView({ block: 'center', behavior: 'instant' })`,
    );
    await sleep(400);
    const box = await evaluate(`(() => {
      const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (box) {
      await sleep(400);
      await send('Page.bringToFront');
      if (hover.startsWith('click:')) {
        await send('Input.dispatchMouseEvent', {
          type: 'mousePressed',
          x: box.x,
          y: box.y,
          button: 'left',
          clickCount: 1,
        });
        await send('Input.dispatchMouseEvent', {
          type: 'mouseReleased',
          x: box.x,
          y: box.y,
          button: 'left',
          clickCount: 1,
        });
      } else {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x + 1, y: box.y + 1 });
      }
      await sleep(900);
      console.log('hover active:', await evaluate(`!!document.querySelector(${JSON.stringify(hover.replace('click:', ''))}).matches(':hover')`));
    }
  }

  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: mode !== 'viewport',
    ...(clip
      ? (() => {
          const [x, y, cw, ch] = clip.split(',').map(Number);
          return { clip: { x, y, width: cw, height: ch, scale: 1 } };
        })()
      : {}),
  });
  writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  console.log('saved', out);

  ws.close();
} finally {
  proc.kill();
}
