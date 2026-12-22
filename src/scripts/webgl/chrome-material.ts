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
 * Silky liquid-mercury chrome wave surface (replaces rough procedural bust).
 * High-subdivision parametric ribbon with multi-octave undulating normals.
 */
export function buildChromeWaveSurface(material: THREE.Material) {
  const geo = new THREE.PlaneGeometry(6.8, 4.2, 96, 60);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const baseX = new Float32Array(pos.count);
  const baseY = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    baseX[i] = pos.getX(i);
    baseY[i] = pos.getY(i);
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.userData = { baseX, baseY };
  updateChromeWave(mesh, 0);
  return mesh;
}

export function updateChromeWave(mesh: THREE.Mesh, time: number) {
  const geo = mesh.geometry as THREE.BufferGeometry;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const { baseX, baseY } = mesh.userData as { baseX: Float32Array; baseY: Float32Array };
  for (let i = 0; i < pos.count; i++) {
    const x = baseX[i];
    const y = baseY[i];
    const z =
      Math.sin(x * 0.95 + time * 0.72) * 0.36 +
      Math.cos(y * 1.15 - time * 0.54) * 0.28 +
      Math.sin((x * 0.65 + y * 0.85) + time * 0.9) * 0.16 +
      Math.cos(Math.hypot(x, y) * 1.1 - time * 0.48) * 0.14;
    pos.setZ(i, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}
