import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { colours } from './config.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = matchMedia('(max-width: 760px)').matches;
const SHELLS = small ? 9 : 16;
const PILE = 0.0019;                       // pile height in metres
const OUTER_ROWS = (130 + 7) * 384 * 6;    // outer cloth comes first in the model's index

// Terry is sampled on three axes, so the loops never stretch over the crown.
const GLSL = /* glsl */`
uniform sampler2D tN; uniform sampler2D tH; varying vec3 oP; varying vec3 oN; varying float vS; varying float vC;
vec3 wts(){ vec3 w=pow(abs(normalize(oN)),vec3(6.)); return w/(w.x+w.y+w.z); }
vec4 tri(sampler2D t){ vec3 w=wts(), p=oP*TILE; return texture2D(t,p.zy)*w.x+texture2D(t,p.xz)*w.y+texture2D(t,p.xy)*w.z; }
vec3 triN(){ vec3 w=wts(), p=oP*TILE, n=normalize(oN);
  vec3 x=texture2D(tN,p.zy).xyz*2.-1., y=texture2D(tN,p.xz).xyz*2.-1., z=texture2D(tN,p.xy).xyz*2.-1.;
  x=vec3(x.xy+n.zy,abs(x.z)*n.x); y=vec3(y.xy+n.xz,abs(y.z)*n.y); z=vec3(z.xy+n.xy,abs(z.z)*n.z);
  return normalize(x.zyx*w.x+y.xzy*w.y+z*w.z); }`;

