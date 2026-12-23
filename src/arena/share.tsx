// Imagens para compartilhar desenhadas em <canvas> (base + ranking), o formato story, o modal e o botão de compartilhar.
// As outras imagens (campeão, partida, chave, draft, hall, estatísticas, treinador…) ficam em cards.ts e usam estas peças.
import { useEffect, useState } from "react";
import { tr, locale } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { toast } from "../lib/ui";
import { Modal, initials } from "./parts";
import type { RankRow, Trainer } from "./api";

export const W = 1080, H = 1350;
export const DISPLAY = '"Bricolage Grotesque", system-ui, sans-serif';
export const BODY = "Inter, system-ui, sans-serif";
export const MONO = '"JetBrains Mono", ui-monospace, monospace';
export const C = { bg: "#0c1017", panel: "#151c29", panel2: "#1b2333", line: "#273149", text: "#ecebe4", text2: "#c3c7d2", muted: "#8790a5", gold: "#f7c548", silver: "#c9d1de", bronze: "#d99a5b", accent: "#ff5a4e" };
const CROWN = new Path2D("m3 8 4 4 5-7 5 7 4-4-2 11H5z");

export type Person = Pick<Trainer, "name" | "photo_url" | "types">;

const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
export const typeColor = (tp?: string) => (tp && cssVar(`--t-${tp}`)) || cssVar("--t-normal");

/** Carrega a foto com CORS. Se o servidor não liberar, volta null e desenhamos as iniciais (como o <Avatar>). */
export function loadImg(url: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((res) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = url;
  });
}

export async function setup(w = W, h = H) {
  await Promise.all([`800 80px ${DISPLAY}`, `600 30px ${BODY}`, `700 30px ${MONO}`].map((f) => document.fonts.load(f)));
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d");
  if (!ctx) throw new Error(tr("Seu navegador não conseguiu gerar a imagem (canvas indisponível).", "Your browser couldn't create the image (canvas unavailable)."));
  return { cv, ctx };
}

export function toBlob(cv: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error(tr("Falha ao gerar a imagem.", "Failed to create the image.")))), "image/png"));
}

export function background(ctx: CanvasRenderingContext2D, glow: string) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  const blob = (x: number, y: number, r: number, color: string) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, "transparent");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  };
  blob(W / 2, 0, 760, glow);
  blob(-60, H * 0.55, 620, "#3fd0b218");
  blob(W + 40, H, 700, "#9b7bff1c");
  ctx.strokeStyle = "#ffffff12"; ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, W - 48, H - 48);
}

/** Corta o texto com "…" para caber em `max` px. */
export function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + "…").width > max) s = s.slice(0, -1);
  return s + "…";
}

/** Diminui a fonte até o texto caber, sem passar de `min`; aí corta com "…". */
export function fitText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, weight: number, size: number, family: string, min = size * 0.55) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (s > min && ctx.measureText(text).width > max) { s -= 2; ctx.font = `${weight} ${s}px ${family}`; }
  ctx.fillText(fit(ctx, text, max), x, y);
}

export function crown(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color = C.gold) {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 1.9; ctx.lineJoin = "round";
  ctx.fill(CROWN); ctx.stroke(CROWN);
  ctx.restore();
}

export function avatar(ctx: CanvasRenderingContext2D, t: Person, img: HTMLImageElement | null, cx: number, cy: number, r: number, ring?: string) {
  const ringW = Math.max(4, r * 0.09);
  const c1 = typeColor(t.types[0]), c2 = t.types[1] ? typeColor(t.types[1]) : c1;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r + ringW, 0, Math.PI * 2);
  if (ring) ctx.fillStyle = ring;
  else { const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; }
  ctx.fill();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath();
  ctx.fillStyle = C.panel2; ctx.fill();
  ctx.clip();
  if (img) {
    const s = Math.max((2 * r) / img.width, (2 * r) / img.height);
    const w = img.width * s, h = img.height * s;
    ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  } else {
    ctx.fillStyle = C.text; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `800 ${Math.round(r * 0.8)}px ${DISPLAY}`;
    ctx.fillText(initials(t.name) || "?", cx, cy + r * 0.04);
  }
  ctx.restore();
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, stroke?: string) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

