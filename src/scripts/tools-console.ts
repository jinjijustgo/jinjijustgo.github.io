export function mountToolsConsole(): () => void {
  const root = document.querySelector<HTMLElement>('[data-tools-bench]');
  if (!root) return () => {};

  const tabs = [...root.querySelectorAll<HTMLButtonElement>('[data-bench-tab]')];
  const panels = [...root.querySelectorAll<HTMLElement>('[data-bench-panel]')];
  const launchBtns = [...document.querySelectorAll<HTMLButtonElement>('[data-launch-tab]')];

  const activateTab = (name: string) => {
    for (const t of tabs) {
      t.setAttribute('aria-selected', String(t.dataset.benchTab === name));
    }
    for (const p of panels) {
      p.hidden = p.dataset.benchPanel !== name;
    }
  };

  tabs.forEach((t) => {
    t.addEventListener('click', () => {
      if (t.dataset.benchTab) activateTab(t.dataset.benchTab);
    });
  });

  launchBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.launchTab;
      if (target) {
        activateTab(target);
        root.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  });

  // 1. Timecode / Frame converter
  const tcInput = root.querySelector<HTMLInputElement>('[data-tc-input]');
  const tcFps = root.querySelector<HTMLSelectElement>('[data-tc-fps]');
  const tcFramesOut = root.querySelector<HTMLElement>('[data-tc-frames]');
  const tcSecsOut = root.querySelector<HTMLElement>('[data-tc-secs]');
  const tcNormOut = root.querySelector<HTMLElement>('[data-tc-norm]');

  const updateTimecode = () => {
    const fps = Number(tcFps?.value ?? 24) || 24;
    const raw = (tcInput?.value ?? '').trim();
    let totalFrames = 0;

    if (/^\d+$/.test(raw)) {
      totalFrames = parseInt(raw, 10);
    } else {
      const parts = raw.split(/[:;]/).map((n) => Math.max(0, parseInt(n, 10) || 0));
      if (parts.length === 4) {
        const [hh, mm, ss, ff] = parts;
        totalFrames = ((hh * 3600 + mm * 60 + ss) * fps) + ff;
      } else if (parts.length === 3) {
        const [mm, ss, ff] = parts;
        totalFrames = ((mm * 60 + ss) * fps) + ff;
      } else if (parts.length === 2) {
        const [ss, ff] = parts;
        totalFrames = ss * fps + ff;
      }
    }

    const totalSec = totalFrames / fps;
    const ff = totalFrames % fps;
    const ss = Math.floor(totalFrames / fps) % 60;
    const mm = Math.floor(totalFrames / (fps * 60)) % 60;
    const hh = Math.floor(totalFrames / (fps * 3600));
    const pad = (v: number) => String(v).padStart(2, '0');

    if (tcFramesOut) tcFramesOut.textContent = `${totalFrames.toLocaleString()} f`;
    if (tcSecsOut) tcSecsOut.textContent = `${totalSec.toFixed(2)} s`;
    if (tcNormOut) tcNormOut.textContent = `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
  };

  tcInput?.addEventListener('input', updateTimecode);
  tcFps?.addEventListener('change', updateTimecode);
  updateTimecode();

  // 2. Cinema Aspect Ratio calculator
  const arWidth = root.querySelector<HTMLInputElement>('[data-ar-width]');
  const arRatio = root.querySelector<HTMLSelectElement>('[data-ar-ratio]');
  const arResOut = root.querySelector<HTMLElement>('[data-ar-res]');
  const arCropOut = root.querySelector<HTMLElement>('[data-ar-crop]');
  const arMpOut = root.querySelector<HTMLElement>('[data-ar-mp]');

  const updateAspect = () => {
    const w = Math.max(320, Math.min(16384, Number(arWidth?.value ?? 3840) || 3840));
    const r = Number(arRatio?.value ?? 2.39) || 2.39;
    const h = Math.round(w / r);
    const h169 = Math.round(w / (16 / 9));
    const diff = Math.abs(h169 - h);
    const pct = h169 > 0 ? ((diff / h169) * 100).toFixed(1) : '0.0';
    const mp = ((w * h) / 1_000_000).toFixed(2);

    if (arResOut) arResOut.textContent = `${w} × ${h}`;
    if (arCropOut) arCropOut.textContent = r >= 1.77 ? `上下黑边 ${pct}%` : `左右裁切 ${pct}%`;
    if (arMpOut) arMpOut.textContent = `${mp} MP`;
  };

  arWidth?.addEventListener('input', updateAspect);
  arRatio?.addEventListener('change', updateAspect);
  updateAspect();

  // 3. Manuscript word / reading time estimator
  const rdText = root.querySelector<HTMLTextAreaElement>('[data-rd-text]');
  const rdCharsOut = root.querySelector<HTMLElement>('[data-rd-chars]');
  const rdTimeOut = root.querySelector<HTMLElement>('[data-rd-time]');
  const rdParasOut = root.querySelector<HTMLElement>('[data-rd-paras]');

  const updateReading = () => {
    const val = rdText?.value ?? '';
    const cjk = (val.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) ?? []).length;
    const latin = (val.replace(/[\u4e00-\u9fff\u3040-\u30ff]/g, ' ').match(/[A-Za-z0-9_'-]+/g) ?? []).length;
    const total = cjk + latin;
    const paras = val.split(/\n+/).filter((line) => line.trim().length > 0).length;
    const mins = total === 0 ? 0 : Math.max(0.5, total / 320);

    if (rdCharsOut) rdCharsOut.textContent = `${total} 字/词`;
    if (rdTimeOut) rdTimeOut.textContent = total === 0 ? '0 分钟' : `≈ ${mins.toFixed(1)} 分钟`;
    if (rdParasOut) rdParasOut.textContent = `${paras} 段`;
  };

  rdText?.addEventListener('input', updateReading);
  updateReading();

  return () => {};
}
