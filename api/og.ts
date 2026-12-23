// Imagem de prévia (1200×630) para links de torneio, treinador, ranking, confronto, time, hall, draft, estatísticas e bolão.
import { ImageResponse } from "@vercel/og";
import { sb, sortRanking, uuid, monName, medalLeaders, bolaoLeaders, usageTop, draftLineup, currentChallenge, TYPE_PT, TYPE_COLOR, FORMAT_PT, STATUS_PT, type Trainer, type Tournament, type RankRow, type Match, type DraftRow } from "./_lib.js";

// Runtime Node (o pacote do @vercel/og passa do limite de 1 MB das funções de borda no plano Hobby).

// elementos no formato que o satori entende (sem JSX, para não depender de configuração de build)
type Node = { type: string; props: Record<string, unknown> } | string | number | null | undefined | false;
const h = (type: string, style: Record<string, unknown>, ...children: (Node | Node[])[]) => ({
  type, props: { style: { display: "flex", ...style }, children: children.flat().filter((c) => c !== null && c !== undefined && c !== false) },
});
const img = (src: string, w: number, hgt: number, style: Record<string, unknown> = {}) => ({ type: "img", props: { src, width: w, height: hgt, style } });

const BG = "#0c1017", TEXT = "#ecebe4", MUTED = "#8790a5", GOLD = "#f7c548";
const tc = (tp?: string) => TYPE_COLOR[tp || ""] || "#5b6b82";

/** Só usa a imagem se ela existir e for PNG/JPEG/GIF (o renderizador não lê WebP). */
async function okImage(url: string | null | undefined) {
  if (!url) return null;
  try {
    const r = await fetch(url, { method: "HEAD" });
    return r.ok && /image\/(png|jpe?g|gif)/.test(r.headers.get("content-type") || "") ? url : null;
  } catch { return null; }
}
const initials = (n: string) => n.replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

async function avatar(t: Trainer | undefined, size: number) {
  const c1 = tc(t?.types[0]), c2 = tc(t?.types[1] || t?.types[0]);
  const photo = await okImage(t?.photo_url);
  const inner = size - 12;
  return h("div", { width: size, height: size, borderRadius: size, padding: 6, background: `linear-gradient(135deg, ${c1}, ${c2})`, flexShrink: 0 },
    photo ? img(photo, inner, inner, { borderRadius: inner, objectFit: "cover" })
      : h("div", { width: inner, height: inner, borderRadius: inner, background: "#1b2333", alignItems: "center", justifyContent: "center", color: TEXT, fontSize: inner * 0.38, fontWeight: 700 }, t ? initials(t.name) : "?"));
}
const typePill = (tp: string, size = 26) => h("div", { padding: `${size * 0.25}px ${size * 0.6}px`, borderRadius: 10, background: tc(tp), color: "#fff", fontSize: size, fontWeight: 700, textShadow: "0 1px 2px #0008" }, TYPE_PT[tp] || tp);

function frame(accent: string, kicker: string, body: Node, accent2 = accent) {
  return h("div", { width: 1200, height: 630, flexDirection: "column", background: BG, color: TEXT, fontFamily: "sans-serif", position: "relative" },
    h("div", { position: "absolute", top: 0, left: 0, width: 1200, height: 630, background: `radial-gradient(circle at 15% 0%, ${accent}55, transparent 55%), radial-gradient(circle at 95% 100%, ${accent2}44, transparent 55%)` }),
    h("div", { alignItems: "center", gap: 14, padding: "40px 56px 0", fontSize: 28, color: MUTED },
      h("div", { width: 40, height: 40, borderRadius: 10, background: "#1b2230", alignItems: "center", justifyContent: "center", border: "2px solid #33405c" },
        h("div", { width: 26, height: 26, borderRadius: 26, background: "linear-gradient(180deg, #e8584b 50%, #f2efe6 50%)" })),
      h("div", { color: TEXT, fontWeight: 700 }, "CobbleDex"), h("div", { color: accent, fontWeight: 700 }, "Arena"), h("div", {}, `· ${kicker}`)),
    h("div", { flex: 1, padding: "24px 56px 48px", flexDirection: "column", justifyContent: "center" }, body),
  );
}

