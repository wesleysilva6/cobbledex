// Núcleo dos modelos Bedrock (formato usado pelo Cobblemon). Usado pelo script de build
// (para renderizar os ícones) e pelo navegador (visualizador 3D). Sem dependências.
//
// Convenções iguais às do Blockbench: o eixo X do Bedrock é espelhado, então posições têm X
// negado e rotações de bone têm X e Y negados.

const DEG = Math.PI / 180;

// ------------------------------------------------------------------ matrizes 4x4 (coluna-maior)
export const mat = {
  ident: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  trans: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
  scale: (x, y, z) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1],
  rx(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
  ry(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; },
  rz(a) { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
  /** Rotação Euler ZYX (igual ao Blockbench): aplica X, depois Y, depois Z. Ângulos em graus. */
  euler(x, y, z) { return mat.mul(mat.rz(z * DEG), mat.mul(mat.ry(y * DEG), mat.rx(x * DEG))); },
  apply(m, [x, y, z]) {
    return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
  },
  dir(m, [x, y, z]) { return [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z]; },
};

/** Rotação em torno de um pivô (coordenadas já no espaço do Blockbench). */
const aroundPivot = (p, r) => mat.mul(mat.trans(p[0], p[1], p[2]), mat.mul(mat.euler(r[0], r[1], r[2]), mat.trans(-p[0], -p[1], -p[2])));

// ------------------------------------------------------------------ geometria
/**
 * Converte um .geo.json em um modelo compacto:
 *   { tw, th, bones: [{ n, p, pv, r }], quads: [{ b, v: [[x,y,z]×4], uv: [[u,v]×4] }] }
 * As posições dos quads já estão no espaço do modelo (rotação do cubo aplicada), sem a pose dos bones.
 */
export function compileGeo(geoJson) {
  const g = (geoJson["minecraft:geometry"] || [])[0];
  if (!g) throw new Error("geometria vazia");
  const tw = g.description?.texture_width || 64, th = g.description?.texture_height || 64;
  const names = new Map();
  const bones = (g.bones || []).map((b, i) => {
    names.set(b.name, i);
    const pv = b.pivot || [0, 0, 0];
    const r = b.rotation || [0, 0, 0];
    return { n: b.name, parent: b.parent, pv: [-pv[0], pv[1], pv[2]], r: [-r[0], -r[1], r[2]], mirror: !!b.mirror, cubes: b.cubes || [] };
  });
  const quads = [];
  bones.forEach((bone, bi) => {
    bone.p = bone.parent != null && names.has(bone.parent) ? names.get(bone.parent) : -1;
    for (const c of bone.cubes) {
      if (!c.size || !c.origin) continue;
      const mirror = c.mirror ?? bone.mirror;
      const inf = c.inflate || 0;
      const [sx, sy, sz] = c.size;
      // de origem Bedrock para "from/to" do Blockbench (X espelhado)
      const from = [-(c.origin[0] + sx) - inf, c.origin[1] - inf, c.origin[2] - inf];
      const to = [-c.origin[0] + inf, c.origin[1] + sy + inf, c.origin[2] + sz + inf];
      let cm = null;
      if (c.rotation) {
        const cp = c.pivot || [0, 0, 0];
        cm = aroundPivot([-cp[0], cp[1], cp[2]], [-c.rotation[0], -c.rotation[1], c.rotation[2]]);
      }
      for (const f of boxFaces(from, to, c.uv, [sx, sy, sz], mirror)) {
        if (cm) f.v = f.v.map((p) => mat.apply(cm, p));
        f.b = bi;
        f.uv = f.uv.map(([u, v]) => [u / tw, v / th]);
        quads.push(f);
      }
    }
  });
  return { tw, th, bones: bones.map(({ n, p, pv, r }) => ({ n, p, pv, r })), quads };
}

/** Faces de um cubo com UV em caixa (layout padrão do Minecraft/Blockbench). */
function boxFaces(a, b, uvIn, size, mirror) {
  if (!Array.isArray(uvIn)) uvIn = [0, 0]; // UV por face não é usado pelo Cobblemon
  const [u, v] = uvIn;
  const [sx, sy, sz] = size.map((n) => Math.floor(n));
  const [x0, y0, z0] = a, [x1, y1, z1] = b;
  // retângulo [u1,v1,u2,v2] de cada face
  const R = {
    east: [u, v + sz, u + sz, v + sz + sy],
    north: [u + sz, v + sz, u + sz + sx, v + sz + sy],
    west: [u + sz + sx, v + sz, u + sz + sx + sz, v + sz + sy],
    south: [u + sz + sx + sz, v + sz, u + sz + sx + sz + sx, v + sz + sy],
    up: [u + sz + sx, v + sz, u + sz, v],
    down: [u + sz + sx + sx, v, u + sz + sx, v + sz],
  };
  if (mirror) {
    for (const k of Object.keys(R)) { const r = R[k]; R[k] = [r[2], r[1], r[0], r[3]]; }
    [R.east, R.west] = [R.west, R.east];
  }
  // vértices em ordem: canto sup-esq, sup-dir, inf-dir, inf-esq (vistos de fora)
  const faces = [
    { k: "north", v: [[x1, y1, z0], [x0, y1, z0], [x0, y0, z0], [x1, y0, z0]] },
    { k: "south", v: [[x0, y1, z1], [x1, y1, z1], [x1, y0, z1], [x0, y0, z1]] },
    { k: "east", v: [[x1, y1, z1], [x1, y1, z0], [x1, y0, z0], [x1, y0, z1]] },
    { k: "west", v: [[x0, y1, z0], [x0, y1, z1], [x0, y0, z1], [x0, y0, z0]] },
    { k: "up", v: [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]] },
    { k: "down", v: [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]] },
  ];
  return faces.map(({ k, v }) => {
    const [u1, v1, u2, v2] = R[k];
    return { v, uv: [[u1, v1], [u2, v1], [u2, v2], [u1, v2]] };
  });
}

