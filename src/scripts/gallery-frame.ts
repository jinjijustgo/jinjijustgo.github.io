import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { getScroller, motionPreference } from './state';
import type { FramePhoto } from '../data/content';

gsap.registerPlugin(ScrollTrigger);

// film.4wide.jp Pickup WebGL fbm dissolve shader (on-demand rendering — zero idle rAF)
const DISSOLVE_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const DISSOLVE_FRAG = `
precision highp float;
uniform sampler2D uTextureCurrent;
uniform sampler2D uTextureNext;
uniform float uProgress;
uniform float uZoom;
uniform vec2 uResolution;
uniform vec2 uSizeCurrent;
uniform vec2 uSizeNext;
uniform float uNoiseScale;
uniform float uNoiseMix;
uniform float uNoiseFlow;
uniform float uEdgeSoftness;
uniform float uSweepShift;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

vec2 coverUv(vec2 uv, vec2 imgSize) {
  float screenA = uResolution.x / max(1.0, uResolution.y);
  float imgA = imgSize.x / max(1.0, imgSize.y);
  vec2 scale = vec2(1.0);
  if (screenA > imgA) scale.y = imgA / screenA;
  else scale.x = screenA / imgA;
  return (uv - 0.5) * scale + 0.5;
}

void main() {
  vec2 p = (vUv + vec2(uProgress * uNoiseFlow, 0.0))
           * vec2(uResolution.x / max(1.0, uResolution.y), 1.0)
           * uNoiseScale;
  float pattern = mix(1.0 - vUv.x, valueNoise(p), uNoiseMix);
  float threshold = uProgress * (1.0 + uEdgeSoftness * 2.0) - uEdgeSoftness;
  float mask = 1.0 - smoothstep(threshold - uEdgeSoftness, threshold + uEdgeSoftness, pattern);

  vec2 zoomedUv = (vUv - 0.5) / uZoom + 0.5;
  vec2 curUv = coverUv(zoomedUv + vec2(mask * uSweepShift, 0.0), uSizeCurrent);
  vec2 nxtUv = coverUv(zoomedUv - vec2((1.0 - mask) * uSweepShift, 0.0), uSizeNext);

  vec4 cur = texture2D(uTextureCurrent, clamp(curUv, 0.001, 0.999));
  vec4 nxt = texture2D(uTextureNext, clamp(nxtUv, 0.001, 0.999));
  gl_FragColor = mix(cur, nxt, mask);
}
`;

// Exact film.4wide.jp Dual-Arc Curtain WebGL shader (white leading, black trailing)
const CURTAIN_FRAG = `
precision highp float;
uniform float uProgress;
uniform float uCurve;
uniform float uLag;
uniform float uDirection;
uniform vec3 uColorFront;
uniform vec3 uColorBack;
varying vec2 vUv;
const float PI = 3.141592653589793;

float curtainEdge(float progress) {
  float curve = uCurve * sin(progress * PI);
  return progress - uDirection * curve * (1.0 - sin(vUv.x * PI));
}

void main() {
  float backProgress = clamp(uProgress * (1.0 + uLag), 0.0, 1.0);
  float frontProgress = clamp(uProgress * (1.0 + uLag) - uLag, 0.0, 1.0);

  float aa = 0.003;
  float back = 1.0 - smoothstep(curtainEdge(backProgress) - aa, curtainEdge(backProgress) + aa, vUv.y);
  float front = 1.0 - smoothstep(curtainEdge(frontProgress) - aa, curtainEdge(frontProgress) + aa, vUv.y);

  gl_FragColor = vec4(mix(uColorBack, uColorFront, front), max(back, front));
}
`;

function mod(n: number, m: number) {
  return ((n % m) + m) % m;
}

