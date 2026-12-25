import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { LayerEffect } from '../layer';
import { crtMood, motionPreference } from '../../state';

const VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// MORIMICHI CRT curvature + 250 scanlines + breathing grain shader with adaptive optical density
const FRAG = `
precision highp float;

uniform float uCurve;
uniform float uScanlines;
uniform float uScanMin;
uniform float uNoise;
uniform float uTime;

varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec2 curve(vec2 uv) {
  uv = (uv - 0.5) * 2.0;
  vec2 offset = uv.yx / uCurve;
  uv = uv + uv * offset * offset;
  uv = uv * 0.5 + 0.5;
  return uv;
}

void main() {
  vec2 curvedUv = curve(vUv);

  vec2 scanLineUv = fract(vUv * vec2(1.0, uScanlines));
  float baseScanLine = smoothstep(0.0, 0.5, scanLineUv.y) * smoothstep(1.0, 0.5, scanLineUv.y);
  baseScanLine = mix(uScanMin, 1.0, baseScanLine);

  float bezel = 0.0;
  if (curvedUv.x < 0.0 || curvedUv.x > 1.0 || curvedUv.y < 0.0 || curvedUv.y > 1.0) {
    bezel = 1.0;
  }

  vec2 d = abs(curvedUv - 0.5) * 2.0;
  vec2 smoothBorder = smoothstep(0.99, 1.0, d);
  bezel = max(bezel, max(smoothBorder.x, smoothBorder.y));

  float wave = (sin(uTime * 0.7) + sin(uTime * 1.9 + 1.3) + sin(uTime * 3.1 + 2.7)) / 3.0;
  float grain = mix(1.0, hash(vUv + fract(uTime)), uNoise * (0.5 + 0.5 * wave));

  float shade = max(bezel, 1.0 - baseScanLine);
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - (1.0 - shade) * grain);
}
`;

export function createCrtBezelEffect(element: HTMLElement, onFirstPaint?: () => void): LayerEffect {
  const initial = crtMood.get();
  const uniforms = {
    uCurve: { value: 6.0 },
    uScanlines: { value: 250.0 },
    uScanMin: { value: initial.scanMin },
    uNoise: { value: initial.noise },
    uTime: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new FullScreenQuad(material);
  let painted = false;

  return {
    element,
    order: 100,
    targetFps: 18,
    get animated() {
      return !motionPreference.isReduced();
    },
    update(_rect, elapsed) {
      const target = crtMood.get();
      uniforms.uScanMin.value += (target.scanMin - uniforms.uScanMin.value) * 0.22;
      const targetNoise = motionPreference.isReduced() ? 0.0 : target.noise;
      uniforms.uNoise.value += (targetNoise - uniforms.uNoise.value) * 0.22;
      uniforms.uTime.value = elapsed;
    },
    render(renderer) {
      quad.render(renderer);
      if (!painted) {
        painted = true;
        onFirstPaint?.();
      }
    },
    dispose() {
      quad.dispose();
      material.dispose();
    },
  };
}