async function tournamentCard(id: string) {
  const [t] = await sb<Tournament[]>(`tournaments?id=eq.${id}&select=*`);
  if (!t) return null;
  const parts = await sb<{ trainer_id: string }[]>(`tournament_participants?tournament_id=eq.${id}&select=trainer_id&order=seed`);
  const trainers = parts.length ? await sb<Trainer[]>(`trainers?id=in.(${parts.map((p) => p.trainer_id).join(",")})&select=id,name,photo_url,types,favorite_pokemon`) : [];
  const by = Object.fromEntries(trainers.map((x) => [x.id, x]));
  const champ = t.winner_id ? by[t.winner_id] : undefined;
  const accent = tc(champ?.types[0] || "fire");
  const head = h("div", { flexDirection: "column", gap: 10 },
    h("div", { fontSize: 26, color: t.status === "running" ? "#7fe7cf" : t.status === "finished" ? GOLD : MUTED, fontWeight: 700 }, `${STATUS_PT[t.status] || ""} · ${FORMAT_PT[t.format] || ""} · MD${t.best_of}`),
    h("div", { fontSize: t.name.length > 28 ? 60 : 76, fontWeight: 800, lineHeight: 1.05 }, t.name));
  if (t.status === "finished" && champ) {
    const order = [[t.runner_up_id, 2, 130], [t.winner_id, 1, 190], [t.third_id, 3, 130]] as const;
    const podium = await Promise.all(order.map(async ([pid, place, size]) => {
      const x = pid ? by[pid] : undefined;
      if (!x) return null;
      return h("div", { flexDirection: "column", alignItems: "center", gap: 10, width: 300 },
        h("div", { fontSize: place === 1 ? 54 : 40 }, ["", "🏆", "🥈", "🥉"][place]),
        await avatar(x, size),
        h("div", { fontSize: place === 1 ? 40 : 30, fontWeight: 800 }, x.name),
        place === 1 ? h("div", { fontSize: 24, color: GOLD, fontWeight: 700 }, "CAMPEÃO") : null);
    }));
    return frame(accent, "Torneio", h("div", { flexDirection: "column", gap: 18 }, head, h("div", { justifyContent: "center", alignItems: "flex-end", gap: 10, marginTop: 6 }, podium)), tc(champ.types[1] || champ.types[0]));
  }
  const shown = parts.slice(0, 10).map((p) => by[p.trainer_id]).filter(Boolean);
  const avs = await Promise.all(shown.map((x) => avatar(x, 96)));
  return frame(accent, "Torneio", h("div", { flexDirection: "column", gap: 34 }, head,
    h("div", { alignItems: "center", gap: 14 }, avs, parts.length > shown.length ? h("div", { fontSize: 30, color: MUTED }, `+${parts.length - shown.length}`) : null),
    h("div", { fontSize: 30, color: MUTED }, `${parts.length} treinadores${t.prizes?.[0]?.prize ? ` · 🎁 ${t.prizes[0].prize}` : ""}`)));
}

