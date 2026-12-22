import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { gateControl, getScroller } from './state';
import { getCrtLayer, scheduleCrt } from './crt-canvas';
import { pageReady } from './page-ready';
import type { LayerEffect } from './webgl/layer';

const COMPOSITE_VERT = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const COMPOSITE_FRAG = `
uniform sampler2D baseTexture;
uniform sampler2D screenBloomTexture;
uniform sampler2D ledBloomTexture;
varying vec2 vUv;

vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}

vec3 acesFilmic(vec3 color) {
  const mat3 ACESInputMat = mat3(
    vec3(0.59719, 0.07600, 0.02840),
    vec3(0.35458, 0.90834, 0.13383),
    vec3(0.04823, 0.01566, 0.83777)
  );
  const mat3 ACESOutputMat = mat3(
    vec3(1.60475, -0.10208, -0.00327),
    vec3(-0.53108, 1.10813, -0.07276),
    vec3(-0.07367, -0.00605, 1.07602)
  );
  color *= 0.92;
  color /= 0.62;
  color = ACESOutputMat * RRTAndODTFit(ACESInputMat * color);
  return clamp(color, 0.0, 1.0);
}

vec3 sRGBTransferOETF(vec3 value) {
  return mix(
    pow(value, vec3(0.41666)) * 1.055 - vec3(0.055),
    value * 12.92,
    vec3(lessThanEqual(value, vec3(0.0031308)))
  );
}

void main() {
  vec3 bloom = texture2D(screenBloomTexture, vUv).rgb + texture2D(ledBloomTexture, vUv).rgb;
  vec3 color = acesFilmic(texture2D(baseTexture, vUv).rgb + bloom);
  gl_FragColor = vec4(sRGBTransferOETF(color), 1.0);
}
`;

function buildProceduralMonitor(blissTex: THREE.Texture | null) {
  const monitor = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x181a21,
    roughness: 0.72,
    metalness: 0.18,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x0d0e14,
    roughness: 0.55,
    metalness: 0.25,
  });
  // Directly displays the sunlit Bliss desktop right inside the CRT screen!
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: blissTex,
    emissiveMap: blissTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.68,
    roughness: 0.85,
    metalness: 0.0,
  });
  const ledMat = new THREE.MeshStandardMaterial({
    color: 0x194022,
    emissive: new THREE.Color('#38ff62'),
    emissiveIntensity: 0.95,
    roughness: 0.4,
    metalness: 0.1,
  });

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(2.65, 2.02, 0.52), bodyMat);
  bezel.position.set(0, 1.38, 0);
  monitor.add(bezel);

  const chin = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.26, 0.58), trimMat);
  chin.position.set(0, 0.34, 0.02);
  monitor.add(chin);

  const rear = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.62, 1.35), bodyMat);
  rear.position.set(0, 1.36, -0.88);
  monitor.add(rear);

  const rearCap = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.12, 0.55), trimMat);
  rearCap.position.set(0, 1.32, -1.72);
  monitor.add(rearCap);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.26, 0.65), trimMat);
  neck.position.set(0, 0.18, -0.15);
  monitor.add(neck);

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 1.24), bodyMat);
  base.position.set(0, 0.04, -0.08);
  monitor.add(base);

  const btnGeo = new THREE.BoxGeometry(0.11, 0.05, 0.06);
  for (let i = 0; i < 4; i++) {
    const btn = new THREE.Mesh(btnGeo, bodyMat);
    btn.position.set(-0.98 + i * 0.17, 0.34, 0.31);
    monitor.add(btn);
  }

  const ledMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.05), ledMat);
  ledMesh.name = 'LEDlight';
  ledMesh.position.set(0.98, 0.34, 0.31);
  monitor.add(ledMesh);

  const screenGeo = new THREE.PlaneGeometry(2.14, 1.56, 28, 22);
  const pos = screenGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / 1.07;
    const y = pos.getY(i) / 0.78;
    const bulge = Math.max(0, 1 - (x * x * 0.45 + y * y * 0.45)) * 0.13;
    const cornerScale = 1 - 0.042 * (x * x * y * y);
    pos.setXYZ(i, pos.getX(i) * cornerScale, pos.getY(i) * cornerScale, bulge);
  }
  screenGeo.computeVertexNormals();
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.name = 'ScreenGlass';
  screenMesh.position.set(0, 1.4, 0.24);
  monitor.add(screenMesh);

  return { monitor, screenMesh, ledMesh, screenMat, ledMat };
}