export function footer(ctx: CanvasRenderingContext2D, right: string) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = C.text; ctx.textAlign = "left"; ctx.font = `800 34px ${DISPLAY}`;
  ctx.fillText("CobbleDex", 64, H - 62);
  ctx.fillStyle = C.muted; ctx.textAlign = "right"; ctx.font = `600 22px ${MONO}`;
  ctx.fillText(fit(ctx, right, 640), W - 64, H - 64);
}

export const today = () => new Date().toLocaleDateString(locale, { day: "2-digit", month: "long", year: "numeric" });

// ------------------------------------------------------------------ ranking geral
export async function rankingImage(rows: RankRow[]): Promise<Blob> {
  const { cv, ctx } = await setup();
  const top = rows.slice(0, 10);
  const imgs = await Promise.all(top.map((r) => loadImg(r.photo_url)));
  background(ctx, "#f7c5482a");

  ctx.textBaseline = "alphabetic"; ctx.textAlign = "center";
  ctx.fillStyle = C.gold; ctx.font = `700 24px ${MONO}`;
  ctx.fillText(tr("ARENA · RANKING GERAL", "ARENA · OVERALL RANKING"), W / 2, 104);
  ctx.fillStyle = C.text; ctx.font = `800 84px ${DISPLAY}`;
  ctx.fillText(tr("Mestres Pokémon", "Pokémon Masters"), W / 2, 190);

  // pódio: 2º, 1º, 3º
  const spots = [
    { i: 1, x: 250, y: 440, r: 84, color: C.silver },
    { i: 0, x: W / 2, y: 400, r: 112, color: C.gold },
    { i: 2, x: 830, y: 440, r: 84, color: C.bronze },
  ];
  for (const s of spots) {
    const r = top[s.i];
    if (!r) continue;
    if (s.i === 0) crown(ctx, s.x, s.y - s.r - 44, 64);
    avatar(ctx, r, imgs[s.i], s.x, s.y, s.r, s.color);
    roundRect(ctx, s.x - 26, s.y + s.r - 18, 52, 40, 20, s.color);
    ctx.fillStyle = C.bg; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `800 24px ${DISPLAY}`;
    ctx.fillText(`${s.i + 1}º`, s.x, s.y + s.r + 3);
    ctx.textBaseline = "alphabetic"; ctx.fillStyle = C.text;
    fitText(ctx, r.name, s.x, s.y + s.r + 76, 290, 800, s.i === 0 ? 42 : 34, DISPLAY);
    ctx.fillStyle = s.color; ctx.font = `700 ${s.i === 0 ? 30 : 26}px ${MONO}`;
    ctx.fillText(`${r.points} pts · ${r.titles} 🏆`, s.x, s.y + s.r + 118);
  }

  // 4º ao 10º
  const rest = top.slice(3);
  const y0 = 700, rowH = 78;
  rest.forEach((r, k) => {
    const y = y0 + k * rowH;
    roundRect(ctx, 64, y, W - 128, rowH - 12, 18, k % 2 ? "#151c29cc" : "#1b2333cc", C.line);
    const mid = y + (rowH - 12) / 2;
    ctx.textBaseline = "middle";
    ctx.fillStyle = C.muted; ctx.textAlign = "center"; ctx.font = `700 26px ${MONO}`;
    ctx.fillText(`${k + 4}`, 112, mid);
    avatar(ctx, r, imgs[k + 3], 186, mid, 24);
    ctx.textAlign = "left"; ctx.fillStyle = C.text;
    fitText(ctx, r.name, 228, mid, 420, 700, 30, BODY);
    ctx.fillStyle = C.muted; ctx.textAlign = "right"; ctx.font = `600 22px ${MONO}`;
    ctx.fillText(`${r.wins}–${r.losses}`, 830, mid);
    ctx.fillStyle = C.text; ctx.font = `700 30px ${MONO}`;
    ctx.fillText(`${r.points} pts`, W - 96, mid);
  });

  footer(ctx, today());
  return toBlob(cv);
}

