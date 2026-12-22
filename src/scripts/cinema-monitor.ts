export function mountCinemaPage(): () => void {
  const filters = [...document.querySelectorAll<HTMLButtonElement>('[data-cinema-filter]')];
  const frameBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-cinema-frame]')];
  const modal = document.querySelector<HTMLElement>('[data-cinema-modal]');
  const modalImg = modal?.querySelector<HTMLImageElement>('[data-modal-img]');
  const modalCode = modal?.querySelector<HTMLElement>('[data-modal-code]');
  const modalTitle = modal?.querySelector<HTMLElement>('[data-modal-title]');
  const modalMeta = modal?.querySelector<HTMLElement>('[data-modal-meta]');
  const modalNote = modal?.querySelector<HTMLElement>('[data-modal-note]');
  const closeBtn = modal?.querySelector<HTMLButtonElement>('[data-modal-close]');
  const prevBtn = modal?.querySelector<HTMLButtonElement>('[data-modal-prev]');
  const nextBtn = modal?.querySelector<HTMLButtonElement>('[data-modal-next]');

  let currentIdx = -1;

  const visibleFrames = () => frameBtns.filter((b) => !b.hidden);

  const openModal = (btn: HTMLButtonElement) => {
    if (!modal) return;
    const list = visibleFrames();
    currentIdx = list.indexOf(btn);
    if (modalImg) modalImg.src = btn.dataset.image ?? '';
    if (modalImg) modalImg.alt = btn.dataset.title ?? '';
    if (modalCode) modalCode.textContent = `${btn.dataset.code ?? ''} // ${btn.dataset.categoryLabel ?? ''}`;
    if (modalTitle) modalTitle.textContent = btn.dataset.title ?? '';
    if (modalMeta) modalMeta.textContent = `${btn.dataset.date ?? ''}  ·  ${btn.dataset.camera ?? ''}`;
    if (modalNote) modalNote.textContent = btn.dataset.note ?? '';
    modal.hidden = false;
    closeBtn?.focus();
  };

  const closeModal = () => {
    if (modal) modal.hidden = true;
  };

  const stepModal = (dir: number) => {
    const list = visibleFrames();
    if (list.length === 0) return;
    currentIdx = (currentIdx + dir + list.length) % list.length;
    openModal(list[currentIdx]);
  };

  filters.forEach((chip) => {
    chip.addEventListener('click', () => {
      const cat = chip.dataset.cinemaFilter ?? 'ALL';
      filters.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      frameBtns.forEach((b) => {
        b.hidden = cat !== 'ALL' && b.dataset.category !== cat;
      });
    });
  });

  frameBtns.forEach((btn) => {
    btn.addEventListener('click', () => openModal(btn));
  });

  closeBtn?.addEventListener('click', closeModal);
  prevBtn?.addEventListener('click', () => stepModal(-1));
  nextBtn?.addEventListener('click', () => stepModal(1));

  // Expandable production blog logs
  const logButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-log-toggle]')];
  logButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const card = btn.closest<HTMLElement>('[data-log-card]');
      const body = card?.querySelector<HTMLElement>('[data-log-body]');
      const icon = btn.querySelector<HTMLElement>('[data-log-icon]');
      if (!body) return;
      const expanded = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!expanded));
      body.hidden = expanded;
      if (icon) icon.textContent = expanded ? '[+]' : '[−]';
    });
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (!modal || modal.hidden) return;
    if (e.key === 'Escape') closeModal();
    if (e.key === 'ArrowLeft') stepModal(-1);
    if (e.key === 'ArrowRight') stepModal(1);
  };
  document.addEventListener('keydown', onKeyDown);

  return () => {
    document.removeEventListener('keydown', onKeyDown);
  };
}
