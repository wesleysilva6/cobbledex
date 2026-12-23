// Treinadores: lista (cards com foto e elemento) e perfil.
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { tr, locale } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { PageHead, EmptyBox, PageLoading, ErrorBox, SearchInput, norm, MonImg, cssVars, TYPES, typeName, Select } from "../lib/ui";
import { useAsync, dexById } from "../lib/data";
import { listTrainers, getTrainer, listRanking, listTournaments, allParticipations, allMatches, listSeasons, listCompletions, listPredictions, listChallenges, currentSeason, seasonRecap, sortRanking, nemesis, victim, perTournament, medalTable, winStreaks, supabase, q, useAuth, type Trainer } from "./api";
import { WLBars } from "./charts";
import { ShareBtn, slug } from "./share";
import { trainerImage, trainersImage, trainersCaption, recapImage, recapCaption, type TrainerTile } from "./cards";
import { badgesFor } from "./badges";
import { Avatar, ElementChips, Modal, TrainerForm, ConfirmBtn, TeamStrip } from "./parts";

const gradient = (types: string[]) => cssVars({ "--c1": `var(--t-${types[0] || "normal"})`, "--c2": `var(--t-${types[1] || types[0] || "normal"})` });

export default function Trainers() {
  const { isAdmin } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [rev, setRev] = useState(0);
  const { data, error } = useAsync(() => Promise.all([listTrainers(), listRanking(), dexById(), listTournaments(), allParticipations(), allMatches(), listSeasons(), listCompletions()]), [rev]);
  const [qq, setQ] = useState("");
  const [el, setEl] = useState("");
  const [edit, setEdit] = useState<Trainer | null | "new">(sp.get("new") === "1" ? "new" : null);
  useEffect(() => { if (sp.get("new") === "1") setEdit("new"); }, [sp]);
  const ranked = useMemo(() => (data ? sortRanking(data[1]) : []), [data]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [trainers, , dex, tours, parts, matches, seasons, completions] = data;
  const bd = { tours, parts, matches, seasons, dex, completions };
  const pos = Object.fromEntries(ranked.map((r, i) => [r.id, { ...r, pos: i + 1 }]));
  const n = norm(qq);
  const list = trainers.filter((t) => (!n || norm(t.name + " " + (t.nickname || "")).includes(n)) && (!el || t.types.includes(el)));
  const tiles: TrainerTile[] = trainers.filter((t) => t.active).map((t) => ({ t, pos: pos[t.id]?.pos, points: pos[t.id]?.points ?? 0, titles: pos[t.id]?.titles ?? 0, fav: t.favorite_pokemon ? dex[t.favorite_pokemon] : undefined })).sort((a, b) => (a.pos ?? 99) - (b.pos ?? 99));
  const close = (saved?: Trainer) => { setEdit(null); if (sp.get("new")) setSp({}, { replace: true }); if (saved) setRev((x) => x + 1); };

  return (
    <>
      <PageHead title={tr("Treinadores", "Trainers")} eyebrow="Arena" lead={tr("Os treinadores do servidor, cada um com seu elemento. Clique para ver títulos, partidas e histórico.", "The server's trainers, each with their element. Click to see titles, matches and history.")}
        right={<div className="row" style={{ gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
          {tiles.length > 0 && <ShareBtn title={tr("Compartilhar treinadores", "Share trainers")} filename="treinadores-arena.png" render={() => trainersImage(tiles)} caption={() => trainersCaption(tiles)} />}
          {isAdmin ? <button className="btn primary" onClick={() => setEdit("new")}><Ic n="plus" /> {tr("Novo treinador", "New trainer")}</button> : <div className="count"><b>{trainers.length}</b></div>}
        </div>} />
      {trainers.length > 0 && (
        <div className="filter-panel"><div className="filters" style={{ margin: 0 }}>
          <label>{tr("Buscar", "Search")}<SearchInput value={qq} onChange={setQ} ph={tr("Nome ou nick", "Name or nick")} /></label>
          <label>{tr("Elemento", "Element")}<Select value={el} onChange={setEl} options={[{ value: "", label: tr("Todos", "All") }, ...TYPES.map((tp) => ({ value: tp, label: typeName(tp), color: `var(--t-${tp})` }))]} /></label>
        </div></div>
      )}
      {!trainers.length ? (
        <EmptyBox icon="users">{tr("Nenhum treinador cadastrado ainda.", "No trainers registered yet.")} {isAdmin ? <><br /><button className="btn primary" style={{ marginTop: 12 }} onClick={() => setEdit("new")}><Ic n="plus" /> {tr("Cadastrar o primeiro", "Register the first one")}</button></> : <><br /><span className="muted">{tr("O admin cadastra entrando pelo botão no topo.", "The admin registers them after logging in from the top bar.")}</span></>}</EmptyBox>
      ) : !list.length ? <EmptyBox icon="users">{tr("Ninguém com esse filtro.", "Nobody matches this filter.")}</EmptyBox> : (
        <div className="trainer-grid">
          {list.map((t) => {
            const r = pos[t.id];
            const fav = t.favorite_pokemon ? dex[t.favorite_pokemon] : null;
            return (
              <Link key={t.id} to={`/trainer/${t.id}`} className={`trainer-card${t.active ? "" : " off"}`} style={gradient(t.types)}>
                {r?.pos === 1 && r.points > 0 && <span className="crown-tag"><Ic n="crown" /> {tr("Mestre", "Master")}</span>}
                <Avatar t={t} size={84} />
                <h3>{t.name}</h3>
                {t.nickname && <small className="mono muted">@{t.nickname}</small>}
                <div className="tc-types"><ElementChips types={t.types} /></div>
                <div className="tc-stats">
                  <span title={tr("Títulos", "Titles")}><Ic n="trophy" /> {r?.titles ?? 0}</span>
                  <span title={tr("Pontos", "Points")}><Ic n="star" /> {r?.points ?? 0}</span>
                  <span title={tr("Posição no ranking", "Ranking position")}>#{r?.pos ?? "—"}</span>
                </div>
                {(() => { const got = badgesFor(t, bd).filter((b) => b.got); return got.length > 0 && <div className="tc-badges">{got.slice(0, 6).map((b) => <span key={b.id} title={`${b.name}: ${b.desc}`}>{b.icon}</span>)}{got.length > 6 && <small>+{got.length - 6}</small>}</div>; })()}
                {fav && <span className="tc-fav" title={fav.name}><MonImg p={fav} /></span>}
              </Link>
            );
          })}
        </div>
      )}
      {edit && <Modal title={edit === "new" ? tr("Novo treinador", "New trainer") : tr("Editar treinador", "Edit trainer")} onClose={() => close()} wide><TrainerForm initial={edit === "new" ? null : edit} onDone={close} /></Modal>}
    </>
  );
}

export function TrainerPage() {
  const { id = "" } = useParams();
  const { isAdmin } = useAuth();
  const nav = useNavigate();
  const [rev, setRev] = useState(0);
  const [editing, setEditing] = useState(false);
  const { data, error } = useAsync(() => Promise.all([getTrainer(id), listRanking(), listTournaments(), allParticipations(), allMatches(), listTrainers(), dexById(), listSeasons(), listCompletions()]), [id, rev]);
  // retrospectiva: temporada atual (ou a mais recente), com o ranking dela, palpites e desafios
  const extra = useAsync(() => Promise.all([listPredictions(), listChallenges(), listSeasons()]).then(async ([preds, chs, ss]) => {
    const season = currentSeason(ss) ?? ss[0] ?? null;
    return { preds, chs, season, rank: sortRanking(await listRanking(season?.id ?? null)) };
  }), [id, rev]).data;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [t, rank, tours, parts, everyMatch, trainers, dex, seasons, completions] = data;
  const matches = everyMatch.filter((m) => m.a_id === t.id || m.b_id === t.id);
  const badges = badgesFor(t, { tours, parts, matches: everyMatch, seasons, dex, completions });
  const perTour = perTournament(t.id, everyMatch, tours);
  const nem = nemesis(t.id, everyMatch), vic = victim(t.id, everyMatch);
  const myChallenges = completions.filter((c) => c.trainer_id === t.id).length;
  const teamIn = (tid: string) => parts.find((p) => p.tournament_id === tid && p.trainer_id === t.id)?.team || [];
  const usage = (() => { const c = new Map<string, number>(); for (const p of parts) if (p.trainer_id === t.id) for (const m of p.team) c.set(m, (c.get(m) || 0) + 1); return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6); })();
  const ranked = sortRanking(rank);
  const pos = ranked.findIndex((r) => r.id === t.id) + 1;
  const r = ranked[pos - 1];
  const byId = Object.fromEntries(trainers.map((x) => [x.id, x]));
  const tourById = Object.fromEntries(tours.map((x) => [x.id, x]));
  const myTours = parts.filter((p) => p.trainer_id === t.id).map((p) => tourById[p.tournament_id]).filter(Boolean);
  const place = (tid: string) => { const x = tourById[tid]; return x.winner_id === t.id ? 1 : x.runner_up_id === t.id ? 2 : x.third_id === t.id ? 3 : 0; };
  const fav = t.favorite_pokemon ? dex[t.favorite_pokemon] : null;
  const total = (r?.wins ?? 0) + (r?.losses ?? 0);
  const del = async () => { await q(supabase.from("trainers").delete().eq("id", t.id).select()); nav("/trainers"); };
  const recap = extra && (() => {
    const r = seasonRecap(t.id, extra.season?.id ?? null, { tours, parts, matches: everyMatch, completions, challenges: extra.chs, preds: extra.preds });
    const p = extra.rank.findIndex((x) => x.id === t.id);
    return r.tournaments || r.wins + r.losses || r.challenges || r.picks
      ? { t, r, season: extra.season?.name || tr("Geral", "All-time"), pos: p >= 0 && extra.rank[p].points > 0 ? p + 1 : undefined, points: p >= 0 ? extra.rank[p].points : 0, byId, dex } : null;
  })();

  return (
    <>
      <nav className="crumbs"><Link to="/trainers">{tr("Treinadores", "Trainers")}</Link><Ic n="right" /><span>{t.name}</span></nav>
      <section className="trainer-hero" style={gradient(t.types)}>
        <Avatar t={t} size={132} />
        <div className="th-main">
          <div className="eyebrow">{pos === 1 && r?.points ? <><Ic n="crown" /> {tr("Mestre Pokémon atual", "Current Pokémon Master")}</> : tr("Treinador", "Trainer")}</div>
          <h1>{t.name}</h1>
          {t.nickname && <div className="mono muted">@{t.nickname}</div>}
          <div className="row" style={{ marginTop: 10 }}><ElementChips types={t.types} />{!t.active && <span className="chip">{tr("inativo", "inactive")}</span>}</div>
          {t.bio && <p className="th-bio">“{t.bio}”</p>}
          <div className="row" style={{ marginTop: 12 }}>
            <ShareBtn title={tr(`Compartilhar cartão de ${t.name}`, `Share ${t.name}'s card`)} filename={`treinador-${slug(t.name)}.png`}
              render={() => trainerImage({ t, rank: pos, row: r ?? { ...t, points: 0, titles: 0, runner_ups: 0, thirds: 0, wins: 0, losses: 0, challenges: 0 }, medals: medalTable(tours, seasons).find((x) => x.id === t.id), streak: winStreaks(everyMatch).find((x) => x.id === t.id),
                nemesis: nem && byId[nem.id] ? { t: byId[nem.id], n: nem.losses } : null, victim: vic && byId[vic.id] ? { t: byId[vic.id], n: vic.wins } : null })}
              caption={() => [tr(`🎴 Cartão de treinador: ${t.name}`, `🎴 Trainer card: ${t.name}`), tr(`#${pos || "—"} no ranking · ${r?.points ?? 0} pts · ${r?.titles ?? 0} título(s) · ${r?.wins ?? 0}V–${r?.losses ?? 0}D`, `#${pos || "—"} in ranking · ${r?.points ?? 0} pts · ${r?.titles ?? 0} title(s) · ${r?.wins ?? 0}W–${r?.losses ?? 0}L`), "", `${location.origin}/trainer/${t.id}`].join("\n")} />
          {recap && <ShareBtn className="btn sm primary" label={tr(`Retrospectiva ${recap.season}`, `${recap.season} recap`)} title={tr(`Retrospectiva de ${t.name}: ${recap.season}`, `${t.name}'s recap: ${recap.season}`)}
            filename={`retrospectiva-${slug(t.name)}-${slug(recap.season)}.png`} render={() => recapImage(recap)} caption={() => recapCaption(recap)} />}
          {isAdmin && <>
            <button className="btn sm" onClick={() => setEditing(true)}><Ic n="edit" /> {tr("Editar", "Edit")}</button>
            <ConfirmBtn msg={tr(`Apagar ${t.name}? As partidas dele ficam sem nome.`, `Delete ${t.name}? Their matches will lose the name.`)} onConfirm={del}><Ic n="trash" /> {tr("Apagar", "Delete")}</ConfirmBtn>
          </>}
          </div>
        </div>
        {fav && <Link to={`/pokemon/${fav.id}`} className="th-fav" title={fav.name}><MonImg p={fav} alt={fav.name} /><small>{tr("Parceiro", "Partner")}</small><b>{fav.name}</b></Link>}
      </section>

      <div className="stat-cards">
        <div className="sc-rank"><b>#{pos || "—"}</b><span>{tr("no ranking", "in ranking")}</span></div>
        <div className="sc-pts"><b>{r?.points ?? 0}</b><span>{tr("pontos", "points")}</span></div>
        <div className="sc-gold"><b>{r?.titles ?? 0}</b><span>{tr("títulos", "titles")}</span></div>
        <div className="sc-silver"><b>{r?.runner_ups ?? 0}</b><span>{tr("vices", "runner-ups")}</span></div>
        <div className="sc-bronze"><b>{r?.thirds ?? 0}</b><span>{tr("3º lugares", "3rd places")}</span></div>
        <div className="sc-ch"><b>{myChallenges}</b><span>{tr("desafios", "challenges")}</span></div>
        <div className="sc-wl"><b>{r?.wins ?? 0}<small>–{r?.losses ?? 0}</small></b><span>{tr("vitórias–derrotas", "wins–losses")}{total ? ` · ${Math.round(((r?.wins ?? 0) / total) * 100)}%` : ""}</span></div>
      </div>

      <div className="grid cols-2">
        <section className="card">
          <div className="card-title"><Ic n="trophy" /><h2>{tr("Torneios", "Tournaments")}</h2><span className="spacer" /><span className="count"><b>{myTours.length}</b></span></div>
          {myTours.length ? <ul className="hist-list">{myTours.map((x) => {
            const p = place(x.id);
            return <li key={x.id}><Link to={`/tournament/${x.id}`}><span className={`medal m${p}`}>{p ? ["", "🥇", "🥈", "🥉"][p] : <Ic n="trophy" />}</span><span><b>{x.name}</b><TeamStrip team={teamIn(x.id)} dex={dex} size={24} link={false} /><small className="muted">{x.status === "finished" ? (p ? [tr("Campeão", "Champion"), tr("Vice-campeão", "Runner-up"), tr("3º lugar", "3rd place")][p - 1] : tr("Participou", "Took part")) : x.status === "running" ? tr("Em andamento", "In progress") : tr("Inscrito", "Registered")}</small></span></Link></li>;
          })}</ul> : <p className="muted">{tr("Ainda não jogou nenhum torneio.", "Hasn't played any tournament yet.")}</p>}
        </section>
        <section className="card">
          <div className="card-title"><Ic n="sword" /><h2>{tr("Últimas partidas", "Latest matches")}</h2></div>
          {matches.length ? <ul className="hist-list">{matches.slice(0, 12).map((m) => {
            const won = m.winner_id === t.id;
            const opp = byId[(m.a_id === t.id ? m.b_id : m.a_id) || ""];
            const my = m.a_id === t.id ? m.a_score : m.b_score, their = m.a_id === t.id ? m.b_score : m.a_score;
            return <li key={m.id}><Link to={opp ? `/versus?a=${t.id}&b=${opp.id}` : `/tournament/${m.tournament_id}`}><span className={`wl ${won ? "w" : "l"}`}>{won ? "V" : "D"}</span><span><b>{tr("contra", "vs")} {opp?.name || "?"}</b><small className="muted">{tourById[m.tournament_id]?.name} · {m.walkover ? "W.O." : `${my}–${their}`}{m.played_at ? ` · ${new Date(m.played_at).toLocaleDateString(locale)}` : ""}</small></span></Link></li>;
          })}</ul> : <p className="muted">{tr("Nenhuma partida registrada.", "No matches recorded.")}</p>}
        </section>
      </div>
      {perTour.length > 0 && <div className="grid cols-2 section">
        <section className="card">
          <div className="card-title"><Ic n="chart" /><h2>{tr("Desempenho por torneio", "Results by tournament")}</h2></div>
          <WLBars rows={perTour.map((x) => ({ key: x.id, label: <Link to={`/tournament/${x.id}`}>{x.name}</Link>, wins: x.wins, losses: x.losses, tip: tr(`${x.name}: ${x.wins} vitória(s), ${x.losses} derrota(s)`, `${x.name}: ${x.wins} win(s), ${x.losses} loss(es)`) }))} />
        </section>
        <section className="card">
          <div className="card-title"><Ic n="sword" /><h2>{tr("Carrasco e freguês", "Nemesis and victim")}</h2></div>
          <div className="nv-cards">
            <div className="nv-card bad"><small>{tr("Carrasco", "Nemesis")}</small>{nem && byId[nem.id] ? <Link to={`/versus?a=${t.id}&b=${nem.id}`}><Avatar t={byId[nem.id]} size={52} /><b>{byId[nem.id].name}</b><span className="muted">{tr(`venceu ${t.name} ${nem.losses}×`, `beat ${t.name} ${nem.losses}×`)}</span></Link> : <span className="muted">{tr("ninguém ainda", "nobody yet")}</span>}</div>
            <div className="nv-card good"><small>{tr("Freguês", "Favourite victim")}</small>{vic && byId[vic.id] ? <Link to={`/versus?a=${t.id}&b=${vic.id}`}><Avatar t={byId[vic.id]} size={52} /><b>{byId[vic.id].name}</b><span className="muted">{tr(`perdeu para ${t.name} ${vic.wins}×`, `lost to ${t.name} ${vic.wins}×`)}</span></Link> : <span className="muted">{tr("ninguém ainda", "nobody yet")}</span>}</div>
          </div>
        </section>
      </div>}
      {editing && <Modal title={tr("Editar treinador", "Edit trainer")} onClose={() => setEditing(false)} wide><TrainerForm initial={t} onDone={(s) => { setEditing(false); if (s) setRev((x) => x + 1); }} /></Modal>}
      <section className="card section">
        <div className="card-title"><Ic n="badge" /><h2>{tr("Conquistas", "Achievements")}</h2><span className="spacer" /><span className="count"><b>{badges.filter((x) => x.got).length}</b>/{badges.length}</span></div>
        <div className="badge-grid">{badges.map((x) => (
          <div key={x.id} className={`badge-card${x.got ? " got" : ""}`} title={x.desc}>
            <span className="bc-icon">{x.icon}</span>
            <span><b>{x.name}</b><small>{x.desc}</small>{x.detail && <em>{x.detail}</em>}</span>
          </div>
        ))}</div>
      </section>

      <div className="grid cols-2">
        <section className="card">
          <div className="card-title"><Ic n="ball" /><h2>{tr("Pokémon mais usados", "Most used Pokémon")}</h2></div>
          {usage.length ? <div className="usage-grid sm">{usage.map(([id, c]) => dex[id] && (
            <Link key={id} to={`/pokemon/${id}`} className="usage"><MonImg p={dex[id]} alt={dex[id].name} /><b>{dex[id].name}</b><small>{c} {c === 1 ? tr("torneio", "tournament") : tr("torneios", "tournaments")}</small></Link>
          ))}</div> : <p className="muted">{tr("Nenhum time registrado ainda.", "No team recorded yet.")}</p>}
        </section>
        <section className="card">
          <div className="card-title"><Ic n="versus" /><h2>{tr("Confronto direto", "Head to head")}</h2></div>
          {(() => {
            const cnt = new Map<string, [number, number]>();
            for (const m of matches) { const o = m.a_id === t.id ? m.b_id : m.a_id; if (!o) continue; const c = cnt.get(o) || [0, 0]; c[m.winner_id === t.id ? 0 : 1]++; cnt.set(o, c); }
            const top = [...cnt.entries()].sort((a, b) => b[1][0] + b[1][1] - (a[1][0] + a[1][1])).slice(0, 5);
            return top.length ? <ul className="hist-list">{top.map(([o, [w, l]]) => byId[o] && (
              <li key={o}><Link to={`/versus?a=${t.id}&b=${o}`}><Avatar t={byId[o]} size={30} /><span><b>{tr("contra", "vs")} {byId[o].name}</b><small className="muted">{w}V – {l}D</small></span></Link></li>
            ))}</ul> : <p className="muted">{tr("Sem partidas ainda.", "No matches yet.")}</p>;
          })()}
          <div className="vs-pick"><Select value="" onChange={(o) => o && nav(`/versus?a=${t.id}&b=${o}`)} placeholder={tr("Comparar com…", "Compare with…")} options={trainers.filter((x) => x.id !== t.id).map((x) => ({ value: x.id, label: x.name }))} /></div>
        </section>
      </div>
    </>
  );
}