class LoginGateController {
  private backdropEl: HTMLElement | null = null;
  private enterBtn: HTMLButtonElement | null = null;
  private hintEl: HTMLElement | null = null;
  private cursorLabel: HTMLElement | null = null;
  private fallbackEl: HTMLElement | null = null;
  private active = false;
  private animating = false;
  private effect: LayerEffect | null = null;
  private quickX: ((v: number) => void) | null = null;
  private quickY: ((v: number) => void) | null = null;
  private labelShown = false;
  private cleanupScene: (() => void) | null = null;
  private startDive: (() => void) | null = null;
  private startPullOut: (() => void) | null = null;

  init() {
    this.backdropEl = document.querySelector<HTMLElement>('[data-login-gate]');
    this.enterBtn = document.querySelector<HTMLButtonElement>('[data-login-enter]');
    this.hintEl = document.querySelector<HTMLElement>('[data-login-hint]');
    this.cursorLabel = document.querySelector<HTMLElement>('[data-login-cursor-label]');
    this.fallbackEl = document.querySelector<HTMLElement>('[data-gate-fallback]');

    if (!this.backdropEl || !this.enterBtn) return;

    if (this.cursorLabel) {
      this.quickX = gsap.quickTo(this.cursorLabel, 'x', { duration: 0.65, ease: 'power3.out' });
      this.quickY = gsap.quickTo(this.cursorLabel, 'y', { duration: 0.65, ease: 'power3.out' });
    }

    this.enterBtn.addEventListener('click', () => this.dive());
    window.addEventListener('keydown', (e) => {
      if (this.active && !this.animating && e.key === 'Enter') {
        e.preventDefault();
        this.dive();
      }
    });

    gateControl.setLogoutHandler(() => this.logout());

    if (!gateControl.isLoggedIn()) {
      this.openGate(false);
    } else {
      this.hideDom();
      const scroller = getScroller();
      if (scroller) scroller.inert = false;
    }
  }

  private openGate(isLogout: boolean) {
    this.active = true;
    const scroller = getScroller();
    if (scroller) scroller.inert = true;
    if (this.backdropEl) {
      this.backdropEl.hidden = false;
      this.backdropEl.style.opacity = '1';
    }
    if (this.enterBtn) this.enterBtn.hidden = false;
    if (this.hintEl) this.hintEl.hidden = false;
    this.mount3DScene(isLogout);
  }

  private hideDom() {
    this.active = false;
    this.labelShown = false;
    if (this.backdropEl) {
      this.backdropEl.hidden = true;
      this.backdropEl.style.opacity = '';
    }
    if (this.enterBtn) this.enterBtn.hidden = true;
    if (this.hintEl) this.hintEl.hidden = true;
    if (this.cursorLabel) this.cursorLabel.hidden = true;
    if (this.fallbackEl) this.fallbackEl.hidden = true;
  }

  private mount3DScene(isLogout: boolean) {
    const layer = getCrtLayer();
    if (!layer || !layer.renderer || !this.backdropEl) {
      if (this.fallbackEl) this.fallbackEl.hidden = false;
      this.startDive = null;
      return;
    }

    if (this.fallbackEl) this.fallbackEl.hidden = true;
    this.backdropEl.dataset.hasWebgl = 'true';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    scene.fog = new THREE.Fog(0x000000, 7, 18);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshStandardMaterial({ color: 0x3b414c, roughness: 0.92, metalness: 0.08 }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // Load Bliss directly onto the 3D monitor screen
    const loader = new THREE.TextureLoader();
    const blissTex = loader.load('/images/bliss.jpg', () => scheduleCrt());
    blissTex.colorSpace = THREE.SRGBColorSpace;
    blissTex.minFilter = THREE.LinearFilter;
    blissTex.magFilter = THREE.LinearFilter;

    const { monitor, screenMesh, ledMesh, screenMat } = buildProceduralMonitor(blissTex);
    scene.add(monitor);

    const spot = new THREE.SpotLight(0x52a9ff, 12, 18, Math.PI / 7.2, 0.95, 2.0);
    spot.position.set(0, 5.2, 3.2);
    spot.target.position.set(0, 0.65, 0.35);
    scene.add(spot, spot.target);

    const frontFill = new THREE.PointLight(0x7cc0ff, 2.2, 6, 2.0);
    frontFill.position.set(0, 1.3, 2.1);
    scene.add(frontFill);

    const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
    const startPos = new THREE.Vector3(0.36, 1.66, 6.0);
    const endPos = new THREE.Vector3(0, 1.4, 1.35);
    const lookStart = new THREE.Vector3(0, 1.24, 0);
    const lookEnd = new THREE.Vector3(0, 1.4, 0.24);
    camera.position.copy(isLogout ? endPos : startPos);
    camera.lookAt(isLogout ? lookEnd : lookStart);

    const diveState = { t: isLogout ? 1 : 0 };
    const screenSet = new Set<THREE.Object3D>([screenMesh]);
    const ledSet = new Set<THREE.Object3D>([ledMesh]);
    const blackMat = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });
    const savedMats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();

