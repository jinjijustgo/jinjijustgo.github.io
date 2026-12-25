import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { WebGLLayer, createDeltaClock } from './webgl/layer';
import { createNoiseDissolvePass } from './webgl/passes/noise-dissolve';
import {
  addStudioLights,
  buildChromeWaveSurface,
  createChromeMaterial,
  createChromeWaveMaterial,
} from './webgl/chrome-material';
import { crtMood, gateControl, getScroller, motionPreference, pendingHomeHash, setChannelBadge } from './state';
import { fetchVisitorCount } from '../lib/supabase-public';

gsap.registerPlugin(ScrollTrigger);

const FS_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Scene 1: Bliss wallpaper with cover-fit UVs, gentle breeze parallax, and 250-line glitch exit
const BLISS_FRAG = `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uResolution;
uniform vec2 uTexSize;
uniform vec2 uMouse;
uniform float uProgress;
uniform float uTime;
uniform float uSeed;
varying vec2 vUv;

float hash1(float x) {
  return fract(sin(x * 78.233 + uSeed) * 43758.5453);
}

vec2 coverUv(vec2 uv, vec2 res, vec2 img) {
  float screenA = res.x / max(1.0, res.y);
  float imgA = img.x / max(1.0, img.y);
  vec2 scale = vec2(1.0);
  if (screenA > imgA) {
    scale.y = imgA / screenA;
  } else {
    scale.x = screenA / imgA;
  }
  return (uv - 0.5) * scale + 0.5;
}

void main() {
  float s = smoothstep(0.0, 1.0, uProgress);
  float generation = floor(uTime * 11.0);
  float field = generation - step(hash1(generation + 7.0), 0.35);
  float line = floor(vUv.y * 250.0);
  float blocks = floor(mix(6.0, 26.0, hash1(field + 19.0)));
  float block = floor(vUv.y * blocks);
  float jump = (hash1(block * 3.1 + field * 1.7) - 0.5) * 0.42 * s * s * step(1.0 - 0.6 * s, hash1(block + field * 2.3));
  float stretch = 1.0 + 1.8 * s * hash1(block * 5.7 + field);

  vec2 uv = vec2((vUv.x - 0.5) / stretch + 0.5 - jump, vUv.y);
  float breeze = sin(uTime * 0.25) * 0.008;
  uv = coverUv(uv, uResolution, uTexSize);
  uv = (uv - 0.5) * 0.94 + 0.5;
  uv.x += uMouse.x * 0.015 + breeze;
  uv.y += -uMouse.y * 0.01;
  uv = clamp(uv, vec2(0.001), vec2(0.999));

  float alive = step(hash1(line * 13.0 + 613.0), 1.0 - smoothstep(0.35, 1.0, uProgress));
  vec4 col = texture2D(uTex, uv);
  gl_FragColor = vec4(col.rgb, col.a * alive);
}
`;

// Scene 2: Warhol Hammer & Sickle (1976) Silkscreen — True two-plate Red/Black misregistration parallax (zero cyan fringe!)
const WARHOL_FRAG = `
precision highp float;
uniform sampler2D uTex;
uniform vec2 uResolution;
uniform vec2 uTexSize;
uniform vec2 uMouse;
varying vec2 vUv;

vec2 coverUv(vec2 uv, vec2 res, vec2 img) {
  float screenA = res.x / max(1.0, res.y);
  float imgA = img.x / max(1.0, img.y);
  vec2 scale = vec2(1.0);
  if (screenA > imgA) {
    scale.y = imgA / screenA;
  } else {
    scale.x = screenA / imgA;
  }
  return (uv - 0.5) * scale + 0.5;
}

void main() {
  vec2 baseUv = coverUv(vUv, uResolution, uTexSize);
  baseUv = (baseUv - 0.5) * 0.96 + 0.5;
  vec2 uvPaper = clamp(baseUv, 0.001, 0.999);
  vec2 uvRed = clamp(baseUv + uMouse * 0.012, 0.001, 0.999);
  vec2 uvBlk = clamp(baseUv - uMouse * 0.008, 0.001, 0.999);

  vec3 cPaper = texture2D(uTex, uvPaper).rgb;
  vec3 cRedS = texture2D(uTex, uvRed).rgb;
  vec3 cBlkS = texture2D(uTex, uvBlk).rgb;

  float fiber = (cPaper.g - 0.89) * 0.35;
  vec3 paper = clamp(vec3(0.925, 0.912, 0.882) + fiber, 0.82, 0.97);

  // Vermilion Red plate coverage (shifts with +uMouse)
  float redPlate = clamp((cRedS.r - cRedS.g) * 1.48, 0.0, 1.0);
  // Carbon Black / charcoal plate coverage (counter-shifts with -uMouse)
  float blkPlate = clamp((0.75 - cBlkS.r) * 1.36, 0.0, 1.0);

  vec3 col = mix(paper, vec3(0.80, 0.095, 0.095), redPlate);
  col = mix(col, vec3(0.09, 0.085, 0.09), blkPlate);
  gl_FragColor = vec4(col, 1.0);
}
`;

