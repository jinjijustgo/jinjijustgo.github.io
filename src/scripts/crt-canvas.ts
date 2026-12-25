import { WebGLLayer, type LayerEffect } from './webgl/layer';
import { createCrtBezelEffect } from './webgl/passes/crt-bezel';
import { createGlitchCoverEffect } from './webgl/passes/glitch-cover';
import { crtMood, motionPreference, pageTransition } from './state';

let globalLayer: WebGLLayer | null = null;
let glitchEffect: LayerEffect | null = null;

export function getCrtLayer(): WebGLLayer | null {
  return globalLayer;
}

export function initCrtCanvas(): WebGLLayer | null {
  if (globalLayer) return globalLayer;
  const canvas = document.querySelector<HTMLCanvasElement>('[data-crt-canvas]');
  if (!canvas) return null;

  const layer = new WebGLLayer(canvas, false, { maxDpr: 1.0, maxPixels: 1_100_000 }).init();
  const bezel = createCrtBezelEffect(canvas, () => {
    document.documentElement.removeAttribute('data-scanlines-pending');
  });
  glitchEffect = createGlitchCoverEffect(canvas, () => pageTransition.cover.value);

  layer.add(bezel);
  layer.add(glitchEffect);

  motionPreference.subscribe(() => layer.schedule());
  crtMood.subscribe(() => layer.schedule());
  pageTransition.shown.subscribe(() => layer.schedule());

  layer
    .start()
    .then(() => {
      pageTransition.available.set(true);
      document.documentElement.removeAttribute('data-scanlines-pending');
    })
    .catch(() => {
      pageTransition.available.set(false);
      document.documentElement.removeAttribute('data-scanlines-pending');
    });

  globalLayer = layer;
  return layer;
}

export function scheduleCrt() {
  globalLayer?.schedule();
}