// ------------------------------------------------------------------ formato story (9:16)
/** Coloca qualquer imagem num quadro 1080×1920 para Story/status: fundo desfocado da própria imagem e a arte no centro,
 *  longe das bordas de cima e de baixo (onde o Instagram e o WhatsApp põem os botões). */
export async function storyBlob(b: Blob): Promise<Blob> {
  const SW = 1080, SH = 1920;
  const src = URL.createObjectURL(b);
  const img = await loadImg(src);
  URL.revokeObjectURL(src);
  if (!img) throw new Error(tr("Falha ao gerar a imagem.", "Failed to create the image."));
  const { cv, ctx } = await setup(SW, SH);
  // fundo: a própria imagem reduzida e ampliada (desfoque que funciona em qualquer navegador)
  const tiny = document.createElement("canvas");
  tiny.width = 18; tiny.height = Math.max(1, Math.round((18 * img.height) / img.width));
  tiny.getContext("2d")!.drawImage(img, 0, 0, tiny.width, tiny.height);
  const k = Math.max(SW / tiny.width, SH / tiny.height);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(tiny, (SW - tiny.width * k) / 2, (SH - tiny.height * k) / 2, tiny.width * k, tiny.height * k);
  ctx.fillStyle = "#0c1017a6"; ctx.fillRect(0, 0, SW, SH);
  // a arte: largura toda se couber; se for muito alta, encolhe para caber entre as margens
  const s = Math.min((SW - 72) / img.width, (SH - 420) / img.height), w = img.width * s, h = img.height * s;
  const x = (SW - w) / 2, y = Math.max(210, (SH - h) / 2 - 20);
  ctx.save();
  ctx.shadowColor = "#000000aa"; ctx.shadowBlur = 60; ctx.shadowOffsetY = 18;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 34); ctx.fillStyle = C.bg; ctx.fill();
  ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 34); ctx.clip(); ctx.drawImage(img, x, y, w, h); ctx.restore();
  // endereço do site embaixo (link não é clicável em story)
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = C.text2; ctx.font = `700 30px ${MONO}`;
  ctx.fillText(location.host, SW / 2, Math.min(SH - 150, y + h + 90));
  return toBlob(cv);
}

