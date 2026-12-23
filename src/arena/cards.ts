// Imagens para compartilhar (PNG desenhado em <canvas>): partida, chave, tabelas, draft, hall da fama,
// estatísticas, cartão do treinador, confronto direto e bolão. Cada uma tem uma legenda pronta para o WhatsApp/Discord.
import { tr, locale } from "../lib/i18n";
import { iconSrc, typeName } from "../lib/ui";
import type { Mon } from "../lib/data";
import { W, H, C, DISPLAY, BODY, MONO, setup, toBlob, background, fit, fitText, crown, avatar, roundRect, footer, loadImg, typeColor, today, type Person } from "./share";
import { typeSvg } from "../lib/typeicons";
import type { Recap, Match, Trainer, Tournament, Standing, Rivalry, TypeRate, PredRow, Medals, DraftView, DraftMode, Side, RankRow, Streak, Challenge } from "./api";

type ById = Record<string, Trainer>;
type Dex = Record<string, Mon>;
const TEAL = "#3fd0b2";

const fmtDay = (iso?: string | null) => (iso ? new Date(iso.length === 10 ? iso + "T12:00" : iso) : new Date()).toLocaleDateString(locale, { day: "2-digit", month: "long", year: "numeric" });
const photos = (people: (Person | undefined)[]) => Promise.all(people.map((p) => loadImg(p?.photo_url ?? null)));
const monImgs = (ids: string[], dex: Dex) => Promise.all(ids.map((id) => (dex[id] ? loadImg(iconSrc(dex[id])) : Promise.resolve(null))));
/** Fotos de vários treinadores, por id. */
async function photoMap(ids: (string | null | undefined)[], byId: ById) {
  const uniq = [...new Set(ids.filter(Boolean) as string[])];
  const imgs = await photos(uniq.map((id) => byId[id]));
  return Object.fromEntries(uniq.map((id, i) => [id, imgs[i]])) as Record<string, HTMLImageElement | null>;
}

function header(ctx: CanvasRenderingContext2D, kicker: string, title: string, color = C.gold, y = 104) {
  const w = ctx.canvas.width;
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "center";
  ctx.fillStyle = color; fitText(ctx, kicker.toUpperCase(), w / 2, y, w - 160, 700, 24, MONO, 16);
  ctx.fillStyle = C.text; fitText(ctx, title, w / 2, y + 86, w - 140, 800, 76, DISPLAY);
}

function drawMon(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, p: Mon | undefined, x: number, y: number, size: number, dim = false) {
  ctx.save();
  roundRect(ctx, x, y, size, size, size * 0.22, "#1b2333", C.line);
  if (img) {
    ctx.imageSmoothingEnabled = !!p?.icon; // sprites em pixel ficam nítidos
    if (dim) { ctx.globalAlpha = 0.4; ctx.filter = "grayscale(1)"; }
    const pad = size * 0.08;
    ctx.drawImage(img, x + pad, y + pad, size - 2 * pad, size - 2 * pad);
  }
  ctx.restore();
  if (dim) { // risco vermelho de "banido"
    ctx.save(); ctx.strokeStyle = "#ff5a4ecc"; ctx.lineWidth = Math.max(3, size * 0.05); ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x + size * 0.2, y + size * 0.2); ctx.lineTo(x + size * 0.8, y + size * 0.8); ctx.stroke(); ctx.restore();
  }
}

/** Grade de ícones centrada em cx (até `perRow` por linha). Devolve a altura usada. */
function monGrid(ctx: CanvasRenderingContext2D, ids: string[], imgs: (HTMLImageElement | null)[], dex: Dex, cx: number, y: number, size: number, perRow = 3, dim = false) {
  const gap = Math.round(size * 0.12);
  ids.forEach((id, i) => {
    const row = Math.floor(i / perRow), inRow = Math.min(perRow, ids.length - row * perRow), col = i % perRow;
    const rowW = inRow * size + (inRow - 1) * gap;
    drawMon(ctx, imgs[i], dex[id], cx - rowW / 2 + col * (size + gap), y + row * (size + gap), size, dim);
  });
  return ids.length ? Math.ceil(ids.length / perRow) * (size + gap) - gap : 0;
}

function pill(ctx: CanvasRenderingContext2D, label: string, cx: number, cy: number, fg: string, bg: string, border?: string, size = 22) {
  ctx.font = `700 ${size}px ${MONO}`;
  const w = ctx.measureText(label).width + size * 1.8, h = size * 1.9;
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2, bg, border);
  ctx.fillStyle = fg; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(label, cx, cy + 1);
}

function typePills(ctx: CanvasRenderingContext2D, types: string[], cx: number, cy: number) {
  ctx.font = `700 24px ${MONO}`;
  const labels = types.map((tp) => typeName(tp).toUpperCase());
  const widths = labels.map((l) => ctx.measureText(l).width + 40);
  let x = cx - (widths.reduce((a, b) => a + b, 0) + (labels.length - 1) * 12) / 2;
  labels.forEach((l, k) => {
    roundRect(ctx, x, cy - 22, widths[k], 44, 22, typeColor(types[k]));
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(l, x + widths[k] / 2, cy + 1);
    x += widths[k] + 12;
  });
}

function sectionTitle(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  ctx.fillStyle = C.muted; ctx.font = `700 22px ${MONO}`; ctx.fillText(text.toUpperCase(), x, y);
}

const link = (path: string) => `${location.origin}${path}`;
/** "1 palpite" / "3 palpites" (pt e en). */
export const pl = (n: number, pt: [string, string], en: [string, string]) => `${n} ${tr(pt, en)[n === 1 ? 0 : 1]}`;

// ================================================================== partida
export type MatchCardInput = { tName: string; bestOf: number; m: Match; byId: ById; teams: Record<Side, string[]>; dex: Dex; label: string; formatName?: string };
export async function matchImage(o: MatchCardInput): Promise<Blob> {
  const A = o.m.a_id ? o.byId[o.m.a_id] : undefined, B = o.m.b_id ? o.byId[o.m.b_id] : undefined;
  if (!A || !B || !o.m.winner_id) throw new Error(tr("Essa partida ainda não tem resultado.", "This match has no result yet."));
  const { cv, ctx } = await setup();
  const win: Side = o.m.winner_id === A.id ? "a" : "b";
  const winner = win === "a" ? A : B;
  const ta = o.teams.a.slice(0, 6), tb = o.teams.b.slice(0, 6);
  const [[pa, pb], ia, ib] = await Promise.all([photos([A, B]), monImgs(ta, o.dex), monImgs(tb, o.dex)]);
  background(ctx, typeColor(winner.types[0]) + "40");
  header(ctx, o.tName, o.label, C.text2);

  const cy = ta.length || tb.length ? 470 : 610, r = 140, xs: Record<Side, number> = { a: 270, b: W - 270 };
  for (const s of ["a", "b"] as Side[]) {
    const p = s === "a" ? A : B, won = s === win, x = xs[s];
    ctx.save();
    if (!won) ctx.globalAlpha = 0.6;
    if (won) crown(ctx, x, cy - r - 50, 70);
    avatar(ctx, p, s === "a" ? pa : pb, x, cy, r, won ? C.gold : undefined);
    ctx.restore();
    ctx.fillStyle = won ? C.text : C.text2; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    fitText(ctx, p.name, x, cy + r + 74, 400, 800, 52, DISPLAY);
    if (won) pill(ctx, o.m.walkover ? tr("VENCEU POR W.O.", "WON BY WALKOVER") : tr("VENCEU", "WINNER"), x, cy + r + 120, C.gold, "#f7c54826", "#f7c54888");
  }
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (o.m.walkover) { ctx.fillStyle = C.gold; ctx.font = `800 92px ${DISPLAY}`; ctx.fillText("W.O.", W / 2, cy); }
  else if (o.bestOf > 1) {
    ctx.font = `800 128px ${DISPLAY}`;
    ctx.fillStyle = win === "a" ? C.text : C.text2; ctx.fillText(String(o.m.a_score), W / 2 - 78, cy);
    ctx.fillStyle = win === "b" ? C.text : C.text2; ctx.fillText(String(o.m.b_score), W / 2 + 78, cy);
    ctx.fillStyle = C.muted; ctx.font = `700 54px ${DISPLAY}`; ctx.fillText("×", W / 2, cy);
  } else { ctx.fillStyle = C.accent; ctx.font = `800 72px ${DISPLAY}`; ctx.fillText("VS", W / 2, cy); }

  const ty = cy + r + 180;
  if (ta.length || tb.length) {
    sectionTitle(ctx, tr("Times", "Teams"), 64, ty - 18);
    monGrid(ctx, ta, ia, o.dex, xs.a, ty, 104);
    monGrid(ctx, tb, ib, o.dex, xs.b, ty, 104);
  }
  footer(ctx, [o.formatName, fmtDay(o.m.played_at)].filter(Boolean).join(" · "));
  return toBlob(cv);
}
export function matchCaption(o: Pick<MatchCardInput, "tName" | "bestOf" | "m" | "byId" | "label">, tid: string) {
  const w = o.byId[o.m.winner_id || ""], l = o.byId[(o.m.winner_id === o.m.a_id ? o.m.b_id : o.m.a_id) || ""];
  const ws = o.m.winner_id === o.m.a_id ? o.m.a_score : o.m.b_score, ls = o.m.winner_id === o.m.a_id ? o.m.b_score : o.m.a_score;
  const line = o.m.walkover ? tr(`🏳️ ${w?.name} venceu ${l?.name} por W.O.`, `🏳️ ${w?.name} beat ${l?.name} by walkover`)
    : tr(`⚔️ ${w?.name} venceu ${l?.name}${o.bestOf > 1 ? ` por ${ws} a ${ls}` : ""}!`, `⚔️ ${w?.name} beat ${l?.name}${o.bestOf > 1 ? ` ${ws}–${ls}` : ""}!`);
  return [line, `🏆 ${o.tName} · ${o.label}`, "", link(`/tournament/${tid}`)].join("\n");
}