function terry(tex, shell) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.defines = { ...m.defines, TILE: '(1./.030)' };
  m.onBeforeCompile = s => {
    s.uniforms.tN = { value: tex.n }; s.uniforms.tH = { value: tex.h };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float cav; varying vec3 oP; varying vec3 oN; varying float vS; varying float vC;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        oP = position; oN = normal; vS = 0.; vC = cav;
        ${shell ? `vS = float(${SHELLS} - gl_InstanceID) / ${SHELLS}.; transformed += normal * vS * ${PILE};` : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL)
      .replace('#include <map_fragment>', `vec4 q = tri(tH);
        ${shell ? 'if (q.r < .30 + vS * .62 + vC * .38) discard;' : ''}
        float occ = ${shell ? 'mix(.42, 1.12, smoothstep(0., 1., vS)) * mix(.8, 1.05, q.g)' : 'mix(.38, .95, q.g)'};
        diffuseColor.rgb *= occ * (1. - .45 * vC);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normalMatrix3 * triN());')
      .replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nuniform mat3 normalMatrix3;');
    s.uniforms.normalMatrix3 = m.userData.nm;
  };
  m.userData.nm = { value: new THREE.Matrix3() };
  m.customProgramCacheKey = () => 'terry' + shell;
  return m;
}

export const VIEWS = {
  front: [0, 78], side: [90, 80], back: [180, 78], top: [35, 14], inside: [20, 152],
};
const UP = new THREE.Vector3(0, 1, 0);
const rad = THREE.MathUtils.degToRad;

export async function createViewer(el, { colour = 'gray', onProgress, spots = [], onAngle } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.55;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap;
  const cv = renderer.domElement; cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', 'Interactive 3D model of the sauna hat. Drag to rotate, or use the controls below.');
  el.prepend(cv);

  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.2;
  const key = new THREE.DirectionalLight(0xffeed8, 4.3); key.position.set(-0.8, 0.62, 0.34); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 14; key.shadow.blurSamples = 16; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.002;
  Object.assign(key.shadow.camera, { left: -.3, right: .3, top: .3, bottom: -.3, near: .1, far: 2 });
  const rim = new THREE.DirectionalLight(0xffe1bd, 1.9); rim.position.set(0.5, 0.45, -0.7);
  const fill = new THREE.DirectionalLight(0xdfeaf2, 0.35); fill.position.set(0.8, 0.2, 0.4);
  scene.add(key, rim, fill);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.ShadowMaterial({ opacity: 0.2 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // soft contact shadow under the rim
  const c2 = Object.assign(document.createElement('canvas'), { width: 256, height: 256 }), g = c2.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 84, 128, 128, 127); gr.addColorStop(0, 'rgba(30,22,14,.55)'); gr.addColorStop(.45, 'rgba(30,22,14,.32)'); gr.addColorStop(1, 'rgba(30,22,14,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(.285, .305), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c2), transparent: true, depthWrite: false })); contact.rotation.x = -Math.PI / 2; contact.position.y = .0004; scene.add(contact);

  const camera = new THREE.PerspectiveCamera(26, 1, 0.01, 10);
  const target = new THREE.Vector3(0, 0.103, 0);
  const ctl = new OrbitControls(camera, cv);
  ctl.target.copy(target); ctl.enablePan = false; ctl.enableDamping = true; ctl.dampingFactor = 0.055; ctl.rotateSpeed = 0.85;
  ctl.minPolarAngle = 0.12; ctl.maxPolarAngle = 2.8; ctl.enableZoom = false;
  cv.style.touchAction = 'pan-y';          // vertical swipes still scroll the page

  const tl = new THREE.TextureLoader(), load = u => new Promise((ok, no) => tl.load(u, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; ok(t); }, undefined, no));
  const gl = new Promise((ok, no) => new GLTFLoader().load('assets/hat.glb', ok, e => onProgress?.(e.loaded / 5742896), no));
  const [n, h, gltf] = await Promise.all([load('assets/terry_n.webp'), load('assets/terry_h.webp'), gl]);
  const geo = gltf.scene.getObjectByProperty('isMesh', true).geometry;
  { const c = geo.attributes.color, a = new Float32Array(c?.count || 0); for (let i = 0; i < a.length; i++) a[i] = c.getX(i); geo.setAttribute('cav', new THREE.BufferAttribute(a, 1)); geo.deleteAttribute('color'); }
  const base = new THREE.Mesh(geo, terry({ n, h }, false)); base.castShadow = base.receiveShadow = true;
  const og = geo.clone(); og.setIndex(new THREE.BufferAttribute(geo.index.array.slice(0, OUTER_ROWS), 1));
  const shells = new THREE.InstancedMesh(og, terry({ n, h }, true), SHELLS); shells.receiveShadow = true; shells.frustumCulled = false;
  for (let i = 0; i < SHELLS; i++) shells.setMatrixAt(i, new THREE.Matrix4());
  shells.renderOrder = -2; base.renderOrder = -1;
  const hat = new THREE.Group(); hat.add(base, shells); scene.add(hat);
  const mats = [base.material, shells.material], want = new THREE.Color().setRGB(...colours[colour].linear), now = want.clone();

  let dist = 0, fit = 1, zoom = 1, zoomTo = 1, goal = null, spin = !reduce, visible = false, last = 0, raf = 0;
  const sph = new THREE.Spherical();
  // Full resolution when still. While moving, resolution follows what the device can keep smooth.
  let full = 1, live = 1.5, sharp = true, still = 0, slow = 0, fast = 0, spinFor = 9, dirty = true, aim = target.y; const MID = target.y;
  const setRatio = p => { if (renderer.getPixelRatio() !== p) renderer.setPixelRatio(p); };
  function size() {
    dirty = true;
    const w = el.clientWidth, H = el.clientHeight; if (!w || !H) return;
    full = Math.min(devicePixelRatio, small ? 2 : w > 1800 ? 1.5 : 2); setRatio(sharp ? full : Math.min(full, live));
    renderer.setSize(w, H, false);
    camera.aspect = w / H; fit = 0.72 * Math.max(1, 0.98 / camera.aspect); camera.updateProjectionMatrix();
  }
  const put = (th, ph) => { sph.set(fit / zoom, ph, th); camera.position.setFromSpherical(sph).add(target); };
  size(); put(rad(-32), rad(78)); ctl.update();

  const v = new THREE.Vector3(), nn = new THREE.Vector3();
  function placeSpots() {
    for (const s of spots) {
      v.set(...s.pos); nn.set(...s.dir); const vis = nn.dot(v.clone().sub(camera.position).normalize()) < -0.12;
      v.project(camera); s.el.style.transform = `translate(${(v.x * .5 + .5) * el.clientWidth}px,${(-v.y * .5 + .5) * el.clientHeight}px)`;
      s.el.classList.toggle('off', !vis); s.el.tabIndex = vis ? 0 : -1;
    }
  }
  function frame(t) {
    raf = visible ? requestAnimationFrame(frame) : 0;
    const gap = t - last, dt = Math.min(.05, gap / 1000 || .016); last = t;
    if (spin && (spinFor -= dt) < 0) spin = false;
    const moved = ctl.update() || spin || goal || Math.abs(zoomTo - zoom) > .002 || Math.abs(now.r - want.r) + Math.abs(now.g - want.g) + Math.abs(now.b - want.b) > .002 || Math.abs(aim - target.y) > .0004 || dirty;
    if (moved) {
      still = 0; if (sharp) { sharp = false; setRatio(Math.min(full, live)); }
      else if (gap > 26 && gap < 200) { fast = 0; if (++slow > 5 && live > .8) { live = Math.max(.8, live * .82); slow = 0; setRatio(Math.min(full, live)); } }
      else { slow = 0; if (++fast > 90 && live < full) { live = Math.min(full, live * 1.12); fast = 0; setRatio(Math.min(full, live)); } }
    } else { if (sharp) return; if (++still < 8) return; sharp = true; setRatio(full); }
    dirty = false;
    zoom += (zoomTo - zoom) * (1 - Math.exp(-dt * 7));
    target.y += (aim - target.y) * (reduce ? 1 : 1 - Math.exp(-dt * 5));
    sph.setFromVector3(v.copy(camera.position).sub(ctl.target)); ctl.target.copy(target);
    if (goal) {
      const k = reduce ? 1 : 1 - Math.exp(-dt * 4.2); let d = goal[0] - sph.theta; d = Math.atan2(Math.sin(d), Math.cos(d));
      put(sph.theta + d * k, sph.phi + (goal[1] - sph.phi) * k); if (Math.abs(d) < .002 && Math.abs(goal[1] - sph.phi) < .002) goal = null;
    } else put(sph.theta - (spin ? dt * .22 : 0), sph.phi);
    ctl.update(); now.lerp(want, reduce ? 1 : 1 - Math.exp(-dt * 6)); mats.forEach(m => { m.color.copy(now); m.userData.nm.value.copy(base.normalMatrix); });
    const az = ctl.getAzimuthalAngle(); key.position.set(-0.8, 0.62, 0.34).applyAxisAngle(UP, az); rim.position.set(0.5, 0.45, -0.7).applyAxisAngle(UP, az); fill.position.set(0.8, camera.position.y < 0 ? -0.6 : 0.2, 0.4).applyAxisAngle(UP, az);
    const under = camera.position.y < .0; floor.visible = contact.visible = !under;
    renderer.render(scene, camera); mats.forEach(m => m.userData.nm.value.copy(base.normalMatrix));
    placeSpots(); onAngle?.(((THREE.MathUtils.radToDeg(ctl.getAzimuthalAngle()) % 360) + 360) % 360);
  }
  
  const start = () => { if (!raf && visible) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const io = new IntersectionObserver(e => { visible = e[0].isIntersecting; start(); }, { rootMargin: '100px' }); io.observe(el);
  const ro = new ResizeObserver(() => size()); ro.observe(el);
  ctl.addEventListener('start', () => { spin = false; goal = null; });
  // pinch, or ctrl/cmd + wheel, zooms; a plain wheel keeps scrolling the page
  cv.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); api.zoomBy(Math.exp(-e.deltaY * .01)); } }, { passive: false });
  let pinch = 0; const gap = e => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  cv.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = gap(e); }, { passive: true });
  cv.addEventListener('touchmove', e => { if (e.touches.length === 2) { e.preventDefault(); const p = gap(e); api.zoomBy(p / pinch); pinch = p; } }, { passive: false });

  const api = {
    setColour(c) { want.setRGB(...colours[c].linear); },
    stats: () => ({ live, full, sharp, ratio: renderer.getPixelRatio(), calls: renderer.info.render.frame }),
    view(name) { spin = false; aim = MID; const [a, p] = VIEWS[name]; goal = [rad(a), rad(p)]; zoomTo = 1; },
    look(a, p, z = 1, y = MID) { spin = false; aim = z > 1.2 ? y : MID; goal = [rad(a), rad(p)]; zoomTo = z; },
    angle(a) { spin = false; const s2 = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target)); goal = [rad(a), s2.phi]; },
    nudge(a) { api.angle(THREE.MathUtils.radToDeg(ctl.getAzimuthalAngle()) + a); },
    zoomBy(k) { zoomTo = Math.min(4.2, Math.max(1, zoomTo * k)); if (zoomTo < 1.2) aim = MID; return zoomTo; },
    reset() { aim = MID; goal = [rad(-32), rad(78)]; zoomTo = 1; spin = false; },
  };
  return api;
}
