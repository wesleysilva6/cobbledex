// Contas da roleta (sem React): lista com peso e sorteio proporcional ao peso.

export type Weighted = { label: string; w: number };
export const MAX_WEIGHT = 20;

/** Uma opção por linha; "Pizza *3" vale 3 vezes (peso de 1 a 20; "*0" tira da roleta). */
export function parseItems(text: string, max = 200): Weighted[] {
  const out: Weighted[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^(.*\S)\s*\*\s*(\d{1,3})$/);
    const label = m ? m[1].trim() : line;
    const w = m ? Math.min(MAX_WEIGHT, +m[2]) : 1;
    if (w > 0 && label) out.push({ label, w });
    if (out.length >= max) break;
  }
  return out;
}

/** Índice sorteado com chance proporcional ao peso. `rnd(n)` devolve um inteiro uniforme em [0, n). */
export function pickIndex(weights: number[], rnd: (n: number) => number): number {
  const ws = weights.map((w) => Math.max(0, Math.round(w || 0)));
  const total = ws.reduce((a, b) => a + b, 0);
  if (!total) return -1;
  let r = rnd(total);
  for (let i = 0; i < ws.length; i++) { if (r < ws[i]) return i; r -= ws[i]; }
  return ws.length - 1;
}

/** Ângulo inicial e tamanho (em graus) de cada fatia, proporcional ao peso. */
export function sliceAngles(weights: number[]): { start: number; size: number }[] {
  const ws = weights.map((w) => Math.max(0.0001, w || 1));
  const total = ws.reduce((a, b) => a + b, 0);
  let acc = 0;
  return ws.map((w) => { const size = (w / total) * 360; const s = { start: acc, size }; acc += size; return s; });
}

/** Chance (0–1) de cada peso. */
export const chances = (weights: number[]) => { const t = weights.reduce((a, b) => a + b, 0) || 1; return weights.map((w) => w / t); };
