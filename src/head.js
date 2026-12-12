// head.js — my head in Pongo, the modelling clay, seen at eye level.
//
// The sculpt (scan/tools/sculpt.mjs) starts from a photogrammetry scan made
// from a 30-second webcam video: the scanned shape, smoothed the way thumbs
// smooth clay, with pieces pressed on for the eyes, lids, brows, moustache,
// lips, the beanie's rim and the collar. Colour and baked ambient occlusion
// ride on the vertices. This file adds what makes it read as clay and not CG:
// soft studio light with real shadows, a satin plasticine finish, and the
// marks of hands (fingerprints, lumps), worked out per pixel. Poke it and the
// clay keeps the dent.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import clayUrl from "./face/clay.glb?url";

const TAU = Math.PI * 2;
const STEP = 1 / 60; // physics runs at a fixed 60 Hz, whatever the screen does
const DIST = 2.2; // camera to eyes, metres; the camera is as high as the eyes
const AXIS_Z = -0.09; // the bust spins about a vertical line this far behind the eyes
const NECK = new THREE.Vector3(0, -0.135, -0.075); // the head turns about this point,
const BEND = new THREE.Vector2(-0.2, -0.09); // fully above y = -0.09, not at all below -0.2
const DENTS = 12, DENT_R = 0.012, DENT_DEPTH = 0.0035; // fingertip dents, metres
const LOOK_Z = 0.45; // the cursor counts as a point this far in front of the face
const HEAD = { top: 0.157, chin: -0.125, width: 0.23 }; // for framing, metres from the eyes
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const srgb = (r, g, b) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);

// ── shaders ──────────────────────────────────────────────────────

// Bending: everything above the neck turns about NECK; the turn fades out down
// the neck so the shoulders stay put. Eyes also turn in their sockets. Dents
// push the clay in along the poke, with a little rim where it squeezed out.
const vertexCommon = /* glsl */ `
  #define DENTS ${DENTS}
  #define DENT_R ${DENT_R}
  uniform vec3 uNeck;
  uniform vec2 uBend;
  uniform vec3 uHead; // pitch (down +), yaw (to its left +), roll
  uniform vec4 uDent[DENTS]; // rest-pose centre, depth
  uniform vec3 uDentDir[DENTS];
  #ifdef CLAY_EYE
    uniform vec3 uEyeCentre;
    uniform mat3 uEyeRot;
  #endif
  mat3 clayRotation(vec3 a) {
    float cx = cos(a.x), sx = sin(a.x), cy = cos(a.y), sy = sin(a.y), cz = cos(a.z), sz = sin(a.z);
    mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cx, sx, 0.0, -sx, cx);
    mat3 ry = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
    mat3 rz = mat3(cz, sz, 0.0, -sz, cz, 0.0, 0.0, 0.0, 1.0);
    return ry * rx * rz;
  }
`;

const vertexPose = /* glsl */ `
  vec3 clayP = position;
  vec3 clayN = normal;
  #ifdef CLAY_EYE
    clayP = uEyeCentre + uEyeRot * position;
    clayN = uEyeRot * normal;
  #else
    for (int i = 0; i < DENTS; i++) {
      float depth = uDent[i].w;
      vec3 d = position - uDent[i].xyz;
      float s = dot(d, d) / (DENT_R * DENT_R);
      if (depth <= 0.0 || s > 9.0) continue;
      float e = exp(-s);
      clayP += uDentDir[i] * (depth * (1.0 - s) * e);
      vec3 grad = d * (depth * (s - 2.0) * e * 2.0 / (DENT_R * DENT_R));
      clayN -= grad * dot(uDentDir[i], clayN);
    }
    clayN = normalize(clayN);
  #endif
  mat3 clayR = clayRotation(uHead * smoothstep(uBend.x, uBend.y, clayP.y));
  vec3 clayPosed = uNeck + clayR * (clayP - uNeck);
`;