// ------------------------------------------------------------------ Molang (subconjunto)
const molangCache = new Map();
/** Compila uma expressão Molang em função (q) => número. Trigonometria em graus, como no Bedrock. */
export function molang(expr) {
  if (typeof expr === "number") return () => expr;
  const src = String(expr).trim();
  if (molangCache.has(src)) return molangCache.get(src);
  let js = src.toLowerCase()
    .replace(/\breturn\b/g, "")
    .replace(/;\s*$/, "")
    .replace(/\b(query|q)\.([a-z_]+)/g, (_, __, n) => `Q.${n}`)
    .replace(/\b(variable|v|temp|t|context|c)\.([a-z_]+)/g, "0")
    .replace(/\bmath\.([a-z_]+)/g, (_, n) => `M.${n}`);
  if (/[^\w\s.+\-*/%()<>=!&|?:,]/.test(js) || /[;{}\[\]]/.test(js)) js = "0";
  let fn;
  try {
    const f = new Function("Q", "M", `return (${js || 0});`);
    fn = (q) => { try { const r = f(q, MATH); return Number.isFinite(r) ? r : 0; } catch { return 0; } };
  } catch { fn = () => 0; }
  molangCache.set(src, fn);
  return fn;
}
const MATH = {
  sin: (d) => Math.sin(d * DEG), cos: (d) => Math.cos(d * DEG), abs: Math.abs, floor: Math.floor, ceil: Math.ceil,
  round: Math.round, trunc: Math.trunc, sqrt: Math.sqrt, pow: Math.pow, exp: Math.exp, ln: Math.log,
  min: Math.min, max: Math.max, mod: (a, b) => a % b, pi: Math.PI,
  clamp: (v, a, b) => Math.min(Math.max(v, a), b), lerp: (a, b, t) => a + (b - a) * t,
  lerprotate: (a, b, t) => a + (b - a) * t, asin: (x) => Math.asin(x) / DEG, acos: (x) => Math.acos(x) / DEG,
  atan: (x) => Math.atan(x) / DEG, atan2: (y, x) => Math.atan2(y, x) / DEG, random: () => 0.5, random_integer: (a) => a,
  die_roll: () => 0, hermite_blend: (t) => 3 * t * t - 2 * t * t * t, sign: Math.sign,
};

// ------------------------------------------------------------------ animação
const vec3 = (v, q) => (Array.isArray(v) ? v.map((x) => molang(x)(q)) : typeof v === "object" && v ? null : [molang(v)(q), molang(v)(q), molang(v)(q)]);