async function trainerCard(id: string) {
  const rows = sortRanking(await sb<RankRow[]>("rpc/ranking_for", { p_season: null }));
  const i = rows.findIndex((r) => r.id === id);
  if (i < 0) return null;
  const r = rows[i];
  const stat = (v: string | number, label: string) => h("div", { flexDirection: "column", alignItems: "flex-start", padding: "14px 22px", borderRadius: 18, background: "#151c29", border: "2px solid #273149" },
    h("div", { fontSize: 46, fontWeight: 800 }, String(v)), h("div", { fontSize: 22, color: MUTED }, label));
  return frame(tc(r.types[0]), i === 0 && r.points > 0 ? "👑 Mestre Pokémon" : "Treinador",
    h("div", { alignItems: "center", gap: 48 },
      await avatar(r, 300),
      h("div", { flexDirection: "column", gap: 18 },
        h("div", { fontSize: r.name.length > 14 ? 64 : 84, fontWeight: 800, lineHeight: 1 }, r.name),
        h("div", { gap: 10 }, r.types.map((tp) => typePill(tp, 28))),
        h("div", { gap: 12, marginTop: 10 }, stat(`#${i + 1}`, "ranking"), stat(r.points, "pontos"), stat(r.titles, "títulos"), stat(`${r.wins}–${r.losses}`, "V–D")))),
    tc(r.types[1] || r.types[0]));
}

async function rankingCard() {
  const rows = sortRanking(await sb<RankRow[]>("rpc/ranking_for", { p_season: null })).slice(0, 4);
  const lines = await Promise.all(rows.map(async (r, i) => h("div", { alignItems: "center", gap: 20, padding: "8px 18px", borderRadius: 18, background: i === 0 ? "#f7c54818" : "#151c2999", border: `2px solid ${i === 0 ? "#f7c54866" : "#273149"}` },
    h("div", { width: 56, fontSize: 36, fontWeight: 800, color: i === 0 ? GOLD : MUTED }, `${i + 1}º`),
    await avatar(r, 64),
    h("div", { flex: 1, fontSize: 36, fontWeight: 700 }, r.name),
    h("div", { fontSize: 24, color: MUTED }, `${r.titles} 🏆`),
    h("div", { width: 150, justifyContent: "flex-end", fontSize: 38, fontWeight: 800, color: i === 0 ? GOLD : TEXT }, `${r.points} pts`))));
  return frame(GOLD, "Ranking", h("div", { flexDirection: "column", gap: 10 }, h("div", { fontSize: 44, fontWeight: 800, marginBottom: 6 }, "Quem é o Mestre Pokémon?"), lines), "#9b7bff");
}

async function versusCard(a: string, b: string) {
  const ts = await sb<Trainer[]>(`trainers?id=in.(${a},${b})&select=id,name,photo_url,types,favorite_pokemon`);
  const A = ts.find((x) => x.id === a), B = ts.find((x) => x.id === b);
  if (!A || !B) return null;
  const ms = await sb<Match[]>(`matches?or=(and(a_id.eq.${a},b_id.eq.${b}),and(a_id.eq.${b},b_id.eq.${a}))&winner_id=not.is.null&is_bye=eq.false&select=a_id,b_id,winner_id,a_score,b_score,is_bye`);
  const wa = ms.filter((m) => m.winner_id === a).length, wb = ms.length - wa;
  const side = async (t: Trainer) => h("div", { flexDirection: "column", alignItems: "center", gap: 14, width: 380 }, await avatar(t, 220), h("div", { fontSize: 48, fontWeight: 800 }, t.name), h("div", { gap: 8 }, t.types.map((tp) => typePill(tp, 22))));
  return frame(tc(A.types[0]), "Confronto direto", h("div", { alignItems: "center", justifyContent: "space-between" },
    await side(A),
    h("div", { flexDirection: "column", alignItems: "center", gap: 8 }, h("div", { fontSize: 120, fontWeight: 800, lineHeight: 1 }, `${wa} × ${wb}`), h("div", { fontSize: 26, color: MUTED }, ms.length ? `${ms.length} partida(s)` : "primeiro duelo")),
    await side(B)), tc(B.types[0]));
}