// 3D simplex noise with its analytic gradient (Stefan Gustavson, MIT; webgl-noise)
const noise = /* glsl */ `
  vec3 clayMod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 clayMod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 clayPermute(vec4 x) { return clayMod289(((x * 34.0) + 10.0) * x); }
  vec4 clayInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
  float snoise(vec3 v, out vec3 gradient) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = clayMod289(i);
    vec4 p = clayPermute(clayPermute(clayPermute(
      i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = clayInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    vec4 m2 = m * m;
    vec4 m4 = m2 * m2;
    vec4 pdotx = vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3));
    vec4 temp = m2 * m * pdotx;
    gradient = -8.0 * (temp.x * x0 + temp.y * x1 + temp.z * x2 + temp.w * x3);
    gradient += m4.x * p0 + m4.y * p1 + m4.z * p2 + m4.w * p3;
    gradient *= 105.0;
    return 105.0 * dot(m4, pdotx);
  }
  vec3 clayHash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }
`;

// The relief of hand-worked clay, as the gradient of a height field (metres per
// metre) in rest-pose space: broad lumps, and fingerprints where a fingertip
// pressed: a slightly dished pad covered in fine whorled ridges. Detail too
// fine for a pixel fades out rather than shimmering.
const relief = /* glsl */ `
  uniform float uPrints;
  uniform float uLumps;
  vec3 clayRelief(vec3 p, vec3 n, float fw, out float press) {
    vec3 g = vec3(0.0), gn;
    press = 0.0;
    snoise(p * 14.0, gn); g += gn * (14.0 * 0.0007 * uLumps);
    snoise(p * 36.0 + 3.7, gn); g += gn * (36.0 * 0.00026 * uLumps);
    float fine = 1.0 - smoothstep(0.25, 0.5, fw * 120.0 / 6.2831853);
    snoise(p * 120.0 + 9.1, gn); g += gn * (120.0 * 0.00005 * uLumps * fine);

    const float C = 0.034;
    vec3 base = floor(p / C - 0.5);
    const float LAM = 0.0017;
    const float K = 6.2831853 / LAM;
    float ridges = (1.0 - smoothstep(0.22, 0.45, fw / LAM)) * uPrints;
    for (int i = 0; i < 8; i++) {
      vec3 cell = base + vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1));
      vec3 rnd = clayHash(cell);
      if (rnd.x > 0.5) continue;
      vec3 c = (cell + 0.5 + (clayHash(cell + 19.19) - 0.5) * 0.8) * C;
      vec3 d = p - c;
      float r = length(d);
      float R = 0.0105 + 0.0045 * rnd.y;
      if (r >= R) continue;
      vec3 a = clayHash(cell + 7.7) - 0.5;
      vec3 t1 = normalize(a - n * dot(a, n) + vec3(1e-5));
      vec3 t2 = cross(n, t1);
      float u = dot(d, t1), v = dot(d, t2) * 1.4;
      float rho = sqrt(u * u + v * v) + 1e-7;
      vec3 grho = (u * t1 + v * 1.4 * t2) / rho;
      vec3 gw;
      float w = snoise(p * 240.0 + rnd * 40.0, gw);
      float ph = K * rho + 1.3 * w;
      float t = clamp((R - r) / (0.6 * R), 0.0, 1.0);
      float m = t * t * (3.0 - 2.0 * t);
      vec3 gm = (-6.0 * t * (1.0 - t) / (0.6 * R)) * d / max(r, 1e-6);
      g += (0.000055 * ridges) * (gm * sin(ph) + m * cos(ph) * (K * grho + 1.3 * 240.0 * gw));
      g -= (0.0003 * uPrints) * gm;
      press = max(press, m);
    }
    return g;
  }
`;

const fragmentCommon = /* glsl */ `
  varying float vAO;
  varying vec3 vRest;
  varying vec3 vRestN;
  varying mat3 vToView;
  #ifdef CLAY_EYE
    varying vec3 vEyeDir;
    uniform vec3 uWhite;
    uniform vec3 uIris;
    uniform vec3 uPupil;
  #endif
  ${noise}
  ${relief}
`;

const fragmentColour = /* glsl */ `
  float clayPress = 0.0;
  vec3 clayTmp;
  float clayMott = snoise(vRest * 21.0 + 2.7, clayTmp);
  #ifdef CLAY_EYE
  {
    // a white ball, a brown disc, a black dot
    float ca = normalize(vEyeDir).z;
    float aw = max(fwidth(ca), 1e-4);
    vec3 iris = uIris * mix(0.55, 1.15, smoothstep(0.903, 0.95, ca));
    vec3 col = mix(uWhite, iris, smoothstep(0.903 - aw, 0.903 + aw, ca));
    diffuseColor.rgb = mix(col, uPupil, smoothstep(0.981 - aw, 0.981 + aw, ca));
  }
  #else
    diffuseColor.rgb *= 1.0 + 0.05 * clayMott;
  #endif
`;

