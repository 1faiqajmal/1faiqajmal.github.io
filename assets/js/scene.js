/* =================================================================
   scene.js  ·  the 3D particle object behind the page
   You shouldn't need to edit this file. Change content.js instead.
   ================================================================= */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const TAU = Math.PI * 2;
const canvas = document.getElementById("scene");
const small = window.matchMedia("(max-width: 760px)").matches;
const N = small ? 30000 : 64000;   // how many particles (more = denser)
const TRAIL = 14;                     // how many points the mouse's wake remembers

/* ---------------- random + noise ---------------- */
function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const R = rng(1977);
const onSphere = () => { const u = R() * 2 - 1, t = R() * TAU, s = Math.sqrt(1 - u * u); return [s * Math.cos(t), u, s * Math.sin(t)]; };

function hash3(x, y, z) {
  let h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(xf), v = s(yf), w = s(zf);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return L(L(L(c(0,0,0), c(1,0,0), u), L(c(0,1,0), c(1,1,0), u), v),
           L(L(c(0,0,1), c(1,0,1), u), L(c(0,1,1), c(1,1,1), u), v), w);
}
const fbm = (x, y, z) => vnoise(x, y, z) * 0.6 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.1;

/* ---------------- shape helpers ---------------- */
// fill `out` (Float32Array N*3) from a list of [weight, sampler] parts
function build(parts, scale = 1) {
  const out = new Float32Array(N * 3);
  const total = parts.reduce((s, p) => s + p[0], 0);
  let k = 0;
  parts.forEach(([w, fn], pi) => {
    const count = pi === parts.length - 1 ? N - k : Math.round((w / total) * N);
    for (let i = 0; i < count && k < N; i++, k++) {
      const p = fn(i, count);
      out[k * 3] = p[0] * scale; out[k * 3 + 1] = p[1] * scale; out[k * 3 + 2] = p[2] * scale;
    }
  });
  return out;
}
const jit = (p, a) => [p[0] + (R() - 0.5) * a, p[1] + (R() - 0.5) * a, p[2] + (R() - 0.5) * a];
// a point on a thin tube around segment a→b
function tube(a, b, r) {
  const t = R();
  const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  return jit(p, r * 2);
}
// a point on a ring (torus surface) in the plane given by axis
function ring(R0, r, axis = "y", cx = 0, cy = 0, cz = 0) {
  const u = R() * TAU, v = R() * TAU;
  const rr = R0 + r * Math.cos(v), h = r * Math.sin(v);
  const a = rr * Math.cos(u), b = rr * Math.sin(u);
  if (axis === "y") return [cx + a, cy + h, cz + b];
  if (axis === "z") return [cx + a, cy + b, cz + h];
  return [cx + h, cy + a, cz + b];
}

