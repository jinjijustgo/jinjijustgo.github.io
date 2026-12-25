export function mountContactPage(): () => void {
  const inputStep = document.querySelector<HTMLFormElement>('[data-contact-input]');
  const confirmStep = document.querySelector<HTMLElement>('[data-contact-confirm]');
  const doneStep = document.querySelector<HTMLElement>('[data-contact-done]');
  const statusEl = document.querySelector<HTMLElement>('[data-contact-status]');

  const nameInput = inputStep?.querySelector<HTMLInputElement>('[name="name"]');
  const emailInput = inputStep?.querySelector<HTMLInputElement>('[name="email"]');
  const msgInput = inputStep?.querySelector<HTMLTextAreaElement>('[name="message"]');

  const confirmName = confirmStep?.querySelector<HTMLElement>('[data-confirm-name]');
  const confirmEmail = confirmStep?.querySelector<HTMLElement>('[data-confirm-email]');
  const confirmMsg = confirmStep?.querySelector<HTMLElement>('[data-confirm-message]');
  const backBtn = confirmStep?.querySelector<HTMLButtonElement>('[data-contact-back]');
  const sendBtn = confirmStep?.querySelector<HTMLButtonElement>('[data-contact-send]');

  const receiptEl = doneStep?.querySelector<HTMLElement>('[data-contact-receipt]');
  const resetBtn = doneStep?.querySelector<HTMLButtonElement>('[data-contact-reset]');

  if (!inputStep || !confirmStep || !doneStep || !nameInput || !emailInput || !msgInput) {
    return () => {};
  }

  let draft = { name: '', email: '', message: '' };
  let idempotencyKey = '';

  const showError = (msg: string) => {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.className = 'statusAlert error';
    statusEl.hidden = false;
  };

  const clearError = () => {
    if (statusEl) statusEl.hidden = true;
    [nameInput, emailInput, msgInput].forEach((el) => el.removeAttribute('aria-invalid'));
  };

  inputStep.addEventListener('submit', (e) => {
    e.preventDefault();
    clearError();

    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    const message = msgInput.value.trim();

    if (!name) {
      nameInput.setAttribute('aria-invalid', 'true');
      nameInput.focus();
      showError('请填写你的称呼。');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      emailInput.setAttribute('aria-invalid', 'true');
      emailInput.focus();
      showError('请填写有效的电子邮箱。');
      return;
    }
    if (!message) {
      msgInput.setAttribute('aria-invalid', 'true');
      msgInput.focus();
      showError('请填写消息内容。');
      return;
    }

    draft = { name, email, message };
    idempotencyKey = typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `k-${Date.now()}-${Math.random()}`;

    if (confirmName) confirmName.textContent = draft.name;
    if (confirmEmail) confirmEmail.textContent = draft.email;
    if (confirmMsg) confirmMsg.textContent = draft.message;

    inputStep.hidden = true;
    confirmStep.hidden = false;
  });

  backBtn?.addEventListener('click', () => {
    clearError();
    confirmStep.hidden = true;
    inputStep.hidden = false;
  });

  sendBtn?.addEventListener('click', async () => {
    clearError();
    sendBtn.disabled = true;
    sendBtn.textContent = '发送中...';
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, idempotencyKey }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; receiptId?: string };
      if (!res.ok || !data.receiptId) {
        showError(data.error ?? '发送失败，请重试。');
        return;
      }
      if (receiptEl) receiptEl.textContent = data.receiptId;
      confirmStep.hidden = true;
      doneStep.hidden = false;
    } catch {
      showError('网络异常，请点击“确认发送”重试（不会重复投递）。');
    } finally {
      sendBtn.disabled = false;
      sendBtn.textContent = '确认发送';
    }
  });

  resetBtn?.addEventListener('click', () => {
    clearError();
    inputStep.reset();
    doneStep.hidden = true;
    inputStep.hidden = false;
  });

  return () => {};
}
