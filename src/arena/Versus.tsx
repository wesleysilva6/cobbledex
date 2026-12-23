// Confronto direto: retrospecto entre dois treinadores.
import { Link, useSearchParams } from "react-router-dom";
import { tr, locale } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { PageHead, PageLoading, ErrorBox, EmptyBox, Select, cssVars, typeName, tcVar, TypeIcon } from "../lib/ui";
import { useAsync, getMisc, dexById } from "../lib/data";
import { effectiveness, multLabel, multClass } from "../lib/format";
import { listTrainers, listTournaments, allParticipations, allMatches, type Trainer, type Match } from "./api";
import { Avatar, ElementChips, TeamStrip } from "./parts";
import { ShareBtn, slug } from "./share";
import { versusImage } from "./cards";

const STAGE: Record<string, [string, string]> = { group: ["Grupos", "Groups"], ko: ["Mata-mata", "Knockout"], rep: ["Repescagem", "Repechage"], main: ["", ""] };

export default function Versus() {
  const [sp, setSp] = useSearchParams();
  const { data, error } = useAsync(() => Promise.all([listTrainers(), listTournaments(), allParticipations(), allMatches(), getMisc(), dexById()]));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [trainers, tours, parts, matches, misc, dex] = data;
  const byId = Object.fromEntries(trainers.map((t) => [t.id, t]));
  const tourById = Object.fromEntries(tours.map((t) => [t.id, t]));
  const aId = sp.get("a") || "", bId = sp.get("b") || "";
  const A = byId[aId], B = byId[bId];
  const set = (k: "a" | "b", v: string) => { const n = new URLSearchParams(sp); n.set(k, v); setSp(n, { replace: true }); };
  const opts = trainers.map((t) => ({ value: t.id, label: t.name }));

  const picker = (
    <div className="vs-pickers">
      <Select value={aId} onChange={(v) => set("a", v)} options={opts.filter((o) => o.value !== bId)} placeholder={tr("Escolha o treinador", "Pick a trainer")} />
      <button className="icon-btn" title={tr("Inverter", "Swap")} onClick={() => setSp({ a: bId, b: aId }, { replace: true })}><Ic n="trade" /></button>
      <Select value={bId} onChange={(v) => set("b", v)} options={opts.filter((o) => o.value !== aId)} placeholder={tr("Escolha o rival", "Pick a rival")} />
    </div>
  );
  if (!A || !B) return <>
    <PageHead title={tr("Confronto direto", "Head to head")} eyebrow="Arena" lead={tr("Escolha dois treinadores para ver o retrospecto: vitórias, partidas e torneios em que se enfrentaram.", "Pick two trainers to see their record: wins, matches and tournaments where they met.")} />
    {picker}
    <EmptyBox icon="versus">{tr("Selecione os dois lados.", "Select both sides.")}</EmptyBox>
  </>;

  const h2h = matches.filter((m) => (m.a_id === aId && m.b_id === bId) || (m.a_id === bId && m.b_id === aId));
  const winsA = h2h.filter((m) => m.winner_id === aId).length, winsB = h2h.length - winsA;
  const games = (id: string) => h2h.reduce((s, m) => s + (m.a_id === id ? m.a_score : m.b_score), 0);
  const both = tours.filter((t) => parts.some((p) => p.tournament_id === t.id && p.trainer_id === aId) && parts.some((p) => p.tournament_id === t.id && p.trainer_id === bId));
  const place = (tid: string, id: string) => { const t = tourById[tid]; return t.winner_id === id ? 1 : t.runner_up_id === id ? 2 : t.third_id === id ? 3 : 0; };
  const fin = both.filter((t) => t.status === "finished");
  const ahead = (id: string, other: string) => fin.filter((t) => { const p = place(t.id, id), o = place(t.id, other); return p && (!o || p < o); }).length;
  const stats = (id: string) => {
    const mine = matches.filter((m) => m.a_id === id || m.b_id === id);
    const w = mine.filter((m) => m.winner_id === id).length;
    return { titles: tours.filter((t) => t.status === "finished" && t.winner_id === id).length, w, l: mine.length - w };
  };
  const sa = stats(aId), sb = stats(bId);
  // elemento contra elemento (o melhor tipo do atacante contra os tipos do defensor)
  const elem = (atk: Trainer, def: Trainer) => {
    const eff = effectiveness(misc.typechart, def.types);
    return Math.max(...atk.types.map((tp) => eff[tp] ?? 1));
  };
  const ea = elem(A, B), eb = elem(B, A);
  const pct = h2h.length ? Math.round((winsA / h2h.length) * 100) : 50;
  const lead = winsA === winsB ? null : winsA > winsB ? A : B;

  return (
    <>
      <PageHead title={tr("Confronto direto", "Head to head")} eyebrow="Arena"
        right={<div className="tour-admin"><ShareBtn title={tr("Compartilhar confronto", "Share head to head")} filename={`${slug(A.name)}-x-${slug(B.name)}.png`}
          render={() => versusImage({ A, B, wa: winsA, wb: winsB, recent: [...h2h].sort((x, y) => (y.played_at || "").localeCompare(x.played_at || "")), tourName: (id) => tourById[id]?.name || "" })}
          caption={() => [`⚔️ ${A.name} ${winsA} × ${winsB} ${B.name}`, h2h.length ? (lead ? tr(`${lead.name} está na frente no confronto direto!`, `${lead.name} leads the head to head!`) : tr("Tudo empatado!", "All square!")) : tr("Ainda não se enfrentaram.", "They haven't met yet."), "", `${location.origin}/versus?a=${A.id}&b=${B.id}`].join("\n")} /></div>} />
      {picker}
      <section className="vs-hero" style={cssVars({ "--ca": `var(--t-${A.types[0] || "normal"})`, "--cb": `var(--t-${B.types[0] || "normal"})` })}>
        <Link to={`/trainer/${A.id}`} className="vs-side"><Avatar t={A} size={112} /><b>{A.name}</b><span className="row" style={{ justifyContent: "center" }}><ElementChips types={A.types} /></span></Link>
        <div className="vs-score">
          <div className="vs-nums"><b>{winsA}</b><i>×</i><b>{winsB}</b></div>
          <small>{h2h.length ? tr(`${h2h.length} partida(s) · ${lead ? `${lead.name} na frente` : "empatados"}`, `${h2h.length} match(es) · ${lead ? `${lead.name} leads` : "tied"}`) : tr("ainda não se enfrentaram", "haven't met yet")}</small>
          {h2h.length > 0 && <div className="vs-bar"><span style={{ width: `${pct}%` }} /></div>}
          {h2h.some((m) => m.a_score + m.b_score > 1) && <small className="muted">{tr("batalhas", "battles")}: {games(aId)} × {games(bId)}</small>}
        </div>
        <Link to={`/trainer/${B.id}`} className="vs-side"><Avatar t={B} size={112} /><b>{B.name}</b><span className="row" style={{ justifyContent: "center" }}><ElementChips types={B.types} /></span></Link>
      </section>

      <div className="vs-compare card">
        {([
          [sa.titles, tr("títulos", "titles"), sb.titles],
          [`${sa.w}–${sa.l}`, tr("vitórias–derrotas (geral)", "wins–losses (overall)"), `${sb.w}–${sb.l}`],
          [ahead(aId, bId), tr(`terminou na frente (${fin.length} torneios juntos)`, `finished ahead (${fin.length} shared tournaments)`), ahead(bId, aId)],
        ] as [number | string, string, number | string][]).map(([x, label, y], i) => (
          <div key={i} className="vc-row"><b className={typeof x === "number" && typeof y === "number" && x > y ? "lead" : ""}>{x}</b><span>{label}</span><b className={typeof x === "number" && typeof y === "number" && y > x ? "lead" : ""}>{y}</b></div>
        ))}
        <div className="vc-row elem">
          <span className={`mult ${multClass(ea) || "x1"}`}>{multLabel(ea)}</span>
          <span>{tr("vantagem de elemento", "element advantage")} <small className="muted">({A.types.map(typeName).join("/")} → {B.types.map(typeName).join("/")} · {B.types.map(typeName).join("/")} → {A.types.map(typeName).join("/")})</small></span>
          <span className={`mult ${multClass(eb) || "x1"}`}>{multLabel(eb)}</span>
        </div>
      </div>

      <div className="grid cols-2">
        <section className="card">
          <div className="card-title"><Ic n="sword" /><h2>{tr("Partidas entre eles", "Matches between them")}</h2></div>
          {h2h.length ? <ul className="hist-list">{h2h.map((m: Match) => {
            const t = tourById[m.tournament_id];
            const w = byId[m.winner_id!];
            const sx = m.a_id === aId ? m.a_score : m.b_score, sy = m.a_id === aId ? m.b_score : m.a_score;
            return <li key={m.id}><Link to={`/tournament/${m.tournament_id}`}>
              <span className={`wl ${m.winner_id === aId ? "w" : "l"}`}>{m.winner_id === aId ? "A" : "B"}</span>
              <span><b>{w?.name} {tr("venceu", "won")}{m.walkover ? tr(" por W.O.", " by walkover") : t && t.best_of > 1 ? ` · ${sx}–${sy}` : ""}</b><small className="muted">{t?.name}{STAGE[m.stage]?.[0] ? ` · ${tr(STAGE[m.stage][0], STAGE[m.stage][1])}` : ""}{m.played_at ? ` · ${new Date(m.played_at).toLocaleDateString(locale)}` : ""}</small></span>
            </Link></li>;
          })}</ul> : <p className="muted">{tr("Nenhuma partida entre os dois ainda.", "No matches between them yet.")}</p>}
        </section>
        <section className="card">
          <div className="card-title"><Ic n="trophy" /><h2>{tr("Torneios juntos", "Shared tournaments")}</h2><span className="spacer" /><span className="count"><b>{both.length}</b></span></div>
          {both.length ? <ul className="hist-list">{both.map((t) => {
            const team = (id: string) => parts.find((p) => p.tournament_id === t.id && p.trainer_id === id)?.team || [];
            const pl = (id: string) => { const p = place(t.id, id); return p ? ["", "🥇", "🥈", "🥉"][p] : ""; };
            return <li key={t.id}><Link to={`/tournament/${t.id}`} className="vs-tour">
              <span><b>{t.name}</b><small className="muted">{t.status === "finished" ? tr("encerrado", "finished") : t.status === "running" ? tr("em andamento", "in progress") : tr("inscrições", "sign-ups")}</small></span>
              <span className="vs-teams"><span>{pl(aId)} <TeamStrip team={team(aId)} dex={dex} size={22} link={false} /></span><span>{pl(bId)} <TeamStrip team={team(bId)} dex={dex} size={22} link={false} /></span></span>
            </Link></li>;
          })}</ul> : <p className="muted">{tr("Nunca jogaram o mesmo torneio.", "Never played the same tournament.")}</p>}
        </section>
      </div>
      <p className="muted" style={{ fontSize: ".8rem", marginTop: 14 }}>
        {A.types.map((tp) => <span key={tp} className="tmini" style={tcVar(tp)}><TypeIcon tp={tp} />{typeName(tp)}</span>)} {tr("contra", "vs")} {B.types.map((tp) => <span key={tp} className="tmini" style={tcVar(tp)}><TypeIcon tp={tp} />{typeName(tp)}</span>)} — {tr("a vantagem de elemento usa a tabela de tipos do jogo, só por curiosidade: o que decide é o time.", "element advantage uses the game's type chart, just for fun: the team is what decides.")}
      </p>
    </>
  );
}