/* ---------------- the shapes ---------------- */
const SHAPES = {
  // a frozen cluster of rocks (the hero, like Igloo's ice block)
  rock() {
    const blobs = [[0, 0, 0, 1.5], [1.05, 0.5, 0.35, 0.95], [-1.1, 0.25, -0.35, 1.0], [0.25, -0.55, 1.05, 0.85], [-0.35, 0.95, -0.7, 0.8], [0.75, -0.35, -1.0, 0.75]];
    const wsum = blobs.reduce((s, b) => s + b[3] * b[3], 0);
    return build([[1, () => {
      for (let tries = 0; tries < 12; tries++) {
        let pick = R() * wsum, b = blobs[0];
        for (const bb of blobs) { pick -= bb[3] * bb[3]; if (pick <= 0) { b = bb; break; } }
        const d = onSphere();
        const n = fbm(d[0] * 1.8 + b[0] * 3, d[1] * 1.8 + b[1] * 3, d[2] * 1.8 + b[2] * 3);
        const facet = Math.abs(Math.sin(d[0] * 5.0 + d[1] * 3.0) * Math.cos(d[2] * 4.0)) * 0.08;
        let rr = b[3] * (0.78 + 0.42 * n + facet);
        if (R() < 0.14) rr *= Math.pow(R(), 0.6);
        const p = [b[0] + d[0] * rr, b[1] + d[1] * rr, b[2] + d[2] * rr];
        let inside = false;
        for (const o of blobs) if (o !== b && Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) < o[3] * 0.72) { inside = true; break; }
        if (!inside || tries === 11) return p;
      }
    }]], 0.95);
  },

  knot() {
    const P = 2, Q = 3;
    const at = (t) => { const r = Math.cos(Q * t) + 2; return [r * Math.cos(P * t), r * Math.sin(P * t), -Math.sin(Q * t)]; };
    return build([[1, () => {
      const t = R() * TAU, c = at(t), n = at(t + 0.001);
      const T = [n[0] - c[0], n[1] - c[1], n[2] - c[2]]; const tl = Math.hypot(...T); T.forEach((v, i) => T[i] = v / tl);
      let A = [0, 0, 1]; if (Math.abs(T[2]) > 0.9) A = [1, 0, 0];
      const B = [T[1] * A[2] - T[2] * A[1], T[2] * A[0] - T[0] * A[2], T[0] * A[1] - T[1] * A[0]]; const bl = Math.hypot(...B); B.forEach((v, i) => B[i] = v / bl);
      const Nn = [B[1] * T[2] - B[2] * T[1], B[2] * T[0] - B[0] * T[2], B[0] * T[1] - B[1] * T[0]];
      const v = R() * TAU, r = 0.42 * (R() < 0.85 ? 1 : R());
      return [c[0] + r * (Math.cos(v) * Nn[0] + Math.sin(v) * B[0]), c[1] + r * (Math.cos(v) * Nn[1] + Math.sin(v) * B[1]), c[2] + r * (Math.cos(v) * Nn[2] + Math.sin(v) * B[2])];
    }]], 0.62);
  },

  // a quadcopter, for the projects (fire-detection drone)
  drone() {
    const rotors = [[1.45, 0.14, 1.45], [-1.45, 0.14, 1.45], [1.45, 0.14, -1.45], [-1.45, 0.14, -1.45]];
    const box = (sx, sy, sz, cy = 0) => {
      const f = Math.floor(R() * 6), a = R() * 2 - 1, b = R() * 2 - 1;
      const p = f < 2 ? [f ? sx : -sx, a * sy, b * sz] : f < 4 ? [a * sx, f === 3 ? sy : -sy, b * sz] : [a * sx, b * sy, f === 5 ? sz : -sz];
      p[1] += cy; return p;
    };
    return build([
      [16, () => box(0.55, 0.16, 0.42, 0.05)],
      [6, () => box(0.32, 0.05, 0.26, 0.26)],
      [20, () => { const r = rotors[Math.floor(R() * 4)]; return tube([Math.sign(r[0]) * 0.3, 0.05, Math.sign(r[2]) * 0.25], [r[0], 0.08, r[2]], 0.06); }],
      [26, () => { const r = rotors[Math.floor(R() * 4)]; return ring(0.72, 0.035, "y", r[0], r[1], r[2]); }],
      [16, () => { const r = rotors[Math.floor(R() * 4)]; const a = R() * TAU, d = 0.12 + Math.sqrt(R()) * 0.56; return [r[0] + Math.cos(a) * d, r[1] + 0.03 + (R() - 0.5) * 0.02, r[2] + Math.sin(a) * d]; }],
      [5, () => { const d = onSphere(); return [d[0] * 0.2, -0.22 + d[1] * 0.2, 0.32 + d[2] * 0.2]; }],
      [11, () => { const s = R() < 0.5 ? 1 : -1; return R() < 0.6 ? tube([s * 0.5, -0.62, -0.75], [s * 0.5, -0.62, 0.75], 0.04) : tube([s * 0.35, -0.1, R() < 0.5 ? 0.3 : -0.3], [s * 0.5, -0.62, R() < 0.5 ? 0.3 : -0.3], 0.03); }]
    ], 1.1);
  },

  lattice() {
    const S = 1.55, D = 4, step = (2 * S) / D;
    return build([
      [80, () => {
        const ax = Math.floor(R() * 3), i = Math.floor(R() * (D + 1)), j = Math.floor(R() * (D + 1)), t = R() * 2 * S - S;
        const a = -S + i * step, b = -S + j * step;
        return jit(ax === 0 ? [t, a, b] : ax === 1 ? [a, t, b] : [a, b, t], 0.03);
      }],
      [20, () => { const g = () => -S + Math.floor(R() * (D + 1)) * step; return jit([g(), g(), g()], 0.12); }]
    ]);
  },

  helix() {
    const H = 4.2, turns = 2.4, rad = 1.15;
    const pt = (t, ph) => [rad * Math.cos(t * turns * TAU + ph), -H / 2 + t * H, rad * Math.sin(t * turns * TAU + ph)];
    return build([
      [38, () => jit(pt(R(), 0), 0.16)],
      [38, () => jit(pt(R(), Math.PI), 0.16)],
      [24, () => { const k = Math.floor(R() * 14) / 13; return tube(pt(k, 0), pt(k, Math.PI), 0.05); }]
    ]);
  },

  medal() {
    const star = (k) => { const a = (k / 10) * TAU + Math.PI / 2, r = k % 2 ? 0.55 : 1.25; return [Math.cos(a) * r, Math.sin(a) * r - 0.25]; };
    return build([
      [34, () => ring(1.7, 0.13, "z", 0, -0.25, 0)],
      [30, () => { const k = Math.floor(R() * 10), a = star(k), b = star(k + 1), t = R(); return jit([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (R() - 0.5) * 0.25], 0.05); }],
      [18, () => { const k = Math.floor(R() * 10), a = star(k), t = Math.sqrt(R()), u = R(); const b = star(k + 1); const x = (a[0] + (b[0] - a[0]) * u) * t, y = (a[1] + 0.25 + (b[1] + 0.25 - a[1] - 0.25) * u) * t - 0.25; return [x, y, (R() - 0.5) * 0.2]; }],
      [18, () => { const s = R() < 0.5 ? 1 : -1, t = R(), w = (R() - 0.5) * 0.45; return [s * (0.25 + t * 0.75) + w, 1.45 + t * 1.05, (R() - 0.5) * 0.06]; }]
    ]);
  },

  ball() {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const pos = geo.attributes.position.array, edges = [];
    for (let i = 0; i < pos.length; i += 9) for (let e = 0; e < 3; e++) {
      const a = i + e * 3, b = i + ((e + 1) % 3) * 3;
      edges.push([[pos[a], pos[a + 1], pos[a + 2]], [pos[b], pos[b + 1], pos[b + 2]]]);
    }
    const R0 = 1.85;
    return build([
      [62, () => { const [a, b] = edges[Math.floor(R() * edges.length)], t = R(); const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; const l = Math.hypot(...p); return jit([p[0] / l * R0, p[1] / l * R0, p[2] / l * R0], 0.035); }],
      [38, () => { const d = onSphere(); const r = R0 * (0.97 + R() * 0.03); return [d[0] * r, d[1] * r, d[2] * r]; }]
    ]);
  },

  // a car wheel, for interests (cars)
  wheel() {
    return build([
      [44, () => { const u = R() * TAU, v = R() * TAU; const tread = 0.02 * Math.sign(Math.sin(u * 48)); const r = 0.42 + (Math.cos(v) > 0.3 ? tread : 0); const rr = 1.55 + r * Math.cos(v); return [rr * Math.cos(u), rr * Math.sin(u), r * Math.sin(v) * 1.15]; }],
      [12, () => ring(1.12, 0.06, "z")],
      [8, () => { const a = R() * TAU, d = Math.sqrt(R()) * 0.32; return [Math.cos(a) * d, Math.sin(a) * d, 0.1 + (R() - 0.5) * 0.06]; }],
      [36, () => { const k = Math.floor(R() * 10), side = k % 2 ? 0.09 : -0.09, a = (Math.floor(k / 2) / 5) * TAU; return tube([Math.cos(a + side) * 0.28, Math.sin(a + side) * 0.28, 0.08], [Math.cos(a + side * 2.2) * 1.1, Math.sin(a + side * 2.2) * 1.1, 0.0], 0.05); }]
    ]);
  },

  // a planet with an orbit, for contact (a signal beacon)
  beacon() {
    return build([
      [58, () => { const d = onSphere(); const band = Math.abs(Math.sin(Math.asin(d[1]) * 9)) < 0.35 ? 1 : 0.985; return [d[0] * 1.25 * band, d[1] * 1.25 * band, d[2] * 1.25 * band]; }],
      [28, () => { const p = ring(2.25, 0.05, "y"); const c = Math.cos(0.42), s = Math.sin(0.42); return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; }],
      [14, () => { const p = ring(2.85, 0.03, "y"); const c = Math.cos(-0.3), s = Math.sin(-0.3); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; }]
    ]);
  }
};

