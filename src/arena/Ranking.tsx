// Ranking: quem é o grande Mestre Pokémon. Por temporada (o ranking zera a cada uma) ou geral.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { tr, locale } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { PageHead, EmptyBox, PageLoading, ErrorBox, cssVars, MonImg, toast } from "../lib/ui";
import { useAsync, dexById } from "../lib/data";
import {
  listRanking, listTournaments, listSeasons, listTrainers, allParticipations, currentSeason, newSeason, sortRanking, useAuth, useLive, supabase, q,
  DEFAULT_POINTS, type RankRow, type Season, type Trainer,
} from "./api";
import { Avatar, ElementChips, Modal, ConfirmBtn } from "./parts";
import { ShareModal, rankingImage } from "./share";
import { rankingCaption } from "./cards";

const fmtDate = (d: string) => new Date(d + "T12:00").toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" });

export default function Ranking() {
  const { isAdmin } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [rev, setRev] = useState(0);
  const base = useAsync(() => Promise.all([listSeasons(), listTournaments(), listTrainers(), allParticipations(), dexById()]), [rev]);
  const seasons = base.data?.[0];
  const cur = seasons ? currentSeason(seasons) : null;
  const scope = sp.get("s") || cur?.id || "all";
  const seasonId = scope === "all" ? null : scope;
  const rank = useAsync(() => (base.data ? listRanking(seasonId) : Promise.resolve(null)), [scope, !!base.data, rev]);
  const [creating, setCreating] = useState(false);
  const [sharing, setSharing] = useState(false);
  useEffect(() => { if (sp.get("season") === "new" && isAdmin) setCreating(true); }, [sp, isAdmin]);
  useLive("ranking", [{ table: "matches" }, { table: "tournaments" }, { table: "seasons" }], () => setRev((x) => x + 1));

  const usage = useMemo(() => {
    if (!base.data) return [];
    const [, tours, , parts] = base.data;
    const inScope = new Set(tours.filter((t) => !seasonId || t.season_id === seasonId).map((t) => t.id));
    const cnt = new Map<string, number>();
    for (const p of parts) if (inScope.has(p.tournament_id)) for (const m of p.team) cnt.set(m, (cnt.get(m) || 0) + 1);
    return [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
  }, [base.data, seasonId]);

  if (base.error || rank.error) return <ErrorBox error={(base.error || rank.error)!} />;
  if (!base.data || !rank.data) return <PageLoading />;
  const [, tours, trainers, , dex] = base.data;
  const byId = Object.fromEntries(trainers.map((t) => [t.id, t]));
  const rows = sortRanking(rank.data);
  const season = seasons!.find((s) => s.id === seasonId);
  const finished = tours.filter((t) => t.status === "finished" && (!seasonId || t.season_id === seasonId)).length;
  const podium = rows.slice(0, 3);
  const leader = podium[0]?.points > 0 ? podium[0] : null;
  const P = DEFAULT_POINTS;
  const closed = seasons!.filter((s) => s.ends_on);
  const pick = (s: string) => setSp(s === (cur?.id || "all") ? {} : { s }, { replace: true });
  const closeModal = () => { setCreating(false); if (sp.get("season")) { sp.delete("season"); setSp(sp, { replace: true }); } };

  const title = season ? (season.ends_on ? tr("Campeão da temporada", "Season champion") : tr("Mestre Pokémon da temporada", "Season Pokémon Master")) : tr("Mestre Pokémon de todos os tempos", "All-time Pokémon Master");
  return (
    <>
      <PageHead title={tr("Ranking", "Ranking")} eyebrow="Arena"
        lead={season
          ? tr(`${season.name}${season.ends_on ? ` (${fmtDate(season.starts_on)} – ${fmtDate(season.ends_on)})` : ` · desde ${fmtDate(season.starts_on)}`}. ${finished} torneio(s) encerrado(s).`, `${season.name}${season.ends_on ? ` (${fmtDate(season.starts_on)} – ${fmtDate(season.ends_on)})` : ` · since ${fmtDate(season.starts_on)}`}. ${finished} finished tournament(s).`)
          : tr(`Todas as temporadas somadas. ${finished} torneio(s) encerrado(s).`, `All seasons combined. ${finished} finished tournament(s).`)}
        right={(rows.length || isAdmin) ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
          {rows.length > 0 && <button className="btn" onClick={() => setSharing(true)}><Ic n="share" /> {tr("Compartilhar ranking", "Share ranking")}</button>}
          {isAdmin && <button className="btn" onClick={() => setCreating(true)}><Ic n="plus" /> {tr("Nova temporada", "New season")}</button>}
        </div> : undefined} />
      {sharing && <ShareModal title={tr("Compartilhar ranking", "Share ranking")} filename="cobbledex-ranking.png" render={() => rankingImage(rows)} caption={rankingCaption(rows, season?.name)} onClose={() => setSharing(false)} />}

      <div className="seg wrap season-seg">
        {seasons!.map((s) => <button key={s.id} className={scope === s.id ? "on" : ""} onClick={() => pick(s.id)}>{!s.ends_on && <span className="live-dot" />}{s.name}</button>)}
        <button className={scope === "all" ? "on" : ""} onClick={() => pick("all")}><Ic n="globe" /> {tr("Geral", "All-time")}</button>
      </div>

      {!rows.length ? <EmptyBox icon="medal">{tr("Ainda não há treinadores. O admin cadastra pela tela de Treinadores.", "No trainers yet. The admin registers them on the Trainers page.")}</EmptyBox> : <>
        {leader && (
          <div className="podium">
            {[1, 0, 2].map((i) => podium[i] && (
              <Link key={podium[i].id} to={`/trainer/${podium[i].id}`} className={`pod p${i + 1}`} style={cssVars({ "--c1": `var(--t-${podium[i].types[0] || "normal"})` })}>
                {i === 0 && <span className="pod-crown"><Ic n="crown" /></span>}
                <Avatar t={podium[i]} size={i === 0 ? 104 : 80} />
                <b>{podium[i].name}</b>
                <span className="pod-pts">{podium[i].points} pts</span>
                <span className="pod-titles">{podium[i].titles} <Ic n="trophy" /></span>
                <div className="pod-base">{i + 1}º</div>
              </Link>
            ))}
          </div>
        )}
        <div className="table-wrap"><table className="rank-table">
          <thead><tr><th className="num">#</th><th>{tr("Treinador", "Trainer")}</th><th>{tr("Elemento", "Element")}</th><th className="num" title={tr("Títulos", "Titles")}>🥇</th><th className="num" title={tr("Vices", "Runner-ups")}>🥈</th><th className="num" title={tr("3º lugares", "3rd places")}>🥉</th><th className="num">{tr("V–D", "W–L")}</th><th className="num">{tr("Torneios", "Tourn.")}</th><th className="num" title={tr("Desafios cumpridos", "Challenges completed")}>🎯</th><th className="num">{tr("Pontos", "Points")}</th></tr></thead>
          <tbody>{rows.map((r: RankRow, i) => (
            <tr key={r.id} className={i === 0 && r.points > 0 ? "top" : undefined}>
              <td className="num"><b>{i + 1}</b></td>
              <td><Link className="trainer-link" to={`/trainer/${r.id}`}><Avatar t={r} size={34} /><span><b>{r.name}</b>{i === 0 && r.points > 0 && <small className="master"><Ic n="crown" /> {title}</small>}</span></Link></td>
              <td><ElementChips types={r.types} /></td>
              <td className="num">{r.titles}</td><td className="num">{r.runner_ups}</td><td className="num">{r.thirds}</td>
              <td className="num">{r.wins}–{r.losses}</td><td className="num">{r.tournaments}</td><td className="num">{r.challenges ?? 0}</td>
              <td className="num"><b className="pts">{r.points}</b></td>
            </tr>
          ))}</tbody>
        </table></div>
      </>}

      <div className="grid cols-2 section">
        <section className="card hall">
          <div className="card-title"><Ic n="crown" /><h2>{tr("Hall dos Mestres", "Hall of Masters")}</h2></div>
          {!closed.length && !cur ? <p className="muted">{tr("Nenhuma temporada ainda.", "No seasons yet.")}</p> : <ul className="hall-list">
            {cur && <li className="current" key={cur.id}>
              <span className="hl-season"><b>{cur.name}</b><small>{tr("em andamento", "in progress")} · {tr("desde", "since")} {fmtDate(cur.starts_on)}</small></span>
              <SeasonLeader season={cur} byId={byId} current rev={rev} />
            </li>}
            {closed.map((s) => <li key={s.id}>
              <span className="hl-season"><b>{s.name}</b><small>{fmtDate(s.starts_on)} – {fmtDate(s.ends_on!)}</small></span>
              <SeasonLeader season={s} byId={byId} rev={rev} />
              {isAdmin && <SeasonAdmin s={s} onDone={() => setRev((x) => x + 1)} />}
            </li>)}
          </ul>}
        </section>
        <section className="card">
          <div className="card-title"><Ic n="ball" /><h2>{tr("Pokémon mais usados", "Most used Pokémon")}</h2><span className="spacer" /><small className="muted">{season ? season.name : tr("geral", "all-time")}</small></div>
          {usage.length ? <div className="usage-grid">{usage.map(([id, c], i) => dex[id] && (
            <Link key={id} to={`/pokemon/${id}`} className="usage"><span className="u-pos">{i + 1}</span><MonImg p={dex[id]} alt={dex[id].name} /><b>{dex[id].name}</b><small>{c} {c === 1 ? tr("time", "team") : tr("times", "teams")}</small></Link>
          ))}</div> : <p className="muted">{tr("Quando o admin registrar os times nos torneios, os Pokémon mais usados aparecem aqui.", "Once the admin records the teams in tournaments, the most used Pokémon show up here.")}</p>}
        </section>
      </div>

      <div className="card section rank-rules">
        <div className="card-title"><Ic n="info" /><h2>{tr("Como os pontos são contados", "How points are counted")}</h2></div>
        <p className="muted" style={{ margin: 0 }}>{tr(
          `Por padrão: campeão +${P["1"]}, vice +${P["2"]}, 3º lugar +${P["3"]} e +${P.win} por partida vencida (folga não conta; vitórias de torneios em andamento já contam). Desafios da semana cumpridos também somam os pontos de cada desafio. Cada torneio pode ter seus próprios valores. Empate no total: mais títulos, depois mais vices, mais vitórias e menos derrotas. A cada temporada o ranking começa do zero e o 1º colocado entra para o Hall dos Mestres; a aba “Geral” soma tudo.`,
          `By default: champion +${P["1"]}, runner-up +${P["2"]}, 3rd place +${P["3"]} and +${P.win} per match won (byes don't count; wins in running tournaments already count). Completed weekly challenges add their points too. Each tournament can set its own values. Ties: more titles, then more runner-ups, more wins and fewer losses. Every season the ranking starts from zero and the leader joins the Hall of Masters; the “All-time” tab adds everything up.`)}</p>
      </div>

      {creating && <Modal title={tr("Nova temporada", "New season")} onClose={closeModal}><NewSeasonForm seasons={seasons!} onDone={(s) => { closeModal(); if (s) { setRev((x) => x + 1); setSp({}, { replace: true }); } }} /></Modal>}
    </>
  );
}

function SeasonLeader({ season, byId, current, rev }: { season: Season; byId: Record<string, Trainer>; current?: boolean; rev: number }) {
  const lead = useAsync(() => (current ? listRanking(season.id).then((r) => sortRanking(r)[0] ?? null) : Promise.resolve(null)), [season.id, rev]);
  const who = current ? (lead.data && lead.data.points > 0 ? lead.data : null) : season.champion_id ? byId[season.champion_id] : null;
  if (!who) return <span className="hl-who muted">{current ? tr("sem pontos ainda", "no points yet") : tr("sem campeão", "no champion")}</span>;
  return <Link className="hl-who" to={`/trainer/${who.id}`}><Avatar t={who} size={34} /><span><b>{who.name}</b><small>{current ? tr("líder provisório", "current leader") : <><Ic n="crown" /> {tr("campeão", "champion")}</>}</small></span></Link>;
}

function SeasonAdmin({ s, onDone }: { s: Season; onDone: () => void }) {
  const rename = async () => {
    const name = prompt(tr("Novo nome da temporada:", "New season name:"), s.name)?.trim();
    if (!name || name === s.name) return;
    await q(supabase.from("seasons").update({ name }).eq("id", s.id).select()); onDone();
  };
  return <span className="hl-admin">
    <button className="icon-btn" onClick={rename} title={tr("Renomear", "Rename")}><Ic n="edit" /></button>
    <ConfirmBtn className="icon-btn" msg={tr(`Apagar a ${s.name}? Os torneios dela ficam sem temporada (só contam no Geral).`, `Delete ${s.name}? Its tournaments lose their season (only count in All-time).`)} onConfirm={async () => { await q(supabase.from("seasons").delete().eq("id", s.id).select()); onDone(); }}><Ic n="trash" /></ConfirmBtn>
  </span>;
}

function NewSeasonForm({ seasons, onDone }: { seasons: Season[]; onDone: (s?: Season) => void }) {
  const cur = currentSeason(seasons);
  const [name, setName] = useState(`${tr("Temporada", "Season")} ${seasons.length + 1}`);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { const s = await newSeason(name.trim(), seasons); toast(tr("Nova temporada aberta!", "New season started!")); onDone(s); }
    catch (x) { alert((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <form className="arena-form" onSubmit={save}>
      {cur && <div className="notice"><Ic n="info" /><div>{tr(`A ${cur.name} será encerrada hoje e o 1º colocado dela entra no Hall dos Mestres. Torneios novos (e os que ainda estão em inscrições) passam a contar para a nova temporada; os que já estão em andamento terminam na atual. O ranking da nova começa do zero.`, `${cur.name} will end today and its leader joins the Hall of Masters. New tournaments (and those still in sign-ups) count for the new season; running ones finish in the current one. The new ranking starts from zero.`)}</div></div>}
      <label>{tr("Nome da temporada", "Season name")}<input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoFocus /></label>
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={() => onDone()}>{tr("Cancelar", "Cancel")}</button>
        <button className="btn primary" disabled={busy || !name.trim()}><Ic n="check" /> {cur ? tr("Encerrar e abrir nova", "End and start new") : tr("Criar temporada", "Create season")}</button>
      </div>
    </form>
  );
}
