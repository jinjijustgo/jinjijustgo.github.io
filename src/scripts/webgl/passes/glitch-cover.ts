import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { LayerEffect } from '../layer';

const VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Exact MORIMICHI 64-line horizontal signal glitch overlay
const FRAG = `
precision highp float;

uniform vec3 uColor;
uniform float uIntensity;
uniform float uPulse;
uniform float uTime;
uniform float uWear;
uniform float uSeed;
uniform float uAmp;
uniform float uFreq;
uniform float uJitter;
uniform float uJumpRate;
uniform float uCover;

varying vec2 vUv;

#define LINES 64
#define TAU 6.2831853
#define LINE_HALF_WIDTH (0.9 / float(LINES))
#define BAND_HALF_WIDTH (1.5 / float(LINES))

float hash1(float x) {
  return fract(sin(x * 78.233 + uSeed) * 43758.5453);
}

float deflect(float t, float field) {
  float time = field / uJumpRate;
  float unrest = uJitter * mix(0.6, 1.4, uWear);
  float jitter = (hash1(field) - 0.5) * unrest;
  float amp = uAmp * mix(max(0.0, 1.0 - 0.85 * unrest), 1.0 + 2.0 * unrest, hash1(field + 41.0));
  float freq = uFreq * mix(max(0.15, 1.0 - 0.7 * unrest), 1.0 + 1.6 * unrest, hash1(field + 77.0));
  amp *= 1.0 + 4.0 * step(0.93, hash1(field + 211.0)) * unrest;
  float phase = (t * freq + jitter) * TAU;
  return t + amp * (sin(phase + time * 6.0 + uSeed) + 0.42 * sin(phase * 2.37 - time * 3.7));
}

float alive(float i) {
  return step(hash1(i * 13.0 + 613.0), uCover);
}

vec2 raster(float y, float field) {
  float acc = 0.0;
  float band = 0.0;
  for (int i = 0; i < LINES; i += 1) {
    float t = (float(i) + 0.5) / float(LINES);
    float live = alive(float(i));
    float lineY = deflect(t, field);
    acc += live * smoothstep(LINE_HALF_WIDTH, 0.0, abs(lineY - y));
    float wrappedGap = abs(fract(lineY - y + 0.5) - 0.5);
    band += live * step(wrappedGap, BAND_HALF_WIDTH);
  }
  return vec2(acc, band);
}

void main() {
  if (uCover <= 0.001) discard;
  float generation = floor(uTime * uJumpRate);
  float field = generation - step(hash1(generation + 7.0), 0.35);
  float roll = (hash1(field + 137.0) - 0.5) * uJitter * 0.45;
  roll += (hash1(field + 331.0) - 0.5) * step(0.88, hash1(field + 419.0)) * uJitter;

  vec2 lines = raster(vUv.y + roll, field);
  float value = lines.x;
  float band = min(lines.y, 1.0);

  float chroma = sin(vUv.y * TAU * uFreq * 1.7 + uSeed);
  vec3 tint = vec3(1.0 + 0.2 * chroma, 1.0, 1.0 - 0.2 * chroma);

  float alpha = max(band, step(1.0, uCover));
  gl_FragColor = vec4(uColor * uIntensity * uPulse * value * tint, alpha);
}
`;

export function createGlitchCoverEffect(element: HTMLElement, getCover: () => number): LayerEffect {
  const pulseAt = (t: number) => 0.93 + 0.05 * Math.sin(t * 0.9) + 0.02 * Math.sin(t * 2.3 + 1.7);
  const uniforms = {
    uColor: { value: new THREE.Color('#5375fd') },
    uIntensity: { value: 4.0 },
    uPulse: { value: pulseAt(0) },
    uTime: { value: 0 },
    uWear: { value: 0.3 },
    uSeed: { value: Math.random() * 100 },
    uAmp: { value: 0.085 },
    uFreq: { value: 2.4 },
    uJitter: { value: 1.4 },
    uJumpRate: { value: 11.0 },
    uCover: { value: getCover() },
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

  return {
    element,
    order: 50,
    get animated() {
      return getCover() > 0.001;
    },
    update(_rect, elapsed) {
      uniforms.uTime.value = elapsed;
      uniforms.uPulse.value = pulseAt(elapsed);
      uniforms.uCover.value = getCover();
    },
    render(renderer) {
      if (uniforms.uCover.value <= 0.001) return;
      quad.render(renderer);
    },
    dispose() {
      quad.dispose();
      material.dispose();
    },
  };
}
