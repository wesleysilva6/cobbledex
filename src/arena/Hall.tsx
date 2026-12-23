// Hall da Fama: campeões de temporada, galeria de campeões dos torneios, quadro de medalhas e recordes da Arena.
import { Link } from "react-router-dom";
import { useState, type ReactNode } from "react";
import { tr, locale } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { PageHead, EmptyBox, PageLoading, ErrorBox, cssVars } from "../lib/ui";
import { useAsync } from "../lib/data";
import {
  useLive, listTournaments, listSeasons, allMatches, listTrainers, listRanking, listPredictions, currentSeason, sortRanking,
  winStreaks, medalTable, perfectRuns, leaders, predictionTable, type Trainer, type RankRow,
} from "./api";
import { Avatar, TrainerLink } from "./parts";
import { ShareBtn, slug } from "./share";
import { hallImage, recordImage, recordCaption, type HallRecord } from "./cards";

const fmtDate = (iso: string | null) => (iso ? new Date(iso.length === 10 ? iso + "T12:00" : iso).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" }) : "");

export default function Hall() {
  const [rev, setRev] = useState(0);
  const { data, error } = useAsync(async () => {
    const [tours, seasons, matches, trainers, ranking, preds] = await Promise.all([listTournaments(), listSeasons(), allMatches(), listTrainers(), listRanking(null), listPredictions()]);
    const ended = seasons.filter((s) => s.ends_on);
    const bySeason = await Promise.all(ended.map(async (s) => ({ s, rows: await listRanking(s.id) })));
    const cur = currentSeason(seasons);
    const curTop = cur ? sortRanking(await listRanking(cur.id))[0] ?? null : null;
    return { tours, seasons, matches, trainers, ranking, preds, bySeason, cur, curTop };
  }, [rev]);
  useLive("hall", [{ table: "tournaments" }, { table: "seasons" }], () => setRev((x) => x + 1));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const { tours, seasons, matches, trainers, ranking, preds, bySeason, cur, curTop } = data;
  const byId: Record<string, Trainer> = Object.fromEntries(trainers.map((t) => [t.id, t]));
  const finished = tours.filter((t) => t.status === "finished" && t.winner_id).sort((a, b) => (b.finished_at || b.created_at).localeCompare(a.finished_at || a.created_at));
  const champs = seasons.filter((s) => s.ends_on && s.champion_id);
  const medals = medalTable(tours, seasons).filter((r) => byId[r.id]);
  const streaks = winStreaks(matches);
  const perfect = perfectRuns(tours, matches);
  const played = (r: RankRow) => r.wins + r.losses;

  // recordes
  const seasonBest = leaders(bySeason.flatMap(({ s, rows }) => rows.map((r) => ({ ...r, season: s.name }))), (r) => r.points);
  const rate = leaders(ranking.filter((r) => played(r) >= 5), (r) => Math.round((r.wins / played(r)) * 100));
  const bolao = leaders(predictionTable(preds, matches), (r) => r.hits);
  type Rec = HallRecord & { icon: string; noteEl?: ReactNode };
  const EMOJI: Record<string, string> = { flame: "🔥", trophy: "🏆", sword: "⚔️", medal: "🎖️", users: "👥", star: "⭐", target: "🎯", ticket: "🎟️" };
  const recs: Rec[] = [];
  const push = <T,>(icon: string, title: string, l: { value: number; rows: T[] } | null, id: (r: T) => string, value: (v: number) => string, note?: (rows: T[]) => ReactNode, noteText?: (rows: T[]) => string | undefined) => {
    if (l) recs.push({ icon, emoji: EMOJI[icon] || "🏅", title, value: value(l.value), ids: l.rows.map(id), noteEl: note?.(l.rows), note: noteText ? noteText(l.rows) : typeof note?.(l.rows) === "string" ? (note(l.rows) as string) : undefined });
  };
  push("flame", tr("Maior sequência de vitórias", "Longest win streak"), leaders(streaks, (s) => s.best), (s) => s.id, (v) => tr(`${v} seguidas`, `${v} in a row`),
    (rows) => rows.length === 1 && rows[0].from ? <>{fmtDate(rows[0].from)} – {fmtDate(rows[0].to)}{rows[0].current === rows[0].best ? <> · <b>{tr("ainda invicto", "still unbeaten")}</b></> : null}</> : null,
    (rows) => rows.length === 1 && rows[0].from ? `${fmtDate(rows[0].from)} – ${fmtDate(rows[0].to)}${rows[0].current === rows[0].best ? ` · ${tr("ainda invicto", "still unbeaten")}` : ""}` : undefined);
  push("trophy", tr("Mais títulos", "Most titles"), leaders(ranking, (r) => r.titles), (r) => r.id, (v) => tr(`${v} título${v > 1 ? "s" : ""}`, `${v} title${v > 1 ? "s" : ""}`));
  push("sword", tr("Mais vitórias", "Most wins"), leaders(ranking, (r) => r.wins), (r) => r.id, (v) => tr(`${v} vitórias`, `${v} wins`));
  push("medal", tr("Melhor aproveitamento", "Best win rate"), rate, (r) => r.id, (v) => `${v}%`, () => tr("mínimo de 5 partidas", "at least 5 matches"));
  push("users", tr("Mais partidas", "Most matches"), leaders(ranking, played), (r) => r.id, (v) => tr(`${v} partidas`, `${v} matches`));
  push("star", tr("Maior pontuação numa temporada", "Most points in a season"), seasonBest, (r) => r.id, (v) => `${v} pts`, (rows) => [...new Set(rows.map((r) => r.season))].join(", "));
  push("target", tr("Mais desafios cumpridos", "Most challenges completed"), leaders(ranking, (r) => r.challenges), (r) => r.id, (v) => tr(`${v} desafio${v > 1 ? "s" : ""}`, `${v} challenge${v > 1 ? "s" : ""}`));
  push("ticket", tr("Rei do bolão", "Prediction king"), bolao, (r) => r.id, (v) => tr(`${v} acerto${v > 1 ? "s" : ""}`, `${v} correct`));

  const empty = !finished.length && !champs.length && !recs.length;
  return (
    <>
      <PageHead title={tr("Hall da Fama", "Hall of Fame")} eyebrow="Arena" lead={tr("Os campeões, as medalhas e os recordes de toda a história da Arena.", "The champions, medals and records of the Arena's whole history.")}
        right={!empty && <div className="tour-admin"><ShareBtn title={tr("Compartilhar Hall da Fama", "Share Hall of Fame")} filename="hall-da-fama.png"
          render={() => hallImage({ medals, recs, byId, champions: finished.length })}
          caption={[tr("🏆 Hall da Fama da Arena", "🏆 Arena Hall of Fame"), ...recs.slice(0, 4).map((r) => `${r.emoji} ${r.title}: ${r.ids.map((id) => byId[id]?.name).filter(Boolean).join(", ")} (${r.value})`), "", `${location.origin}/hall`].join("\n")} /></div>} />
      {empty && <EmptyBox icon="crown">{tr("Ainda não tem história para contar. O primeiro torneio encerrado já entra aqui.", "No history yet. The first finished tournament shows up here.")}</EmptyBox>}

      {(champs.length > 0 || (cur && curTop && curTop.points > 0)) && <section className="section">
        <div className="card-title"><Ic n="crown" /><h2>{tr("Campeões de temporada", "Season champions")}</h2></div>
        <div className="hall-seasons">
          {cur && curTop && curTop.points > 0 && byId[curTop.id] && <Link to={`/ranking?s=${cur.id}`} className="hs-card live">
            <span className="chip live"><span className="live-dot" /> {tr("em andamento", "ongoing")}</span>
            <Avatar t={byId[curTop.id]} size={64} />
            <small>{cur.name} · {tr("líder", "leader")}</small><b>{byId[curTop.id].name}</b><small className="muted">{curTop.points} pts</small>
          </Link>}
          {champs.map((s) => byId[s.champion_id!] && <Link key={s.id} to={`/ranking?s=${s.id}`} className="hs-card" style={cssVars({ "--c1": `var(--t-${byId[s.champion_id!].types[0] || "normal"})` })}>
            <span className="hs-crown"><Ic n="crown" /></span>
            <Avatar t={byId[s.champion_id!]} size={72} />
            <small>{s.name}</small><b>{byId[s.champion_id!].name}</b><small className="muted">{fmtDate(s.starts_on)} – {fmtDate(s.ends_on)}</small>
          </Link>)}
        </div>
      </section>}

      {finished.length > 0 && <section className="section">
        <div className="card-title"><Ic n="trophy" /><h2>{tr("Galeria de campeões", "Champions gallery")}</h2><span className="spacer" /><span className="count"><b>{finished.length}</b></span></div>
        <div className="hall-gallery">{finished.map((t) => {
          const w = byId[t.winner_id!];
          return <Link key={t.id} to={`/tournament/${t.id}`} className="hg-card" style={cssVars({ "--c1": `var(--t-${w?.types[0] || "normal"})` })}>
            <div className="hg-top"><Avatar t={w} size={56} /><div><small>{fmtDate(t.finished_at || t.starts_at)}</small><h3>{t.name}</h3><b><Ic n="crown" /> {w?.name || "?"}</b></div></div>
            <div className="hg-podium">
              {t.runner_up_id && byId[t.runner_up_id] && <span>🥈 {byId[t.runner_up_id].name}</span>}
              {t.third_id && byId[t.third_id] && <span>🥉 {byId[t.third_id].name}</span>}
              {perfect.some((p) => p.tournament === t.id) && <span className="chip green" title={tr("Campeão sem perder nenhuma partida", "Champion without losing a match")}><Ic n="star" /> {tr("invicto", "unbeaten")}</span>}
            </div>
          </Link>;
        })}</div>
      </section>}

      {medals.length > 0 && <section className="section">
        <div className="card-title"><Ic n="medal" /><h2>{tr("Quadro de medalhas", "Medal table")}</h2></div>
        <div className="table-wrap"><table className="rank-table medal-table">
          <thead><tr><th className="num">#</th><th>{tr("Treinador", "Trainer")}</th><th className="num" title={tr("Títulos de temporada", "Season titles")}>👑</th><th className="num" title={tr("Campeão", "Champion")}>🥇</th><th className="num" title={tr("Vice", "Runner-up")}>🥈</th><th className="num" title={tr("3º lugar", "3rd place")}>🥉</th><th className="num">{tr("Total", "Total")}</th></tr></thead>
          <tbody>{medals.map((r, i) => <tr key={r.id}>
            <td className="num"><b>{i + 1}</b></td><td><TrainerLink t={byId[r.id]} size={30} /></td>
            <td className="num">{r.seasons || "–"}</td><td className="num"><b>{r.gold || "–"}</b></td><td className="num">{r.silver || "–"}</td><td className="num">{r.bronze || "–"}</td>
            <td className="num">{r.seasons + r.gold + r.silver + r.bronze}</td>
          </tr>)}</tbody>
        </table></div>
      </section>}

      {recs.length > 0 && <section className="section">
        <div className="card-title"><Ic n="flame" /><h2>{tr("Recordes", "Records")}</h2><span className="spacer" /><small className="muted">{tr("W.O. conta como vitória", "Walkovers count as wins")}</small></div>
        <div className="hall-records">{recs.map((r) => (
          <div key={r.title} className="hr-card">
            <div className="hr-head"><Ic n={r.icon} /><small>{r.title}</small>
              <ShareBtn className="hr-share" label="" title={`${tr("Compartilhar recorde", "Share record")}: ${r.title}`} filename={`recorde-${slug(r.title)}.png`} render={() => recordImage(r, byId)} caption={() => recordCaption(r, byId)} /></div>
            <b className="hr-value">{r.value}</b>
            <div className="hr-who">{r.ids.slice(0, 4).map((id) => byId[id] && <TrainerLink key={id} t={byId[id]} size={26} />)}{r.ids.length > 4 && <small className="muted">+{r.ids.length - 4}</small>}</div>
            {r.noteEl && <small className="muted hr-note">{r.noteEl}</small>}
          </div>
        ))}</div>
      </section>}
    </>
  );
}
