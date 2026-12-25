import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { WebGLLayer } from './webgl/layer';
import {
  addStudioLights,
  buildChromeWaveSurface,
  createChromeWaveMaterial,
} from './webgl/chrome-material';
import { motionPreference } from './state';

const FS_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Exact MORIMICHI 2-pass fbm hole mask + 7px Courier New ASCII atlas shader
const HOLE_FRAG = `
precision highp float;
uniform sampler2D uScene;
uniform vec2 uResolution;
uniform float uCell;
uniform float uHoleAmount;
uniform float uHoleSize;
uniform float uTime;

#define HOLE_EDGE 0.03
#define NOISE_SD 0.0627

varying vec2 vUv;

vec3 gradient(vec3 cell) {
  vec3 p = vec3(
    dot(cell, vec3(127.1, 311.7, 74.7)),
    dot(cell, vec3(269.5, 183.3, 246.1)),
    dot(cell, vec3(113.5, 271.9, 124.6))
  );
  return normalize(fract(sin(p) * 43758.5453) * 2.0 - 1.0 + 1e-4);
}

float gradientNoise(vec3 p) {
  vec3 cell = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float n000 = dot(gradient(cell), f);
  float n100 = dot(gradient(cell + vec3(1.0, 0.0, 0.0)), f - vec3(1.0, 0.0, 0.0));
  float n010 = dot(gradient(cell + vec3(0.0, 1.0, 0.0)), f - vec3(0.0, 1.0, 0.0));
  float n110 = dot(gradient(cell + vec3(1.0, 1.0, 0.0)), f - vec3(1.0, 1.0, 0.0));
  float n001 = dot(gradient(cell + vec3(0.0, 0.0, 1.0)), f - vec3(0.0, 0.0, 1.0));
  float n101 = dot(gradient(cell + vec3(1.0, 0.0, 1.0)), f - vec3(1.0, 0.0, 1.0));
  float n011 = dot(gradient(cell + vec3(0.0, 1.0, 1.0)), f - vec3(0.0, 1.0, 1.0));
  float n111 = dot(gradient(cell + vec3(1.0, 1.0, 1.0)), f - vec3(1.0, 1.0, 1.0));
  float near = mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y);
  float far = mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y);
  return mix(near, far, u.z);
}

float fbm(vec3 p) {
  float sum = 0.0;
  float amplitude = 0.5;
  float total = 0.0;
  for (int octave = 0; octave < 3; octave++) {
    sum += gradientNoise(p) * amplitude;
    total += amplitude;
    p = vec3(p.xy * 2.03 + vec2(17.1, 9.2), p.z * 1.37);
    amplitude *= 0.5;
  }
  return sum / total * 0.5 + 0.5;
}

float holeMix(vec2 center) {
  vec2 p = center / uHoleSize;
  vec2 warp = vec2(fbm(vec3(p, uTime * 0.7)), fbm(vec3(p + vec2(5.2, 1.3), uTime * 0.9)));
  float n = fbm(vec3(p + (warp - 0.5) * 2.0, uTime));
  float x = (n - 0.5) / NOISE_SD;
  float even = 0.5 * (1.0 + tanh(0.7978846 * (x + 0.044715 * x * x * x)));
  return 1.0 - smoothstep(uHoleAmount - HOLE_EDGE, uHoleAmount + HOLE_EDGE, even);
}

void main() {
  vec2 center = floor(gl_FragCoord.xy) * uCell + 0.5 * uCell;
  if (texture2D(uScene, center / uResolution).a == 0.0) {
    gl_FragColor = vec4(0.0);
    return;
  }
  gl_FragColor = vec4(holeMix(center), 0.0, 0.0, 1.0);
}
`;

const ASCII_FRAG = `
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uGlyphs;
uniform float uGlyphCount;
uniform vec2 uResolution;
uniform float uCell;
uniform sampler2D uHoles;
uniform vec2 uHoleGrid;

varying vec2 vUv;

void main() {
  vec2 pixel = vUv * uResolution;
  vec4 chrome = texture2D(uScene, vUv);
  vec2 cell = floor(pixel / uCell);
  float asciiMix = texture2D(uHoles, (cell + 0.5) / uHoleGrid).r;
  if (asciiMix == 0.0) {
    gl_FragColor = chrome;
    return;
  }
  vec4 scene = texture2D(uScene, (cell + 0.5) * uCell / uResolution);
  float lum = clamp(dot(scene.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
  float brightness = pow(lum, 1.0 / 2.2);
  float index = floor(brightness * (uGlyphCount - 1.0) + 0.5);
  vec2 local = fract(pixel / uCell);
  float ink = texture2D(uGlyphs, vec2((index + local.x) / uGlyphCount, local.y)).a;
  gl_FragColor = mix(chrome, vec4(scene.rgb, ink * scene.a), asciiMix);
}
`;

const GLYPHS = ' .,:;i1tfLCG08@';

