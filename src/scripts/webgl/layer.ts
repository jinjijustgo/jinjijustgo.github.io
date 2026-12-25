import * as THREE from 'three';

export interface LayerEffect {
  element: HTMLElement;
  order?: number;
  readonly animated?: boolean;
  setup?(renderer: THREE.WebGLRenderer): void;
  update?(rect: DOMRect, elapsed: number): void;
  render?(renderer: THREE.WebGLRenderer, rect: DOMRect, elapsed: number): void;
  scene?: THREE.Scene;
  camera?: THREE.Camera;
  dispose?(): void;
}

const MAX_DPR = 2;
const MAX_PIXELS = 8_294_400; // ~3840x2160
const MAX_DT = 1 / 30;

export function createDeltaClock() {
  let prev: number | null = null;
  return (elapsed: number) => {
    const dt = prev === null ? 0 : Math.min(Math.max(0, elapsed - prev), MAX_DT);
    prev = elapsed;
    return dt;
  };
}

function safePixelRatio(width: number, height: number): number {
  const base = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  const pixels = width * base * height * base;
  return pixels <= MAX_PIXELS ? base : base * Math.sqrt(MAX_PIXELS / pixels);
}

export class WebGLLayer {
  readonly canvas: HTMLCanvasElement;
  readonly antialias: boolean;
  renderer: THREE.WebGLRenderer | null = null;
  private effects = new Set<LayerEffect>();
  private setupDone = new WeakSet<LayerEffect>();
  private rafId = 0;
  private elapsed = 0;
  private lastNow = 0;
  private disposed = false;
  private cachedWidth = 0;
  private cachedHeight = 0;
  private cachedRect = new DOMRect(0, 0, 0, 0);
  private resizeObs: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, antialias = false) {
    this.canvas = canvas;
    this.antialias = antialias;
  }

  private refreshBounds = () => {
    const rect = this.canvas.getBoundingClientRect();
    this.cachedWidth = rect.width;
    this.cachedHeight = rect.height;
    this.cachedRect = rect;
  };

  private handleResize = () => {
    this.refreshBounds();
    this.schedule();
  };

  private handleScroll = () => {
    for (const e of this.effects) {
      if (e.element !== this.canvas) {
        this.schedule();
        return;
      }
    }
  };

  init() {
    this.refreshBounds();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(this.handleResize);
      this.resizeObs.observe(this.canvas);
    }
    document.addEventListener('scroll', this.handleScroll, { capture: true, passive: true });
    window.addEventListener('resize', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost);
    return this;
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  ensureRenderer(): THREE.WebGLRenderer | null {
    if (this.disposed) return null;
    if (this.renderer) return this.renderer;
    try {
      const r = new THREE.WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: this.antialias,
        powerPreference: 'high-performance',
      });
      r.setClearColor(0x000000, 0);
      r.autoClear = false;
      this.renderer = r;
      return r;
    } catch {
      return null;
    }
  }

  start(): Promise<void> {
    const r = this.ensureRenderer();
    if (!r) return Promise.reject(new Error('WebGL unavailable'));
    return new Promise((resolve) => {
      cancelAnimationFrame(this.rafId);
      this.rafId = requestAnimationFrame((now) => {
        this.render(now);
        resolve();
      });
    });
  }

  add(effect: LayerEffect) {
    this.effects.add(effect);
    this.schedule();
  }

  delete(effect: LayerEffect) {
    this.effects.delete(effect);
    this.schedule();
  }

  schedule = () => {
    if (this.disposed || this.rafId || !this.renderer) return;
    this.rafId = requestAnimationFrame(this.render);
  };

  private fitCanvas(renderer: THREE.WebGLRenderer) {
    const el = renderer.domElement;
    const w = this.cachedWidth || el.clientWidth;
    const h = this.cachedHeight || el.clientHeight;
    if (w <= 0 || h <= 0) return false;
    const dpr = safePixelRatio(w, h);
    const targetW = Math.floor(w * dpr);
    const targetH = Math.floor(h * dpr);
    if (el.width !== targetW || el.height !== targetH) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
    }
    return true;
  }

  private render = (now: number) => {
    this.rafId = 0;
    const renderer = this.renderer;
    if (!renderer || this.disposed || !this.canvas.isConnected) return;

    const dt = this.lastNow ? Math.min((now - this.lastNow) / 1000, MAX_DT) : 0;
    this.lastNow = now;
    this.elapsed += dt;

    if (this.cachedWidth <= 0 || this.cachedHeight <= 0) {
      this.refreshBounds();
    }
    if (!this.fitCanvas(renderer)) {
      if (this.hasAnimated()) this.schedule();
      return;
    }

    const canvasRect = this.cachedRect;
    const cw = this.cachedWidth;
    const ch = this.cachedHeight;

    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 0);
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);

    const list = [...this.effects].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    for (const effect of list) {
      if (!effect.element.isConnected) continue;
      if (!this.setupDone.has(effect)) {
        this.setupDone.add(effect);
        effect.setup?.(renderer);
      }
      const isSelf = effect.element === this.canvas;
      const rect = isSelf ? new DOMRect(0, 0, cw, ch) : effect.element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;

      const x = isSelf ? 0 : rect.left - canvasRect.left;
      const top = isSelf ? 0 : rect.top - canvasRect.top;
      if (top + rect.height < 0 || top > ch || x + rect.width < 0 || x > cw) continue;
      const y = ch - (top + rect.height);

      renderer.setViewport(x, y, rect.width, rect.height);
      renderer.setScissor(x, y, rect.width, rect.height);
      effect.update?.(rect, this.elapsed);

      if (effect.render) {
        effect.render(renderer, rect, this.elapsed);
        renderer.setRenderTarget(null);
        renderer.setScissorTest(true);
      } else if (effect.scene && effect.camera) {
        renderer.render(effect.scene, effect.camera);
      }
    }

    if (this.hasAnimated()) this.schedule();
  };

  private hasAnimated(): boolean {
    for (const e of this.effects) {
      if (e.animated) return true;
    }
    return false;
  }

  dispose() {
    this.disposed = true;
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    document.removeEventListener('scroll', this.handleScroll, { capture: true });
    window.removeEventListener('resize', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    for (const e of this.effects) e.dispose?.();
    this.effects.clear();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
      this.renderer = null;
    }
  }
}
