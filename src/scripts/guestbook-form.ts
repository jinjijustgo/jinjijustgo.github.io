import { fetchGuestbookEntries, postGuestbookEntry, type PublicGuestbookEntry } from '../lib/supabase-public';

function formatNow(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const parts = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}/${get('month')}/${get('day')} ${get('hour')}:${get('minute')}`;
}

function playSignalRipple() {
  const canvas = document.createElement('canvas');
  canvas.className = 'rippleCanvas';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }

  const start = performance.now();
  const duration = 1150;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const maxR = Math.hypot(cx, cy) * 1.1;

  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 4; i++) {
      const lt = Math.max(0, t - i * 0.12);
      if (lt <= 0) continue;
      const eased = 1 - Math.pow(1 - Math.min(1, lt / 0.8), 3);
      const r = eased * maxR;
      const alpha = (1 - lt) * 0.85;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(1, 5 * (1 - eased));
      ctx.stroke();
    }

    if (t < 1) {
      requestAnimationFrame(tick);
    } else {
      canvas.remove();
    }
  };
  requestAnimationFrame(tick);
}

function createEntryElement(entry: PublicGuestbookEntry): HTMLElement {
  const item = document.createElement('article');
  item.className = 'guestbookEntry';
  const meta = document.createElement('p');
  meta.className = 'guestbookEntryMeta';
  meta.textContent = `[#${String(entry.id).padStart(2, '0')}] ${entry.name}  —  ${formatNow(entry.createdAt)}`;
  const body = document.createElement('p');
  body.className = 'guestbookEntryText';
  body.textContent = entry.message;
  item.append(meta, body);
  return item;
}

export function mountGuestbookPage(): () => void {
  const form = document.querySelector<HTMLFormElement>('[data-guestbook-form]');
  const nameInput = form?.querySelector<HTMLInputElement>('[name="name"]');
  const msgInput = form?.querySelector<HTMLTextAreaElement>('[name="message"]');
  const submitBtn = form?.querySelector<HTMLButtonElement>('[type="submit"]');
  const statusEl = document.querySelector<HTMLElement>('[data-guestbook-status]');
  const listEl = document.querySelector<HTMLElement>('[data-guestbook-list]');
  const emptyEl = listEl?.querySelector<HTMLElement>('[data-guestbook-empty]');

  if (!form || !msgInput || !submitBtn || !statusEl || !listEl) return () => {};

  const showStatus = (text: string, isError = false) => {
    statusEl.textContent = text;
    statusEl.className = isError ? 'statusAlert error' : 'statusAlert';
    statusEl.hidden = false;
  };

  let alive = true;
  void fetchGuestbookEntries().then(({ entries }) => {
    if (!alive) return;
    if (entries.length > 0) {
      if (emptyEl) emptyEl.hidden = true;
      entries.forEach((entry) => {
        listEl.appendChild(createEntryElement(entry));
      });
    } else if (emptyEl) {
      emptyEl.hidden = false;
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    statusEl.hidden = true;
    msgInput.removeAttribute('aria-invalid');

    const name = (nameInput?.value ?? '').trim();
    const message = msgInput.value.trim();

    if (!message) {
      msgInput.setAttribute('aria-invalid', 'true');
      msgInput.focus();
      showStatus('请先写下留言内容。', true);
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = '发送中...';

    try {
      const { entry, remote } = await postGuestbookEntry(name, message);
      if (emptyEl) emptyEl.hidden = true;
      listEl.prepend(createEntryElement(entry));

      msgInput.value = '';
      if (nameInput) nameInput.value = '';
      showStatus(
        remote
          ? `信号已记录：#${String(entry.id).padStart(2, '0')}。`
          : `留言已暂存在当前浏览器：#${String(entry.id).padStart(2, '0')}。`,
      );
      playSignalRipple();
    } catch (err) {
      showStatus(err instanceof Error ? err.message : '网络连接异常，请重试。', true);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = '发送留言';
    }
  });

  return () => {
    alive = false;
  };
}
