// Prévias de link (WhatsApp, Discord, Telegram…): os robôs não rodam o React, então para eles a página
// já sai com título, descrição e imagem do torneio/treinador. Para gente de verdade nada muda.
import { next } from "@vercel/functions";
import { sb, sortRanking, esc, uuid, monName, medalLeaders, bolaoLeaders, usageTop, draftLineup, currentChallenge, TYPE_PT, FORMAT_PT, STATUS_PT, type Trainer, type Tournament, type RankRow, type DraftRow } from "./api/_lib.js";

export const config = { matcher: ["/tournament/:path*", "/trainer/:path*", "/ranking", "/versus", "/team", "/hall", "/draft/:path*", "/stats", "/bolao", "/wheel", "/challenges", "/trainers"] };

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|facebookcatalog|whatsapp|telegram|discord|twitter|slack|linkedin|embedly|preview|skype|vkshare|pinterest|redditbot|applebot|google-inspectiontool|mastodon|signal/i;
type Meta = { title: string; desc: string; image: string };

async function metaFor(url: URL): Promise<Meta | null> {
  const [, kind, raw] = url.pathname.split("/");
  const og = (q: string) => `${url.origin}/api/og?${q}`;
  if (kind === "tournament") {
    const id = uuid(raw); if (!id) return null;
    const [t] = await sb<Tournament[]>(`tournaments?id=eq.${id}&select=*`);
    if (!t) return null;
    const ids = [t.winner_id, t.runner_up_id, t.third_id].filter(Boolean).join(",");
    const names = ids ? Object.fromEntries((await sb<Trainer[]>(`trainers?id=in.(${ids})&select=id,name`)).map((x) => [x.id, x.name])) : {};
    const parts = await sb<{ trainer_id: string }[]>(`tournament_participants?tournament_id=eq.${id}&select=trainer_id`);
    const desc = t.status === "finished" && t.winner_id
      ? `🏆 Campeão: ${names[t.winner_id] ?? "?"}${t.runner_up_id ? ` · 🥈 ${names[t.runner_up_id] ?? "?"}` : ""}${t.third_id ? ` · 🥉 ${names[t.third_id] ?? "?"}` : ""}`
      : `${STATUS_PT[t.status] ?? ""} · ${parts.length} treinadores · ${FORMAT_PT[t.format] ?? ""}, melhor de ${t.best_of}`;
    return { title: `${t.name} — CobbleDex Arena`, desc, image: og(`t=tournament&id=${id}`) };
  }
  if (kind === "trainer") {
    const id = uuid(raw); if (!id) return null;
    const rows = sortRanking(await sb<RankRow[]>("rpc/ranking_for", { p_season: null }));
    const i = rows.findIndex((r) => r.id === id); if (i < 0) return null;
    const r = rows[i];
    return { title: `${r.name} — Treinador ${r.types.map((x) => TYPE_PT[x] ?? x).join("/")}`, desc: `#${i + 1} no ranking geral · ${r.points} pts · ${r.titles} título(s) · ${r.wins}V–${r.losses}D`, image: og(`t=trainer&id=${id}`) };
  }
  if (kind === "ranking") {
    const rows = sortRanking(await sb<RankRow[]>("rpc/ranking_for", { p_season: null })).filter((r) => r.points > 0).slice(0, 3);
    return { title: "Ranking — quem é o Mestre Pokémon?", desc: rows.length ? rows.map((r, i) => `${["🥇", "🥈", "🥉"][i]} ${r.name} (${r.points} pts)`).join(" · ") : "Ranking dos treinadores do servidor.", image: og("t=ranking") };
  }
  if (kind === "versus") {
    const a = uuid(url.searchParams.get("a")), b = uuid(url.searchParams.get("b"));
    if (!a || !b) return null;
    const ts = await sb<Trainer[]>(`trainers?id=in.(${a},${b})&select=id,name`);
    const n = (x: string) => ts.find((t) => t.id === x)?.name ?? "?";
    return { title: `${n(a)} × ${n(b)} — Confronto direto`, desc: "Retrospecto, partidas e torneios entre os dois na CobbleDex Arena.", image: og(`t=versus&a=${a}&b=${b}`) };
  }
  if (kind === "team") {
    const mons = (url.searchParams.get("t") || "").split(",").filter((x) => /^[a-z0-9_-]{1,40}$/.test(x)).slice(0, 6);
    if (!mons.length) return null;
    return { title: `Time: ${mons.map(monName).join(", ")}`, desc: "Fraquezas, resistências e cobertura de tipos no Montador de time da CobbleDex.", image: og(`t=team&m=${mons.join(",")}`) };
  }
  if (kind === "hall") {
    const { finished, rows } = await medalLeaders();
    const top = rows.slice(0, 3);
    const names = top.length ? Object.fromEntries((await sb<Trainer[]>(`trainers?id=in.(${top.map((r) => r.id).join(",")})&select=id,name`)).map((x) => [x.id, x.name])) : {};
    return { title: "Hall da Fama — CobbleDex Arena", desc: top.length ? `${finished} torneio(s) decidido(s) · ${top.map((r) => `🏆 ${names[r.id] ?? "?"} (${r.gold})`).join(" · ")}` : "Campeões, medalhas e recordes da Arena.", image: og("t=hall") };
  }
  if (kind === "draft") {
    const id = uuid(raw); if (!id) return null;
    const [m] = await sb<{ a_id: string | null; b_id: string | null; tournament_id: string }[]>(`matches?id=eq.${id}&select=a_id,b_id,tournament_id`);
    if (!m?.a_id || !m.b_id) return null;
    const [ts, [t], [d]] = await Promise.all([sb<Trainer[]>(`trainers?id=in.(${m.a_id},${m.b_id})&select=id,name`), sb<Tournament[]>(`tournaments?id=eq.${m.tournament_id}&select=name`), sb<DraftRow[]>(`drafts?match_id=eq.${id}&select=*`)]);
    const n = (x: string) => ts.find((y) => y.id === x)?.name ?? "?";
    const la = d ? draftLineup(d, "a") : [], lb = d ? draftLineup(d, "b") : [];
    const desc = !d ? `Draft ainda não começou · ${t?.name ?? ""}` : d.status === "done" ? `${n(m.a_id)}: ${la.map(monName).join(", ")} · ${n(m.b_id)}: ${lb.map(monName).join(", ")}` : `🔴 Draft ao vivo · ${t?.name ?? ""}`;
    return { title: `Draft: ${n(m.a_id)} × ${n(m.b_id)}`, desc, image: og(`t=draft&id=${id}`) };
  }
  if (kind === "stats") {
    const top = await usageTop(5);
    return { title: "Estatísticas — CobbleDex Arena", desc: top.length ? `Mais usados: ${top.map(([id, c]) => `${monName(id)} (${c})`).join(", ")}` : "Pokémon mais usados, vitórias por tipo e rivalidades.", image: og("t=stats") };
  }
  if (kind === "bolao") {
    const top = (await bolaoLeaders()).slice(0, 3);
    const names = top.length ? Object.fromEntries((await sb<Trainer[]>(`trainers?id=in.(${top.map((r) => r.id).join(",")})&select=id,name`)).map((x) => [x.id, x.name])) : {};
    return { title: "Bolão — quem acerta mais?", desc: top.length ? top.map((r, i) => `${["🥇", "🥈", "🥉"][i]} ${names[r.id] ?? "?"} (${r.hits}/${r.total})`).join(" · ") : "Palpite em quem vence cada partida dos torneios.", image: og("t=bolao") };
  }
  if (kind === "wheel") {
    const live = url.searchParams.get("live") === "1";
    return live
      ? { title: "🔴 Roleta ao vivo — CobbleDex", desc: "Entra pra ver a roda girar junto com a turma: todo mundo vê o mesmo sorteio na hora.", image: og("t=wheel&live=1") }
      : { title: "Roleta — CobbleDex", desc: "Sorteie Pokémon, itens, elementos, naturezas, treinadores ou uma lista sua.", image: og("t=wheel") };
  }
  if (kind === "challenges") {
    const c = await currentChallenge();
    return { title: c ? `🎯 Desafio da semana: ${c.title}` : "Desafios — CobbleDex Arena", desc: c ? `${c.description ?? ""} · +${c.points} pts no ranking`.replace(/^ · /, "") : "Uma regra diferente por semana, valendo pontos no ranking.", image: og("t=challenges") };
  }
  if (kind === "trainers" && !raw) {
    const ts = await sb<Trainer[]>("trainers?active=eq.true&select=id,name,types&order=name");
    return { title: `Os ${ts.length} treinadores da Arena`, desc: ts.map((t) => `${t.name} (${t.types.map((x) => TYPE_PT[x] ?? x).join("/")})`).join(" · ").slice(0, 280), image: og("t=trainers") };
  }
  return null;
}

export default async function middleware(req: Request) {
  if (!BOT.test(req.headers.get("user-agent") || "")) return next();
  try {
    const url = new URL(req.url);
    const m = await metaFor(url);
    if (!m) return next();
    const html = await (await fetch(new URL("/index.html", url))).text();
    const tags = [
      `<title>${esc(m.title)}</title>`,
      `<meta name="description" content="${esc(m.desc)}">`,
      `<meta property="og:type" content="website">`, `<meta property="og:site_name" content="CobbleDex">`,
      `<meta property="og:url" content="${esc(url.href)}">`, `<meta property="og:title" content="${esc(m.title)}">`,
      `<meta property="og:description" content="${esc(m.desc)}">`, `<meta property="og:image" content="${esc(m.image)}">`,
      `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`,
      `<meta name="twitter:card" content="summary_large_image">`, `<meta name="twitter:image" content="${esc(m.image)}">`,
    ].join("\n  ");
    const out = html.replace(/<!--og-->[\s\S]*?<!--\/og-->/, tags);
    return new Response(out, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=120" } });
  } catch {
    return next();
  }
}