function hash3(x: number, y: number, z: number) {
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

export function mountFrameGallery(): () => void {
  const root = document.querySelector<HTMLElement>('[data-frame-gallery]');
  if (!root) return () => {};

  const scroller = getScroller();
  const photos = JSON.parse(root.dataset.photos ?? '[]') as FramePhoto[];
  const pickups = JSON.parse(root.dataset.pickups ?? '[]') as FramePhoto[];
  const cleanups: (() => void)[] = [];

  // -------------------------------------------------------
  // 1. Live Asia/Shanghai clock with 1s step-end colon
  // -------------------------------------------------------
  const clockHour = root.querySelector<HTMLElement>('[data-clock-hh]');
  const clockMin = root.querySelector<HTMLElement>('[data-clock-mm]');
  const updateClock = () => {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Shanghai',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    if (clockHour) clockHour.textContent = parts.find((p) => p.type === 'hour')?.value ?? '00';
    if (clockMin) clockMin.textContent = parts.find((p) => p.type === 'minute')?.value ?? '00';
  };
  updateClock();
  const clockTimer = window.setInterval(updateClock, 15_000);
  cleanups.push(() => clearInterval(clockTimer));

  // -------------------------------------------------------
  // 2. Pickup WebGL Noise-Dissolve Hero (on-demand rendering)
  // -------------------------------------------------------
  const pickupSection = root.querySelector<HTMLElement>('[data-pickup]');
  const pickupCanvas = root.querySelector<HTMLCanvasElement>('[data-pickup-canvas]');
  const pickupThumbs = [...root.querySelectorAll<HTMLButtonElement>('[data-pickup-thumb]')];
  const pickupExifBox = root.querySelector<HTMLElement>('[data-pickup-exif]');
  let pickupIndex = 0;
  let pickupTimer = 0;

  const renderPickupExif = (idx: number) => {
    const p = pickups[idx];
    if (!p || !pickupExifBox) return;
    pickupExifBox.innerHTML = [
      `<span>Camera: ${p.camera}</span>`,
      `<span>Lens: ${p.lens}</span>`,
      `<span>${p.focalLength} · ${p.aperture} · ${p.shutter} · ISO ${p.iso}</span>`,
      `<span>${p.location} — ${p.date}</span>`,
    ].join('');
  };
  renderPickupExif(0);

  if (pickupCanvas && pickups.length > 0 && pickupSection) {
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: pickupCanvas, alpha: true, antialias: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    } catch {
      renderer = null;
    }

    if (renderer) {
      const scene = new THREE.Scene();
      const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const loader = new THREE.TextureLoader();
      const texList: THREE.Texture[] = [];
      const sizeList: THREE.Vector2[] = pickups.map((p) => new THREE.Vector2(p.width, p.height));

      const uniforms = {
        uTextureCurrent: { value: new THREE.DataTexture(new Uint8Array([12, 12, 14, 255]), 1, 1) },
        uTextureNext: { value: new THREE.DataTexture(new Uint8Array([12, 12, 14, 255]), 1, 1) },
        uProgress: { value: 0 },
        uZoom: { value: motionPreference.isReduced() ? 1.0 : 1.08 },
        uResolution: { value: new THREE.Vector2(pickupSection.clientWidth || window.innerWidth, pickupSection.clientHeight || 720) },
        uSizeCurrent: { value: new THREE.Vector2(1280, 720) },
        uSizeNext: { value: new THREE.Vector2(1280, 720) },
        uNoiseScale: { value: 0.8 },
        uNoiseMix: { value: 0.25 },
        uNoiseFlow: { value: 0.6 },
        uEdgeSoftness: { value: 0.5 },
        uSweepShift: { value: 0.05 },
      };
      uniforms.uTextureCurrent.value.needsUpdate = true;
      uniforms.uTextureNext.value.needsUpdate = true;

      const mat = new THREE.ShaderMaterial({
        vertexShader: DISSOLVE_VERT,
        fragmentShader: DISSOLVE_FRAG,
        uniforms,
        transparent: true,
      });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
      scene.add(quad);

      const draw = () => {
        if (!renderer) return;
        const w = Math.max(1, pickupSection.clientWidth);
        const h = Math.max(1, pickupSection.clientHeight);
        renderer.setSize(w, h, false);
        uniforms.uResolution.value.set(w, h);
        renderer.render(scene, cam);
      };

      pickups.forEach((item, i) => {
        const tex = loader.load(item.src, (loaded) => {
          loaded.colorSpace = THREE.SRGBColorSpace;
          loaded.minFilter = THREE.LinearFilter;
          loaded.magFilter = THREE.LinearFilter;
          const img = loaded.image as HTMLImageElement;
          if (img && img.width > 0) sizeList[i].set(img.width, img.height);
          if (i === 0) {
            uniforms.uTextureCurrent.value = loaded;
            uniforms.uTextureNext.value = loaded;
            uniforms.uSizeCurrent.value.copy(sizeList[0]);
            uniforms.uSizeNext.value.copy(sizeList[0]);
            draw();
          }
        });
        texList.push(tex);
      });

      if (!motionPreference.isReduced()) {
        gsap.to(uniforms.uZoom, {
          value: 1.0,
          duration: 2.0,
          ease: 'power4.out',
          onUpdate: draw,
        });
      }

      const ro = new ResizeObserver(draw);
      ro.observe(pickupSection);

      let transitioning = false;
      const switchPickup = (nextIdx: number) => {
        const target = mod(nextIdx, pickups.length);
        if (target === pickupIndex || transitioning) return;
        pickupThumbs.forEach((b, i) => b.setAttribute('aria-current', String(i === target)));
        renderPickupExif(target);

        const nextTex = texList[target];
        if (!nextTex) {
          pickupIndex = target;
          return;
        }
        if (motionPreference.isReduced()) {
          pickupIndex = target;
          uniforms.uTextureCurrent.value = nextTex;
          uniforms.uSizeCurrent.value.copy(sizeList[target]);
          uniforms.uProgress.value = 0;
          draw();
          return;
        }

        transitioning = true;
        uniforms.uTextureNext.value = nextTex;
        uniforms.uSizeNext.value.copy(sizeList[target]);
        uniforms.uProgress.value = 0;
        gsap.to(uniforms.uProgress, {
          value: 1,
          duration: 1.85,
          ease: 'power3.out',
          onUpdate: draw,
          onComplete: () => {
            pickupIndex = target;
            uniforms.uTextureCurrent.value = nextTex;
            uniforms.uSizeCurrent.value.copy(sizeList[target]);
            uniforms.uProgress.value = 0;
            transitioning = false;
            draw();
          },
        });
      };

      const resetAuto = () => {
        clearInterval(pickupTimer);
        if (!motionPreference.isReduced() && pickups.length > 1) {
          pickupTimer = window.setInterval(() => {
            if (document.hidden) return;
            switchPickup(pickupIndex + 1);
          }, 6000);
        }
      };

      pickupThumbs.forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.pickupThumb ?? 0);
          switchPickup(i);
          resetAuto();
        });
      });
      resetAuto();

      cleanups.push(() => {
        clearInterval(pickupTimer);
        ro.disconnect();
        texList.forEach((t) => t.dispose());
        quad.geometry.dispose();
        mat.dispose();
        renderer?.dispose();
      });
    }
  }

  // Scroll parallax for Pickup hero & Favorite widescreen interludes
  const scrollTriggers: ScrollTrigger[] = [];
  if (scroller && !motionPreference.isReduced()) {
    if (pickupSection) {
      const shade = pickupSection.querySelector<HTMLElement>('[data-pickup-shade]');
      scrollTriggers.push(
        ScrollTrigger.create({
          scroller,
          trigger: pickupSection,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
          onUpdate: (self) => {
            if (pickupCanvas) {
              pickupCanvas.style.transform = `translate3d(0, ${(self.progress * 26).toFixed(1)}%, 0)`;
            }
            if (shade) {
              shade.style.opacity = (self.progress * 0.85).toFixed(3);
            }
          },
        }),
      );
    }

    root.querySelectorAll<HTMLElement>('[data-favorite-img]').forEach((img) => {
      scrollTriggers.push(
        ScrollTrigger.create({
          scroller,
          trigger: img.parentElement ?? img,
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
          onUpdate: (self) => {
            const y = -12 + self.progress * 24;
            img.style.transform = `scale(1.24) translate3d(0, ${y.toFixed(2)}%, 0)`;
          },
        }),
      );
    });
  }
  cleanups.push(() => scrollTriggers.forEach((st) => st.kill()));

  // -------------------------------------------------------
  // 3. Hover spotlight + "View Photo" glass cursor follower
  // -------------------------------------------------------
  const galleryGridWrap = root.querySelector<HTMLElement>('[data-frame-grid-wrap]');
  const cardBtns = [...root.querySelectorAll<HTMLButtonElement>('[data-photo-card]')];
  const cursorLabel = root.querySelector<HTMLElement>('[data-cursor-label]');
  const isHoverDevice = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  if (isHoverDevice && cursorLabel && galleryGridWrap) {
    const qx = gsap.quickTo(cursorLabel, 'x', { duration: 0.45, ease: 'power3.out' });
    const qy = gsap.quickTo(cursorLabel, 'y', { duration: 0.45, ease: 'power3.out' });
    let shown = false;

    const onMove = (e: PointerEvent) => {
      if (!shown) {
        shown = true;
        gsap.set(cursorLabel, { x: e.clientX + 20, y: e.clientY + 24 });
      }
      qx(e.clientX + 20);
      qy(e.clientY + 24);
    };

    cardBtns.forEach((btn) => {
      btn.addEventListener('pointerenter', () => {
        galleryGridWrap.dataset.focusActive = 'true';
        btn.dataset.isFocused = 'true';
        cursorLabel.hidden = false;
      });
      btn.addEventListener('pointerleave', () => {
        delete galleryGridWrap.dataset.focusActive;
        delete btn.dataset.isFocused;
        cursorLabel.hidden = true;
        shown = false;
      });
      btn.addEventListener('pointermove', onMove);
    });
  }

  // -------------------------------------------------------
  // 4. Native <dialog> Photo Detail + WebGL White/Black Dual-Arc Curtain + Vertical Wipe Switch
  // -------------------------------------------------------
  const dialog = document.querySelector<HTMLDialogElement>('[data-photo-modal]');
  const curtainCanvas = dialog?.querySelector<HTMLCanvasElement>('[data-curtain-canvas]');
  const modalStage = dialog?.querySelector<HTMLElement>('[data-modal-stage]');
  const modalImg = dialog?.querySelector<HTMLImageElement>('[data-modal-img]');
  const modalExif = dialog?.querySelector<HTMLElement>('[data-modal-exif]');
  const modalTitle = dialog?.querySelector<HTMLElement>('[data-modal-title]');
  const modalNote = dialog?.querySelector<HTMLElement>('[data-modal-note]');
  const modalPrevBtn = dialog?.querySelector<HTMLButtonElement>('[data-modal-prev]');
  const modalNextBtn = dialog?.querySelector<HTMLButtonElement>('[data-modal-next]');
  const modalCloseBtn = dialog?.querySelector<HTMLButtonElement>('[data-modal-close]');
  const openListBtn = dialog?.querySelector<HTMLButtonElement>('[data-open-photo-field]');
  const fieldOverlay = dialog?.querySelector<HTMLElement>('[data-photo-field]');
  const fieldInner = dialog?.querySelector<HTMLElement>('[data-photo-field-canvas]');
  const fieldCloseBtn = dialog?.querySelector<HTMLButtonElement>('[data-field-close]');

  let currentPhotoIdx = 0;
  let lastTriggerCard: HTMLButtonElement | null = null;
  let modalBusy = false;

  const populateModal = (idx: number) => {
    const p = photos[mod(idx, photos.length)];
    if (!p) return;
    currentPhotoIdx = mod(idx, photos.length);
    if (modalImg) {
      modalImg.src = p.src;
      modalImg.alt = p.title;
      modalImg.style.setProperty('--photo-ratio', String(p.width / p.height));
    }
    if (modalTitle) modalTitle.textContent = p.title;
    if (modalNote) modalNote.textContent = p.note;
    if (modalExif) {
      modalExif.innerHTML = [
        `<div><dt>Camera</dt><dd>${p.camera}</dd></div>`,
        `<div><dt>Lens</dt><dd>${p.lens}</dd></div>`,
        `<div><dt>Focal Length</dt><dd>${p.focalLength}</dd></div>`,
        `<div><dt>Aperture</dt><dd>${p.aperture}</dd></div>`,
        `<div><dt>Shutter</dt><dd>${p.shutter}</dd></div>`,
        `<div><dt>ISO</dt><dd>${p.iso}</dd></div>`,
        `<div><dt>White Balance</dt><dd>${p.whiteBalance}</dd></div>`,
        `<div><dt>Location</dt><dd>${p.location}</dd></div>`,
        `<div><dt>Date</dt><dd>${p.date}</dd></div>`,
      ].join('');
    }
    // Prev / Next thumbnails
    const prevP = photos[mod(currentPhotoIdx - 1, photos.length)];
    const nextP = photos[mod(currentPhotoIdx + 1, photos.length)];
    const prevImg = modalPrevBtn?.querySelector('img');
    const nextImg = modalNextBtn?.querySelector('img');
    if (prevImg && prevP) prevImg.src = prevP.src;
    if (nextImg && nextP) nextImg.src = nextP.src;
  };

  // WebGL Dual-Arc Curtain helper
  const playCurtain = (direction: 1 | -1, onPeak: () => void, onDone: () => void) => {
    if (!curtainCanvas || motionPreference.isReduced()) {
      onPeak();
      onDone();
      return;
    }
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: curtainCanvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
      renderer.setSize(window.innerWidth, window.innerHeight, false);
    } catch {
      onPeak();
      onDone();
      return;
    }

    const scene = new THREE.Scene();
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const uniforms = {
      uProgress: { value: direction === 1 ? 0 : 1 },
      uCurve: { value: 0.2 * (window.innerWidth / Math.max(1, window.innerHeight)) },
      uLag: { value: 0.15 },
      uDirection: { value: direction },
      uColorFront: { value: new THREE.Color('#050505') },
      uColorBack: { value: new THREE.Color('#f0f0f0') },
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: DISSOLVE_VERT,
      fragmentShader: CURTAIN_FRAG,
      uniforms,
      transparent: true,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    scene.add(quad);
    curtainCanvas.hidden = false;

    const render = () => renderer?.render(scene, cam);
    render();

    const tl = gsap.timeline({
      onComplete: () => {
        curtainCanvas.hidden = true;
        quad.geometry.dispose();
        mat.dispose();
        renderer?.dispose();
        onDone();
      },
    });

    if (direction === 1) {
      tl.to(uniforms.uProgress, { value: 1, duration: 0.72, ease: 'power3.inOut', onUpdate: render });
      tl.call(onPeak);
      tl.to(curtainCanvas, { opacity: 0, duration: 0.35, ease: 'power2.out' });
      tl.set(curtainCanvas, { opacity: 1 });
    } else {
      tl.to(uniforms.uProgress, { value: 0, duration: 0.65, ease: 'power3.inOut', onUpdate: render });
      tl.call(onPeak);
    }
  };

  const openModal = (idx: number, trigger?: HTMLButtonElement) => {
    if (!dialog || modalBusy) return;
    modalBusy = true;
    lastTriggerCard = trigger ?? lastTriggerCard;
    populateModal(idx);
    if (fieldOverlay) fieldOverlay.hidden = true;
    if (!dialog.open) dialog.showModal();
    document.body.dataset.scrollLock = 'locked';
    playCurtain(
      1,
      () => {
        dialog.dataset.ready = 'true';
      },
      () => {
        modalBusy = false;
        modalCloseBtn?.focus();
      },
    );
  };

  const closeModal = () => {
    if (!dialog || !dialog.open || modalBusy) return;
    modalBusy = true;
    if (fieldOverlay) fieldOverlay.hidden = true;
    delete dialog.dataset.ready;
    playCurtain(
      -1,
      () => {
        dialog.close();
        delete document.body.dataset.scrollLock;
      },
      () => {
        modalBusy = false;
        lastTriggerCard?.focus();
      },
    );
  };

  // Vertical clip-path wipe switching between photos (matches film.4wide.jp)
  const switchModalPhoto = (dir: number) => {
    if (!modalStage || !modalImg || modalBusy) return;
    const nextIdx = mod(currentPhotoIdx + dir, photos.length);
    const nextPhoto = photos[nextIdx];
    if (!nextPhoto) return;

    if (motionPreference.isReduced()) {
      populateModal(nextIdx);
      return;
    }

    modalBusy = true;
    const clone = modalImg.cloneNode(true) as HTMLImageElement;
    clone.className = 'modalWipeClone';
    clone.src = nextPhoto.src;
    clone.style.setProperty('--photo-ratio', String(nextPhoto.width / nextPhoto.height));
    clone.style.clipPath = 'inset(100% 0% 0% 0%)';
    modalStage.appendChild(clone);

    const tl = gsap.timeline({
      onComplete: () => {
        populateModal(nextIdx);
        modalImg.style.clipPath = '';
        clone.remove();
        modalBusy = false;
      },
    });
    tl.to(modalImg, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.72, ease: 'power3.out' }, 0);
    tl.to(clone, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.72, ease: 'power3.out' }, 0.12);
  };

  cardBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.photoIdx ?? 0);
      openModal(idx, btn);
    });
  });

  modalCloseBtn?.addEventListener('click', closeModal);
  modalPrevBtn?.addEventListener('click', () => switchModalPhoto(-1));
  modalNextBtn?.addEventListener('click', () => switchModalPhoto(1));

  // -------------------------------------------------------
  // 5. Infinite Draggable 2D Photo Cloud ("All Photos" inside dialog)
  // -------------------------------------------------------
  let fieldStop: (() => void) | null = null;

  const startPhotoField = () => {
    if (!fieldOverlay || !fieldInner || photos.length === 0) return;
    fieldOverlay.hidden = false;
    fieldInner.replaceChildren();

    const isMobile = window.innerWidth < 768;
    const tileW = isMobile ? 200 : 330;
    const tileH = isMobile ? 190 : 285;
    const photoW = isMobile ? 132 : 200;
    const photoH = isMobile ? 100 : 150;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cols = Math.ceil(vw / tileW) + 2;
    const rows = Math.ceil(vh / tileH) + 2;

    const tiles: Array<{ el: HTMLButtonElement; col0: number; row0: number; photoIdx: number }> = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'fieldTile';
        const img = document.createElement('img');
        img.loading = 'eager';
        img.decoding = 'async';
        img.draggable = false;
        el.appendChild(img);
        fieldInner.appendChild(el);
        tiles.push({ el, col0: c, row0: r, photoIdx: 0 });
      }
    }

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let velX = 0;
    let velY = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let dragDist = 0;
    let lastTime = performance.now();

    const layout = () => {
      const totalW = cols * tileW;
      const totalH = rows * tileH;
      for (const tile of tiles) {
        const wx = mod(tile.col0 * tileW + curX + tileW, totalW) - tileW;
        const wy = mod(tile.row0 * tileH + curY + tileH, totalH) - tileH;
        const virtualCol = Math.floor((wx - curX) / tileW);
        const virtualRow = Math.floor((wy - curY) / tileH);
        const pIdx = mod(virtualCol + virtualRow * 7, photos.length);
        const photo = photos[pIdx];

        if (tile.photoIdx !== pIdx || !tile.el.dataset.init) {
          tile.photoIdx = pIdx;
          tile.el.dataset.init = '1';
          const img = tile.el.querySelector('img')!;
          img.src = photo.src;
          img.alt = photo.title;
          const scale = 0.76 + 0.24 * hash3(virtualCol, virtualRow, 1);
          const ratio = photo.width / photo.height;
          let pw = photoW * scale;
          let ph = pw / ratio;
          if (ph > photoH * scale) {
            ph = photoH * scale;
            pw = ph * ratio;
          }
          const ox = (hash3(virtualCol, virtualRow, 2) - 0.5) * (tileW - pw) * 0.75;
          const oy = (hash3(virtualCol, virtualRow, 3) - 0.5) * (tileH - ph) * 0.75;
          img.style.width = `${pw.toFixed(1)}px`;
          img.style.height = `${ph.toFixed(1)}px`;
          tile.el.dataset.ox = String(ox);
          tile.el.dataset.oy = String(oy);
          tile.el.dataset.active = String(pIdx === currentPhotoIdx);
        }
        const ox = Number(tile.el.dataset.ox ?? 0);
        const oy = Number(tile.el.dataset.oy ?? 0);
        tile.el.style.transform = `translate3d(${(wx + (tileW - photoW) / 2 + ox).toFixed(1)}px, ${(wy + (tileH - photoH) / 2 + oy).toFixed(1)}px, 0)`;
      }
    };

    let initializedLayout = false;
    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!dragging) {
        const friction = Math.pow(0.92, dt * 60);
        targetX += velX;
        targetY += velY;
        velX *= friction;
        velY *= friction;
      }
      if (
        initializedLayout &&
        !dragging &&
        Math.abs(targetX - curX) < 0.05 &&
        Math.abs(targetY - curY) < 0.05 &&
        Math.hypot(velX, velY) < 0.05
      ) {
        return;
      }
      const ease = 1 - Math.pow(1 - 0.14, dt * 60);
      curX += (targetX - curX) * ease;
      curY += (targetY - curY) * ease;
      layout();
      initializedLayout = true;
    };

    gsap.ticker.add(tick);
    layout();
    initializedLayout = true;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist = 0;
      velX = 0;
      velY = 0;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist += Math.hypot(dx, dy);
      curX += dx;
      curY += dy;
      targetX = curX;
      targetY = curY;
      velX = dx * 0.85;
      velY = dy * 0.85;
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetX -= e.deltaX;
      targetY -= e.deltaY;
    };

    tiles.forEach((tile) => {
      tile.el.addEventListener('click', () => {
        if (dragDist > 6) return;
        populateModal(tile.photoIdx);
        stopField();
      });
    });

    fieldOverlay.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    fieldOverlay.addEventListener('wheel', onWheel, { passive: false });

    const stopField = () => {
      gsap.ticker.remove(tick);
      fieldOverlay.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      fieldOverlay.removeEventListener('wheel', onWheel);
      fieldOverlay.hidden = true;
      fieldStop = null;
    };
    fieldStop = stopField;
  };

  openListBtn?.addEventListener('click', startPhotoField);
  fieldCloseBtn?.addEventListener('click', () => fieldStop?.());

  const onKeyDown = (e: KeyboardEvent) => {
    if (!dialog?.open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (fieldOverlay && !fieldOverlay.hidden) fieldStop?.();
      else closeModal();
    } else if (!fieldOverlay || fieldOverlay.hidden) {
      if (e.key === 'ArrowLeft') switchModalPhoto(-1);
      if (e.key === 'ArrowRight') switchModalPhoto(1);
    }
  };
  document.addEventListener('keydown', onKeyDown);
  cleanups.push(() => {
    fieldStop?.();
    document.removeEventListener('keydown', onKeyDown);
    if (dialog?.open) dialog.close();
  });

  return () => {
    cleanups.forEach((fn) => fn());
  };
}
