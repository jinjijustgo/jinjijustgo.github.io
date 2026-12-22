import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// MORIMICHI 160px valueNoise binary-threshold scene dissolve
const FRAG = `
precision highp float;

uniform sampler2D uScene;
uniform float uVanish;
uniform bool uArriving;
uniform vec2 uResolution;
uniform float uNoiseSize;

varying vec2 vUv;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float valueNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float bottom = mix(hash21(cell), hash21(cell + vec2(1.0, 0.0)), f.x);
  float top = mix(hash21(cell + vec2(0.0, 1.0)), hash21(cell + vec2(1.0, 1.0)), f.x);
  return mix(bottom, top, f.y);
}

void main() {
  float order = valueNoise(vUv * uResolution / uNoiseSize);
  if (uArriving) order = 1.0 - order;
  gl_FragColor = texture2D(uScene, vUv) * step(uVanish, order);
}
`;

export function createNoiseDissolvePass(noiseSize = 160) {
  const rt = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });

  const uniforms = {
    uScene: { value: rt.texture },
    uVanish: { value: 0 },
    uArriving: { value: false },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uNoiseSize: { value: noiseSize },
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
    render(
      renderer: THREE.WebGLRenderer,
      width: number,
      height: number,
      vanish: number,
      arriving: boolean,
      drawScene: () => void,
    ) {
      if (vanish >= 0.999) return;
      if (vanish <= 0.001) {
        drawScene();
        return;
      }
      const dpr = renderer.getPixelRatio();
      const tw = Math.max(1, Math.round(width * dpr));
      const th = Math.max(1, Math.round(height * dpr));
      if (rt.width !== tw || rt.height !== th) {
        rt.setSize(tw, th);
      }

      const prevRT = renderer.getRenderTarget();
      const prevScissor = renderer.getScissorTest();
      renderer.setScissorTest(false);
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      drawScene();

      renderer.setRenderTarget(prevRT);
      renderer.setScissorTest(prevScissor);

      uniforms.uVanish.value = vanish;
      uniforms.uArriving.value = arriving;
      uniforms.uResolution.value.set(width, height);
      quad.render(renderer);
    },
    dispose() {
      rt.dispose();
      quad.dispose();
      material.dispose();
    },
  };
}
