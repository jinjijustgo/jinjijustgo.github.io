import * as THREE from 'three';

export interface LayerEffect {
  element: HTMLElement;
  order?: number;
  readonly animated?: boolean;
  readonly targetFps?: number;
  setup?(renderer: THREE.WebGLRenderer): void;
  update?(rect: DOMRect, elapsed: number): void;
  render?(renderer: THREE.WebGLRenderer, rect: DOMRect, elapsed: number): void;
  scene?: THREE.Scene;
  camera?: THREE.Camera;
  dispose?(): void;
}

export interface WebGLLayerOptions {
  maxDpr?: number;
  maxPixels?: number;
}

const DEFAULT_MAX_DPR = 1.25;
const DEFAULT_MAX_PIXELS = 1_650_000;
const MAX_DT = 1 / 30;

export function createDeltaClock() {
  let prev: number | null = null;
  return (elapsed: number) => {
    const dt = prev === null ? 0 : Math.min(Math.max(0, elapsed - prev), MAX_DT);
    prev = elapsed;
    return dt;
  };
}

function safePixelRatio(width: number, height: number, maxDpr: number, maxPixels: number): number {
  const base = Math.min(window.devicePixelRatio || 1, maxDpr);
  const pixels = width * base * height * base;
  return pixels <= maxPixels ? base : base * Math.sqrt(maxPixels / pixels);
}

export class WebGLLayer {
  readonly canvas: HTMLCanvasElement;
  readonly antialias: boolean;
  private readonly maxDpr: number;
  private readonly maxPixels: number;
  renderer: THREE.WebGLRenderer | null = null;
  private effects = new Set<LayerEffect>();
  private setupDone = new WeakSet<LayerEffect>();
  private rafId = 0;
  private elapsed = 0;
  private lastNow = 0;
  private lastRenderNow = 0;
  private forceRender = true;
  private disposed = false;
  private cachedWidth = 0;
  private cachedHeight = 0;
  private cachedRect = new DOMRect(0, 0, 0, 0);
  private resizeObs: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement, antialias = false, options?: WebGLLayerOptions) {
    this.canvas = canvas;
    this.antialias = antialias;
    this.maxDpr = options?.maxDpr ?? DEFAULT_MAX_DPR;
    this.maxPixels = options?.maxPixels ?? DEFAULT_MAX_PIXELS;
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

  private handleVisibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    } else {
      this.lastNow = 0;
      if (this.hasAnimated()) {
        this.schedule();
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
    document.addEventListener('visibilitychange', this.handleVisibility);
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
      this.forceRender = true;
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

  private scheduleNextLoop() {
    if (this.disposed || this.rafId || !this.renderer || document.hidden) return;
    this.rafId = requestAnimationFrame(this.render);
  }

  schedule = () => {
    this.forceRender = true;
    if (this.disposed || this.rafId || !this.renderer || document.hidden) return;
    this.rafId = requestAnimationFrame(this.render);
  };

  private fitCanvas(renderer: THREE.WebGLRenderer) {
    const el = renderer.domElement;
    const w = this.cachedWidth || el.clientWidth;
    const h = this.cachedHeight || el.clientHeight;
    if (w <= 0 || h <= 0) return false;
    const dpr = safePixelRatio(w, h, this.maxDpr, this.maxPixels);
    const targetW = Math.floor(w * dpr);
    const targetH = Math.floor(h * dpr);
    if (el.width !== targetW || el.height !== targetH) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
    }
    return true;
  }

  private requiredFps(): number {
    let maxFps = -1;
    for (const e of this.effects) {
      if (!e.animated) continue;
      if (!e.targetFps || e.targetFps <= 0) return 0;
      if (e.targetFps > maxFps) maxFps = e.targetFps;
    }
    return maxFps > 0 ? maxFps : 0;
  }

  private render = (now: number) => {
    this.rafId = 0;
    const renderer = this.renderer;
    if (!renderer || this.disposed || !this.canvas.isConnected || document.hidden) return;

    const fps = this.requiredFps();
    if (!this.forceRender && fps > 0 && this.lastRenderNow > 0 && now - this.lastRenderNow < (1000 / fps) - 2) {
      this.scheduleNextLoop();
      return;
    }

    const dt = this.lastNow ? Math.min((now - this.lastNow) / 1000, MAX_DT) : 0;
    this.lastNow = now;
    this.lastRenderNow = now;
    this.forceRender = false;
    this.elapsed += dt;

    if (this.cachedWidth <= 0 || this.cachedHeight <= 0) {
      this.refreshBounds();
    }
    if (!this.fitCanvas(renderer)) {
      if (this.hasAnimated()) this.scheduleNextLoop();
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

    if (this.hasAnimated()) this.scheduleNextLoop();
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
    document.removeEventListener('visibilitychange', this.handleVisibility);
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