function channel(ch, t, q, len, loop) {
  if (ch == null) return null;
  if (Array.isArray(ch) || typeof ch !== "object") return vec3(ch, q);
  // keyframes { "0.0": [...], "0.5": {pre, post, lerp_mode} }
  const keys = Object.keys(ch).map(Number).sort((a, b) => a - b);
  if (!keys.length) return null;
  const val = (k) => {
    const raw = ch[Object.keys(ch).find((x) => Number(x) === k)];
    const v = Array.isArray(raw) || typeof raw !== "object" ? raw : raw.post ?? raw.pre;
    return vec3(v, q);
  };
  let tt = t;
  if (loop && len > 0) tt = t % len;
  if (tt <= keys[0]) return val(keys[0]);
  if (tt >= keys[keys.length - 1]) return val(keys[keys.length - 1]);
  for (let i = 0; i < keys.length - 1; i++) {
    if (tt >= keys[i] && tt <= keys[i + 1]) {
      const a = val(keys[i]), b = val(keys[i + 1]);
      const f = (tt - keys[i]) / (keys[i + 1] - keys[i] || 1);
      return a.map((x, j) => x + (b[j] - x) * f);
    }
  }
  return null;
}

/** Pose de uma animação no tempo t (segundos): { bone: { r:[x,y,z], p:[x,y,z], s:[x,y,z] } }. */
export function animate(anim, t) {
  const out = {};
  if (!anim?.bones) return out;
  const q = { anim_time: t, life_time: t, time_of_day: 0.25, modified_distance_moved: 0, is_on_ground: 1, ground_speed: 0, delta_time: 0.05 };
  const len = anim.animation_length || 0;
  const loop = anim.loop === true || anim.loop === "loop";
  for (const [name, b] of Object.entries(anim.bones)) {
    const r = channel(b.rotation, t, q, len, loop);
    const p = channel(b.position, t, q, len, loop);
    const s = channel(b.scale, t, q, len, loop);
    out[name.toLowerCase()] = { r, p, s };
  }
  return out;
}

/** Matrizes de mundo de cada bone para uma pose. */
export function boneMatrices(model, pose = {}) {
  const mats = new Array(model.bones.length);
  model.bones.forEach((b, i) => {
    const a = pose[b.n.toLowerCase()] || {};
    const r = a.r ? [b.r[0] - a.r[0], b.r[1] - a.r[1], b.r[2] + a.r[2]] : b.r;
    let m = aroundPivot(b.pv, r);
    if (a.s) m = mat.mul(mat.trans(b.pv[0], b.pv[1], b.pv[2]), mat.mul(mat.scale(a.s[0], a.s[1], a.s[2]), mat.mul(mat.trans(-b.pv[0], -b.pv[1], -b.pv[2]), m)));
    if (a.p) m = mat.mul(mat.trans(-a.p[0], a.p[1], a.p[2]), m);
    mats[i] = b.p >= 0 ? mat.mul(mats[b.p], m) : m;
  });
  return mats;
}

/** Vértices posados: Float32Array com 4 vértices × 3 coords por quad. */
export function posedVertices(model, pose) {
  const mats = boneMatrices(model, pose);
  const out = new Float32Array(model.quads.length * 12);
  model.quads.forEach((q, i) => {
    const m = mats[q.b];
    for (let k = 0; k < 4; k++) {
      const p = mat.apply(m, q.v[k]);
      out[i * 12 + k * 3] = p[0]; out[i * 12 + k * 3 + 1] = p[1]; out[i * 12 + k * 3 + 2] = p[2];
    }
  });
  return out;
}

/** Bones escondidos por padrão (Cobblemon usa nomes assim para itens/efeitos opcionais). */
export function hiddenBones(model, keep = []) {
  const hide = new Set();
  model.bones.forEach((b, i) => {
    const n = b.n.toLowerCase();
    const parentHidden = b.p >= 0 && hide.has(b.p);
    if (parentHidden || (/(^|_)(held_item|item|hat|saddle|shiny_|sleep|zzz|effect|particle|beam|emissive_.*off)/.test(n) && !keep.includes(n))) hide.add(i);
  });
  return hide;
}
