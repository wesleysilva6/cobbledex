// Renderizador por software para os ícones dos Pokémon (projeção ortográfica, z-buffer,
// textura sem filtro como no Minecraft, sombreamento simples). Sem dependências.
import { posedVertices, mat } from "../../assets/js/model-core.js";

/**
 * @param model   modelo compilado (compileGeo)
 * @param tex     { width, height, data } RGBA
 * @param pose    pose (animate) opcional
 * @param size    tamanho final em px (quadrado)
 */
export function renderIcon(model, tex, { pose = {}, size = 160, yaw = -35, pitch = 12, hidden = new Set(), ss = 3 } = {}) {
  const S = size * ss;
  const verts = posedVertices(model, pose);
  // câmera: gira o modelo (yaw em Y, pitch em X); olhamos de +Z para -Z
  const cam = mat.mul(mat.rx(pitch * Math.PI / 180), mat.ry(yaw * Math.PI / 180));
  const n = model.quads.length;
  const P = new Float32Array(n * 12);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    if (hidden.has(model.quads[i].b)) continue;
    for (let k = 0; k < 4; k++) {
      const v = mat.apply(cam, [verts[i * 12 + k * 3], verts[i * 12 + k * 3 + 1], verts[i * 12 + k * 3 + 2]]);
      P[i * 12 + k * 3] = v[0]; P[i * 12 + k * 3 + 1] = v[1]; P[i * 12 + k * 3 + 2] = v[2];
      if (v[0] < minX) minX = v[0]; if (v[0] > maxX) maxX = v[0];
      if (v[1] < minY) minY = v[1]; if (v[1] > maxY) maxY = v[1];
    }
  }
  if (!isFinite(minX)) return null;
  const margin = 0.06;
  const scale = (S * (1 - margin * 2)) / Math.max(maxX - minX, maxY - minY, 1e-3);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const sx = (x) => S / 2 + (x - cx) * scale;
  const sy = (y) => S / 2 - (y - cy) * scale; // y para baixo na imagem

  const color = new Float32Array(S * S * 4);
  const zbuf = new Float32Array(S * S).fill(-Infinity);
  const light = norm([-0.35, 0.8, 0.55]);
  const tw = tex.width, th = tex.height, td = tex.data;

  for (let i = 0; i < n; i++) {
    if (hidden.has(model.quads[i].b)) continue;
    const q = model.quads[i];
    const pts = [0, 1, 2, 3].map((k) => [P[i * 12 + k * 3], P[i * 12 + k * 3 + 1], P[i * 12 + k * 3 + 2]]);
    const nrm = norm(cross(sub(pts[1], pts[0]), sub(pts[3], pts[0])));
    if (!isFinite(nrm[0])) continue;
    const shade = 0.55 + 0.45 * Math.max(0, dot(nrm, light)) + 0.1 * Math.abs(nrm[2]);
    const scr = pts.map((p) => [sx(p[0]), sy(p[1]), p[2]]);
    for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) tri(scr[a], scr[b], scr[c], q.uv[a], q.uv[b], q.uv[c], shade);
  }

  function tri(A, B, C, ua, ub, uc, shade) {
    const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(S - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
    const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(S - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
    const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (Math.abs(area) < 1e-9) return;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((B[0] - px) * (C[1] - py) - (B[1] - py) * (C[0] - px)) / area;
        const w1 = ((C[0] - px) * (A[1] - py) - (C[1] - py) * (A[0] - px)) / area;
        const w2 = 1 - w0 - w1;
        if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
        const z = w0 * A[2] + w1 * B[2] + w2 * C[2];
        const idx = y * S + x;
        if (z <= zbuf[idx]) continue;
        const u = w0 * ua[0] + w1 * ub[0] + w2 * uc[0], v = w0 * ua[1] + w1 * ub[1] + w2 * uc[1];
        const tx = Math.min(tw - 1, Math.max(0, Math.floor(u * tw))), ty = Math.min(th - 1, Math.max(0, Math.floor(v * th)));
        const t = (ty * tw + tx) * 4;
        const alpha = td[t + 3];
        if (alpha < 128) continue;
        zbuf[idx] = z;
        const o = idx * 4;
        color[o] = td[t] * shade; color[o + 1] = td[t + 1] * shade; color[o + 2] = td[t + 2] * shade; color[o + 3] = 255;
      }
    }
  }

  // reduz (antisserrilhado por média)
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) {
      const o = ((y * ss + j) * S + (x * ss + i)) * 4;
      const al = color[o + 3];
      r += color[o] * al; g += color[o + 1] * al; b += color[o + 2] * al; a += al;
    }
    const o = (y * size + x) * 4;
    if (a > 0) { out[o] = Math.min(255, r / a); out[o + 1] = Math.min(255, g / a); out[o + 2] = Math.min(255, b / a); }
    out[o + 3] = a / (ss * ss);
  }
  return { width: size, height: size, data: out };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