const fragmentNormal = /* glsl */ `
  {
    vec3 n0 = normalize(vRestN);
    #ifdef CLAY_EYE
      vec3 g = vec3(0.0);
    #else
      vec3 g = clayRelief(vRest, n0, length(fwidth(vRest)), clayPress);
    #endif
    g -= n0 * dot(g, n0);
    normal = normalize(vToView * normalize(n0 - g));
  }
  roughnessFactor = clamp(roughnessFactor - 0.14 * clayPress + 0.05 * clayMott, 0.15, 1.0);
`;

// baked occlusion darkens the ambient light fully and the direct light a little
const fragmentAO = /* glsl */ `
  reflectedLight.indirectDiffuse *= vAO;
  reflectedLight.indirectSpecular *= vAO;
  reflectedLight.directDiffuse *= mix(1.0, vAO, 0.45);
  reflectedLight.directSpecular *= mix(1.0, vAO, 0.45);
`;

export function clayHead(canvas, { model = clayUrl, reserveBottom = () => 0, onTouch = () => {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(20, 1, 1, 4);
  camera.position.set(0, 0, DIST);

  // ── light: a big soft key high on the left, a cool fill, a rim from behind ──
  const aim = new THREE.Object3D();
  aim.position.set(0, -0.04, AXIS_Z);
  scene.add(aim);
  const light = (color, intensity, x, y, z) => {
    const l = new THREE.DirectionalLight(color, intensity);
    l.position.set(x, y, z).setLength(2).add(aim.position);
    l.target = aim;
    scene.add(l);
    return l;
  };
  const key = light(0xfff0e2, 2.5, -1.0, 1.15, 1.45);
  const fill = light(0xe2eaff, 0.55, 1.5, 0.1, 0.9);
  const rim = light(0xffffff, 1.0, 0.8, 1.0, -1.3);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -0.45, right: 0.45, top: 0.45, bottom: -0.45, near: 0.5, far: 4 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.radius = 4;
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.003;

  // spin (drag) turns the whole bust; looking around bends the neck
  const turn = new THREE.Group();
  turn.position.z = AXIS_Z;
  scene.add(turn);
  const bust = new THREE.Group();
  bust.position.z = -AXIS_Z;
  turn.add(bust);

  // ── materials ───────────────────────────────────────────────────
  const shared = {
    uNeck: { value: NECK.clone() },
    uBend: { value: BEND.clone() },
    uHead: { value: new THREE.Vector3() },
    uDent: { value: Array.from({ length: DENTS }, () => new THREE.Vector4(0, 0, 0, 0)) }, // w is the depth: 0 = no dent
    uDentDir: { value: Array.from({ length: DENTS }, () => new THREE.Vector3(0, 0, -1)) },
    uPrints: { value: 1 },
    uLumps: { value: 1 },
  };
  const eyeUniforms = () => ({
    uEyeCentre: { value: new THREE.Vector3() },
    uEyeRot: { value: new THREE.Matrix3() },
    uWhite: { value: srgb(242, 238, 228) },
    uIris: { value: srgb(70, 42, 26) },
    uPupil: { value: srgb(14, 11, 10) },
  });

  function clayMaterial(own = null) {
    const eye = !!own;
    const material = new THREE.MeshPhysicalMaterial({
      vertexColors: !eye,
      roughness: eye ? 0.3 : 0.56,
      metalness: 0,
      specularIntensity: eye ? 1 : 0.7,
      clearcoat: eye ? 0.5 : 0,
      clearcoatRoughness: 0.18,
      sheen: eye ? 0 : 0.18,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color(0xffffff),
    });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, own || {});
      if (eye) shader.defines = { ...shader.defines, CLAY_EYE: "" };
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          ${vertexCommon}
          attribute float ao;
          varying float vAO;
          varying vec3 vRest;
          varying vec3 vRestN;
          varying mat3 vToView;
          #ifdef CLAY_EYE
            varying vec3 vEyeDir;
          #endif`,
        )
        .replace(
          "#include <beginnormal_vertex>",
          `${vertexPose}
          vec3 objectNormal = clayR * clayN;
          vAO = ao;
          vRest = position;
          vRestN = clayN;
          vToView = normalMatrix * clayR;
          #ifdef CLAY_EYE
            vEyeDir = position;
            vRest = uEyeCentre + position;
          #endif`,
        )
        .replace("#include <begin_vertex>", "vec3 transformed = clayPosed;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${fragmentCommon}`)
        .replace("#include <color_fragment>", `#include <color_fragment>\n${fragmentColour}`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${fragmentNormal}`)
        .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n${fragmentAO}`);
    };
    material.customProgramCacheKey = () => (eye ? "clay-eye" : "clay-body");
    return material;
  }

  // depth of the posed clay: for the shadow map, and for picking what is under the cursor
  function depthMaterial(own = null) {
    const eye = !!own;
    const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, own || {});
      if (eye) shader.defines = { ...shader.defines, CLAY_EYE: "" };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${vertexCommon}`)
        .replace("#include <begin_vertex>", `${vertexPose}\nvec3 transformed = clayPosed;`);
    };
    material.customProgramCacheKey = () => (eye ? "clay-eye-depth" : "clay-body-depth");
    return material;
  }

  // ── the model ───────────────────────────────────────────────────
  let ready = false, body = null;
  const eyes = []; // { mesh, own (uniforms), centre (rest), radius }
  function prepare(geometry) {
    // vertex colours are stored as sRGB bytes with ambient occlusion in alpha
    const c = geometry.attributes.color;
    const rgb = new Float32Array(c.count * 3), ao = new Float32Array(c.count);
    const tmp = new THREE.Color();
    for (let i = 0; i < c.count; i++) {
      tmp.setRGB(c.getX(i), c.getY(i), c.getZ(i), THREE.SRGBColorSpace);
      rgb[i * 3] = tmp.r;
      rgb[i * 3 + 1] = tmp.g;
      rgb[i * 3 + 2] = tmp.b;
      ao[i] = c.getW(i);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    geometry.setAttribute("ao", new THREE.BufferAttribute(ao, 1));
    return geometry;
  }

  new GLTFLoader().loadAsync(model).then((gltf) => {
    const meta = gltf.parser.json.extras || {};
    const src = (name) => gltf.scene.getObjectByName(name);
    body = new THREE.Mesh(prepare(src("body").geometry), clayMaterial());
    body.customDepthMaterial = depthMaterial();
    body.userData.pick = depthMaterial();
    bust.add(body);
    ["eyeR", "eyeL"].forEach((name, i) => {
      const own = eyeUniforms();
      own.uEyeCentre.value.fromArray(meta.eyes[i]);
      const mesh = new THREE.Mesh(prepare(src(name).geometry), clayMaterial(own));
      mesh.customDepthMaterial = depthMaterial(own);
      mesh.userData.pick = depthMaterial(own);
      bust.add(mesh);
      eyes.push({ mesh, own, centre: own.uEyeCentre.value, radius: meta.eyeRadius || 0.0125, gazeTarget: [0, 0] });
    });
    for (const m of [body, ...eyes.map((e) => e.mesh)]) {
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false; // it bends in the shader, so its bounds move
    }
    resize();
    apply();
    renderer.compile(scene, camera);
    ready = true;
    canvas.classList.add("is-ready");
  });

  // ── framing: the head in the middle of the free space, camera level with the eyes ──
  const view = { w: 1, h: 1, offset: 0, ppm: 1, zoom: 1, focus: null }; // zoom/focus: dev only
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const reserve = clamp(reserveBottom(), 0, h * 0.4);
    const free = h - reserve;
    const headH = HEAD.top - HEAD.chin;
    // pixels per metre at the eyes: the head takes ~55% of the free height, and always fits the width
    const ppm = Math.min((free * 0.55) / headH, (w * 0.7) / HEAD.width) * view.zoom;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(h / ppm / 2 / DIST));
    camera.aspect = w / h;
    // a shifted lens, like an architect's camera: the camera stays level, the frame slides
    const mid = view.focus ?? (HEAD.top + HEAD.chin) / 2;
    const offset = h / 2 - mid * ppm - free * 0.5;
    camera.setViewOffset(w, h, 0, offset, w, h);
    camera.updateProjectionMatrix();
    Object.assign(view, { w, h, offset, ppm });
  }
  addEventListener("resize", resize);
  resize();

  // ── picking: render the depth under one pixel, with the same bending ──
  const pickTarget = new THREE.WebGLRenderTarget(1, 1);
  const pickPixel = new Uint8Array(4);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const headRot = new THREE.Matrix3(), headRotT = new THREE.Matrix3(), m4 = new THREE.Matrix4();
  const bendEuler = new THREE.Euler(0, 0, 0, "YXZ");
  function bendAt(y, out) {
    const k = THREE.MathUtils.smoothstep(y, BEND.x, BEND.y);
    const a = shared.uHead.value;
    // same order as clayRotation in the shader: ry * rx * rz
    m4.makeRotationFromEuler(bendEuler.set(a.x * k, a.y * k, a.z * k, "YXZ"));
    return out.setFromMatrix4(m4);
  }
  function pick(x, y) {
    if (!ready) return null;
    const r = canvas.getBoundingClientRect();
    const px = x - r.left, py = y - r.top;
    if (px < 0 || py < 0 || px > r.width || py > r.height) return null;
    const meshes = [body, ...eyes.map((e) => e.mesh)];
    const saved = meshes.map((m) => m.material);
    meshes.forEach((m) => (m.material = m.userData.pick));
    renderer.shadowMap.autoUpdate = false;
    camera.setViewOffset(view.w, view.h, px, view.offset + py, 1, 1);
    camera.updateProjectionMatrix();
    renderer.setRenderTarget(pickTarget);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(pickTarget, 0, 0, 1, 1, pickPixel);
    renderer.setRenderTarget(null);
    camera.setViewOffset(view.w, view.h, 0, view.offset, view.w, view.h);
    camera.updateProjectionMatrix();
    renderer.shadowMap.autoUpdate = true;
    meshes.forEach((m, i) => (m.material = saved[i]));
    const [R, G, B, A] = pickPixel;
    if (!(R | G | B | A)) return null;
    const depth = R / 256 + G / 65536 + B / 16777216 + A / (255 * 16777216);
    const viewZ = (camera.near * camera.far) / ((camera.far - camera.near) * depth - camera.far);
    ndc.set((px / r.width) * 2 - 1, -(py / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const point = raycaster.ray.at(viewZ / raycaster.ray.direction.z, new THREE.Vector3());
    // back to the rest pose: undo the spin, then the bend (which depends on the rest height)
    const local = bust.worldToLocal(point.clone());
    const dir = raycaster.ray.direction.clone().transformDirection(m4.copy(bust.matrixWorld).invert());
    const rest = local.clone();
    for (let i = 0; i < 3; i++) {
      bendAt(rest.y, headRot);
      headRotT.copy(headRot).transpose();
      rest.copy(local).sub(NECK).applyMatrix3(headRotT).add(NECK);
    }
    dir.applyMatrix3(headRotT).normalize();
    const eye = eyes.find((e) => rest.distanceTo(e.centre) < e.radius + 0.0015);
    return { point, rest, dir, eye: !!eye };
  }

  // ── motion ──────────────────────────────────────────────────────
  const state = {
    head: new THREE.Vector2(), headVel: new THREE.Vector2(), // pitch, yaw: toward what it looks at
    gaze: new THREE.Vector2(), gazeVel: new THREE.Vector2(), // yaw, pitch of the eyes in the head
    spin: 0, spinVel: 0, // drag to spin, then it comes back to face you
    wobble: new THREE.Vector3(), wobbleVel: new THREE.Vector3(), // after a poke
  };
  const dents = []; // { c, dir, depth, target }
  let intro = reduceMotion ? null : { t: 0, dur: 2.4 };
  let clock = 0, lastPointer = -1e9, releasedAt = -1e9, drag = null;
  const pointer = { ndcX: 0, ndcY: 0 };
  const target = new THREE.Vector3(), tmp = new THREE.Vector3();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -LOOK_Z);
  const headCentre = new THREE.Vector3(0, 0.0, -0.09);

  function lookTarget(out) {
    // the cursor, as a point floating just in front of the face; or you, the camera
    if (performance.now() - lastPointer < 4000) {
      ndc.set(pointer.ndcX, pointer.ndcY);
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(plane, out)) return out;
    }
    return out.copy(camera.position);
  }

  function step(dt) {
    clock += dt;
    const idle = performance.now() - lastPointer >= 4000;

    // the head turns most of the way toward what it looks at; the eyes do the rest
    lookTarget(target);
    const t = bust.worldToLocal(tmp.copy(target)).sub(headCentre);
    let ty = 0.72 * Math.atan2(t.x, t.z);
    let tp = -0.6 * Math.atan2(t.y, Math.hypot(t.x, t.z));
    if (idle && !reduceMotion) {
      ty += 0.3 * Math.sin(clock * 0.42);
      tp += 0.05 * Math.sin(clock * 0.29 + 1.3);
    }
    ty = clamp(ty, -0.6, 0.6);
    tp = clamp(tp, -0.25, 0.25);
    state.headVel.x += (38 * (tp - state.head.x) - 9.5 * state.headVel.x) * dt;
    state.headVel.y += (38 * (ty - state.head.y) - 9.5 * state.headVel.y) * dt;
    state.head.addScaledVector(state.headVel, dt);

    // the eyes: quick springs toward the target, as seen from where the head has got to
    const gaze = eyeTarget();
    state.gazeVel.x += (220 * (gaze.x - state.gaze.x) - 26 * state.gazeVel.x) * dt;
    state.gazeVel.y += (220 * (gaze.y - state.gaze.y) - 26 * state.gazeVel.y) * dt;
    state.gaze.addScaledVector(state.gazeVel, dt);

    if (intro) {
      // one full turn on arrival, easing out to face you
      intro.t += dt;
      const p = Math.min(1, intro.t / intro.dur);
      state.spin = -TAU * (1 - p) ** 3;
      if (p >= 1) intro = null;
    } else if (!drag) {
      state.spinVel *= Math.exp(-1.4 * dt);
      if (performance.now() - releasedAt > 600) {
        const home = Math.round((state.spin + state.spinVel * 0.5) / TAU) * TAU;
        state.spinVel += (12 * (home - state.spin) - 6 * state.spinVel) * dt;
      }
      state.spin += state.spinVel * dt;
    }

    // wobble: an underdamped spring per axis, like a soft neck
    const w0 = 13.5, damp = 2 * 0.13 * w0;
    for (const k of ["x", "y", "z"]) {
      state.wobbleVel[k] += (-w0 * w0 * state.wobble[k] - damp * state.wobbleVel[k]) * dt;
      state.wobble[k] += state.wobbleVel[k] * dt;
    }

    // dents press in fast
    for (const d of dents) d.depth += (d.target - d.depth) * Math.min(1, dt * 30);
  }

  const gazeOut = new THREE.Vector2(), mid = new THREE.Vector3();
  function eyeTarget() {
    // yaw and pitch of the target from between the eyes, in the head's own frame
    lookTarget(target);
    const local = bust.worldToLocal(tmp.copy(target));
    bendAt(0.05, headRot);
    headRotT.copy(headRot).transpose();
    mid.set(0, 0, 0).sub(NECK).applyMatrix3(headRot).add(NECK);
    const d = local.sub(mid).applyMatrix3(headRotT);
    return gazeOut.set(clamp(Math.atan2(d.x, d.z), -0.42, 0.42), clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.3, 0.3));
  }

  const eyeRot = new THREE.Matrix4(), euler = new THREE.Euler(0, 0, 0, "YXZ");
  function apply() {
    turn.rotation.y = state.spin + 0.18 * state.head.y;
    turn.updateMatrixWorld(true);
    shared.uHead.value.set(state.head.x + state.wobble.x, 0.82 * state.head.y + state.wobble.y, state.wobble.z);
    euler.set(-state.gaze.y, state.gaze.x, 0, "YXZ");
    eyeRot.makeRotationFromEuler(euler);
    for (const e of eyes) e.own.uEyeRot.value.setFromMatrix4(eyeRot);
    dents.forEach((d, i) => {
      shared.uDent.value[i].set(d.c.x, d.c.y, d.c.z, d.depth);
      shared.uDentDir.value[i].copy(d.dir);
    });
  }

  function poke(hit) {
    if (!hit.eye) {
      // the clay keeps the mark
      if (dents.length >= DENTS) dents.shift();
      dents.push({ c: hit.rest.clone(), dir: hit.dir.clone(), depth: 0, target: DENT_DEPTH });
    }
    // and the head rocks away from the push: torque = arm × push
    const torque = hit.rest.clone().sub(NECK).cross(hit.dir);
    state.wobbleVel.x += torque.x * 26;
    state.wobbleVel.y += torque.y * 13;
    state.wobbleVel.z += torque.z * 26;
    state.wobbleVel.clampLength(0, 4);
  }

  // ── pointer ─────────────────────────────────────────────────────
  let hoverAt = null;
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") {
      const r = canvas.getBoundingClientRect();
      lastPointer = performance.now();
      pointer.ndcX = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.ndcY = -((e.clientY - r.top) / r.height) * 2 + 1;
      if (!drag) hoverAt = e;
    }
    if (drag && e.pointerId === drag.id) {
      const now = performance.now();
      const d = (e.clientX - drag.x) * 0.0105; // about 600 px for a full turn
      state.spin += d;
      drag.vel = drag.vel * 0.5 + (d / Math.max(0.008, (now - drag.t) / 1000)) * 0.5;
      drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0));
      drag.x = e.clientX;
      drag.t = now;
    }
  });

  canvas.addEventListener("pointerdown", (e) => {
    const hit = pick(e.clientX, e.clientY);
    if (!hit) return;
    e.preventDefault();
    onTouch();
    intro = null;
    state.spinVel = 0;
    drag = { id: e.pointerId, x: e.clientX, x0: e.clientX, y0: e.clientY, t: performance.now(), vel: 0, moved: 0, hit };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {}
    canvas.classList.add("is-pressing");
  });

  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved < 6) poke(drag.hit);
    else state.spinVel = performance.now() - drag.t > 90 ? 0 : clamp(drag.vel, -16, 16);
    releasedAt = performance.now();
    drag = null;
    canvas.classList.remove("is-pressing");
  }
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  // ── loop ────────────────────────────────────────────────────────
  let last = performance.now(), debt = 0, paused = false;
  function frame(now) {
    requestAnimationFrame(frame);
    debt = Math.min(debt + (now - last) / 1000, 1.5);
    last = now;
    if (!ready) return;
    if (!paused) {
      while (debt >= STEP) {
        step(STEP);
        debt -= STEP;
      }
    }
    apply();
    if (hoverAt) {
      canvas.classList.toggle("is-over", !!pick(hoverAt.clientX, hoverAt.clientY));
      hoverAt = null;
    }
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  return {
    hit: (x, y) => !!pick(x, y),
    // dev-only handles for deterministic checks
    debug: {
      pause: (p = true) => (paused = p),
      advance(n = 1) {
        for (let i = 0; i < n; i++) step(STEP);
        apply();
        renderer.render(scene, camera);
      },
      spinTo(deg) {
        intro = null;
        state.spin = THREE.MathUtils.degToRad(deg);
        state.spinVel = 0;
        apply();
        renderer.render(scene, camera);
      },
      look(x, y) {
        // x, y in -1…1 across the canvas
        pointer.ndcX = x;
        pointer.ndcY = y;
        lastPointer = performance.now();
      },
      poke(x, y) {
        const hit = pick(x, y);
        if (hit) poke(hit);
        return hit && { rest: hit.rest.toArray().map((v) => +v.toFixed(4)), eye: hit.eye };
      },
      render() {
        apply();
        renderer.render(scene, camera);
      },
      zoom(z = 1, focus = null) {
        // e.g. zoom(3, -0.03) fills the screen with the face
        view.zoom = z;
        view.focus = focus;
        resize();
        apply();
        renderer.render(scene, camera);
      },
      three: { scene, camera, renderer, key, fill, rim, shared, eyes, get body() { return body; } },
      state,
      dents,
      get ready() {
        return ready;
      },
    },
  };
}