async function teamCard(ids: string[], origin: string) {
  const cards = await Promise.all(ids.map(async (id) => {
    const src = await okImage(`${origin}/img/icons/${id}.png`);
    return h("div", { flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 10, width: 170, height: 230, padding: 12, borderRadius: 22, background: "#151c29", border: "2px solid #273149" },
      src ? img(src, 140, 140, { objectFit: "contain" }) : h("div", { width: 140, height: 140, alignItems: "center", justifyContent: "center", fontSize: 60, color: MUTED }, "?"),
      h("div", { fontSize: 24, fontWeight: 700, textAlign: "center" }, monName(id)));
  }));
  return frame("#ff5a4e", "Montador de time", h("div", { flexDirection: "column", gap: 30 }, h("div", { fontSize: 56, fontWeight: 800 }, "Meu time"), h("div", { gap: 14 }, cards)), "#3fd0b2");
}

const trainersBy = async (ids: string[]) => ids.length ? Object.fromEntries((await sb<Trainer[]>(`trainers?id=in.(${ids.join(",")})&select=id,name,photo_url,types,favorite_pokemon`)).map((x) => [x.id, x])) as Record<string, Trainer> : {};
const monIcon = async (id: string, origin: string, size: number) => {
  const src = await okImage(`${origin}/img/icons/${id}.png`);
  return h("div", { width: size, height: size, borderRadius: size * 0.22, background: "#151c29", border: "2px solid #273149", alignItems: "center", justifyContent: "center" },
    src ? img(src, size - 14, size - 14, { objectFit: "contain" }) : h("div", { fontSize: size * 0.3, color: MUTED }, "?"));
};
/** Linhas de líderes (ranking de medalhas / bolão). */
async function leaderRows(rows: { id: string; right: string; sub: string }[], by: Record<string, Trainer>) {
  return Promise.all(rows.map(async (r, i) => h("div", { alignItems: "center", gap: 20, padding: "8px 18px", borderRadius: 18, background: i === 0 ? "#f7c54818" : "#151c2999", border: `2px solid ${i === 0 ? "#f7c54866" : "#273149"}` },
    h("div", { width: 56, fontSize: 36, fontWeight: 800, color: i === 0 ? GOLD : MUTED }, `${i + 1}º`),
    await avatar(by[r.id], 64),
    h("div", { flex: 1, fontSize: 36, fontWeight: 700 }, by[r.id]?.name ?? "?"),
    h("div", { fontSize: 24, color: MUTED }, r.sub),
    h("div", { width: 190, justifyContent: "flex-end", fontSize: 36, fontWeight: 800, color: i === 0 ? GOLD : TEXT }, r.right))));
}

async function hallCard() {
  const { finished, rows } = await medalLeaders();
  const top = rows.slice(0, 4);
  const by = await trainersBy(top.map((r) => r.id));
  const lines = await leaderRows(top.map((r) => ({ id: r.id, right: `${r.gold} 🏆`, sub: `🥈 ${r.silver} · 🥉 ${r.bronze}` })), by);
  return frame(GOLD, "Hall da Fama", h("div", { flexDirection: "column", gap: 10 }, h("div", { fontSize: 44, fontWeight: 800, marginBottom: 6 }, `Hall da Fama · ${finished} torneio(s)`), lines), tc(by[top[0]?.id]?.types[0]));
}