// ------------------------------------------------------------------ modal
type Fmt = "feed" | "story";
export function ShareModal({ title, filename, render, caption: initialCaption, onClose }: {
  title: string; filename: string; render: () => Promise<Blob>; caption?: string; onClose: () => void;
}) {
  const [fmt, setFmt] = useState<Fmt>("feed");
  const [out, setOut] = useState<Partial<Record<Fmt, { file: File; url: string }>>>({});
  const [err, setErr] = useState("");
  const [caption, setCaption] = useState(initialCaption ?? "");
  const file = out[fmt]?.file ?? null, url = out[fmt]?.url ?? "";
  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    const keep = (f: Fmt, b: Blob, name: string) => { const u = URL.createObjectURL(b); urls.push(u); if (alive) setOut((o) => ({ ...o, [f]: { file: new File([b], name, { type: "image/png" }), url: u } })); };
    render().then(async (b) => {
      keep("feed", b, filename);
      keep("story", await storyBlob(b), filename.replace(/\.png$/i, "") + "-story.png");
    }).catch((x: Error) => { if (alive) setErr(x.message); });
    return () => { alive = false; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, []); // gera uma vez ao abrir (o formato story sai da mesma imagem)

  const canShare = !!file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  const share = async () => {
    if (!file) return;
    // WhatsApp e Instagram costumam descartar o texto que vai junto com a imagem: a legenda fica copiada para colar.
    if (caption) navigator.clipboard?.writeText(caption).then(() => toast(tr("Legenda copiada! Cole na mensagem junto da imagem.", "Caption copied! Paste it in the message with the image.")), () => {});
    try {
      await navigator.share({ files: [file], title, ...(initialCaption !== undefined && caption ? { text: caption } : {}) });
    } catch (x) {
      if ((x as DOMException).name === "AbortError") return; // o usuário fechou a janela de compartilhar
      setErr((x as Error).message);
    }
  };
  const download = () => {
    if (!file) return;
    const a = document.createElement("a");
    a.href = url; a.download = file.name; a.click();
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(caption); toast(tr("Legenda copiada!", "Caption copied!")); }
    catch (x) { setErr((x as Error).message); }
  };
  const canCopyImg = !!file && typeof ClipboardItem !== "undefined" && !!navigator.clipboard?.write;
  const copyImg = async () => {
    if (!file) return;
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": file })]); toast(caption ? tr("Imagem copiada! Cole no Discord ou WhatsApp e depois use \"Copiar legenda\".", "Image copied! Paste it into Discord or WhatsApp, then use \"Copy caption\".") : tr("Imagem copiada! É só colar no Discord ou WhatsApp.", "Image copied! Paste it into Discord or WhatsApp.")); }
    catch (x) { setErr((x as Error).message); }
  };

  return (
    <Modal title={title} onClose={onClose} wide>
      <div className="arena-form share-box">
        <div className="share-fmt" role="tablist" aria-label={tr("Formato", "Format")}>
          <button type="button" role="tab" aria-selected={fmt === "feed"} className={fmt === "feed" ? "on" : ""} onClick={() => setFmt("feed")}>{tr("Feed 4:5", "Feed 4:5")}</button>
          <button type="button" role="tab" aria-selected={fmt === "story"} className={fmt === "story" ? "on" : ""} onClick={() => setFmt("story")}>{tr("Story 9:16", "Story 9:16")}</button>
        </div>
        <div className={`share-prev${fmt === "story" ? " story" : ""}`}>{url ? <img src={url} alt={title} /> : !err && <span className="muted">{tr("Gerando imagem…", "Creating image…")}</span>}</div>
        {initialCaption !== undefined && (
          <label>{tr("Legenda", "Caption")}
            <textarea className="input" rows={7} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </label>
        )}
        {initialCaption !== undefined && <small className="muted share-hint"><Ic n="info" /> {tr("No WhatsApp a legenda nem sempre vai junto da imagem. Ao tocar em Compartilhar ela já fica copiada: é só colar na mensagem.", "WhatsApp doesn't always keep the caption with the image. Tapping Share copies it for you: just paste it in the message.")}</small>}
        {err && <div className="form-err"><Ic n="warn" /> {err}</div>}
        <div className="form-actions">
          {initialCaption !== undefined && <button type="button" className="btn ghost" onClick={copy} disabled={!caption}><Ic n="copy" /> {tr("Copiar legenda", "Copy caption")}</button>}
          <span className="spacer" />
          {canCopyImg && <button type="button" className="btn" onClick={copyImg}><Ic n="copy" /> {tr("Copiar imagem", "Copy image")}</button>}
          <button type="button" className="btn" onClick={download} disabled={!url}><Ic n="download" /> {tr("Baixar", "Download")}</button>
          {canShare && <button type="button" className="btn primary" onClick={share}><Ic n="share" /> {tr("Compartilhar", "Share")}</button>}
        </div>
      </div>
    </Modal>
  );
}

/** Nome de arquivo a partir de um texto ("Copa Kanto" → "copa-kanto"). */
export const slug = (s: string) => s.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "cobbledex";

/** Botão que abre o modal com a imagem gerada na hora. `label=""` deixa só o ícone. */
export function ShareBtn({ title, filename, render, caption, label, className = "btn sm" }: {
  title: string; filename: string; render: () => Promise<Blob>; caption?: string | (() => string); label?: string; className?: string;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={className} onClick={(e) => { e.stopPropagation(); setOpen(true); }} title={title} aria-label={title}><Ic n="share" />{label !== "" && <> {label ?? tr("Compartilhar", "Share")}</>}</button>
    {open && <ShareModal title={title} filename={filename} render={render} caption={typeof caption === "function" ? caption() : caption} onClose={() => setOpen(false)} />}
  </>;
}