function buildChromeEnvelopeFactory() {
  const plateGeo = new THREE.BoxGeometry(2.1, 1.32, 0.08);
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x161926 });

  return {
    createInstance(chromeMat: THREE.Material) {
      const inst = new THREE.Group();
      inst.add(new THREE.Mesh(plateGeo, chromeMat));
      const mkFlap = (z: number) => {
        const flap = [
          new THREE.Vector3(-1.02, 0.63, z),
          new THREE.Vector3(0, -0.05, z),
          new THREE.Vector3(1.02, 0.63, z),
        ];
        inst.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(flap), edgeMat));
        const border = [
          new THREE.Vector3(-1.02, -0.63, z),
          new THREE.Vector3(1.02, -0.63, z),
          new THREE.Vector3(1.02, 0.63, z),
          new THREE.Vector3(-1.02, 0.63, z),
          new THREE.Vector3(-1.02, -0.63, z),
        ];
        inst.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(border), edgeMat));
      };
      mkFlap(0.045);
      mkFlap(-0.045);
      return inst;
    },
    dispose() {
      plateGeo.dispose();
      edgeMat.dispose();
    },
  };
}

interface ColorStop {
  p: number;
  index: string;
  label: string;
  hex: string;
  rgb: [number, number, number];
  scanMin: number;
  noise: number;
}

const STAGE_STOPS: ColorStop[] = [
  { p: 0.0, index: '01', label: 'HOME', hex: '#2E7BE8', rgb: [46, 123, 232], scanMin: 0.92, noise: 0.08 },
  { p: 0.19, index: '02', label: 'ARTIFACT', hex: '#CF1919', rgb: [234, 227, 213], scanMin: 0.92, noise: 0.09 },
  { p: 0.38, index: '03', label: 'FRAME', hex: '#24527E', rgb: [36, 82, 126], scanMin: 0.88, noise: 0.12 },
  { p: 0.57, index: '04', label: 'WRITING', hex: '#112255', rgb: [17, 34, 85], scanMin: 0.83, noise: 0.16 },
  { p: 0.76, index: '05', label: 'CINEMA', hex: '#090E28', rgb: [9, 14, 40], scanMin: 0.78, noise: 0.20 },
  { p: 0.92, index: '06', label: 'SIGNAL', hex: '#04050B', rgb: [4, 5, 11], scanMin: 0.74, noise: 0.23 },
];

const SECTION_PROGRESS: Record<string, number> = {
  '#intro': 0,
  '#artifact': 0.21,
  '#frame': 0.385,
  '#writing': 0.55,
  '#cinema': 0.715,
  '#signal': 0.885,
};

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function smoothRange(x: number, a: number, b: number) {
  if (x <= a) return 0;
  if (x >= b) return 1;
  const t = (x - a) / (b - a);
  return t * t * (3 - 2 * t);
}

// Smooth opacity envelope for frameless text: fades in cleanly, stays solid, fades out early before scene dissolves
function envelopeOpacity(p: number, fadeInStart: number, holdStart: number, holdEnd: number, fadeOutEnd: number) {
  if (p <= fadeInStart || p >= fadeOutEnd) return 0;
  if (p < holdStart) return smoothRange(p, fadeInStart, holdStart);
  if (p > holdEnd) return 1 - smoothRange(p, holdEnd, fadeOutEnd);
  return 1;
}