async function draftCard(id: string, origin: string) {
  const [m] = await sb<{ a_id: string | null; b_id: string | null; tournament_id: string }[]>(`matches?id=eq.${id}&select=a_id,b_id,tournament_id`);
  if (!m?.a_id || !m.b_id) return null;
  const [by, [t], [d]] = await Promise.all([trainersBy([m.a_id, m.b_id]), sb<Tournament[]>(`tournaments?id=eq.${m.tournament_id}&select=name`), sb<DraftRow[]>(`drafts?match_id=eq.${id}&select=*`)]);
  const A = by[m.a_id], B = by[m.b_id];
  if (!A || !B) return null;
  const side = async (tr: Trainer, s: string) => {
    const line = d ? draftLineup(d, s).slice(0, 6) : [];
    return h("div", { flexDirection: "column", alignItems: "center", gap: 12, width: 470 },
      await avatar(tr, 150), h("div", { fontSize: 42, fontWeight: 800 }, tr.name),
      h("div", { gap: 8, flexWrap: "wrap", justifyContent: "center", width: 470 }, line.length ? await Promise.all(line.map((x) => monIcon(x, origin, 72))) : [h("div", { fontSize: 24, color: MUTED }, "sem escolhas ainda")]));
  };
  const status = !d ? "não começou" : d.status === "done" ? "times definidos" : "ao vivo";
  return frame("#ff5a4e", `Draft · ${t?.name ?? ""}`, h("div", { alignItems: "center", justifyContent: "space-between" },
    await side(A, "a"),
    h("div", { flexDirection: "column", alignItems: "center", gap: 8 }, h("div", { fontSize: 80, fontWeight: 800, color: "#ff5a4e" }, "VS"), h("div", { fontSize: 24, color: d?.status === "open" ? "#ff9a90" : MUTED, fontWeight: 700 }, status)),
    await side(B, "b")), tc(B.types[0]));
}

async function statsCard(origin: string) {
  const top = await usageTop(6);
  const cards = await Promise.all(top.map(async ([id, c]) => h("div", { flexDirection: "column", alignItems: "center", gap: 8, width: 170 },
    await monIcon(id, origin, 150), h("div", { fontSize: 24, fontWeight: 700 }, monName(id)), h("div", { fontSize: 22, color: "#7fe7cf", fontWeight: 700 }, `× ${c}`))));
  return frame("#3fd0b2", "Estatísticas", h("div", { flexDirection: "column", gap: 28 }, h("div", { fontSize: 56, fontWeight: 800 }, "Pokémon mais usados"),
    cards.length ? h("div", { gap: 14 }, cards) : h("div", { fontSize: 30, color: MUTED }, "Os times ainda não foram registrados.")), "#338ced");
}

async function bolaoCard() {
  const top = (await bolaoLeaders()).slice(0, 4);
  const by = await trainersBy(top.map((r) => r.id));
  const lines = await leaderRows(top.map((r) => ({ id: r.id, right: `${r.hits} ✔`, sub: `${r.total ? Math.round((r.hits / r.total) * 100) : 0}% · ${r.hits}/${r.total}` })), by);
  return frame("#9b7bff", "Bolão", h("div", { flexDirection: "column", gap: 10 }, h("div", { fontSize: 44, fontWeight: 800, marginBottom: 6 }, "Placar do bolão"),
    lines.length ? lines : [h("div", { fontSize: 30, color: MUTED }, "Ninguém palpitou ainda.")]), GOLD);
}

function wheelCard(live: boolean) {
  const cols = ["#ff5a4e", "#f7c548", "#2fc4a5", "#5aa3ff", "#a66bff", "#ff7eb6", "#ff9a4d", "#6fcf5a"];
  const wheel = h("div", { width: 340, height: 340, borderRadius: 340, border: "10px solid #ffffff22", backgroundImage: `conic-gradient(${cols.map((c, i) => `${c} ${i * 45}deg ${(i + 1) * 45}deg`).join(", ")})`, alignItems: "center", justifyContent: "center", flexShrink: 0 },
    h("div", { width: 70, height: 70, borderRadius: 70, background: BG, border: `6px solid ${TEXT}` }));
  return frame(live ? "#ff5a4e" : GOLD, live ? "🔴 Ao vivo" : "Roleta", h("div", { alignItems: "center", gap: 56 }, wheel,
    h("div", { flexDirection: "column", gap: 16 }, h("div", { fontSize: 76, fontWeight: 800, lineHeight: 1.05 }, live ? "Roleta ao vivo" : "Roleta"),
      h("div", { fontSize: 32, color: MUTED, maxWidth: 600 }, live ? "Entra pra ver a roda girar junto com a turma." : "Pokémon, itens, elementos, naturezas, treinadores ou uma lista sua."))), "#a66bff");
}