function buildGlyphAtlas(cellPx: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = cellPx * GLYPHS.length;
  canvas.height = cellPx;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `${cellPx}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    [...GLYPHS].forEach((ch, idx) => {
      ctx.fillText(ch, (idx + 0.5) * cellPx, cellPx / 2);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

export function mountWritingPage(): () => void {
  const cleanups: (() => void)[] = [];

  const chips = [...document.querySelectorAll<HTMLButtonElement>('[data-essay-filter]')];
  const rows = [...document.querySelectorAll<HTMLElement>('[data-essay-row]')];
  const preview = document.querySelector<HTMLElement>('[data-essay-preview]');
  const previewImg = preview?.querySelector<HTMLImageElement>('img');

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const cat = chip.dataset.essayFilter ?? 'ALL';
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      rows.forEach((r) => {
        r.hidden = cat !== 'ALL' && r.dataset.category !== cat;
      });
    });
  });

  rows.forEach((row) => {
    const cover = row.dataset.cover;
    row.addEventListener('pointerenter', () => {
      if (preview && previewImg && cover) {
        previewImg.src = cover;
        preview.hidden = false;
      }
    });
    row.addEventListener('pointerleave', () => {
      if (preview) preview.hidden = true;
    });
  });

  // Flowing 3D Chrome Liquid Wave with 7px ASCII-hole erosion behind essay index
  const canvas = document.querySelector<HTMLCanvasElement>('[data-writing-ascii-canvas]');
  if (canvas) {
    const layer = new WebGLLayer(canvas, false, { maxDpr: 1.0, maxPixels: 1_100_000 }).init();
    const chrome = createChromeWaveMaterial(1.65, true);
    const scene = new THREE.Scene();
    addStudioLights(scene);
    const wave = buildChromeWaveSurface(chrome.material);
    wave.rotation.x = -0.38;
    scene.add(wave);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, -1.2, 4.1);
    camera.lookAt(0, 0, 0);

    const sceneRT = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const holeRT = new THREE.WebGLRenderTarget(1, 1, {
      magFilter: THREE.NearestFilter,
      minFilter: THREE.NearestFilter,
      depthBuffer: false,
    });

    let glyphTex = buildGlyphAtlas(7);
    const asciiUniforms = {
      uScene: { value: sceneRT.texture },
      uGlyphs: { value: glyphTex },
      uGlyphCount: { value: GLYPHS.length },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uCell: { value: 7 },
      uHoles: { value: holeRT.texture },
      uHoleGrid: { value: new THREE.Vector2(1, 1) },
    };
    const asciiMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT,
      fragmentShader: ASCII_FRAG,
      uniforms: asciiUniforms,
      transparent: true,
    });
    const asciiQuad = new FullScreenQuad(asciiMat);

    const holeUniforms = {
      uScene: { value: sceneRT.texture },
      uResolution: asciiUniforms.uResolution,
      uCell: asciiUniforms.uCell,
      uHoleAmount: { value: 0.48 },
      uHoleSize: { value: 110 },
      uTime: { value: 0 },
    };
    const holeMat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT,
      fragmentShader: HOLE_FRAG,
      uniforms: holeUniforms,
    });
    const holeQuad = new FullScreenQuad(holeMat);

    let simTime = 0;
    let lastElapsed = 0;
    let lastAspect = 0;

    layer.add({
      element: canvas,
      order: 1,
      get animated() {
        return !motionPreference.isReduced();
      },
      setup(renderer) {
        renderer.compile(scene, camera);
      },
      update(rect, elapsed) {
        if (!motionPreference.isReduced()) {
          simTime += elapsed - lastElapsed;
        }
        lastElapsed = elapsed;
        const aspect = Math.max(0.1, rect.width / Math.max(1, rect.height));
        if (Math.abs(aspect - lastAspect) > 1e-4) {
          lastAspect = aspect;
          camera.aspect = aspect;
          camera.updateProjectionMatrix();
        }
        chrome.setTime(simTime);
      },
      render(renderer, rect) {
        const dpr = renderer.getPixelRatio();
        const rw = Math.max(1, Math.round(rect.width * dpr));
        const rh = Math.max(1, Math.round(rect.height * dpr));
        const cell = Math.max(1, Math.round(7 * dpr));

        if (cell !== asciiUniforms.uCell.value) {
          glyphTex.dispose();
          glyphTex = buildGlyphAtlas(cell);
          asciiUniforms.uGlyphs.value = glyphTex;
          asciiUniforms.uCell.value = cell;
        }

        asciiUniforms.uResolution.value.set(rw, rh);
        holeUniforms.uHoleSize.value = 110 * dpr;
        holeUniforms.uTime.value = simTime * 0.22;

        if (sceneRT.width !== rw || sceneRT.height !== rh) {
          sceneRT.setSize(rw, rh);
        }
        const gx = Math.ceil(rw / cell);
        const gy = Math.ceil(rh / cell);
        asciiUniforms.uHoleGrid.value.set(gx, gy);
        if (holeRT.width !== gx || holeRT.height !== gy) {
          holeRT.setSize(gx, gy);
        }

        const prevRT = renderer.getRenderTarget();
        const prevScissor = renderer.getScissorTest();
        renderer.setScissorTest(false);

        renderer.setRenderTarget(sceneRT);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(scene, camera);

        renderer.setRenderTarget(holeRT);
        renderer.clear();
        holeQuad.render(renderer);

        renderer.setRenderTarget(prevRT);
        renderer.setScissorTest(prevScissor);
        asciiQuad.render(renderer);
      },
      dispose() {
        sceneRT.dispose();
        holeRT.dispose();
        glyphTex.dispose();
        asciiMat.dispose();
        asciiQuad.dispose();
        holeMat.dispose();
        holeQuad.dispose();
        chrome.dispose();
      },
    });

    void layer.start().catch(() => {});
    cleanups.push(() => layer.dispose());
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}
