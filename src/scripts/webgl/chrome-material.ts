import * as THREE from 'three';

type Stop = { at: number; color: [number, number, number] };

const CHROME_STOPS: Stop[] = [
  { at: 0.0, color: [62, 66, 78] },
  { at: 0.32, color: [210, 215, 228] },
  { at: 0.46, color: [255, 255, 255] },
  { at: 0.54, color: [248, 250, 255] },
  { at: 0.58, color: [30, 32, 44] },
  { at: 0.78, color: [168, 174, 188] },
  { at: 1.0, color: [42, 46, 62] },
];

function sampleStops(stops: Stop[], t: number): [number, number, number] {
  const idx = stops.findIndex((s) => s.at >= t);
  if (idx <= 0) return stops[0].color;
  const a = stops[idx - 1];
  const b = stops[idx];
  const f = (t - a.at) / Math.max(0.0001, b.at - a.at);
  return [
    a.color[0] + (b.color[0] - a.color[0]) * f,
    a.color[1] + (b.color[1] - a.color[1]) * f,
    a.color[2] + (b.color[2] - a.color[2]) * f,
  ];
}

export function createChromeEnvTexture(stops: Stop[] = CHROME_STOPS): THREE.DataTexture {
  const w = 256;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const [r, g, b] = sampleStops(stops, 1 - y / (h - 1));
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createChromeMaterial(intensity = 1.65, doubleSide = false) {
  const envMap = createChromeEnvTexture();
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 1.0,
    envMap,
    envMapIntensity: intensity,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });
  return {
    material,
    envMap,
    dispose() {
      material.dispose();
      envMap.dispose();
    },
  };
}

export function addStudioLights(scene: THREE.Scene) {
  const key = new THREE.DirectionalLight(0xffffff, 2.5);
  key.position.set(-1.5, 2.4, 3.2);
  const rim = new THREE.DirectionalLight(0xa8b8ff, 1.4);
  rim.position.set(2.8, 0.9, -2.2);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x1c2036, 0.9);
  scene.add(key, rim, hemi);
}

/**
 * GPU vertex-shader liquid-mercury chrome wave material.
 * Computes exact 4-wave displacement and analytic partial-derivative normals
 * directly on the GPU — zero per-frame CPU vertex/normal loops.
 */
export function createChromeWaveMaterial(intensity = 1.65, doubleSide = true) {
  const base = createChromeMaterial(intensity, doubleSide);
  const waveUniforms = { uWaveTime: { value: 0 } };

  base.material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaveTime = waveUniforms.uWaveTime;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWaveTime;
vec3 evalWaveHeightAndGrad(vec2 p, float t) {
  float a1 = p.x * 0.95 + t * 0.72;
  float a2 = p.y * 1.15 - t * 0.54;
  float a3 = (p.x * 0.65 + p.y * 0.85) + t * 0.9;
  float r = sqrt(p.x * p.x + p.y * p.y + 1e-6);
  float a4 = r * 1.1 - t * 0.48;

  float z = sin(a1) * 0.36 + cos(a2) * 0.28 + sin(a3) * 0.16 + cos(a4) * 0.14;
  float dzdx = cos(a1) * (0.36 * 0.95) + cos(a3) * (0.16 * 0.65) - sin(a4) * (0.14 * 1.1 * p.x / r);
  float dzdy = -sin(a2) * (0.28 * 1.15) + cos(a3) * (0.16 * 0.85) - sin(a4) * (0.14 * 1.1 * p.y / r);
  return vec3(z, dzdx, dzdy);
}`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec3 _wg = evalWaveHeightAndGrad(position.xy, uWaveTime);
vec3 objectNormal = normalize(vec3(-_wg.y, -_wg.z, 1.0));
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position.x, position.y, _wg.x);
#ifdef USE_ALPHAHASH
  vPosition = vec3(position);
#endif`,
      );
  };
  base.material.customProgramCacheKey = () => 'chrome-liquid-wave-v1';

  return {
    material: base.material,
    envMap: base.envMap,
    setTime(time: number) {
      waveUniforms.uWaveTime.value = time;
    },
    dispose() {
      base.dispose();
    },
  };
}

/**
 * Silky liquid-mercury chrome wave surface (replaces rough procedural bust).
 * High-subdivision parametric ribbon animated on the GPU via createChromeWaveMaterial.
 */
export function buildChromeWaveSurface(material: THREE.Material) {
  const geo = new THREE.PlaneGeometry(6.8, 4.2, 96, 60);
  return new THREE.Mesh(geo, material);
}

export function updateChromeWave(_mesh: THREE.Mesh, _time: number) {
  // Handled on GPU by createChromeWaveMaterial().setTime(time)
}