const LABELS = {
  rock: "Ice cluster", knot: "Torus knot", drone: "Quadcopter", lattice: "Lattice",
  helix: "Double helix", medal: "Medal", ball: "Match ball", wheel: "Wheel", beacon: "Beacon"
};

/* ---------------- renderer ---------------- */
function start() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance" });
  } catch (e) {
    document.documentElement.classList.add("no-webgl");
    return;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0.35, 10);

  const cache = {};
  const shape = (name) => cache[name] || (cache[name] = (SHAPES[name] || SHAPES.rock)());

  /* particles */
  const geo = new THREE.BufferGeometry();
  const posA = new THREE.BufferAttribute(new Float32Array(shape("rock")), 3);
  const posB = new THREE.BufferAttribute(new Float32Array(shape("rock")), 3);
  const rnd = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { const d = onSphere(); rnd[i * 4] = d[0]; rnd[i * 4 + 1] = d[1]; rnd[i * 4 + 2] = d[2]; rnd[i * 4 + 3] = R(); }
  geo.setAttribute("position", posA);
  geo.setAttribute("aB", posB);
  geo.setAttribute("aR", new THREE.BufferAttribute(rnd, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12);

  const uniforms = {
    uMix: { value: 0 }, uBlast: { value: 2.6 }, uTime: { value: 0 }, uIntro: { value: 1 },
    uSize: { value: small ? 2.1 : 1.85 }, uPx: { value: dpr },
    uTrail: { value: Array.from({ length: TRAIL }, () => new THREE.Vector2(9, 9)) },
    uTrailS: { value: new Array(TRAIL).fill(0) },
    uAspect: { value: 1 }, uSplit: { value: 1 },
    uC1: { value: new THREE.Color("#dbe3ea") }, uC2: { value: new THREE.Color("#8fd0ff") }, uHot: { value: 0 }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      #define TRAIL ${TRAIL}
      attribute vec3 aB; attribute vec4 aR;
      uniform float uMix, uBlast, uTime, uIntro, uSize, uPx, uHot, uAspect, uSplit;
      uniform vec2 uTrail[TRAIL];
      uniform float uTrailS[TRAIL];
      varying float vA; varying float vSeed; varying float vCut;
      void main() {
        // morph from shape A to shape B, each particle leaving at a slightly different time
        float sm = clamp((uMix - aR.w * 0.35) / 0.65, 0.0, 1.0);
        sm = sm * sm * sm * (sm * (sm * 6.0 - 15.0) + 10.0);
        vec3 p = mix(position, aB, sm);
        float blast = sin(3.14159265 * uMix);
        float b = blast * blast * uBlast + uIntro * 6.0 + uHot * 1.4;
        vec3 sw = vec3(sin(uTime * 0.7 + aR.w * 20.0 + p.y), cos(uTime * 0.6 + aR.w * 13.0 + p.z), sin(uTime * 0.5 + aR.w * 7.0 + p.x));
        p += aR.xyz * b * (0.9 + aR.w * 2.6) + sw * b * 0.3;
        p += 0.018 * vec3(sin(uTime * 1.3 + aR.w * 40.0), cos(uTime * 1.1 + aR.w * 30.0), sin(uTime * 0.9 + aR.w * 50.0));
        vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);

        // the mouse splits the particles: push them sideways away from its path on screen
        vec4 cp = projectionMatrix * mv;
        vec2 ndc = cp.xy / cp.w;
        vec2 asp = vec2(uAspect, 1.0);
        vec2 push = vec2(0.0);
        float best = 0.0;
        for (int k = 1; k < TRAIL; k++) {
          // distance to the line between two neighbouring trail points, so the cut is one clean channel
          vec2 a = uTrail[k - 1] * asp, b = uTrail[k] * asp, q = ndc * asp;
          vec2 ab = b - a;
          float h = clamp(dot(q - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
          vec2 dd = q - (a + ab * h);
          float s = mix(uTrailS[k - 1], uTrailS[k], h);
          float f = s * smoothstep(0.25, 0.0, length(dd));
          f *= f * (3.0 - 2.0 * f);
          push += normalize(dd + vec2(1e-5)) * f;
          best = max(best, f);
        }
        float pl = length(push);
        if (pl > 1.0) push /= pl;
        pl = max(best, min(pl, 1.0));
        mv.xy += push * (0.7 + aR.w * 0.9) * (-mv.z) * 0.14 * uSplit;
        mv.z += pl * (aR.w - 0.5) * 1.2 * uSplit;

        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPx * (0.55 + aR.w * 0.9) * (10.0 / -mv.z);
        vA = 0.3 + 0.7 * clamp(1.0 - (-mv.z - 7.5) / 6.0, 0.0, 1.0);
        vSeed = aR.w;
        vCut = pl * uSplit;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uC1, uC2; uniform float uHot;
      varying float vA; varying float vSeed; varying float vCut;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.0, d); a *= a;
        vec3 c = mix(uC1, uC2, max(step(0.93 - uHot * 0.5, vSeed), vCut * 0.8));
        gl_FragColor = vec4(c, a * vA * (0.72 + vCut * 0.4));
      }`
  });
  const points = new THREE.Points(geo, mat);
  const obj = new THREE.Group();
  obj.add(points);
  scene.add(obj);

  /* HUD platform: rings, ticks and a soft glow */
  const plat = new THREE.Group();
  plat.position.y = -2.75;
  const lineMat = (o) => new THREE.LineBasicMaterial({ color: 0xcfd8e0, transparent: true, opacity: o, depthWrite: false });
  const circle = (r, o, seg = 160) => {
    const g = new THREE.BufferGeometry().setFromPoints(Array.from({ length: seg }, (_, i) => new THREE.Vector3(Math.cos(i / seg * TAU) * r, 0, Math.sin(i / seg * TAU) * r)));
    return new THREE.LineLoop(g, lineMat(o));
  };
  plat.add(circle(2.4, 0.38), circle(2.65, 0.14), circle(3.55, 0.22), circle(4.6, 0.07));
  const ticks = [];
  for (let i = 0; i < 144; i++) {
    const a = (i / 144) * TAU, l = i % 12 === 0 ? 0.32 : i % 4 === 0 ? 0.18 : 0.09;
    ticks.push(new THREE.Vector3(Math.cos(a) * 2.95, 0, Math.sin(a) * 2.95), new THREE.Vector3(Math.cos(a) * (2.95 + l), 0, Math.sin(a) * (2.95 + l)));
  }
  const tickLines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ticks), lineMat(0.3));
  plat.add(tickLines);
  // dashed arc segments that spin the other way
  const arcs = new THREE.Group();
  for (let k = 0; k < 3; k++) {
    const pts = [];
    for (let i = 0; i <= 40; i++) { const a = k * TAU / 3 + (i / 40) * 1.1; pts.push(new THREE.Vector3(Math.cos(a) * 4.05, 0, Math.sin(a) * 4.05)); }
    arcs.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat(0.45)));
  }
  plat.add(arcs);
  const glowTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d"), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, "rgba(200,225,245,0.55)"); gr.addColorStop(0.35, "rgba(150,190,225,0.16)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2;
  plat.add(glow);
  scene.add(plat);

  /* dust drifting in the background */
  const DN = small ? 500 : 1100, dpos = new Float32Array(DN * 3);
  for (let i = 0; i < DN; i++) { dpos[i * 3] = (R() - 0.5) * 30; dpos[i * 3 + 1] = (R() - 0.5) * 18; dpos[i * 3 + 2] = -4 - R() * 14; }
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute("position", new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ color: 0x9aa6b2, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false }));
  scene.add(dust);

  /* ---------------- state from the page ---------------- */
  const shapesFor = () => (window.SITE_SCENE && window.SITE_SCENE.shapes) || ["rock"];
  let pair = [-1, -1];
  function setPair(i) {
    const list = shapesFor();
    const a = list[Math.min(i, list.length - 1)], b = list[Math.min(i + 1, list.length - 1)];
    if (pair[0] === a && pair[1] === b) return;
    posA.array.set(shape(a)); posA.needsUpdate = true;
    posB.array.set(shape(b)); posB.needsUpdate = true;
    pair = [a, b];
  }

  // build every section's shape ahead of time, one per idle moment, so nothing stutters mid-scroll
  (function prebuild() {
    const queue = [...new Set(shapesFor())].filter((n) => !cache[n]);
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 60));
    const next = () => { const n = queue.shift(); if (!n) return; shape(n); idle(next); };
    idle(next);
  })();

  const pts = document.getElementById("hud-pts");
  if (pts) pts.textContent = N.toLocaleString("en-US");

  /* ---------------- mouse wake ---------------- */
  // trail[0] follows the pointer; the rest are points it left behind, fading out
  const trail = Array.from({ length: TRAIL }, () => ({ x: 9, y: 9, s: 0 }));
  const ptr = { x: 9, y: 9, on: false, lastX: 9, lastY: 9 };
  let headS = 0, sampleT = 0;
  const toNdc = (e) => [(e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1];
  window.addEventListener("pointermove", (e) => {
    [ptr.x, ptr.y] = toNdc(e);
    if (!ptr.on) { ptr.lastX = ptr.x; ptr.lastY = ptr.y; }
    ptr.on = true;
  }, { passive: true });
  window.addEventListener("pointerdown", (e) => { [ptr.x, ptr.y] = toNdc(e); ptr.lastX = ptr.x; ptr.lastY = ptr.y; ptr.on = true; }, { passive: true });
  document.addEventListener("pointerleave", () => { ptr.on = false; });
  window.addEventListener("blur", () => { ptr.on = false; });

  function updateTrail(dt, enabled) {
    const fade = Math.exp(-dt / 0.42);
    for (let k = 1; k < TRAIL; k++) trail[k].s *= fade;
    // how fast the pointer moved since the last sample, in screen heights per second
    const dx = (ptr.x - ptr.lastX) * uniforms.uAspect.value, dy = ptr.y - ptr.lastY;
    const dist = Math.hypot(dx, dy);
    sampleT += dt;
    if (ptr.on && enabled && dist > 0.012 && sampleT > 0.016) {
      const speed = dist / sampleT;
      for (let k = TRAIL - 1; k > 1; k--) Object.assign(trail[k], trail[k - 1]);
      trail[1].x = ptr.x; trail[1].y = ptr.y; trail[1].s = Math.min(1, 0.45 + speed * 0.12);
      ptr.lastX = ptr.x; ptr.lastY = ptr.y; sampleT = 0;
    }
    headS += ((ptr.on && enabled ? 0.85 : 0) - headS) * (1 - Math.exp(-dt * 10));
    trail[0].x = ptr.x; trail[0].y = ptr.y; trail[0].s = headS;
    for (let k = 0; k < TRAIL; k++) { uniforms.uTrail.value[k].set(trail[k].x, trail[k].y); uniforms.uTrailS.value[k] = trail[k].s; }
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    uniforms.uAspect.value = w / h;
    camera.position.z = w / h < 0.8 ? 13.5 : w / h < 1.2 ? 11.5 : 10;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);

  /* ---------------- animation loop ---------------- */
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt);   // smooth, frame-rate independent follow
  let phase = 0, progress = 0, offX = 0, last = performance.now(), t0 = last, running = true, visible = true;
  const look = new THREE.Vector2(0, 0);
  document.addEventListener("visibilitychange", () => { visible = !document.hidden; if (visible) { last = performance.now(); requestAnimationFrame(frame); } });

  function frame(now) {
    if (!visible) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const st = window.SITE_SCENE || { i: 0, m: 0, progress: 0, sides: [0] };
    const paused = document.documentElement.classList.contains("still") || reduce;
    if (!paused) uniforms.uTime.value += dt;

    // follow the scroll position smoothly instead of jumping with each wheel tick
    const target = (st.i || 0) + (st.m || 0);
    phase += (target - phase) * (paused ? 1 : ease(4.5, dt));
    if (Math.abs(target - phase) < 0.0005) phase = target;
    progress += ((st.progress || 0) - progress) * (paused ? 1 : ease(3.5, dt));
    const i = Math.floor(phase + 1e-6), m = phase - i;

    setPair(i);
    uniforms.uMix.value = m;
    uniforms.uBlast.value = paused ? 0.4 : 2.6;
    const intro = Math.max(0, 1 - (now - t0) / 2000);
    uniforms.uIntro.value = paused ? 0 : intro * intro * intro;
    uniforms.uHot.value += ((document.documentElement.classList.contains("overdrive") ? 1 : 0) - uniforms.uHot.value) * ease(3, dt);

    // the object glides to the side opposite the text panel
    const sides = st.sides || [0];
    const sA = sides[Math.min(i, sides.length - 1)] || 0, sB = sides[Math.min(i + 1, sides.length - 1)] || 0;
    const sm = m * m * (3 - 2 * m);
    const side = small ? 0 : sA + (sB - sA) * sm;
    offX += (side * 2.35 - offX) * ease(3.2, dt);
    obj.position.x = offX;
    plat.position.x = offX;

    look.lerp(new THREE.Vector2(ptr.on ? ptr.x : 0, ptr.on ? ptr.y : 0), ease(2.5, dt));
    obj.rotation.y = (paused ? 0 : uniforms.uTime.value * 0.12) + progress * TAU * 1.5 + look.x * 0.25;
    obj.rotation.x = 0.12 - look.y * 0.15;
    plat.rotation.y = paused ? 0 : uniforms.uTime.value * 0.05;
    arcs.rotation.y = -(paused ? 0 : uniforms.uTime.value * 0.22);
    camera.position.x = look.x * 0.35; camera.position.y = 0.35 + look.y * 0.2;
    camera.lookAt(offX * 0.35, -0.15, 0);
    dust.position.y = progress * 6;

    updateTrail(dt, !paused);
    uniforms.uSplit.value = 1;

    renderer.render(scene, camera);
    if (running) requestAnimationFrame(frame);
  }
  window.__scene = { renderer, scene, camera, uniforms, frame, trail, ptr, stop() { running = false; } };
  document.documentElement.classList.add("scene-on");
  requestAnimationFrame(frame);
}

const go = () => { try { start(); } catch (e) { console.error(e); document.documentElement.classList.add("no-webgl"); } };
if (window.SITE_SCENE) go(); else window.addEventListener("site:ready", go, { once: true });