    let envRT: THREE.WebGLRenderTarget | null = null;
    let screenComposer: EffectComposer | null = null;
    let ledComposer: EffectComposer | null = null;
    let finalComposer: EffectComposer | null = null;
    let lastW = 0;
    let lastH = 0;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-10, -10);
    let hoverHit = false;

    const onPointerMove = (e: PointerEvent) => {
      if (!this.active || this.animating) return;
      pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      hoverHit = raycaster.intersectObject(monitor, true).length > 0;
      if (this.cursorLabel) {
        if (hoverHit) {
          if (!this.labelShown) {
            this.labelShown = true;
            gsap.set(this.cursorLabel, { x: e.clientX, y: e.clientY });
          }
          this.cursorLabel.hidden = false;
          this.quickX?.(e.clientX);
          this.quickY?.(e.clientY);
        } else {
          this.cursorLabel.hidden = true;
          this.labelShown = false;
        }
      }
      if (this.backdropEl) {
        this.backdropEl.style.cursor = hoverHit ? 'pointer' : 'default';
      }
    };

    const onPointerClick = (e: MouseEvent) => {
      if (!this.active || this.animating) return;
      pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.intersectObject(monitor, true).length > 0) {
        this.dive();
      }
    };

    this.backdropEl.addEventListener('pointermove', onPointerMove);
    this.backdropEl.addEventListener('click', onPointerClick);

    const setupComposers = (renderer: THREE.WebGLRenderer, w: number, h: number) => {
      if (!envRT) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const room = new RoomEnvironment();
        envRT = pmrem.fromScene(room, 0.04);
        scene.environment = envRT.texture;
        scene.environmentIntensity = 0.25;
        room.dispose();
        pmrem.dispose();
      }
      const dpr = renderer.getPixelRatio();
      const pass = new RenderPass(scene, camera);

      const mkBloom = (strength: number, radius: number) => {
        const comp = new EffectComposer(renderer);
        comp.renderToScreen = false;
        comp.addPass(pass);
        const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), strength, radius, 0);
        comp.addPass(bloom);
        return { comp, bloom };
      };

      const sb = mkBloom(0.18, 0.16);
      const lb = mkBloom(0.5, 0.05);
      screenComposer = sb.comp;
      ledComposer = lb.comp;

      finalComposer = new EffectComposer(renderer);
      finalComposer.addPass(pass);
      const composite = new ShaderPass(
        new THREE.ShaderMaterial({
          uniforms: {
            baseTexture: { value: null },
            screenBloomTexture: { value: sb.bloom.renderTargetsHorizontal[0].texture },
            ledBloomTexture: { value: lb.bloom.renderTargetsHorizontal[0].texture },
          },
          vertexShader: COMPOSITE_VERT,
          fragmentShader: COMPOSITE_FRAG,
        }),
        'baseTexture',
      );
      composite.needsSwap = true;
      finalComposer.addPass(composite);

      for (const c of [screenComposer, ledComposer, finalComposer]) {
        c.setPixelRatio(dpr);
        c.setSize(w, h);
      }
    };

    const renderIsolated = (comp: EffectComposer, allow: Set<THREE.Object3D>) => {
      const prevBg = scene.background;
      scene.background = new THREE.Color(0x000000);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !allow.has(obj)) {
          savedMats.set(obj, obj.material);
          obj.material = blackMat;
        }
      });
      comp.render();
      for (const [mesh, mat] of savedMats) mesh.material = mat;
      savedMats.clear();
      scene.background = prevBg;
    };

    const isActive = () => this.active;
    this.effect = {
      element: layer.canvas,
      order: 10,
      get animated() {
        return true;
      },
      update(rect, elapsed) {
        camera.aspect = Math.max(0.1, rect.width / Math.max(1, rect.height));
        camera.updateProjectionMatrix();
        camera.position.lerpVectors(startPos, endPos, diveState.t);
        if (diveState.t < 0.01) {
          camera.position.x += Math.sin(elapsed * 0.42) * 0.05;
          camera.position.y += Math.cos(elapsed * 0.34) * 0.025;
        }
        const target = new THREE.Vector3().lerpVectors(lookStart, lookEnd, diveState.t);
        camera.lookAt(target);
        screenMat.emissiveIntensity = 0.68 + 0.03 * Math.sin(elapsed * 1.8);
      },
      render(renderer, rect) {
        if (!isActive() && diveState.t === 0) return;
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(rect.height));
        if (!finalComposer) {
          setupComposers(renderer, w, h);
          lastW = w;
          lastH = h;
        } else if (w !== lastW || h !== lastH) {
          const dpr = renderer.getPixelRatio();
          for (const c of [screenComposer, ledComposer, finalComposer]) {
            c?.setPixelRatio(dpr);
            c?.setSize(w, h);
          }
          lastW = w;
          lastH = h;
        }
        if (screenComposer && ledComposer && finalComposer) {
          renderer.setScissorTest(false);
          renderIsolated(screenComposer, screenSet);
          renderIsolated(ledComposer, ledSet);
          finalComposer.render();
          renderer.setScissorTest(true);
        } else {
          renderer.render(scene, camera);
        }
      },
      dispose: () => {
        this.cleanupScene?.();
      },
    };

    layer.add(this.effect);
    layer.schedule();

    // Seamless dive directly INTO the Bliss desktop — ZERO blue glitch flash!
    this.startDive = () => {
      const tl = gsap.timeline();
      tl.to(diveState, {
        t: 1,
        duration: 1.25,
        ease: 'power4.in',
        onUpdate: () => scheduleCrt(),
      });
      // Softly fade out the black gate backdrop right as Bliss fills the screen
      if (this.backdropEl) {
        tl.to(
          this.backdropEl,
          { opacity: 0, duration: 0.25, ease: 'power2.out' },
          '<82%',
        );
      }
      tl.call(async () => {
        await pageReady(document.querySelector('#swup'), 1500);
        this.finishEnter();
        this.animating = false;
        scheduleCrt();
      });
    };

    // Smooth reverse pull-out back into the dark monitor room
    this.startPullOut = () => {
      if (this.backdropEl) {
        this.backdropEl.hidden = false;
        this.backdropEl.style.opacity = '0';
      }
      if (this.enterBtn) this.enterBtn.hidden = false;
      if (this.hintEl) this.hintEl.hidden = false;
      diveState.t = 1;
      const tl = gsap.timeline();
      if (this.backdropEl) {
        tl.to(this.backdropEl, { opacity: 1, duration: 0.22, ease: 'power2.out' });
      }
      tl.to(diveState, {
        t: 0,
        duration: 1.15,
        ease: 'power4.inOut',
        onUpdate: () => scheduleCrt(),
        onComplete: () => {
          this.animating = false;
        },
      });
    };

    this.cleanupScene = () => {
      this.backdropEl?.removeEventListener('pointermove', onPointerMove);
      this.backdropEl?.removeEventListener('click', onPointerClick);
      blissTex.dispose();
      blackMat.dispose();
      envRT?.dispose();
      screenComposer?.dispose();
      ledComposer?.dispose();
      finalComposer?.dispose();
    };
  }

  private detach3D() {
    const layer = getCrtLayer();
    if (this.effect && layer) {
      layer.delete(this.effect);
    }
    this.cleanupScene?.();
    this.cleanupScene = null;
    this.effect = null;
    this.startDive = null;
    this.startPullOut = null;
  }

  private finishEnter() {
    this.detach3D();
    this.hideDom();
    gateControl.markLoggedIn();
    const scroller = getScroller();
    if (scroller) {
      scroller.inert = false;
      scroller.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      scroller.focus({ preventScroll: true });
    }
  }

  dive() {
    if (!this.active || this.animating) return;
    this.animating = true;
    gateControl.markLoggedIn();
    if (this.cursorLabel) this.cursorLabel.hidden = true;
    if (this.enterBtn) this.enterBtn.hidden = true;
    if (this.hintEl) this.hintEl.hidden = true;

    if (this.startDive) {
      this.startDive();
    } else {
      this.finishEnter();
      this.animating = false;
    }
  }

  logout() {
    if (this.animating) return;
    this.animating = true;
    gateControl.clearLogin();
    const scroller = getScroller();
    if (scroller) scroller.inert = true;
    this.active = true;
    this.detach3D();
    this.mount3DScene(true);
    if (this.startPullOut) {
      this.startPullOut();
    } else {
      this.openGate(true);
      this.animating = false;
    }
  }
}

let instance: LoginGateController | null = null;
export function initLoginGate() {
  if (!instance) {
    instance = new LoginGateController();
    instance.init();
  }
}