async function challengesCard(origin: string) {
  const c = await currentChallenge();
  if (!c) return frame("#a66bff", "Desafios", h("div", { fontSize: 72, fontWeight: 800 }, "Desafios da semana"), GOLD);
  const team = Array.isArray(c.params.team) ? (c.params.team as string[]).slice(0, 3) : c.params.mon ? [String(c.params.mon)] : [];
  const tp = typeof c.params.type === "string" ? c.params.type : null;
  const icons = await Promise.all(team.map((id) => monIcon(id, origin, 130)));
  return frame(tp ? tc(tp) : "#a66bff", "🎯 Desafio da semana", h("div", { flexDirection: "column", gap: 18 },
    h("div", { fontSize: c.title.length > 26 ? 60 : 78, fontWeight: 800, lineHeight: 1.05 }, c.title),
    c.description ? h("div", { fontSize: 30, color: "#c3c7d2", maxWidth: 1050 }, c.description.length > 140 ? c.description.slice(0, 139) + "…" : c.description) : null,
    h("div", { alignItems: "center", gap: 14 }, h("div", { padding: "8px 20px", borderRadius: 999, background: "#a66bff33", border: "2px solid #a66bff88", fontSize: 28, fontWeight: 700, color: "#e2d4ff" }, `+${c.points} pts`), tp ? typePill(tp, 28) : null, icons)), GOLD);
}

async function trainersCard() {
  const ts = await sb<Trainer[]>("trainers?active=eq.true&select=id,name,photo_url,types,favorite_pokemon&order=name");
  const shown = ts.slice(0, 12);
  const avs = await Promise.all(shown.map(async (t) => h("div", { flexDirection: "column", alignItems: "center", gap: 6, width: 170 }, await avatar(t, 112), h("div", { fontSize: 24, fontWeight: 700 }, t.name))));
  return frame("#2fc4a5", "Treinadores", h("div", { flexDirection: "column", gap: 20 }, h("div", { fontSize: 50, fontWeight: 800 }, `Os ${ts.length} treinadores da Arena`), h("div", { flexWrap: "wrap", gap: 10, rowGap: 14 }, avs)), "#5aa3ff");
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const p = url.searchParams;
  let el = null;
  try {
    const kind = p.get("t");
    if (kind === "tournament" && uuid(p.get("id"))) el = await tournamentCard(p.get("id")!);
    else if (kind === "trainer" && uuid(p.get("id"))) el = await trainerCard(p.get("id")!);
    else if (kind === "ranking") el = await rankingCard();
    else if (kind === "versus" && uuid(p.get("a")) && uuid(p.get("b"))) el = await versusCard(p.get("a")!, p.get("b")!);
    else if (kind === "hall") el = await hallCard();
    else if (kind === "draft" && uuid(p.get("id"))) el = await draftCard(p.get("id")!, url.origin);
    else if (kind === "stats") el = await statsCard(url.origin);
    else if (kind === "bolao") el = await bolaoCard();
    else if (kind === "wheel") el = wheelCard(p.get("live") === "1");
    else if (kind === "challenges") el = await challengesCard(url.origin);
    else if (kind === "trainers") el = await trainersCard();
    else if (kind === "team") el = await teamCard((p.get("m") || "").split(",").filter((x) => /^[a-z0-9_-]{1,40}$/.test(x)).slice(0, 6), url.origin);
  } catch { el = null; }
  if (!el) el = frame("#ff5a4e", "Guia do COBBLEVERSE", h("div", { flexDirection: "column", gap: 16 }, h("div", { fontSize: 84, fontWeight: 800 }, "CobbleDex"), h("div", { fontSize: 34, color: MUTED }, "Pokédex, spawns, estruturas, torneios e ranking dos treinadores.")), "#3fd0b2");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new ImageResponse(el as any, { width: 1200, height: 630, emoji: "twemoji", headers: { "cache-control": "public, max-age=60, s-maxage=300, stale-while-revalidate=86400" } });
}