// ================================================================== chave do mata-mata
export async function bracketImage(o: { tName: string; matches: Match[]; byId: ById; title: string; roundName: (r: number, R: number) => string; bestOf: number }): Promise<Blob> {
  const R = Math.max(1, ...o.matches.map((m) => m.round));
  const third = o.matches.find((m) => m.round === R && m.slot === 1);
  const rounds = Array.from({ length: R }, (_, i) => o.matches.filter((m) => m.round === i + 1 && !(m.round === R && m.slot === 1)));
  const n1 = Math.max(1, ...rounds.map((ms, i) => (Math.max(0, ...ms.map((m) => m.slot)) + 1) * 2 ** i));
  const colW = 300, gap = 64, boxH = 96, slotH = 122, top = 290;
  const width = Math.max(W, 128 + R * colW + (R - 1) * gap);
  const bodyH = n1 * slotH;
  const height = Math.max(900, top + bodyH + (third ? 200 : 30) + 130);
  const { cv, ctx } = await setup(width, height);
  const pics = await photoMap(o.matches.flatMap((m) => [m.a_id, m.b_id]), o.byId);
  background(ctx, "#f7c5482a");
  header(ctx, o.tName, o.title);
  const x0 = (width - (R * colW + (R - 1) * gap)) / 2;

  const box = (m: Match, x: number, y: number, final: boolean) => {
    roundRect(ctx, x, y, colW, boxH, 14, C.panel, final && m.winner_id ? "#f7c548aa" : C.line);
    ([[m.a_id, m.a_score], [m.b_id, m.b_score]] as const).forEach(([id, score], k) => {
      const ry = y + k * (boxH / 2), mid = ry + boxH / 4;
      if (k) { ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 10, ry); ctx.lineTo(x + colW - 10, ry); ctx.stroke(); }
      const t = id ? o.byId[id] : undefined;
      const win = !!m.winner_id && m.winner_id === id, lose = !!m.winner_id && !!id && !win;
      if (win) roundRect(ctx, x + 2, ry + 8, 4, boxH / 2 - 16, 2, C.gold);
      ctx.textBaseline = "middle"; ctx.textAlign = "left";
      if (t) {
        ctx.save(); if (lose) ctx.globalAlpha = 0.55;
        avatar(ctx, t, pics[t.id] ?? null, x + 30, mid, 15);
        ctx.restore();
        ctx.fillStyle = win ? C.text : lose ? C.muted : C.text2;
        fitText(ctx, t.name, x + 56, mid, colW - 120, win ? 700 : 600, 23, BODY, 16);
      } else { ctx.fillStyle = C.muted; ctx.font = `italic 500 21px ${BODY}`; ctx.fillText(m.is_bye ? tr("folga", "bye") : tr("a definir", "TBD"), x + 18, mid); }
      if (m.winner_id && !m.is_bye && t) {
        ctx.textAlign = "right"; ctx.font = `700 ${m.walkover ? 17 : 24}px ${MONO}`;
        ctx.fillStyle = win ? (m.walkover ? C.gold : TEAL) : C.muted;
        ctx.fillText(m.walkover ? (win ? "W.O." : "") : String(score), x + colW - 16, mid);
      }
    });
  };

  rounds.forEach((ms, i) => {
    const x = x0 + i * (colW + gap);
    ctx.fillStyle = i === R - 1 ? C.gold : C.muted; ctx.font = `700 20px ${MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillText(o.roundName(i + 1, R).toUpperCase(), x + colW / 2, top - 28);
    for (const m of ms) {
      const span = slotH * 2 ** i, cy = top + span * (m.slot + 0.5);
      if (i < R - 1) {
        const nx = x + colW, ny = top + slotH * 2 ** (i + 1) * (Math.floor(m.slot / 2) + 0.5);
        ctx.strokeStyle = "#3a4664"; ctx.lineWidth = 3; ctx.beginPath();
        ctx.moveTo(nx, cy); ctx.lineTo(nx + gap / 2, cy); ctx.lineTo(nx + gap / 2, ny); ctx.lineTo(nx + gap, ny); ctx.stroke();
      }
      box(m, x, cy - boxH / 2, i === R - 1);
      if (i === R - 1 && m.winner_id) crown(ctx, x + colW / 2, cy - boxH / 2 - 26, 36);
    }
  });
  if (third) {
    const x = x0 + (R - 1) * (colW + gap), y = top + bodyH + 70;
    ctx.fillStyle = C.bronze; ctx.font = `700 20px ${MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillText(tr("3º LUGAR", "3RD PLACE"), x + colW / 2, y - 16);
    box(third, x, y, false);
  }
  footer(ctx, today());
  return toBlob(cv);
}

// ================================================================== tabelas (pontos corridos e grupos)
export async function tableImage(o: { kicker: string; title: string; groups: { name?: string; rows: Standing[]; q?: number }[]; byId: ById; showDiff: boolean }): Promise<Blob> {
  const multi = o.groups.length > 1;
  const rowH = multi ? 60 : 74, cols = multi ? 2 : 1, gapX = 28;
  const colW = (W - 128 - (cols - 1) * gapX) / cols;
  const blockH = (g: { rows: Standing[] }) => (multi ? 58 : 0) + 44 + g.rows.length * rowH + 34;
  const colsH = Array.from({ length: cols }, (_, c) => o.groups.filter((_, i) => i % cols === c).reduce((s, g) => s + blockH(g), 0));
  const top = 270;
  const height = Math.max(H * (multi ? 0.8 : 0.7), top + Math.max(...colsH) + 120);
  const { cv, ctx } = await setup(W, Math.round(height));
  const pics = await photoMap(o.groups.flatMap((g) => g.rows.map((r) => r.id)), o.byId);
  background(ctx, "#3fd0b22a");
  header(ctx, o.kicker, o.title, TEAL);
  const yAt = Array(cols).fill(top);
  o.groups.forEach((g, gi) => {
    const c = gi % cols, x = 64 + c * (colW + gapX);
    let y = yAt[c];
    if (multi && g.name) { ctx.fillStyle = C.text; ctx.font = `800 34px ${DISPLAY}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText(g.name, x, y + 36); y += 58; }
    const nums = o.showDiff ? ["Pts", "V", "D", "Sd"] : ["Pts", "V", "D"];
    const numW = multi ? 52 : 74;
    const numX = (k: number) => x + colW - 18 - (nums.length - 1 - k) * numW;
    ctx.fillStyle = C.muted; ctx.font = `700 18px ${MONO}`; ctx.textBaseline = "middle";
    ctx.textAlign = "left"; ctx.fillText("#", x + 14, y + 20);
    nums.forEach((n, k) => { ctx.textAlign = "right"; ctx.fillText(tr(n, n === "V" ? "W" : n === "D" ? "L" : n === "Sd" ? "Df" : n), numX(k), y + 20); });
    y += 44;
    g.rows.forEach((s, i) => {
      const t = o.byId[s.id];
      const q = g.q !== undefined && i < g.q;
      roundRect(ctx, x, y, colW, rowH - 8, 14, i % 2 ? "#151c29cc" : "#1b2333cc", q ? "#3fd0b266" : C.line);
      if (q) roundRect(ctx, x + 2, y + 10, 4, rowH - 28, 2, TEAL);
      const mid = y + (rowH - 8) / 2;
      ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillStyle = i === 0 && !multi ? C.gold : C.muted; ctx.font = `700 ${multi ? 20 : 26}px ${MONO}`;
      ctx.fillText(String(i + 1), x + 14, mid);
      if (t) avatar(ctx, t, pics[t.id] ?? null, x + (multi ? 62 : 78), mid, multi ? 17 : 22);
      ctx.fillStyle = C.text;
      fitText(ctx, t?.name || "?", x + (multi ? 88 : 112), mid, colW - (multi ? 88 : 112) - nums.length * numW - 20, 700, multi ? 22 : 28, BODY, 15);
      const vals = [s.pts, s.wins, s.losses, s.gf - s.ga];
      nums.forEach((_, k) => {
        ctx.textAlign = "right"; ctx.font = `${k === 0 ? 800 : 600} ${multi ? 20 : 26}px ${MONO}`; ctx.fillStyle = k === 0 ? TEAL : C.text2;
        const v = vals[k]; ctx.fillText(k === 3 && v > 0 ? `+${v}` : String(v), numX(k), mid);
      });
      y += rowH;
    });
    yAt[c] = y + 34;
  });
  footer(ctx, today());
  return toBlob(cv);
}

/** Lista de partidas (1ª rodada da repescagem, rodada dos pontos corridos). */
export async function matchListImage(o: { kicker: string; title: string; matches: Match[]; byId: ById; bestOf: number }): Promise<Blob> {
  const rowH = 96, top = 280;
  const { cv, ctx } = await setup(W, Math.max(900, top + o.matches.length * rowH + 140));
  const pics = await photoMap(o.matches.flatMap((m) => [m.a_id, m.b_id]), o.byId);
  background(ctx, "#ff5a4e26");
  header(ctx, o.kicker, o.title, C.accent);
  o.matches.forEach((m, i) => {
    const y = top + i * rowH, mid = y + (rowH - 14) / 2;
    roundRect(ctx, 64, y, W - 128, rowH - 14, 18, i % 2 ? "#151c29cc" : "#1b2333cc", C.line);
    const side = (id: string | null, left: boolean) => {
      const t = id ? o.byId[id] : undefined, won = !!m.winner_id && m.winner_id === id, lost = !!m.winner_id && !won;
      const ax = left ? 112 : W - 112;
      ctx.save(); if (lost) ctx.globalAlpha = 0.55;
      if (t) avatar(ctx, t, pics[t.id] ?? null, ax, mid, 24);
      ctx.restore();
      ctx.fillStyle = won ? C.text : lost ? C.muted : C.text2; ctx.textAlign = left ? "left" : "right"; ctx.textBaseline = "middle";
      fitText(ctx, t?.name || tr("a definir", "TBD"), left ? 152 : W - 152, mid, 300, won ? 800 : 600, 28, BODY, 18);
    };
    side(m.a_id, true); side(m.b_id, false);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (!m.winner_id) { ctx.fillStyle = C.muted; ctx.font = `700 26px ${MONO}`; ctx.fillText("×", W / 2, mid); }
    else if (m.walkover) { ctx.fillStyle = C.gold; ctx.font = `700 24px ${MONO}`; ctx.fillText("W.O.", W / 2, mid); }
    else { ctx.fillStyle = C.text; ctx.font = `800 32px ${MONO}`; ctx.fillText(o.bestOf > 1 ? `${m.a_score} × ${m.b_score}` : m.winner_id === m.a_id ? "◀" : "▶", W / 2, mid); }
  });
  footer(ctx, today());
  return toBlob(cv);
}

// ================================================================== draft
export async function draftImage(o: { tName: string; A: Trainer; B: Trainer; view: DraftView; mode: DraftMode; dex: Dex; done: boolean }): Promise<Blob> {
  const { cv, ctx } = await setup();
  const [pa, pb] = await photos([o.A, o.B]);
  const bansOn = (s: Side) => (o.mode === "team" ? o.view.bansBy[s === "a" ? "b" : "a"] : o.view.bansBy[s]);
  const lists = await Promise.all((["a", "b"] as Side[]).flatMap((s) => [monImgs(o.view.lineup[s].slice(0, 6), o.dex), monImgs(bansOn(s).slice(0, 6), o.dex)]));
  background(ctx, "#ff5a4e33");
  header(ctx, `Draft · ${o.tName}`, o.done ? tr("Times definidos", "Teams locked in") : tr("Draft em andamento", "Draft in progress"), C.accent);
  const xs: Record<Side, number> = { a: 270, b: W - 270 };
  (["a", "b"] as Side[]).forEach((s, k) => {
    const p = s === "a" ? o.A : o.B, x = xs[s];
    avatar(ctx, p, s === "a" ? pa : pb, x, 380, 96);
    ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    fitText(ctx, p.name, x, 540, 420, 800, 50, DISPLAY);
    ctx.fillStyle = C.muted; ctx.font = `700 20px ${MONO}`; ctx.fillText(o.mode === "team" ? tr("TIME NA PARTIDA", "TEAM FOR THE MATCH") : tr("ESCOLHIDOS", "PICKS"), x, 600);
    const picks = o.view.lineup[s].slice(0, 6);
    const hh = monGrid(ctx, picks, lists[k * 2], o.dex, x, 624, 120);
    const bans = bansOn(s).slice(0, 6);
    if (bans.length) {
      const by = 624 + Math.max(hh, 120) + 60;
      ctx.fillStyle = "#ff9a90"; ctx.font = `700 20px ${MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      ctx.fillText(o.mode === "team" ? tr("BANIDOS PELO ADVERSÁRIO", "BANNED BY OPPONENT") : tr("BANIU", "BANNED"), x, by);
      monGrid(ctx, bans, lists[k * 2 + 1], o.dex, x, by + 22, 84, 4, true);
    }
  });
  ctx.fillStyle = C.accent; ctx.font = `800 64px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("VS", W / 2, 390);
  ctx.strokeStyle = "#ffffff14"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W / 2, 460); ctx.lineTo(W / 2, H - 170); ctx.stroke();
  footer(ctx, o.mode === "team" ? tr("Banir do time do outro", "Ban from the other team") : tr("Draft livre", "Open draft"));
  return toBlob(cv);
}
export const draftCaption = (tName: string, A: string, B: string, done: boolean, matchId: string) =>
  [done ? tr(`🧩 Draft fechado: ${A} × ${B}. Times definidos, agora é batalha!`, `🧩 Draft done: ${A} × ${B}. Teams set, time to battle!`) : tr(`🧩 Draft ao vivo: ${A} × ${B}`, `🧩 Live draft: ${A} × ${B}`), `🏆 ${tName}`, "", link(`/draft/${matchId}`)].join("\n");

// ================================================================== hall da fama
export type HallRecord = { emoji: string; title: string; value: string; ids: string[]; note?: string };
export async function hallImage(o: { medals: Medals[]; recs: HallRecord[]; byId: ById; champions: number }): Promise<Blob> {
  const { cv, ctx } = await setup();
  const top5 = o.medals.slice(0, 5);
  const recs = o.recs.slice(0, 6);
  const pics = await photoMap([...top5.map((m) => m.id), ...recs.map((r) => r.ids[0])], o.byId);
  background(ctx, "#f7c54838");
  header(ctx, tr("Arena · Hall da Fama", "Arena · Hall of Fame"), tr("Hall da Fama", "Hall of Fame"));
  let y = 270;
  if (top5.length) {
    sectionTitle(ctx, tr("Quadro de medalhas", "Medal table"), 64, y);
    y += 20;
    top5.forEach((m, i) => {
      const t = o.byId[m.id];
      roundRect(ctx, 64, y, W - 128, 66, 16, i === 0 ? "#f7c5481a" : "#151c29cc", i === 0 ? "#f7c54866" : C.line);
      const mid = y + 33;
      ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.fillStyle = i === 0 ? C.gold : C.muted; ctx.font = `800 26px ${MONO}`; ctx.fillText(String(i + 1), 104, mid);
      if (t) avatar(ctx, t, pics[t.id] ?? null, 160, mid, 22);
      ctx.textAlign = "left"; ctx.fillStyle = C.text; fitText(ctx, t?.name || "?", 196, mid, 330, 700, 28, BODY, 18);
      ctx.textAlign = "right"; ctx.font = `600 26px ${BODY}`; ctx.fillStyle = C.text2;
      ctx.fillText([m.seasons ? `👑 ${m.seasons}` : "", `🥇 ${m.gold}`, `🥈 ${m.silver}`, `🥉 ${m.bronze}`].filter(Boolean).join("   "), W - 96, mid);
      y += 76;
    });
    y += 30;
  }
  if (recs.length) {
    sectionTitle(ctx, tr("Recordes", "Records"), 64, y);
    y += 20;
    const cw = (W - 128 - 20) / 2, ch = 150;
    recs.forEach((r, i) => {
      const x = 64 + (i % 2) * (cw + 20), yy = y + Math.floor(i / 2) * (ch + 18);
      if (yy + ch > H - 140) return;
      roundRect(ctx, x, yy, cw, ch, 18, "#151c29e6", C.line);
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.fillStyle = C.muted; fitText(ctx, `${r.emoji} ${r.title.toUpperCase()}`, x + 22, yy + 40, cw - 44, 700, 18, MONO, 13);
      ctx.fillStyle = C.text; fitText(ctx, r.value, x + 22, yy + 88, cw - 44, 800, 36, DISPLAY, 24);
      const t = o.byId[r.ids[0]];
      if (t) { avatar(ctx, t, pics[t.id] ?? null, x + 38, yy + 120, 14); ctx.fillStyle = C.text2; ctx.textBaseline = "middle"; fitText(ctx, t.name + (r.ids.length > 1 ? ` +${r.ids.length - 1}` : ""), x + 62, yy + 121, cw - 90, 600, 22, BODY, 15); }
    });
  }
  footer(ctx, `${pl(o.champions, ["torneio", "torneios"], ["tournament", "tournaments"])} · ${today()}`);
  return toBlob(cv);
}
export async function recordImage(r: HallRecord, byId: ById): Promise<Blob> {
  const { cv, ctx } = await setup();
  const ppl = r.ids.slice(0, 3).map((id) => byId[id]).filter(Boolean);
  const imgs = await photos(ppl);
  background(ctx, typeColor(ppl[0]?.types[0]) + "38");
  header(ctx, tr("Hall da Fama · Recorde", "Hall of Fame · Record"), r.title);
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `120px ${BODY}`; ctx.fillText(r.emoji, W / 2, 360);
  ctx.fillStyle = C.gold; fitText(ctx, r.value, W / 2, 500, W - 160, 800, 110, DISPLAY);
  const n = ppl.length, rr = n === 1 ? 150 : n === 2 ? 120 : 100, gap = 60;
  ppl.forEach((p, i) => {
    const cx = W / 2 + (i - (n - 1) / 2) * (rr * 2 + gap);
    avatar(ctx, p, imgs[i], cx, 780, rr, C.gold);
    ctx.fillStyle = C.text; ctx.textBaseline = "alphabetic"; fitText(ctx, p.name, cx, 780 + rr + 70, rr * 2 + gap - 10, 800, n === 1 ? 64 : 44, DISPLAY);
  });
  if (r.note) { ctx.fillStyle = C.muted; ctx.textBaseline = "alphabetic"; fitText(ctx, r.note, W / 2, 1120, W - 180, 600, 28, BODY, 18); }
  footer(ctx, today());
  return toBlob(cv);
}
export const recordCaption = (r: HallRecord, byId: ById) =>
  [`${r.emoji} ${tr("Recorde da Arena", "Arena record")}: ${r.title}`, `${r.ids.map((id) => byId[id]?.name).filter(Boolean).join(", ")} — ${r.value}`, "", link("/hall")].join("\n");

// ================================================================== estatísticas
export async function rivalriesImage(rivals: Rivalry[], byId: ById): Promise<Blob> {
  const list = rivals.slice(0, 7);
  const { cv, ctx } = await setup();
  const pics = await photoMap(list.flatMap((r) => [r.a, r.b]), byId);
  background(ctx, "#ff5a4e2e");
  header(ctx, tr("Arena · Estatísticas", "Arena · Stats"), tr("Maiores rivalidades", "Biggest rivalries"), C.accent);
  list.forEach((r, i) => {
    const y = 280 + i * 134, mid = y + 58;
    roundRect(ctx, 64, y, W - 128, 116, 22, "#151c29e6", C.line);
    const A = byId[r.a], B = byId[r.b];
    if (A) avatar(ctx, A, pics[r.a] ?? null, 130, mid, 34);
    if (B) avatar(ctx, B, pics[r.b] ?? null, W - 130, mid, 34);
    ctx.textBaseline = "middle"; ctx.fillStyle = C.text;
    ctx.textAlign = "left"; fitText(ctx, A?.name || "?", 182, mid, 250, 700, 30, BODY, 18);
    ctx.textAlign = "right"; fitText(ctx, B?.name || "?", W - 182, mid, 250, 700, 30, BODY, 18);
    ctx.textAlign = "center"; ctx.font = `800 52px ${DISPLAY}`;
    ctx.fillStyle = r.aw >= r.bw ? C.text : C.text2; ctx.fillText(String(r.aw), W / 2 - 52, mid - 6);
    ctx.fillStyle = r.bw >= r.aw ? C.text : C.text2; ctx.fillText(String(r.bw), W / 2 + 52, mid - 6);
    ctx.fillStyle = C.muted; ctx.font = `700 30px ${DISPLAY}`; ctx.fillText("×", W / 2, mid - 6);
    ctx.font = `600 18px ${MONO}`; ctx.fillText(tr(`${r.total} jogos`, `${r.total} games`), W / 2, mid + 34);
  });
  footer(ctx, today());
  return toBlob(cv);
}
export async function typeRatesImage(rates: TypeRate[]): Promise<Blob> {
  const list = rates.slice(0, 12);
  const { cv, ctx } = await setup();
  background(ctx, "#338ced2e");
  header(ctx, tr("Arena · Estatísticas", "Arena · Stats"), tr("Vitórias por tipo", "Wins by type"), "#7fb6f2");
  const x0 = 300, x1 = W - 200, rowH = 74;
  list.forEach((r, i) => {
    const y = 300 + i * rowH, mid = y + 26, pct = r.played ? r.wins / r.played : 0;
    ctx.fillStyle = C.text; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.font = `700 28px ${BODY}`;
    ctx.fillText(typeName(r.type), x0 - 24, mid);
    roundRect(ctx, x0, y + 6, x1 - x0, 40, 10, "#1b2333");
    if (pct > 0) roundRect(ctx, x0, y + 6, Math.max(12, (x1 - x0) * pct), 40, 10, typeColor(r.type));
    ctx.fillStyle = C.text; ctx.textAlign = "left"; ctx.font = `700 26px ${MONO}`;
    ctx.fillText(`${Math.round(pct * 100)}%`, x1 + 18, mid);
    ctx.fillStyle = C.muted; ctx.font = `600 18px ${MONO}`; ctx.fillText(`${r.wins}/${r.played}`, x1 + 100, mid);
  });
  footer(ctx, tr("tipos com 2+ partidas", "types with 2+ matches"));
  return toBlob(cv);
}
export async function usageImage(rows: [string, number][], dex: Dex): Promise<Blob> {
  const list = rows.slice(0, 12);
  const { cv, ctx } = await setup();
  const imgs = await monImgs(list.map(([id]) => id), dex);
  background(ctx, "#3fd0b22e");
  header(ctx, tr("Arena · Estatísticas", "Arena · Stats"), tr("Pokémon mais usados", "Most used Pokémon"), TEAL);
  const cw = 220, chH = 250, gx = (W - 128 - 4 * cw) / 3;
  list.forEach(([id, n], i) => {
    const x = 64 + (i % 4) * (cw + gx), y = 290 + Math.floor(i / 4) * (chH + 26);
    roundRect(ctx, x, y, cw, chH, 22, "#151c29e6", i === 0 ? "#3fd0b288" : C.line);
    drawMon(ctx, imgs[i], dex[id], x + 30, y + 22, cw - 60);
    ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    fitText(ctx, dex[id]?.name || id, x + cw / 2, y + chH - 46, cw - 20, 700, 24, BODY, 15);
    ctx.fillStyle = TEAL; ctx.font = `700 22px ${MONO}`; ctx.fillText(`× ${n}`, x + cw / 2, y + chH - 16);
  });
  footer(ctx, today());
  return toBlob(cv);
}

// ================================================================== cartão do treinador
export async function trainerImage(o: { t: Trainer; rank: number; row: RankRow; medals?: Medals; streak?: Streak; nemesis?: { t: Trainer; n: number } | null; victim?: { t: Trainer; n: number } | null }): Promise<Blob> {
  const { cv, ctx } = await setup();
  const [pi, pn, pv] = await photos([o.t, o.nemesis?.t, o.victim?.t]);
  background(ctx, typeColor(o.t.types[0]) + "44");
  const master = o.rank === 1 && o.row.points > 0;
  header(ctx, master ? tr("👑 Mestre Pokémon", "👑 Pokémon Master") : tr("Cartão de treinador", "Trainer card"), "", master ? C.gold : C.text2);
  if (master) crown(ctx, W / 2, 170, 70);
  avatar(ctx, o.t, pi, W / 2, 360, 150, master ? C.gold : undefined);
  ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  fitText(ctx, o.t.name, W / 2, 610, W - 160, 800, 84, DISPLAY);
  if (o.t.types.length) typePills(ctx, o.t.types, W / 2, 660);
  const played = o.row.wins + o.row.losses;
  const stats: [string, string][] = [
    [`#${o.rank}`, tr("no ranking", "in ranking")], [String(o.row.points), tr("pontos", "points")],
    [String(o.row.titles), tr("títulos", "titles")], [`${o.row.wins}–${o.row.losses}`, played ? tr(`V–D · ${Math.round((o.row.wins / played) * 100)}%`, `W–L · ${Math.round((o.row.wins / played) * 100)}%`) : "V–D"],
  ];
  const cw = (W - 128 - 3 * 16) / 4;
  stats.forEach(([v, l], i) => {
    const x = 64 + i * (cw + 16);
    roundRect(ctx, x, 720, cw, 140, 20, "#151c29e6", C.line);
    ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; fitText(ctx, v, x + cw / 2, 800, cw - 20, 800, 52, DISPLAY, 28);
    ctx.fillStyle = C.muted; fitText(ctx, l, x + cw / 2, 840, cw - 16, 600, 20, MONO, 13);
  });
  let y = 920;
  const m = o.medals;
  const bits = [m?.seasons ? `👑 ${m.seasons}` : "", m ? `🥇 ${m.gold}   🥈 ${m.silver}   🥉 ${m.bronze}` : "", o.row.challenges ? `🎯 ${o.row.challenges}` : "", o.streak?.best ? tr(`🔥 ${o.streak.best} seguidas`, `🔥 ${o.streak.best} in a row`) : ""].filter(Boolean);
  if (bits.length) { ctx.fillStyle = C.text2; ctx.textAlign = "center"; ctx.textBaseline = "middle"; fitText(ctx, bits.join("    "), W / 2, y, W - 140, 600, 30, BODY, 18); y += 60; }
  const duo = ([[o.nemesis, pn, tr("CARRASCO", "NEMESIS"), "#ff9a90", tr("venceu", "beat")], [o.victim, pv, tr("FREGUÊS", "FAVORITE VICTIM"), TEAL, tr("perdeu", "lost")]] as const).filter(([x]) => x);
  const dw = (W - 128 - 20) / 2;
  duo.forEach(([x, img, label, color, verb], i) => {
    const cx = 64 + i * (dw + 20);
    roundRect(ctx, cx, y, dw, 130, 20, "#151c29e6", C.line);
    avatar(ctx, x!.t, img, cx + 70, y + 65, 40);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = color; ctx.font = `700 18px ${MONO}`; ctx.fillText(label, cx + 128, y + 48);
    ctx.fillStyle = C.text; fitText(ctx, x!.t.name, cx + 128, y + 86, dw - 150, 800, 32, DISPLAY, 20);
    ctx.fillStyle = C.muted; ctx.font = `600 18px ${MONO}`; ctx.fillText(`${verb} ${x!.n}×`, cx + 128, y + 112);
  });
  footer(ctx, today());
  return toBlob(cv);
}

// ================================================================== confronto direto
export async function versusImage(o: { A: Trainer; B: Trainer; wa: number; wb: number; recent: Match[]; tourName: (id: string) => string }): Promise<Blob> {
  const { cv, ctx } = await setup();
  const [pa, pb] = await photos([o.A, o.B]);
  background(ctx, typeColor(o.A.types[0]) + "38");
  header(ctx, tr("Arena · Confronto direto", "Arena · Head to head"), `${o.A.name} × ${o.B.name}`, C.text2);
  const cy = 450;
  ([[o.A, pa, 270, o.wa >= o.wb], [o.B, pb, W - 270, o.wb >= o.wa]] as const).forEach(([p, img, x, lead]) => {
    avatar(ctx, p, img, x, cy, 130, lead && o.wa !== o.wb ? C.gold : undefined);
    ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; fitText(ctx, p.name, x, cy + 200, 400, 800, 48, DISPLAY);
  });
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `800 120px ${DISPLAY}`;
  ctx.fillStyle = o.wa >= o.wb ? C.text : C.text2; ctx.fillText(String(o.wa), W / 2 - 80, cy);
  ctx.fillStyle = o.wb >= o.wa ? C.text : C.text2; ctx.fillText(String(o.wb), W / 2 + 80, cy);
  ctx.fillStyle = C.muted; ctx.font = `700 56px ${DISPLAY}`; ctx.fillText("×", W / 2, cy);
  let y = 760;
  if (o.recent.length) sectionTitle(ctx, tr("Últimos duelos", "Latest duels"), 64, y - 14);
  o.recent.slice(0, 5).forEach((m) => {
    roundRect(ctx, 64, y, W - 128, 70, 16, "#151c29cc", C.line);
    const w = m.winner_id === o.A.id ? o.A : o.B;
    ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillStyle = C.text; ctx.font = `700 26px ${BODY}`;
    ctx.fillText(tr(`${w.name} venceu`, `${w.name} won`) + (m.walkover ? " (W.O.)" : m.a_score + m.b_score > 1 ? ` (${Math.max(m.a_score, m.b_score)}–${Math.min(m.a_score, m.b_score)})` : ""), 96, y + 35);
    ctx.textAlign = "right"; ctx.fillStyle = C.muted; fitText(ctx, o.tourName(m.tournament_id), W - 96, y + 35, 420, 600, 20, MONO, 14);
    y += 82;
  });
  footer(ctx, today());
  return toBlob(cv);
}

// ================================================================== bolão
export async function bolaoImage(rows: PredRow[], byId: ById): Promise<Blob> {
  const list = rows.slice(0, 10);
  const { cv, ctx } = await setup();
  const pics = await photoMap(list.map((r) => r.id), byId);
  background(ctx, "#9b7bff30");
  header(ctx, tr("Arena · Bolão", "Arena · Predictions"), tr("Placar do bolão", "Prediction leaderboard"), "#b9a4ff");
  list.forEach((r, i) => {
    const y = 290 + i * 88, mid = y + 38, t = byId[r.id];
    roundRect(ctx, 64, y, W - 128, 76, 18, i === 0 ? "#9b7bff22" : "#151c29cc", i === 0 ? "#9b7bff77" : C.line);
    ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.fillStyle = i < 3 ? C.text : C.muted; ctx.font = `800 26px ${MONO}`;
    ctx.fillText(["🥇", "🥈", "🥉"][i] || String(i + 1), 110, mid);
    if (t) avatar(ctx, t, pics[t.id] ?? null, 180, mid, 25);
    ctx.textAlign = "left"; ctx.fillStyle = C.text; fitText(ctx, t?.name || "?", 222, mid, 420, 700, 30, BODY, 18);
    ctx.textAlign = "right"; ctx.font = `800 32px ${MONO}`; ctx.fillText(tr(`${r.hits} acertos`, `${r.hits} correct`), W - 250, mid);
    ctx.fillStyle = C.muted; ctx.font = `600 22px ${MONO}`; ctx.fillText(r.total ? `${Math.round((r.hits / r.total) * 100)}% · ${r.hits}/${r.total}` : "–", W - 96, mid);
  });
  footer(ctx, today());
  return toBlob(cv);
}

// ================================================================== legendas
const MEDAL = ["🥇", "🥈", "🥉"];
const nm = (byId: ById, id: string | null | undefined) => (id && byId[id]?.name) || "?";
const tourLink = (tid: string) => link(`/tournament/${tid}`);
/** "Fulano 2 × 1 Ciclano ✅" / "Fulano × Ciclano ⏳" */
function matchLine(m: Match, byId: ById, bestOf: number) {
  if (m.is_bye) return null;
  const a = nm(byId, m.a_id), b = nm(byId, m.b_id);
  if (!m.a_id || !m.b_id) return `▫️ ${m.a_id ? a : tr("a definir", "TBD")} × ${m.b_id ? b : tr("a definir", "TBD")}`;
  if (!m.winner_id) return `⏳ ${a} × ${b}`;
  const w = nm(byId, m.winner_id);
  if (m.walkover) return `🏳️ ${a} × ${b} · ${tr(`${w} venceu por W.O.`, `${w} won by walkover`)}`;
  return bestOf > 1 ? `⚔️ ${a} ${m.a_score} × ${m.b_score} ${b}` : `⚔️ ${a} × ${b} · ${tr(`${w} venceu`, `${w} won`)}`;
}

export function bracketCaption(o: { tName: string; tid: string; title: string; matches: Match[]; byId: ById; bestOf: number; roundName: (r: number, R: number) => string }) {
  const R = Math.max(1, ...o.matches.map((m) => m.round));
  const final = o.matches.find((m) => m.round === R && m.slot === 0);
  const third = o.matches.find((m) => m.round === R && m.slot === 1);
  const lines = [`🏆 *${o.tName}* · ${o.title}`];
  if (final?.winner_id) {
    const vice = final.winner_id === final.a_id ? final.b_id : final.a_id;
    lines.push("", `👑 ${tr("Campeão", "Champion")}: ${nm(o.byId, final.winner_id)}`, `🥈 ${tr("Vice", "Runner-up")}: ${nm(o.byId, vice)}`);
    if (third?.winner_id) lines.push(`🥉 ${tr("3º lugar", "3rd place")}: ${nm(o.byId, third.winner_id)}`);
  }
  // fase atual: a primeira rodada com partida sem resultado (ou a final)
  const cur = Array.from({ length: R }, (_, i) => i + 1).find((r) => o.matches.some((m) => m.round === r && !m.is_bye && !m.winner_id && !(r === R && m.slot === 1)));
  if (cur) {
    const ms = o.matches.filter((m) => m.round === cur && !(cur === R && m.slot === 1)).sort((a, b) => a.slot - b.slot);
    lines.push("", `📍 ${o.roundName(cur, R)}:`, ...ms.map((m) => matchLine(m, o.byId, o.bestOf)).filter(Boolean) as string[]);
  }
  lines.push("", tourLink(o.tid));
  return lines.join("\n");
}

export function tableCaption(o: { tName: string; tid: string; title: string; groups: { name?: string; rows: Standing[]; q?: number }[]; byId: ById }) {
  const lines = [`📊 *${o.tName}* · ${o.title}`];
  for (const g of o.groups) {
    lines.push("");
    if (g.name && o.groups.length > 1) lines.push(`*${g.name}*`);
    g.rows.forEach((s, i) => lines.push(`${MEDAL[i] && o.groups.length === 1 ? MEDAL[i] : `${i + 1}.`} ${nm(o.byId, s.id)} · ${s.pts} pts (${s.wins}V ${s.losses}D)${g.q !== undefined && i < g.q ? " ✅" : ""}`));
  }
  if (o.groups.some((g) => g.q)) lines.push("", tr("✅ = classificado", "✅ = qualified"));
  lines.push("", tourLink(o.tid));
  return lines.join("\n");
}

export function roundCaption(o: { tName: string; tid: string; title: string; matches: Match[]; byId: ById; bestOf: number; note?: string }) {
  const done = o.matches.filter((m) => m.winner_id && !m.is_bye).length, total = o.matches.filter((m) => !m.is_bye).length;
  return [`⚔️ *${o.tName}* · ${o.title} (${done}/${total})`, ...(o.note ? [o.note] : []), "", ...(o.matches.map((m) => matchLine(m, o.byId, o.bestOf)).filter(Boolean) as string[]), "", tourLink(o.tid)].join("\n");
}

export function hallCaption(o: { medals: Medals[]; recs: HallRecord[]; byId: ById; champions: { name: string; winner: string }[] }) {
  const lines = [tr("🏆 *Hall da Fama da Arena*", "🏆 *Arena Hall of Fame*")];
  if (o.champions.length) lines.push("", tr("👑 Campeões:", "👑 Champions:"), ...o.champions.slice(0, 6).map((c) => `• ${c.name}: ${c.winner}`));
  if (o.medals.length) lines.push("", tr("🎖️ Quadro de medalhas:", "🎖️ Medal table:"), ...o.medals.slice(0, 5).map((m, i) => `${i + 1}. ${nm(o.byId, m.id)} · ${[m.seasons ? `👑${m.seasons}` : "", `🥇${m.gold}`, `🥈${m.silver}`, `🥉${m.bronze}`].filter(Boolean).join(" ")}`));
  if (o.recs.length) lines.push("", tr("📜 Recordes:", "📜 Records:"), ...o.recs.map((r) => `${r.emoji} ${r.title}: ${r.ids.map((id) => nm(o.byId, id)).join(", ")} (${r.value})`));
  lines.push("", link("/hall"));
  return lines.join("\n");
}

export function rankingCaption(rows: RankRow[], season?: string) {
  const top = rows; // todo mundo do ranking, inclusive quem ainda está zerado
  return [tr(`🏅 *Ranking da Arena*${season ? ` · ${season}` : ""}`, `🏅 *Arena ranking*${season ? ` · ${season}` : ""}`), "",
    ...top.map((r, i) => `${MEDAL[i] || `${i + 1}.`} ${r.name} · ${r.points} pt${r.points === 1 ? "" : "s"}${r.titles ? ` · ${r.titles}🏆` : ""} (${r.wins}V ${r.losses}D)`),
    ...(top[0]?.points ? ["", tr(`👑 ${top[0].name} é o Mestre Pokémon!`, `👑 ${top[0].name} is the Pokémon Master!`)] : []), "", link("/ranking")].join("\n");
}


// ================================================================== utilidades extras
/** Cor de CSS ("var(--t-fire)" ou hex) para o canvas. */
const cssColor = (c: string) => {
  const m = /^var\((--[\w-]+)/.exec(c || "");
  return (m ? getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() : c) || "#5b6b82";
};
/** Ícone do tipo como imagem (branco, com os recortes na cor do tipo). */
function typeIcon(tp: string) {
  const col = typeColor(tp);
  const inner = typeSvg(tp).replace(/var\(--tc,\s*#222\)/g, col).replace(/currentColor/g, "#fff");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="96" height="96" fill="#fff" color="#fff">${inner}</svg>`;
  return loadImg(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
}
/** Quebra o texto em linhas (máx. `max` linhas, com "…" no fim). Devolve a altura usada. */
function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lineH: number, max = 4) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  const out = lines.slice(0, max);
  if (lines.length > max) out[max - 1] = out[max - 1].replace(/\s*\S*$/, "") + "…";
  out.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
  return out.length * lineH;
}
/** Linhas de líderes genéricas (posição, foto, nome, valor à direita, detalhe). */
function leaderRows(ctx: CanvasRenderingContext2D, rows: { t?: Trainer; img: HTMLImageElement | null; right: string; sub?: string }[], y0: number, rowH: number, accent: string) {
  rows.forEach((r, i) => {
    const y = y0 + i * rowH, mid = y + (rowH - 12) / 2;
    roundRect(ctx, 64, y, W - 128, rowH - 12, 18, i === 0 ? accent + "22" : "#151c29cc", i === 0 ? accent + "77" : C.line);
    ctx.textBaseline = "middle"; ctx.textAlign = "center"; ctx.fillStyle = i < 3 ? C.text : C.muted; ctx.font = `800 26px ${MONO}`;
    ctx.fillText(MEDAL[i] || String(i + 1), 110, mid);
    if (r.t) avatar(ctx, r.t, r.img, 180, mid, 25);
    ctx.textAlign = "left"; ctx.fillStyle = C.text; fitText(ctx, r.t?.name || "?", 222, mid, 400, 700, 30, BODY, 18);
    ctx.textAlign = "right"; ctx.font = `800 30px ${MONO}`; ctx.fillText(r.right, r.sub ? W - 260 : W - 96, mid);
    if (r.sub) { ctx.fillStyle = C.muted; ctx.font = `600 22px ${MONO}`; ctx.fillText(r.sub, W - 96, mid); }
  });
}

// ================================================================== roleta
export type WheelItem = { label: string; color: string; img?: string; pixel?: boolean; round?: boolean; tp?: string; types?: string[]; sub?: string };
async function itemPic(e: WheelItem) {
  if (e.tp) return typeIcon(e.tp);
  return e.img ? loadImg(e.img) : null;
}
function drawItemPic(ctx: CanvasRenderingContext2D, e: WheelItem, img: HTMLImageElement | null, cx: number, cy: number, r: number) {
  const col = cssColor(e.color);
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = e.tp ? col : "#1b2333"; ctx.fill();
  ctx.lineWidth = Math.max(4, r * 0.06); ctx.strokeStyle = col; ctx.stroke();
  if (img) {
    ctx.clip();
    ctx.imageSmoothingEnabled = !e.pixel;
    const s = e.round ? r * 2 : e.tp ? r * 1.15 : r * 1.55;
    if (e.round) {
      const k = Math.max(s / img.width, s / img.height);
      ctx.drawImage(img, cx - (img.width * k) / 2, cy - (img.height * k) / 2, img.width * k, img.height * k);
    } else ctx.drawImage(img, cx - s / 2, cy - s / 2, s, s);
  } else {
    ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `800 ${r * 0.8}px ${DISPLAY}`;
    ctx.fillText(e.label.slice(0, 2).toUpperCase(), cx, cy + 2);
  }
  ctx.restore();
}
/** Mini roda decorativa. */
function wheelDeco(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, colors: string[]) {
  const n = colors.length;
  colors.forEach((c, i) => {
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, (i / n) * Math.PI * 2 - Math.PI / 2, ((i + 1) / n) * Math.PI * 2 - Math.PI / 2); ctx.closePath();
    ctx.fillStyle = cssColor(c); ctx.fill(); ctx.strokeStyle = C.bg; ctx.lineWidth = 4; ctx.stroke();
  });
  ctx.beginPath(); ctx.arc(cx, cy, r + 8, 0, Math.PI * 2); ctx.strokeStyle = "#ffffff22"; ctx.lineWidth = 10; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.18, 0, Math.PI * 2); ctx.fillStyle = C.bg; ctx.fill(); ctx.strokeStyle = C.text; ctx.lineWidth = 6; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 26, cy - r - 34); ctx.lineTo(cx + 26, cy - r - 34); ctx.lineTo(cx, cy - r + 10); ctx.closePath(); ctx.fillStyle = C.text; ctx.fill();
}
const WHEEL_COLORS = ["#ff5a4e", "#f7c548", "#2fc4a5", "#5aa3ff", "#a66bff", "#ff7eb6", "#ff9a4d", "#6fcf5a"];