function sampleStage(p: number) {
  const cp = clamp01(p);
  let a = STAGE_STOPS[0];
  let b = STAGE_STOPS[STAGE_STOPS.length - 1];
  for (let i = 0; i < STAGE_STOPS.length - 1; i++) {
    if (cp >= STAGE_STOPS[i].p && cp <= STAGE_STOPS[i + 1].p) {
      a = STAGE_STOPS[i];
      b = STAGE_STOPS[i + 1];
      break;
    }
  }
  const t = clamp01((cp - a.p) / Math.max(0.0001, b.p - a.p));
  const active = t < 0.5 ? a : b;
  return {
    bgCss: `rgb(${Math.round(lerp(a.rgb[0], b.rgb[0], t))}, ${Math.round(lerp(a.rgb[1], b.rgb[1], t))}, ${Math.round(lerp(a.rgb[2], b.rgb[2], t))})`,
    scanMin: lerp(a.scanMin, b.scanMin, t),
    noise: lerp(a.noise, b.noise, t),
    index: active.index,
    label: active.label,
    swatch: active.hex,
  };
}

export function mountHomePage(): () => void {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-home-canvas]');
  const scroller = getScroller();
  const canvasWrap = canvas?.parentElement ?? null;
  if (!canvas || !scroller) return () => {};

  const counterWrap = document.querySelector<HTMLElement>('[data-counter-fade]');
  const introCopy = document.querySelector<HTMLElement>('[data-copy-intro]');
  const copyNodes = {
    artifact: document.querySelector<HTMLElement>('[data-copy-artifact]'),
    frame: document.querySelector<HTMLElement>('[data-copy-frame]'),
    writing: document.querySelector<HTMLElement>('[data-copy-writing]'),
    cinema: document.querySelector<HTMLElement>('[data-copy-cinema]'),
    signal: document.querySelector<HTMLElement>('[data-copy-signal]'),
  };

  // Load visitor counter (Supabase on GitHub Pages, or localStorage fallback starting from 1)
  const counterEl = document.querySelector<HTMLElement>('[data-access-counter]');
  const loadCounter = async () => {
    if (!counterEl) return;
    let shouldIncrement = false;
    try {
      if (sessionStorage.getItem('bruce_visited_v3') === null) {
        sessionStorage.setItem('bruce_visited_v3', '1');
        shouldIncrement = true;
      }
    } catch {}
    const data = await fetchVisitorCount(shouldIncrement).catch(() => null);
    if (!data || typeof data.count !== 'number') {
      counterEl.dataset.state = 'error';
      return;
    }
    const displayCount = Math.max(1, data.count);
    const digitsWrap = counterEl.querySelector<HTMLElement>('[data-count]');
    if (digitsWrap) {
      digitsWrap.replaceChildren(
        ...[...String(displayCount).padStart(6, '0')].map((ch) => {
          const span = document.createElement('span');
          span.className = 'counterDigit';
          span.textContent = ch;
          return span;
        }),
      );
    }
    const kb = counterEl.querySelector<HTMLElement>('[data-kiriban]');
    if (kb) kb.hidden = !data.kiriban;
    counterEl.dataset.state = 'ready';
  };
  void loadCounter();

  const state = {
    introOut: 0,
    enter: {
      artifact: 0,
      frame: 0,
      writing: 0,
      cinema: 0,
      signal: 0,
      tail: 0,
    },
    tail: 0,
    overall: 0,
  };

  const fadeState = (enterCurr: number, enterNext: number) =>
    enterNext > 0
      ? { vanish: clamp01(enterNext), arriving: false }
      : { vanish: clamp01(1 - enterCurr), arriving: true };

  const layer = new WebGLLayer(canvas, false, { maxDpr: 1.15, maxPixels: 1_550_000 }).init();
  const dissolve = createNoiseDissolvePass(150);
  const chrome = createChromeMaterial(1.7, true);
  const waveChrome = createChromeWaveMaterial(1.7, true);
  const deltaClock = createDeltaClock();
  let disposed = false;

  const loadDecodedTexture = (
    url: string,
    onReady: (tex: THREE.Texture, img: HTMLImageElement) => void,
  ): THREE.Texture => {
    const img = new Image();
    img.decoding = 'async';
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;

    const finalize = () => {
      if (disposed) return;
      tex.needsUpdate = true;
      layer.renderer?.initTexture(tex);
      onReady(tex, img);
      layer.schedule();
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(finalize);
      } else {
        finalize();
      }
    };
    img.src = url;
    return tex;
  };

  // 1. Bliss Wallpaper Scene
  const blissUniforms = {
    uTex: { value: new THREE.DataTexture(new Uint8Array([46, 123, 232, 255]), 1, 1) },
    uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    uTexSize: { value: new THREE.Vector2(1342, 716) },
    uMouse: { value: new THREE.Vector2(0, 0) },
    uProgress: { value: 0 },
    uTime: { value: 0 },
    uSeed: { value: 19.3 },
  };
  blissUniforms.uTex.value.needsUpdate = true;

  const blissLoadedTex = loadDecodedTexture('/images/bliss.webp', (t, img) => {
    if (img.naturalWidth > 0) blissUniforms.uTexSize.value.set(img.naturalWidth, img.naturalHeight);
    blissUniforms.uTex.value = t;
  });
  const blissMat = new THREE.ShaderMaterial({
    vertexShader: FS_VERT,
    fragmentShader: BLISS_FRAG,
    uniforms: blissUniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const blissQuad = new FullScreenQuad(blissMat);

  // 2. Warhol Silkscreen Artifact Scene
  const warholUniforms = {
    uTex: { value: new THREE.DataTexture(new Uint8Array([236, 234, 228, 255]), 1, 1) },
    uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
    uTexSize: { value: new THREE.Vector2(1280, 800) },
    uMouse: { value: new THREE.Vector2(0, 0) },
  };
  warholUniforms.uTex.value.needsUpdate = true;

  const warholLoadedTex = loadDecodedTexture('/images/warhol-artifact.webp', (t, img) => {
    if (img.naturalWidth > 0) warholUniforms.uTexSize.value.set(img.naturalWidth, img.naturalHeight);
    warholUniforms.uTex.value = t;
  });
  const warholMat = new THREE.ShaderMaterial({
    vertexShader: FS_VERT,
    fragmentShader: WARHOL_FRAG,
    uniforms: warholUniforms,
    depthTest: false,
    depthWrite: false,
  });
  const warholQuad = new FullScreenQuad(warholMat);

  // 3. Frame: Blue Hour twilight floating photo plates
  const frameScene = new THREE.Scene();
  frameScene.fog = new THREE.FogExp2(0x1f4b75, 0.045);
  addStudioLights(frameScene);
  const frameAmbient = new THREE.AmbientLight(0x6fa3d8, 0.55);
  frameScene.add(frameAmbient);
  const frameCam = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  frameCam.position.set(0, 0, 5.5);
  const frameGeos: THREE.BufferGeometry[] = [];
  const frameTextures: THREE.Texture[] = [];
  const frameMats: THREE.Material[] = [];

  const frameSpecs: Array<[number, number, number, number, number, number, string]> = [
    [-2.75, 1.05, -0.45, 0.14, 0.94, 1.4, '/images/gallery/photo-01.webp'],
    [-2.42, -1.12, 0.08, -0.12, 1.38, 0.92, '/images/gallery/photo-02.webp'],
    [2.65, 0.98, -0.35, -0.15, 1.36, 0.91, '/images/gallery/photo-03.webp'],
    [2.45, -1.08, -0.6, 0.12, 1.15, 0.98, '/images/gallery/photo-04.webp'],
    [-0.15, 2.02, -0.95, 0.05, 1.38, 0.92, '/images/gallery/photo-05.webp'],
    [0.2, -2.02, -0.8, -0.06, 0.94, 1.4, '/images/gallery/photo-06.webp'],
  ];

  const framePlaceholderTex = new THREE.DataTexture(new Uint8Array([36, 70, 107, 255]), 1, 1);
  framePlaceholderTex.colorSpace = THREE.SRGBColorSpace;
  framePlaceholderTex.needsUpdate = true;
  frameTextures.push(framePlaceholderTex);

  const frameArtMats: THREE.MeshBasicMaterial[] = [];
  const frameMeshes = frameSpecs.map(([x, y, z, rz, w, h]) => {
    const group = new THREE.Group();
    const borderGeo = new THREE.BoxGeometry(w + 0.06, h + 0.06, 0.03);
    const artGeo = new THREE.PlaneGeometry(w, h);
    frameGeos.push(borderGeo, artGeo);

    const artMat = new THREE.MeshBasicMaterial({ map: framePlaceholderTex });
    frameArtMats.push(artMat);
    frameMats.push(artMat);

    const rimMat = new THREE.MeshStandardMaterial({ color: 0x3b638a, roughness: 0.38, metalness: 0.45 });
    frameMats.push(rimMat);

    const borderMesh = new THREE.Mesh(borderGeo, rimMat);
    const frontArt = new THREE.Mesh(artGeo, artMat);
    frontArt.position.z = 0.017;
    const backArt = new THREE.Mesh(artGeo, artMat);
    backArt.position.z = -0.017;
    backArt.rotation.y = Math.PI;
    group.add(borderMesh, frontArt, backArt);
    group.position.set(x, y, z);
    group.rotation.set(rz * 0.4, -rz * 0.85, rz);
    frameScene.add(group);
    return group;
  });

  const frameLoadTimer = window.setTimeout(() => {
    if (disposed) return;
    frameSpecs.forEach(([, , , , , , url], idx) => {
      const mat = frameArtMats[idx];
      const tex = loadDecodedTexture(url, (loaded) => {
        mat.map = loaded;
      });
      frameTextures.push(tex);
    });
  }, 120);

  // 4. Writing: Silky 3D Chrome Liquid Wave
  const waveScene = new THREE.Scene();
  addStudioLights(waveScene);
  const waveCam = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  waveCam.position.set(0, -1.65, 6.4);
  waveCam.lookAt(0, -0.3, 0);
  const waveMesh = buildChromeWaveSurface(waveChrome.material);
  waveMesh.rotation.x = -0.36;
  waveMesh.position.y = -0.85;
  waveScene.add(waveMesh);

  // 5. Cinema: Sleek 3D Chrome Iris Aperture & 35mm Sprocket Ring
  const cinemaScene = new THREE.Scene();
  addStudioLights(cinemaScene);
  const cinemaGroup = new THREE.Group();
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.065, 18, 72), chrome.material);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.038, 16, 64), chrome.material);
  ring2.rotation.x = Math.PI * 0.36;
  cinemaGroup.add(ring1, ring2);

  const bladeGeo = new THREE.BoxGeometry(0.66, 0.16, 0.03);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.z = a;
    const blade = new THREE.Mesh(bladeGeo, chrome.material);
    blade.position.set(1.52, 0.36, 0);
    blade.rotation.z = 0.56;
    pivot.add(blade);
    cinemaGroup.add(pivot);
  }
  const tickGeo = new THREE.BoxGeometry(0.08, 0.14, 0.045);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const tick = new THREE.Mesh(tickGeo, chrome.material);
    tick.position.set(Math.cos(a) * 2.34, Math.sin(a) * 2.34, 0);
    tick.rotation.z = a;
    cinemaGroup.add(tick);
  }
  cinemaScene.add(cinemaGroup);
  const cinemaCam = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  cinemaCam.position.set(0, 0, 6.8);

  // 6. Signal: 10 Tumbling Chrome Envelopes + Dust Motes
  const envScene = new THREE.Scene();
  addStudioLights(envScene);
  const envCam = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  envCam.position.set(0, 0, 11);
  const envFactory = buildChromeEnvelopeFactory();
  const envelopes = Array.from({ length: 10 }, (_, i) => {
    const obj = envFactory.createInstance(chrome.material);
    obj.position.set(
      ((i % 5) - 2) * 2.55 + (Math.random() - 0.5) * 1.2,
      (Math.floor(i / 5) - 0.5) * 5.2 + (Math.random() - 0.5) * 2.4,
      -1.5 + Math.random() * 2.6,
    );
    obj.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    envScene.add(obj);
    return {
      obj,
      speed: 1.0 + Math.random() * 1.3,
      axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
      spin: 0.35 + Math.random() * 0.85,
    };
  });

  const dustCount = 120;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 16;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 10;
    dustPos[i * 3 + 2] = -4 + Math.random() * 6;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.045, transparent: true, opacity: 0.42 });
  const dust = new THREE.Points(dustGeo, dustMat);
  envScene.add(dust);

  // Unified mouse parallax & scroll damping (driven inside effect.update — zero extra gsap.ticker loops)
  const mouse = { x: 0, y: 0 };
  let targetMouseX = 0;
  let targetMouseY = 0;
  let lastAspect = 0;
  const onPointerMove = (e: PointerEvent) => {
    if (gateControl.active.get()) return;
    targetMouseX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    targetMouseY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    layer.schedule();
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  // Scroll damping state for silky transitions
  let targetOverall = 0;
  let renderedOverall = 0;
  let syncAtmosphere = () => {};

  const isVisible = () => {
    const visBliss = state.introOut < 0.99 || state.tail > 0.01;
    const visArtifact = fadeState(state.enter.artifact, state.enter.frame).vanish < 0.99;
    const visFrame = fadeState(state.enter.frame, state.enter.writing).vanish < 0.99;
    const visWriting = fadeState(state.enter.writing, state.enter.cinema).vanish < 0.99;
    const visCinema = fadeState(state.enter.cinema, state.enter.signal).vanish < 0.99;
    const visSignal = fadeState(state.enter.signal, state.enter.tail).vanish < 0.99;
    return { visBliss, visArtifact, visFrame, visWriting, visCinema, visSignal };
  };

  const effect = {
    element: canvas,
    order: 1,
    get animated() {
      if (gateControl.active.get() || motionPreference.isReduced()) return false;
      const v = isVisible();
      const mouseDirty = Math.abs(targetMouseX - mouse.x) + Math.abs(targetMouseY - mouse.y) > 0.00015;
      const scrollDirty = Math.abs(targetOverall - renderedOverall) > 0.00015;
      return v.visBliss || v.visFrame || v.visWriting || v.visCinema || v.visSignal || mouseDirty || scrollDirty;
    },
    setup(renderer: THREE.WebGLRenderer) {
      renderer.compile(frameScene, frameCam);
      renderer.compile(waveScene, waveCam);
      renderer.compile(cinemaScene, cinemaCam);
      renderer.compile(envScene, envCam);
      const cw = Math.max(1, canvas.clientWidth || window.innerWidth);
      const ch = Math.max(1, canvas.clientHeight || window.innerHeight);
      dissolve.warmup(renderer, cw, ch, () => {
        blissQuad.render(renderer);
        warholQuad.render(renderer);
      });
    },
    update(rect: DOMRect, elapsed: number) {
      const dt = deltaClock(elapsed);
      if (gateControl.active.get()) return;

      const aspect = Math.max(0.1, rect.width / Math.max(1, rect.height));
      if (Math.abs(aspect - lastAspect) > 1e-4) {
        lastAspect = aspect;
        frameCam.aspect = aspect;
        frameCam.updateProjectionMatrix();
        waveCam.aspect = aspect;
        waveCam.updateProjectionMatrix();
        cinemaCam.aspect = aspect;
        cinemaCam.updateProjectionMatrix();
        envCam.aspect = aspect;
        envCam.updateProjectionMatrix();
      }

      if (dt > 0) {
        const mAlpha = 1 - Math.exp(-8 * dt);
        mouse.x += (targetMouseX - mouse.x) * mAlpha;
        mouse.y += (targetMouseY - mouse.y) * mAlpha;
        if (Math.abs(targetMouseX - mouse.x) <= 0.00015) mouse.x = targetMouseX;
        if (Math.abs(targetMouseY - mouse.y) <= 0.00015) mouse.y = targetMouseY;

        const sDiff = targetOverall - renderedOverall;
        if (Math.abs(sDiff) > 0.00015) {
          if (motionPreference.isReduced() || Math.abs(sDiff) > 0.45) {
            renderedOverall = targetOverall;
          } else {
            const sAlpha = 1 - Math.exp(-18 * dt);
            renderedOverall += sDiff * sAlpha;
            if (Math.abs(targetOverall - renderedOverall) <= 0.00015) renderedOverall = targetOverall;
          }
          state.overall = renderedOverall;
          syncAtmosphere();
        }
      }

      const v = isVisible();
      if (v.visBliss) {
        blissUniforms.uResolution.value.set(rect.width, rect.height);
        blissUniforms.uMouse.value.set(mouse.x, mouse.y);
        blissUniforms.uTime.value = elapsed;
      }

      if (v.visArtifact) {
        warholUniforms.uResolution.value.set(rect.width, rect.height);
        warholUniforms.uMouse.value.set(mouse.x, mouse.y);
      }

      if (!motionPreference.isReduced()) {
        if (v.visFrame) {
          frameMeshes.forEach((m, idx) => {
            m.rotation.y += dt * 0.12 * (idx % 2 === 0 ? 1 : -1);
            m.position.y += Math.sin(elapsed * 0.7 + idx) * 0.0009;
          });
        }
        if (v.visWriting) {
          waveChrome.setTime(elapsed);
        }
        if (v.visCinema) {
          cinemaGroup.rotation.z = elapsed * 0.18;
          ring2.rotation.y = elapsed * 0.3;
        }
        if (v.visSignal) {
          dust.rotation.y = elapsed * 0.02;
          for (const e of envelopes) {
            e.obj.position.y -= e.speed * dt;
            e.obj.rotateOnAxis(e.axis, e.spin * dt);
            if (e.obj.position.y < -5.8) {
              e.obj.position.y = 5.8;
              e.obj.position.x = (Math.random() - 0.5) * 11;
            }
          }
        }
      }
    },
    render(renderer: THREE.WebGLRenderer, rect: DOMRect) {
      if (gateControl.active.get()) return;
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);

      // 1. Bliss
      if (state.introOut < 0.99 || state.tail > 0.01) {
        const isTail = state.tail > 0.01;
        blissUniforms.uProgress.value = isTail ? 1 - state.tail : state.introOut;
        const vanish = isTail ? 1 - state.tail : state.enter.artifact;
        dissolve.render(renderer, w, h, clamp01(vanish), isTail, () => {
          blissQuad.render(renderer);
        });
      }

      // 2. Warhol Artifact Silkscreen
      const artFade = fadeState(state.enter.artifact, state.enter.frame);
      if (artFade.vanish < 0.99) {
        dissolve.render(renderer, w, h, artFade.vanish, artFade.arriving, () => {
          warholQuad.render(renderer);
        });
      }

      // 3. Frame Darkroom Plates
      const frameFade = fadeState(state.enter.frame, state.enter.writing);
      if (frameFade.vanish < 0.99) {
        dissolve.render(renderer, w, h, frameFade.vanish, frameFade.arriving, () => {
          renderer.render(frameScene, frameCam);
        });
      }

      // 4. Writing Liquid Wave
      const writingFade = fadeState(state.enter.writing, state.enter.cinema);
      if (writingFade.vanish < 0.99) {
        dissolve.render(renderer, w, h, writingFade.vanish, writingFade.arriving, () => {
          renderer.render(waveScene, waveCam);
        });
      }

      // 5. Cinema Aperture
      const cinemaFade = fadeState(state.enter.cinema, state.enter.signal);
      if (cinemaFade.vanish < 0.99) {
        dissolve.render(renderer, w, h, cinemaFade.vanish, cinemaFade.arriving, () => {
          renderer.render(cinemaScene, cinemaCam);
        });
      }

      // 6. Signal Envelopes
      const signalFade = fadeState(state.enter.signal, state.enter.tail);
      if (signalFade.vanish < 0.99) {
        dissolve.render(renderer, w, h, signalFade.vanish, signalFade.arriving, () => {
          renderer.render(envScene, envCam);
        });
      }
    },
    dispose() {
      dissolve.dispose();
      blissLoadedTex.dispose();
      blissQuad.dispose();
      blissMat.dispose();
      warholLoadedTex.dispose();
      warholQuad.dispose();
      warholMat.dispose();
      envFactory.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      frameGeos.forEach((g) => g.dispose());
      frameTextures.forEach((t) => t.dispose());
      frameMats.forEach((m) => m.dispose());
      chrome.dispose();
      waveChrome.dispose();
    },
  };

  layer.add(effect);
  void layer.start().catch(() => {});

  const unsubGate = gateControl.active.subscribe((active) => {
    if (!active) layer.schedule();
  });

  const lastOp = new WeakMap<HTMLElement, number>();
  const applyFade = (el: HTMLElement | null, opacity: number, yOffset = 10) => {
    if (!el) return;
    const q = Math.round(opacity * 1000) / 1000;
    if (lastOp.get(el) === q) return;
    lastOp.set(el, q);
    if (q <= 0.001) {
      el.style.opacity = '0';
      el.style.visibility = 'hidden';
      el.style.pointerEvents = 'none';
      return;
    }
    el.style.visibility = 'visible';
    el.style.opacity = String(q);
    el.style.transform = q >= 0.999 ? 'translate3d(0, 0px, 0)' : `translate3d(0, ${((1 - q) * yOffset).toFixed(1)}px, 0)`;
    el.style.pointerEvents = q > 0.25 ? 'auto' : 'none';
  };

  let lastBgCss = '';
  let lastBadgeIndex = '';
  let lastScanMin = -1;
  let lastNoise = -1;

  syncAtmosphere = () => {
    const p = state.overall;
    state.introOut = smoothRange(p, 0.04, 0.16);
    state.enter.artifact = smoothRange(p, 0.10, 0.17);
    state.enter.frame = smoothRange(p, 0.28, 0.34);
    state.enter.writing = smoothRange(p, 0.45, 0.51);
    state.enter.cinema = smoothRange(p, 0.61, 0.67);
    state.enter.signal = smoothRange(p, 0.78, 0.84);
    state.enter.tail = smoothRange(p, 0.94, 0.995);
    state.tail = smoothRange(p, 0.94, 0.995);

    // Smooth early fade-out for Access Counter so it never lingers awkwardly into Artifact!
    const counterOp = p < 0.12 ? 1 - smoothRange(p, 0.015, 0.085) : smoothRange(p, 0.955, 1.0);
    applyFade(counterWrap, counterOp, 14);
    applyFade(introCopy, p < 0.14 ? 1 - smoothRange(p, 0.04, 0.105) : smoothRange(p, 0.96, 1.0), 12);

    applyFade(copyNodes.artifact, envelopeOpacity(p, 0.12, 0.165, 0.255, 0.305));
    applyFade(copyNodes.frame, envelopeOpacity(p, 0.30, 0.345, 0.425, 0.475));
    applyFade(copyNodes.writing, envelopeOpacity(p, 0.47, 0.515, 0.59, 0.635));
    applyFade(copyNodes.cinema, envelopeOpacity(p, 0.63, 0.675, 0.755, 0.805));
    applyFade(copyNodes.signal, envelopeOpacity(p, 0.80, 0.845, 0.925, 0.965));

    const s = sampleStage(p);
    if (canvasWrap && s.bgCss !== lastBgCss) {
      lastBgCss = s.bgCss;
      canvasWrap.style.backgroundColor = s.bgCss;
    }
    if (Math.abs(s.scanMin - lastScanMin) >= 0.005 || Math.abs(s.noise - lastNoise) >= 0.005) {
      lastScanMin = s.scanMin;
      lastNoise = s.noise;
      crtMood.set({ scanMin: s.scanMin, noise: s.noise });
    }
    if (s.index !== lastBadgeIndex) {
      lastBadgeIndex = s.index;
      setChannelBadge(s.index, s.label, s.swatch);
    }
  };

  const scheduleDamper = () => {
    if (motionPreference.isReduced() || Math.abs(targetOverall - renderedOverall) > 0.45) {
      renderedOverall = targetOverall;
      state.overall = renderedOverall;
      syncAtmosphere();
    }
    layer.schedule();
  };

  const triggers: ScrollTrigger[] = [];
  triggers.push(
    ScrollTrigger.create({
      scroller,
      start: 0,
      end: () => Math.max(1, ScrollTrigger.maxScroll(scroller)),
      onUpdate: (self) => {
        targetOverall = self.progress;
        scheduleDamper();
      },
    }),
  );

  const tailEl = document.querySelector<HTMLElement>('[data-home-loop]');
  if (tailEl) {
    triggers.push(
      ScrollTrigger.create({
        scroller,
        start: 0,
        end: () => Math.max(10, ScrollTrigger.maxScroll(scroller) - 2),
        onLeave: (self) => {
          self.scroll(0);
          targetOverall = 0;
          renderedOverall = 0;
          state.overall = 0;
          syncAtmosphere();
          layer.schedule();
        },
      }),
    );
  }

  const jumpToHash = (rawHash: string) => {
    if (!rawHash || !(rawHash in SECTION_PROGRESS)) return;
    ScrollTrigger.refresh();
    const max = Math.max(1, ScrollTrigger.maxScroll(scroller));
    const targetP = SECTION_PROGRESS[rawHash];
    scroller.scrollTo({ top: Math.round(max * targetP), behavior: 'instant' as ScrollBehavior });
    targetOverall = targetP;
    renderedOverall = targetP;
    state.overall = targetP;
    syncAtmosphere();
    layer.schedule();
  };

  ScrollTrigger.refresh();
  const initialHash = pendingHomeHash.value || window.location.hash;
  pendingHomeHash.value = '';
  if (initialHash && initialHash in SECTION_PROGRESS) {
    jumpToHash(initialHash);
    requestAnimationFrame(() => jumpToHash(initialHash));
  } else {
    syncAtmosphere();
  }

  const onHashChange = () => {
    if (window.location.hash) jumpToHash(window.location.hash);
  };
  window.addEventListener('hashchange', onHashChange);

  return () => {
    disposed = true;
    clearTimeout(frameLoadTimer);
    unsubGate();
    if (canvasWrap) canvasWrap.style.backgroundColor = '';
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('hashchange', onHashChange);
    triggers.forEach((t) => t.kill());
    layer.dispose();
  };
}