export async function wheelResultImage(o: { title: string; items: WheelItem[]; live: boolean; by?: string }): Promise<Blob> {
  const items = o.items.slice(0, 6);
  const { cv, ctx } = await setup();
  const imgs = await Promise.all(items.map(itemPic));
  background(ctx, (o.live ? "#ff5a4e" : "#f7c548") + "30");
  header(ctx, `${o.live ? tr("🔴 Roleta ao vivo", "🔴 Live wheel") : tr("Roleta", "Wheel")} · ${o.title}`, items.length > 1 ? tr("Sorteados", "Drawn") : tr("Saiu na roleta!", "The wheel says!"), o.live ? C.accent : C.gold);
  if (items.length === 1) {
    const e = items[0];
    wheelDeco(ctx, W / 2, 560, 250, WHEEL_COLORS);
    drawItemPic(ctx, e, imgs[0], W / 2, 560, 190);
    ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    fitText(ctx, e.label, W / 2, 940, W - 140, 800, 96, DISPLAY);
    if (e.types?.length) typePills(ctx, e.types, W / 2, 1000);
    else if (e.sub) { ctx.fillStyle = C.muted; fitText(ctx, e.sub, W / 2, 1010, W - 200, 600, 32, MONO, 18); }
  } else {
    const cols = items.length <= 4 ? 2 : 3, cw = (W - 128 - (cols - 1) * 24) / cols, ch = items.length <= 4 ? 380 : 400;
    const rows = Math.ceil(items.length / cols), top = 300 + Math.max(0, (H - 470 - rows * (ch + 24)) / 2);
    items.forEach((e, i) => {
      const x = 64 + (i % cols) * (cw + 24), y = top + Math.floor(i / cols) * (ch + 24);
      roundRect(ctx, x, y, cw, ch, 26, "#151c29e6", C.line);
      ctx.fillStyle = C.muted; ctx.font = `800 26px ${MONO}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText(String(i + 1), x + 22, y + 44);
      drawItemPic(ctx, e, imgs[i], x + cw / 2, y + 150, cols === 2 ? 105 : 90);
      ctx.fillStyle = C.text; ctx.textAlign = "center"; fitText(ctx, e.label, x + cw / 2, y + 300, cw - 30, 800, cols === 2 ? 44 : 36, DISPLAY, 20);
      if (e.types?.length) { ctx.font = `700 20px ${MONO}`; ctx.fillStyle = C.text2; ctx.fillText(e.types.map((tp) => typeName(tp)).join(" / "), x + cw / 2, y + 344); }
      else if (e.sub) { ctx.font = `600 20px ${MONO}`; ctx.fillStyle = C.muted; ctx.fillText(e.sub, x + cw / 2, y + 344); }
    });
  }
  footer(ctx, o.by ? tr(`girada por ${o.by}`, `spun by ${o.by}`) : today());
  return toBlob(cv);
}
export const wheelResultCaption = (o: { title: string; items: WheelItem[]; live: boolean; by?: string }) => [
  `🎡 ${o.live ? tr("*Roleta ao vivo*", "*Live wheel*") : tr("*Roleta*", "*Wheel*")} · ${o.title}${o.by ? tr(` (girada por ${o.by})`, ` (spun by ${o.by})`) : ""}`, "",
  ...(o.items.length === 1 ? [tr(`Saiu: *${o.items[0].label}*!`, `Result: *${o.items[0].label}*!`)] : [tr("Sorteados:", "Drawn:"), ...o.items.map((e, i) => `${i + 1}. ${e.label}`)]),
  "", o.live ? tr("Assista os próximos sorteios ao vivo:", "Watch the next draws live:") : tr("Gire você também:", "Spin it yourself:"), link(o.live ? "/wheel?live=1" : "/wheel"),
].join("\n");

export async function wheelLiveImage(o: { title?: string; last?: string }): Promise<Blob> {
  const { cv, ctx } = await setup();
  background(ctx, "#ff5a4e40");
  header(ctx, tr("🔴 Ao vivo agora", "🔴 Live now"), tr("Roleta ao vivo", "Live wheel"), C.accent);
  wheelDeco(ctx, W / 2, 600, 290, WHEEL_COLORS);
  ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  fitText(ctx, tr("Entra pra ver o sorteio junto!", "Join and watch the draw together!"), W / 2, 1010, W - 140, 800, 56, DISPLAY);
  ctx.fillStyle = C.text2;
  fitText(ctx, o.title ? tr(`Sorteando: ${o.title}`, `Drawing: ${o.title}`) : tr("Todo mundo vê a mesma roda girar", "Everyone sees the same spin"), W / 2, 1070, W - 160, 600, 32, BODY, 20);
  if (o.last) { ctx.fillStyle = C.muted; fitText(ctx, tr(`Último resultado: ${o.last}`, `Last result: ${o.last}`), W / 2, 1120, W - 160, 600, 26, MONO, 16); }
  footer(ctx, link("/wheel?live=1").replace(/^https?:\/\//, ""));
  return toBlob(cv);
}
export const wheelLiveCaption = (o: { title?: string; last?: string }) => [
  tr("🔴 *Roleta ao vivo agora!*", "🔴 *Live wheel now!*"), o.title ? tr(`Sorteando: ${o.title}`, `Drawing: ${o.title}`) : "",
  o.last ? tr(`Último resultado: ${o.last}`, `Last result: ${o.last}`) : "",
  "", tr("Entra pra ver a roda girar junto com a turma 👇", "Join and watch the wheel spin with everyone 👇"), link("/wheel?live=1"),
].filter((x, i, a) => x !== "" || (a[i - 1] !== "" && i > 0)).join("\n");

// ================================================================== estatísticas (resumo e carrasco)
export type Highlight = { emoji: string; label: string; id: string; value: string };
export async function statsSummaryImage(o: { season: string; cards: [string, string][]; rivals: Rivalry[]; usage: [string, number][]; types: TypeRate[]; byId: ById; dex: Dex; highlights?: Highlight[] }): Promise<Blob> {
  const { cv, ctx } = await setup();
  const rv = o.rivals.slice(0, 3), us = o.usage.slice(0, 6), hl = (o.highlights || []).slice(0, 4);
  const [pics, mons] = await Promise.all([photoMap([...rv.flatMap((r) => [r.a, r.b]), ...hl.map((x) => x.id)], o.byId), monImgs(us.map(([id]) => id), o.dex)]);
  background(ctx, "#338ced30");
  header(ctx, `${tr("Arena · Estatísticas", "Arena · Stats")} · ${o.season}`, tr("A Arena em números", "The Arena in numbers"), "#7fb6f2");
  const cs = o.cards.filter(([v]) => v !== "0").slice(0, 4), cw = (W - 128 - (cs.length - 1) * 16) / Math.max(1, cs.length);
  cs.forEach(([v, l], i) => {
    const x = 64 + i * (cw + 16);
    roundRect(ctx, x, 260, cw, 150, 20, "#151c29e6", C.line);
    ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; fitText(ctx, v, x + cw / 2, 340, cw - 20, 800, 60, DISPLAY, 30);
    ctx.fillStyle = C.muted; ctx.font = `600 18px ${MONO}`; wrap(ctx, l, x + cw / 2, 372, cw - 24, 22, 2);
  });
  let y = 470;
  if (rv.length) {
    sectionTitle(ctx, tr("Maiores rivalidades", "Biggest rivalries"), 64, y); y += 18;
    rv.forEach((r) => {
      roundRect(ctx, 64, y, W - 128, 84, 18, "#151c29e6", C.line);
      const mid = y + 42, A = o.byId[r.a], B = o.byId[r.b];
      if (A) avatar(ctx, A, pics[r.a] ?? null, 112, mid, 26);
      if (B) avatar(ctx, B, pics[r.b] ?? null, W - 112, mid, 26);
      ctx.textBaseline = "middle"; ctx.fillStyle = C.text;
      ctx.textAlign = "left"; fitText(ctx, A?.name || "?", 152, mid, 280, 700, 28, BODY, 16);
      ctx.textAlign = "right"; fitText(ctx, B?.name || "?", W - 152, mid, 280, 700, 28, BODY, 16);
      ctx.textAlign = "center"; ctx.font = `800 40px ${DISPLAY}`; ctx.fillText(`${r.aw} × ${r.bw}`, W / 2, mid);
      y += 96;
    });
    y += 24;
  }
  if (hl.length && y + 60 + Math.ceil(hl.length / 2) * 132 < H - 150) {
    sectionTitle(ctx, tr("Destaques", "Highlights"), 64, y); y += 18;
    const cw2 = (W - 128 - 20) / 2;
    hl.forEach((x, i) => {
      const cx = 64 + (i % 2) * (cw2 + 20), cy = y + Math.floor(i / 2) * 132;
      roundRect(ctx, cx, cy, cw2, 116, 18, "#151c29e6", C.line);
      const t = o.byId[x.id];
      if (t) avatar(ctx, t, pics[x.id] ?? null, cx + 58, cy + 58, 34);
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.fillStyle = C.muted; fitText(ctx, `${x.emoji} ${x.label.toUpperCase()}`, cx + 108, cy + 40, cw2 - 124, 700, 17, MONO, 12);
      ctx.fillStyle = C.text; fitText(ctx, t?.name || "?", cx + 108, cy + 76, cw2 - 124, 800, 32, DISPLAY, 18);
      ctx.fillStyle = C.text2; ctx.font = `600 20px ${MONO}`; ctx.fillText(x.value, cx + 108, cy + 102);
    });
    y += Math.ceil(hl.length / 2) * 132 + 24;
  }
  if (us.length && y + 200 < H - 120) {
    sectionTitle(ctx, tr("Mais usados", "Most used"), 64, y); y += 18;
    const size = 128, gap = (W - 128 - 6 * size) / 5;
    us.forEach(([id, n], i) => {
      const x = 64 + i * (size + gap);
      drawMon(ctx, mons[i], o.dex[id], x, y, size);
      ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; fitText(ctx, `${o.dex[id]?.name || id} ×${n}`, x + size / 2, y + size + 30, size + gap - 6, 700, 20, BODY, 13);
    });
    y += size + 70;
  }
  if (o.types[0] && y < H - 220) {
    const best = [...o.types].sort((a, b) => b.wins / b.played - a.wins / a.played)[0];
    ctx.fillStyle = C.text2; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.font = `700 30px ${BODY}`;
    ctx.fillText(tr(`🔥 Tipo que mais vence: ${typeName(best.type)} (${Math.round((best.wins / best.played) * 100)}%)`, `🔥 Winningest type: ${typeName(best.type)} (${Math.round((best.wins / best.played) * 100)}%)`), W / 2, y + 10);
  }
  footer(ctx, today());
  return toBlob(cv);
}
export function statsSummaryCaption(o: { season: string; cards: [string, string][]; rivals: Rivalry[]; usage: [string, number][]; types: TypeRate[]; byId: ById; dex: Dex; highlights?: Highlight[] }) {
  const lines = [tr(`📊 *A Arena em números* · ${o.season}`, `📊 *The Arena in numbers* · ${o.season}`), "", ...o.cards.filter(([v]) => v !== "0").map(([v, l]) => `• ${v} ${l}`)];
  if (o.highlights?.length) lines.push("", tr("⭐ Destaques:", "⭐ Highlights:"), ...o.highlights.map((x) => `${x.emoji} ${x.label}: ${nm(o.byId, x.id)} (${x.value})`));
  if (o.rivals.length) lines.push("", tr("⚔️ Maiores rivalidades:", "⚔️ Biggest rivalries:"), ...o.rivals.slice(0, 3).map((r) => `${nm(o.byId, r.a)} ${r.aw} × ${r.bw} ${nm(o.byId, r.b)}`));
  if (o.usage.length) lines.push("", tr("🔝 Mais usados:", "🔝 Most used:"), o.usage.slice(0, 5).map(([id, n]) => `${o.dex[id]?.name || id} (${n})`).join(", "));
  if (o.types.length) { const b = [...o.types].sort((x, y) => y.wins / y.played - x.wins / x.played)[0]; lines.push("", tr(`🔥 Tipo que mais vence: ${typeName(b.type)} (${Math.round((b.wins / b.played) * 100)}%)`, `🔥 Winningest type: ${typeName(b.type)} (${Math.round((b.wins / b.played) * 100)}%)`)); }
  lines.push("", link("/stats"));
  return lines.join("\n");
}

export type NemRow = { t: Trainer; nem: { t: Trainer; n: number } | null; vic: { t: Trainer; n: number } | null };
export async function nemesisImage(rows: NemRow[]): Promise<Blob> {
  const list = rows.slice(0, 12), rowH = 82, top = 300;
  const { cv, ctx } = await setup(W, Math.max(1000, top + 40 + list.length * rowH + 130));
  const ppl = new Map<string, Trainer>();
  list.forEach((r) => [r.t, r.nem?.t, r.vic?.t].forEach((t) => t && ppl.set(t.id, t)));
  const imgs = await photos([...ppl.values()]);
  const pic = Object.fromEntries([...ppl.keys()].map((id, i) => [id, imgs[i]]));
  background(ctx, "#ff5a4e2a");
  header(ctx, tr("Arena · Estatísticas", "Arena · Stats"), tr("Carrasco e freguês", "Nemesis and victim"), C.accent);
  const cols = [64, 400, 740];
  ctx.fillStyle = C.muted; ctx.font = `700 20px ${MONO}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  [tr("TREINADOR", "TRAINER"), tr("CARRASCO 💀", "NEMESIS 💀"), tr("FREGUÊS 🍗", "VICTIM 🍗")].forEach((l, i) => ctx.fillText(l, cols[i] + 8, top + 20));
  list.forEach((r, i) => {
    const y = top + 40 + i * rowH, mid = y + (rowH - 10) / 2;
    roundRect(ctx, 64, y, W - 128, rowH - 10, 16, i % 2 ? "#151c29cc" : "#1b2333cc", C.line);
    const cell = (t: Trainer | undefined, x: number, w: number, sub?: string) => {
      ctx.textBaseline = "middle"; ctx.textAlign = "left";
      if (!t) { ctx.fillStyle = C.muted; ctx.font = `600 24px ${BODY}`; ctx.fillText("—", x + 20, mid); return; }
      avatar(ctx, t, pic[t.id] ?? null, x + 38, mid, 22);
      ctx.fillStyle = C.text; fitText(ctx, t.name, x + 70, sub ? mid - 11 : mid, w - 80, 700, 25, BODY, 15);
      if (sub) { ctx.fillStyle = C.muted; ctx.font = `600 17px ${MONO}`; ctx.fillText(sub, x + 70, mid + 16); }
    };
    cell(r.t, cols[0], 330);
    cell(r.nem?.t, cols[1], 330, r.nem ? tr(`venceu ${r.nem.n}×`, `beat them ${r.nem.n}×`) : undefined);
    cell(r.vic?.t, cols[2], W - 64 - cols[2], r.vic ? tr(`perdeu ${r.vic.n}×`, `lost ${r.vic.n}×`) : undefined);
  });
  footer(ctx, today());
  return toBlob(cv);
}
export const nemesisCaption = (rows: NemRow[]) => [tr("💀 *Carrasco e freguês da Arena*", "💀 *Arena nemesis and victims*"), "",
  ...rows.map((r) => `• ${r.t.name}: ${tr("carrasco", "nemesis")} ${r.nem ? `${r.nem.t.name} (${r.nem.n}×)` : "—"} · ${tr("freguês", "victim")} ${r.vic ? `${r.vic.t.name} (${r.vic.n}×)` : "—"}`),
  "", link("/stats")].join("\n");

// ================================================================== bolão aberto
export type OpenMatch = { m: Match; tour: string; a: number; b: number; when?: string };
export async function bolaoOpenImage(list: OpenMatch[], byId: ById): Promise<Blob> {
  const ms = list.slice(0, 8), top = 290;
  const rowH = Math.max(165, Math.min(250, Math.floor((H - top - 150) / Math.max(1, ms.length))));
  const y0 = top + Math.max(0, (H - top - 150 - ms.length * rowH) / 2);
  const { cv, ctx } = await setup(W, Math.max(H, top + ms.length * rowH + 150));
  const pics = await photoMap(ms.flatMap(({ m }) => [m.a_id, m.b_id]), byId);
  background(ctx, "#9b7bff34");
  header(ctx, tr("Arena · Bolão", "Arena · Predictions"), tr("Quem vence? Palpite!", "Who wins? Predict!"), "#b9a4ff");
  ms.forEach(({ m, tour, a, b, when }, i) => {
    const y = y0 + i * rowH, hgt = rowH - 18, tot = a + b;
    roundRect(ctx, 64, y, W - 128, hgt, 22, "#151c29e6", C.line);
    const mid = y + hgt * 0.37, A = byId[m.a_id!], B = byId[m.b_id!];
    const r = Math.min(52, hgt * 0.22);
    if (A) avatar(ctx, A, pics[A.id] ?? null, 64 + 30 + r, mid, r);
    if (B) avatar(ctx, B, pics[B.id] ?? null, W - 64 - 30 - r, mid, r);
    ctx.textBaseline = "middle"; ctx.fillStyle = C.text;
    ctx.textAlign = "left"; fitText(ctx, A?.name || "?", 64 + 50 + 2 * r, mid, 290, 800, hgt > 200 ? 44 : 36, BODY, 20);
    ctx.textAlign = "right"; fitText(ctx, B?.name || "?", W - 64 - 50 - 2 * r, mid, 290, 800, hgt > 200 ? 44 : 36, BODY, 20);
    ctx.textAlign = "center"; ctx.fillStyle = "#b9a4ff"; ctx.font = `800 ${hgt > 200 ? 50 : 40}px ${DISPLAY}`; ctx.fillText("VS", W / 2, mid);
    // rodapé da linha: torneio · horário, e a divisão dos palpites
    const fy = y + hgt - 34, bx = 64 + 30, bw = W - 128 - 60;
    ctx.fillStyle = C.muted; ctx.font = `600 19px ${MONO}`; ctx.textAlign = "center";
    fitText(ctx, [tour, when, tot ? pl(tot, ["palpite", "palpites"], ["pick", "picks"]) : tr("ninguém palpitou ainda", "no picks yet")].filter(Boolean).join(" · "), W / 2, fy - 22, bw - 160, 600, 19, MONO, 13);
    // % de cada lado nas pontas da barra (abaixo dos avatares, sem encostar neles)
    const px = tot ? 78 : 0, barX = bx + px, barW = bw - 2 * px;
    roundRect(ctx, barX, fy, barW, 12, 6, "#1b2333");
    if (tot) roundRect(ctx, barX, fy, Math.max(12, barW * (a / tot)), 12, 6, "#b9a4ff");
    if (tot) {
      ctx.fillStyle = C.text2; ctx.font = `700 21px ${MONO}`; ctx.textBaseline = "middle";
      ctx.textAlign = "left"; ctx.fillText(`${Math.round((a / tot) * 100)}%`, bx, fy + 7);
      ctx.textAlign = "right"; ctx.fillText(`${Math.round((b / tot) * 100)}%`, bx + bw, fy + 7);
    }
  });
  footer(ctx, pl(list.length, ["partida aberta", "partidas abertas"], ["open match", "open matches"]));
  return toBlob(cv);
}
export const bolaoOpenCaption = (list: OpenMatch[], byId: ById) => [tr("🎟️ *Bolão aberto!* Quem vence?", "🎟️ *Predictions are open!* Who wins?"), "",
  ...list.map(({ m, tour, a, b, when }) => `⚔️ ${nm(byId, m.a_id)} × ${nm(byId, m.b_id)} · ${tour}${when ? ` · ${when}` : ""}${a + b ? ` (${a}–${b} · ${pl(a + b, ["palpite", "palpites"], ["pick", "picks"])})` : ""}`),
  "", tr("Entra com seu PIN e dá seu palpite (1 ponto por acerto):", "Sign in with your PIN and make your pick (1 point each):"), link("/bolao")].join("\n");

// ================================================================== desafios
export async function challengeImage(o: { c: Challenge; done: Trainer[]; dex: Dex; open: boolean; fmt: (d: string) => string }): Promise<Blob> {
  const { c } = o;
  const tp = typeof c.params.type === "string" ? c.params.type : null;
  const team = Array.isArray(c.params.team) ? (c.params.team as string[]) : c.params.mon ? [String(c.params.mon)] : [];
  const { cv, ctx } = await setup();
  const ppl = o.done.slice(0, 10);
  const [mons, pics, tIcon] = await Promise.all([monImgs(team, o.dex), photos(ppl), tp ? typeIcon(tp) : Promise.resolve(null)]);
  background(ctx, (tp ? typeColor(tp) : "#a66bff") + "40");
  header(ctx, o.open ? tr("🎯 Desafio da semana", "🎯 Weekly challenge") : tr("🎯 Desafio encerrado", "🎯 Past challenge"), "", o.open ? "#c7a8ff" : C.muted);
  // mede cada bloco para centralizar tudo na vertical
  const titleLines = (() => { ctx.font = `800 84px ${DISPLAY}`; return ctx.measureText(c.title).width > W - 140 ? 2 : 1; })();
  ctx.font = `500 38px ${BODY}`;
  const descLines = c.description ? Math.min(5, (() => { let n = 1, cur = ""; for (const w of c.description!.split(/\s+/)) { const t = cur ? `${cur} ${w}` : w; if (ctx.measureText(t).width > W - 180 && cur) { n++; cur = w; } else cur = t; } return n; })()) : 0;
  const monSize = team.length > 3 ? 130 : 170;
  const blocks = [
    tIcon ? 200 : 0,
    titleLines * 92 + 10,
    70,
    descLines ? descLines * 52 + 30 : 0,
    team.length ? Math.ceil(team.length / 3) * (monSize + 18) + 40 : 0,
    130,
  ];
  const total = blocks.reduce((a, b) => a + b, 0);
  let y = Math.max(150, 150 + (H - 150 - 130 - total) / 2);
  if (tIcon) { ctx.beginPath(); ctx.arc(W / 2, y + 85, 85, 0, Math.PI * 2); ctx.fillStyle = typeColor(tp!); ctx.fill(); ctx.drawImage(tIcon, W / 2 - 54, y + 31, 108, 108); y += blocks[0]; }
  ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.font = `800 84px ${DISPLAY}`;
  wrap(ctx, c.title, W / 2, y + 76, W - 140, 92, 2); y += blocks[1];
  pill(ctx, `+${c.points} pts · ${o.fmt(c.starts_on)}${c.ends_on ? ` – ${o.fmt(c.ends_on)}` : ""}`, W / 2, y + 26, "#e2d4ff", "#a66bff33", "#a66bff88", 26); y += blocks[2];
  if (descLines) { ctx.fillStyle = C.text2; ctx.font = `500 38px ${BODY}`; ctx.textAlign = "center"; wrap(ctx, c.description!, W / 2, y + 40, W - 180, 52, 5); y += blocks[3]; }
  if (team.length) { monGrid(ctx, team, mons, o.dex, W / 2, y + 10, monSize, 3); y += blocks[4]; }
  ctx.fillStyle = ppl.length ? TEAL : C.muted; ctx.font = `700 24px ${MONO}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.fillText(ppl.length ? tr(`✅ JÁ CUMPRIRAM (${o.done.length})`, `✅ COMPLETED (${o.done.length})`) : tr("NINGUÉM CUMPRIU AINDA. VAI SER VOCÊ? 👀", "NOBODY HAS DONE IT YET. WILL IT BE YOU? 👀"), W / 2, y + 20);
  const r = 36, gap = 14, rowW = ppl.length * (2 * r) + Math.max(0, ppl.length - 1) * gap;
  ppl.forEach((t, i) => avatar(ctx, t, pics[i], W / 2 - rowW / 2 + r + i * (2 * r + gap), y + 82, r));
  footer(ctx, today());
  return toBlob(cv);
}
export function challengeCaption(o: { c: Challenge; done: Trainer[]; dex: Dex; open: boolean; fmt: (d: string) => string }) {
  const { c } = o;
  const team = Array.isArray(c.params.team) ? (c.params.team as string[]) : c.params.mon ? [String(c.params.mon)] : [];
  return [o.open ? tr(`🎯 *Desafio da semana: ${c.title}*`, `🎯 *Weekly challenge: ${c.title}*`) : tr(`🎯 *Desafio: ${c.title}* (encerrado)`, `🎯 *Challenge: ${c.title}* (over)`),
    ...(c.description ? [c.description] : []),
    ...(team.length ? [`🧩 ${team.map((id) => o.dex[id]?.name || id).join(", ")}`] : []),
    "", `🏅 +${pl(c.points, ["ponto", "pontos"], ["point", "points"])} ${tr("no ranking", "in the ranking")} · ${o.fmt(c.starts_on)}${c.ends_on ? ` – ${o.fmt(c.ends_on)}` : ""}`,
    o.done.length ? tr(`✅ Já cumpriram: ${o.done.map((t) => t.name).join(", ")}`, `✅ Completed by: ${o.done.map((t) => t.name).join(", ")}`) : tr("Ninguém cumpriu ainda. Vai ser você? 👀", "Nobody has done it yet. Will it be you? 👀"),
    "", link("/challenges")].join("\n");
}
export async function challengeBoardImage(rows: { t: Trainer; n: number; pts: number }[], season: string): Promise<Blob> {
  const list = rows.slice(0, 10);
  const { cv, ctx } = await setup();
  const imgs = await photos(list.map((r) => r.t));
  background(ctx, "#a66bff30");
  header(ctx, `${tr("Arena · Desafios", "Arena · Challenges")} · ${season}`, tr("Quem mais cumpriu", "Top challengers"), "#c7a8ff");
  leaderRows(ctx, list.map((r, i) => ({ t: r.t, img: imgs[i], right: `+${r.pts}`, sub: pl(r.n, ["desafio", "desafios"], ["challenge", "challenges"]) })), 290, 88, "#a66bff");
  footer(ctx, today());
  return toBlob(cv);
}
export const challengeBoardCaption = (rows: { t: Trainer; n: number; pts: number }[], season: string) => [tr(`🎯 *Quem mais cumpriu desafios* · ${season}`, `🎯 *Top challengers* · ${season}`), "",
  ...rows.map((r, i) => `${MEDAL[i] || `${i + 1}.`} ${r.t.name} · +${r.pts} pts (${pl(r.n, ["desafio", "desafios"], ["challenge", "challenges"])})`), "", link("/challenges")].join("\n");

// ================================================================== treinadores
export type TrainerTile = { t: Trainer; pos?: number; points: number; titles: number; fav?: Mon };
export async function trainersImage(list: TrainerTile[]): Promise<Blob> {
  const items = list.slice(0, 16);
  const cols = items.length <= 6 ? 3 : 4, cw = (W - 128 - (cols - 1) * 18) / cols, ch = 330, top = 280;
  const rows = Math.ceil(items.length / cols);
  const { cv, ctx } = await setup(W, Math.max(H, top + rows * (ch + 18) + 120));
  const [imgs, favs] = await Promise.all([photos(items.map((x) => x.t)), Promise.all(items.map((x) => (x.fav ? loadImg(iconSrc(x.fav)) : Promise.resolve(null))))]);
  background(ctx, "#2fc4a52e");
  header(ctx, "Arena", tr(`Os ${items.length} treinadores`, `The ${items.length} trainers`), TEAL);
  items.forEach(({ t, pos, points, titles, fav }, i) => {
    const x = 64 + (i % cols) * (cw + 18), y = top + Math.floor(i / cols) * (ch + 18);
    const col = typeColor(t.types[0]);
    roundRect(ctx, x, y, cw, ch, 24, "#151c29ee", pos === 1 && points > 0 ? "#f7c548aa" : C.line);
    const g = ctx.createLinearGradient(x, y, x, y + 140); g.addColorStop(0, col + "55"); g.addColorStop(1, col + "00");
    ctx.save(); ctx.beginPath(); ctx.roundRect(x + 1, y + 1, cw - 2, 140, [23, 23, 0, 0]); ctx.fillStyle = g; ctx.fill(); ctx.restore();
    if (pos === 1 && points > 0) crown(ctx, x + cw / 2, y + 26, 34);
    avatar(ctx, t, imgs[i], x + cw / 2, y + 112, 62);
    if (fav && favs[i]) { ctx.save(); ctx.imageSmoothingEnabled = !!fav.icon; ctx.drawImage(favs[i]!, x + cw / 2 + 30, y + 120, 64, 64); ctx.restore(); }
    ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; fitText(ctx, t.name, x + cw / 2, y + 222, cw - 20, 800, 34, DISPLAY, 18);
    ctx.font = `700 18px ${MONO}`; ctx.fillStyle = C.text2; fitText(ctx, t.types.map((tp) => typeName(tp).toUpperCase()).join(" / ") || "—", x + cw / 2, y + 254, cw - 20, 700, 18, MONO, 12);
    ctx.fillStyle = C.text2; ctx.font = `600 20px ${MONO}`; ctx.fillStyle = C.muted; ctx.fillText(`#${pos ?? "—"} · ${points} pt${points === 1 ? "" : "s"}${titles ? ` · ${titles}🏆` : ""}`, x + cw / 2, y + 296);
  });
  footer(ctx, today());
  return toBlob(cv);
}
export const trainersCaption = (list: TrainerTile[]) => [tr(`👥 *Os treinadores da Arena* (${list.length})`, `👥 *The Arena trainers* (${list.length})`), "",
  ...[...list].sort((a, b) => (a.pos ?? 99) - (b.pos ?? 99)).map((x) => `${x.pos === 1 && x.points > 0 ? "👑" : "•"} ${x.t.name} · ${x.t.types.map((tp) => typeName(tp)).join("/") || "—"}${x.fav ? ` · ${tr("parceiro", "partner")} ${x.fav.name}` : ""} · ${x.points} pt${x.points === 1 ? "" : "s"}`),
  "", link("/trainers")].join("\n");

// ================================================================== pôster do campeão (time e caminho até o título)
export type PathStep = { m: Match; opp?: Trainer; ws: number; ls: number; label: string };
/** As vitórias do campeão no torneio, da primeira fase à final. */
export function championPath(t: Tournament, matches: Match[], byId: ById): PathStep[] {
  const champ = t.winner_id;
  if (!champ) return [];
  const order: Record<string, number> = { group: 0, rep: 1, main: 2, ko: 2 };
  const maxR: Record<string, number> = {};
  matches.forEach((m) => { maxR[m.stage] = Math.max(maxR[m.stage] ?? 0, m.round); });
  const label = (m: Match) => {
    if (m.stage === "group") return tr("Grupo", "Group");
    if (m.stage === "rep") return tr("Repescagem", "Repechage");
    if (t.format === "league") return tr(`Rodada ${m.round}`, `Round ${m.round}`);
    const d = (maxR[m.stage] ?? m.round) - m.round;
    if (d === 0) return m.slot === 1 ? tr("3º lugar", "3rd place") : "Final";
    return [tr("Semi", "Semi"), tr("Quartas", "Quarters"), tr("Oitavas", "Round of 16")][d - 1] ?? tr(`Fase ${m.round}`, `Round ${m.round}`);
  };
  return matches.filter((m) => m.winner_id === champ && !m.is_bye)
    .sort((a, b) => (order[a.stage] ?? 2) - (order[b.stage] ?? 2) || a.round - b.round || a.slot - b.slot)
    .map((m) => { const aw = m.a_id === champ; return { m, opp: byId[(aw ? m.b_id : m.a_id) || ""], ws: aw ? m.a_score : m.b_score, ls: aw ? m.b_score : m.a_score, label: label(m) }; });
}

export async function championPoster(o: { t: Tournament; byId: ById; formatName: string; matches: Match[]; team: string[]; dex: Dex }): Promise<Blob> {
  const { t, byId } = o;
  const champ = t.winner_id ? byId[t.winner_id] : undefined;
  if (!champ) throw new Error(tr("Este torneio ainda não tem campeão.", "This tournament has no champion yet."));
  const path = championPath(t, o.matches, byId).slice(-8);
  const team = o.team.slice(0, 6);
  const others = ([[t.runner_up_id, tr("VICE", "RUNNER-UP"), C.silver], [t.third_id, tr("3º LUGAR", "3RD PLACE"), C.bronze]] as const).filter(([id]) => id && byId[id]);
  const pathRows = Math.ceil(path.length / 2), prize = t.prizes.find((p) => p.place === 1)?.prize;
  // mede antes de desenhar: se não couber em 1350, a imagem cresce
  const yInfo = 636 + (champ.types.length ? 44 : 0) + (prize ? 60 : 0) + 18;
  const need = yInfo + (team.length ? 138 : 0) + (path.length ? 38 + pathRows * 76 : 0) + (others.length ? 120 : 0) + 120;
  const { cv, ctx } = await setup(W, Math.max(H, need));
  const [pics, mons] = await Promise.all([photoMap([champ.id, ...path.map((p) => p.opp?.id), ...others.map(([id]) => id)], byId), monImgs(team, o.dex)]);
  background(ctx, "#f7c54833");

  // raios dourados atrás do campeão
  ctx.save(); ctx.translate(W / 2, 395);
  for (let a = 0; a < 24; a++) {
    ctx.rotate((Math.PI * 2) / 24);
    const g = ctx.createLinearGradient(0, 0, 0, -560); g.addColorStop(0, "#f7c54826"); g.addColorStop(1, "transparent");
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-38, -560); ctx.lineTo(38, -560); ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  ctx.textBaseline = "alphabetic"; ctx.textAlign = "center";
  ctx.fillStyle = C.text2; fitText(ctx, t.name.toUpperCase(), W / 2, 100, W - 160, 700, 26, MONO, 18);
  ctx.fillStyle = C.gold; ctx.font = `800 88px ${DISPLAY}`; ctx.fillText(tr("CAMPEÃO", "CHAMPION"), W / 2, 184);
  crown(ctx, W / 2, 244, 70);
  avatar(ctx, champ, pics[champ.id] ?? null, W / 2, 400, 122, C.gold);
  ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  fitText(ctx, champ.name, W / 2, 594, W - 160, 800, 72, DISPLAY);
  let y = 636;
  if (champ.types.length) { typePills(ctx, champ.types, W / 2, y); y += 44; }
  if (prize) { pill(ctx, fit(ctx, `🎁 ${prize}`, W - 300), W / 2, y + 26, C.gold, "#f7c5481f", "#f7c54866", 24); y += 60; }
  y += 18;

  if (team.length) {
    sectionTitle(ctx, tr("Time campeão", "Champion team"), 64, y + 10);
    monGrid(ctx, team, mons, o.dex, W / 2, y + 28, 88, 6);
    y += 138;
  }
  if (path.length) {
    sectionTitle(ctx, tr("Caminho até o título", "Road to the title"), 64, y + 10);
    const cw = (W - 128 - 16) / 2, rh = 64;
    path.forEach((p, i) => {
      const x = 64 + (i % 2) * (cw + 16), yy = y + 28 + Math.floor(i / 2) * (rh + 12), mid = yy + rh / 2;
      const final = p.label === "Final";
      roundRect(ctx, x, yy, cw, rh, 16, final ? "#f7c5481c" : "#151c29e6", final ? "#f7c54877" : C.line);
      ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillStyle = final ? C.gold : C.muted; ctx.font = `700 17px ${MONO}`; ctx.fillText(p.label.toUpperCase(), x + 18, mid);
      if (p.opp) avatar(ctx, p.opp, pics[p.opp.id] ?? null, x + 150, mid, 21);
      ctx.fillStyle = C.text; fitText(ctx, p.opp?.name || "?", x + 182, mid, cw - 182 - 96, 700, 26, BODY, 16);
      ctx.textAlign = "right"; ctx.fillStyle = final ? C.gold : C.text2; ctx.font = `800 26px ${MONO}`;
      ctx.fillText(p.m.walkover ? "W.O." : t.best_of > 1 ? `${p.ws}–${p.ls}` : "✓", x + cw - 18, mid);
    });
    y += 28 + pathRows * (rh + 12) + 10;
  }
  if (others.length) {
    const slotW = 440, ch = 100, top = Math.max(y + 6, cv.height - 120 - ch);
    others.forEach(([id, label, color], k) => {
      const p = byId[id!], cx = W / 2 + (k - (others.length - 1) / 2) * (slotW + 20);
      roundRect(ctx, cx - slotW / 2, top, slotW, ch, 22, "#151c29e6", C.line);
      avatar(ctx, p, pics[p.id] ?? null, cx - slotW / 2 + 62, top + ch / 2, 34, color);
      ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      ctx.fillStyle = color; ctx.font = `700 19px ${MONO}`; ctx.fillText(label, cx - slotW / 2 + 116, top + 44);
      ctx.fillStyle = C.text; fitText(ctx, p.name, cx - slotW / 2 + 116, top + 80, slotW - 136, 800, 30, DISPLAY, 20);
    });
  }
  footer(ctx, `${o.formatName} · ${fmtDay(t.finished_at)}`);
  return toBlob(cv);
}

export function championPosterCaption(o: { t: Tournament; byId: ById; matches: Match[]; team: string[]; dex: Dex }) {
  const { t, byId } = o;
  const champ = t.winner_id ? byId[t.winner_id] : undefined;
  if (!champ) return "";
  const path = championPath(t, o.matches, byId);
  const prize = t.prizes.find((p) => p.place === 1)?.prize;
  const lines = [
    tr(`🏆 *${t.name}*: ${champ.name} é o grande campeão!`, `🏆 *${t.name}*: ${champ.name} is the champion!`), "",
    tr(`Parabéns, ${champ.name}! Batalha após batalha, mostrou quem manda na Arena. 👏🔥`, `Congratulations, ${champ.name}! Battle after battle, you showed who rules the Arena. 👏🔥`),
  ];
  if (o.team.length) lines.push("", tr(`🧩 Time: ${o.team.map((id) => o.dex[id]?.name || id).join(", ")}`, `🧩 Team: ${o.team.map((id) => o.dex[id]?.name || id).join(", ")}`));
  if (path.length) lines.push("", tr("🛣️ Caminho até o título:", "🛣️ Road to the title:"), ...path.map((p) => `• ${p.label}: ${tr("venceu", "beat")} ${p.opp?.name || "?"}${p.m.walkover ? " (W.O.)" : t.best_of > 1 ? ` (${p.ws}–${p.ls})` : ""}`));
  const podium = [t.runner_up_id ? tr(`🥈 Vice: ${nm(byId, t.runner_up_id)}`, `🥈 Runner-up: ${nm(byId, t.runner_up_id)}`) : "", t.third_id ? tr(`🥉 3º lugar: ${nm(byId, t.third_id)}`, `🥉 3rd place: ${nm(byId, t.third_id)}`) : "", prize ? tr(`🎁 Prêmio: ${prize}`, `🎁 Prize: ${prize}`) : ""].filter(Boolean);
  if (podium.length) lines.push("", ...podium);
  lines.push("", tr("Valeu a todos os treinadores! Até o próximo torneio. ⚔️", "Thanks to every trainer! See you at the next tournament. ⚔️"), tourLink(t.id), "", "#CobbleDex #Cobbleverse #Pokemon");
  return lines.join("\n");
}

// ================================================================== retrospectiva da temporada
export async function recapImage(o: { t: Trainer; season: string; r: Recap; pos?: number; points?: number; byId: ById; dex: Dex }): Promise<Blob> {
  const { t, r, byId, dex } = o;
  const { cv, ctx } = await setup();
  const mon = r.topMon ? dex[r.topMon.id] : undefined;
  const people = [t.id, r.nemesis?.id, r.victim?.id, r.rival?.id];
  const [pics, [monImg]] = await Promise.all([photoMap(people, byId), monImgs(mon ? [mon.id] : [], dex)]);
  const c1 = typeColor(t.types[0]);
  background(ctx, c1 + "40");
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "center";
  ctx.fillStyle = c1; fitText(ctx, tr(`Retrospectiva · ${o.season}`, `Season recap · ${o.season}`).toUpperCase(), W / 2, 96, W - 160, 700, 24, MONO, 16);
  avatar(ctx, t, pics[t.id] ?? null, W / 2, 240, 100);
  if (o.pos === 1 && (o.points ?? 0) > 0) crown(ctx, W / 2, 112, 54);
  ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  fitText(ctx, t.name, W / 2, 422, W - 160, 800, 74, DISPLAY);
  pill(ctx, [o.pos ? tr(`#${o.pos} no ranking`, `#${o.pos} in the ranking`) : "", `${o.points ?? 0} pt${o.points === 1 ? "" : "s"}`].filter(Boolean).join(" · "), W / 2, 470, C.text, "#ffffff10", C.line, 24);

  // números grandes
  const big: [string, string][] = [[String(r.wins), r.wins === 1 ? tr("vitória", "win") : tr("vitórias", "wins")], [String(r.losses), r.losses === 1 ? tr("derrota", "loss") : tr("derrotas", "losses")], [`${r.rate}%`, tr("aproveitamento", "win rate")], [String(r.tournaments), r.tournaments === 1 ? tr("torneio", "tournament") : tr("torneios", "tournaments")]];
  const bw = (W - 128 - 3 * 16) / 4;
  big.forEach(([v, l], i) => {
    const x = 64 + i * (bw + 16);
    roundRect(ctx, x, 520, bw, 136, 20, "#151c29e6", C.line);
    ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; fitText(ctx, v, x + bw / 2, 594, bw - 20, 800, 58, DISPLAY, 30);
    ctx.fillStyle = C.muted; ctx.font = `600 19px ${MONO}`; ctx.fillText(l, x + bw / 2, 630);
  });

  // destaques
  type Card = { k: string; main: string; sub?: string; who?: string; img?: HTMLImageElement | null; mon?: Mon; accent?: string };
  const pod = [r.gold && `${r.gold}🥇`, r.silver && `${r.silver}🥈`, r.bronze && `${r.bronze}🥉`].filter(Boolean).join("  ");
  const cards: Card[] = [
    { k: tr("🏆 Pódios", "🏆 Podiums"), main: pod || tr("Ainda sem pódio", "No podium yet"), sub: r.titles.length ? fit(ctx, r.titles.join(", "), 380) : undefined, accent: r.gold ? C.gold : undefined },
    { k: tr("🔥 Maior sequência", "🔥 Best streak"), main: r.best ? (r.best === 1 ? tr("1 vitória", "1 win") : tr(`${r.best} vitórias seguidas`, `${r.best} wins in a row`)) : "—" },
    { k: tr("💀 Carrasco", "💀 Nemesis"), main: r.nemesis ? nm(byId, r.nemesis.id) : tr("Ninguém!", "Nobody!"), sub: r.nemesis ? tr(`venceu ${r.nemesis.n}×`, `beat you ${r.nemesis.n}×`) : undefined, who: r.nemesis?.id },
    { k: tr("🍗 Freguês", "🍗 Favourite victim"), main: r.victim ? nm(byId, r.victim.id) : "—", sub: r.victim ? tr(`perdeu ${r.victim.n}×`, `lost ${r.victim.n}×`) : undefined, who: r.victim?.id },
    { k: tr("🧩 Mais escalado", "🧩 Most picked"), main: mon?.name || tr("Time não registrado", "No team registered"), sub: r.topMon ? (r.topMon.n === 1 ? tr("em 1 torneio", "in 1 tournament") : tr(`em ${r.topMon.n} torneios`, `in ${r.topMon.n} tournaments`)) : undefined, mon, img: monImg },
    { k: tr("⚔️ Maior rival", "⚔️ Biggest rival"), main: r.rival ? nm(byId, r.rival.id) : "—", sub: r.rival ? tr(`${r.rival.n} duelos`, `${r.rival.n} duels`) : undefined, who: r.rival?.id },
    { k: tr("🎯 Desafios", "🎯 Challenges"), main: r.challenges ? (r.challenges === 1 ? tr("1 cumprido", "1 completed") : tr(`${r.challenges} cumpridos`, `${r.challenges} completed`)) : tr("Nenhum ainda", "None yet"), sub: r.challengePts ? `+${r.challengePts} pts` : undefined },
    { k: tr("🎟️ Bolão", "🎟️ Predictions"), main: r.picks ? tr(`${r.hits} de ${r.picks} acertos`, `${r.hits} of ${r.picks} right`) : tr("Não palpitou", "No picks"), sub: r.picks ? `${Math.round((r.hits / r.picks) * 100)}%` : undefined },
  ];
  const cw = (W - 128 - 16) / 2, ch = 128;
  cards.forEach((c, i) => {
    const x = 64 + (i % 2) * (cw + 16), y = 680 + Math.floor(i / 2) * (ch + 12);
    roundRect(ctx, x, y, cw, ch, 20, c.accent ? "#f7c5481a" : "#151c29e6", c.accent ? "#f7c54866" : C.line);
    let tx = x + 22;
    if (c.who) { avatar(ctx, byId[c.who], pics[c.who] ?? null, x + 56, y + ch / 2 + 12, 32); tx = x + 104; }
    else if (c.mon) { drawMon(ctx, c.img ?? null, c.mon, x + 18, y + 44, 70); tx = x + 102; }
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = C.muted; ctx.font = `700 19px ${MONO}`; ctx.fillText(c.k.toUpperCase(), x + 22, y + 34);
    ctx.fillStyle = c.accent || C.text; fitText(ctx, c.main, tx, y + (c.sub ? 80 : 92), x + cw - tx - 18, 800, 34, DISPLAY, 20);
    if (c.sub) { ctx.fillStyle = C.text2; ctx.font = `600 20px ${MONO}`; ctx.fillText(fit(ctx, c.sub, x + cw - tx - 18), tx, y + 110); }
  });
  footer(ctx, location.host);
  return toBlob(cv);
}

export function recapCaption(o: { t: Trainer; season: string; r: Recap; pos?: number; points?: number; byId: ById; dex: Dex }) {
  const { t, r, byId } = o;
  const lines = [tr(`📼 *Retrospectiva ${o.season}: ${t.name}*`, `📼 *${o.season} recap: ${t.name}*`), "",
    `${o.pos ? tr(`#${o.pos} no ranking`, `#${o.pos} in the ranking`) + " · " : ""}${o.points ?? 0} pt${o.points === 1 ? "" : "s"}`,
    tr(`⚔️ ${r.wins}V – ${r.losses}D (${r.rate}%) em ${r.tournaments} torneio${r.tournaments === 1 ? "" : "s"}`, `⚔️ ${r.wins}W – ${r.losses}L (${r.rate}%) in ${r.tournaments} tournament${r.tournaments === 1 ? "" : "s"}`)];
  if (r.titles.length) lines.push(tr(`🏆 Campeão: ${r.titles.join(", ")}`, `🏆 Champion: ${r.titles.join(", ")}`));
  else if (r.silver || r.bronze) lines.push(`🏅 ${[r.silver && `${r.silver}× ${tr("vice", "runner-up")}`, r.bronze && `${r.bronze}× ${tr("3º lugar", "3rd place")}`].filter(Boolean).join(" · ")}`);
  if (r.best > 1) lines.push(tr(`🔥 Maior sequência: ${r.best} vitórias seguidas`, `🔥 Best streak: ${r.best} wins in a row`));
  if (r.nemesis) lines.push(tr(`💀 Carrasco: ${nm(byId, r.nemesis.id)} (${r.nemesis.n}×)`, `💀 Nemesis: ${nm(byId, r.nemesis.id)} (${r.nemesis.n}×)`));
  if (r.victim) lines.push(tr(`🍗 Freguês: ${nm(byId, r.victim.id)} (${r.victim.n}×)`, `🍗 Favourite victim: ${nm(byId, r.victim.id)} (${r.victim.n}×)`));
  if (r.rival) lines.push(tr(`⚔️ Maior rival: ${nm(byId, r.rival.id)} (${r.rival.n} duelos)`, `⚔️ Biggest rival: ${nm(byId, r.rival.id)} (${r.rival.n} duels)`));
  if (r.topMon) lines.push(tr(`🧩 Mais escalado: ${o.dex[r.topMon.id]?.name || r.topMon.id}`, `🧩 Most picked: ${o.dex[r.topMon.id]?.name || r.topMon.id}`));
  if (r.challenges) lines.push(tr(`🎯 Desafios: ${r.challenges} (+${r.challengePts} pts)`, `🎯 Challenges: ${r.challenges} (+${r.challengePts} pts)`));
  if (r.picks) lines.push(tr(`🎟️ Bolão: ${r.hits}/${r.picks} acertos`, `🎟️ Predictions: ${r.hits}/${r.picks} right`));
  lines.push("", tr("Veja a sua também:", "See yours too:"), link(`/trainer/${t.id}`));
  return lines.join("\n");
}
