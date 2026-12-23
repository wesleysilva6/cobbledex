// Ranking geral: quem é o grande Mestre Pokémon do servidor.
import { useState } from "react";
import { Link } from "react-router-dom";
import { tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { PageHead, EmptyBox, PageLoading, ErrorBox, cssVars } from "../lib/ui";
import { useAsync } from "../lib/data";
import { listRanking, listTournaments, sortRanking, DEFAULT_POINTS, type RankRow } from "./api";
import { Avatar, ElementChips } from "./parts";
import { ShareModal, rankingImage } from "./share";

export default function Ranking() {
  const { data, error } = useAsync(() => Promise.all([listRanking(), listTournaments()]));
  const [sharing, setSharing] = useState(false);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const rows = sortRanking(data[0]);
  const finished = data[1].filter((t) => t.status === "finished").length;
  const podium = rows.slice(0, 3);
  const P = DEFAULT_POINTS;

  return (
    <>
      <PageHead title={tr("Ranking", "Ranking")} eyebrow="Arena" lead={tr(`Quem é o grande Mestre Pokémon? Pontos somados de ${finished} torneio(s) encerrado(s).`, `Who is the great Pokémon Master? Points from ${finished} finished tournament(s).`)}
        right={rows.length ? <button className="btn" onClick={() => setSharing(true)}><Ic n="share" /> {tr("Compartilhar ranking", "Share ranking")}</button> : undefined} />
      {sharing && <ShareModal title={tr("Compartilhar ranking", "Share ranking")} filename="cobbledex-ranking.png" render={() => rankingImage(rows)} onClose={() => setSharing(false)} />}
      {!rows.length ? <EmptyBox icon="medal">{tr("Ainda não há treinadores. O admin cadastra pela tela de Treinadores.", "No trainers yet. The admin registers them on the Trainers page.")}</EmptyBox> : <>
        {podium.length > 0 && podium[0].points > 0 && (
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
          <thead><tr><th className="num">#</th><th>{tr("Treinador", "Trainer")}</th><th>{tr("Elemento", "Element")}</th><th className="num" title={tr("Títulos", "Titles")}>🥇</th><th className="num" title={tr("Vices", "Runner-ups")}>🥈</th><th className="num" title={tr("3º lugares", "3rd places")}>🥉</th><th className="num">{tr("V–D", "W–L")}</th><th className="num">{tr("Torneios", "Tourn.")}</th><th className="num">{tr("Pontos", "Points")}</th></tr></thead>
          <tbody>{rows.map((r: RankRow, i) => (
            <tr key={r.id} className={i === 0 && r.points > 0 ? "top" : undefined}>
              <td className="num"><b>{i + 1}</b></td>
              <td><Link className="trainer-link" to={`/trainer/${r.id}`}><Avatar t={r} size={34} /><span><b>{r.name}</b>{i === 0 && r.points > 0 && <small className="master"><Ic n="crown" /> {tr("Mestre Pokémon", "Pokémon Master")}</small>}</span></Link></td>
              <td><ElementChips types={r.types} /></td>
              <td className="num">{r.titles}</td><td className="num">{r.runner_ups}</td><td className="num">{r.thirds}</td>
              <td className="num">{r.wins}–{r.losses}</td><td className="num">{r.tournaments}</td>
              <td className="num"><b className="pts">{r.points}</b></td>
            </tr>
          ))}</tbody>
        </table></div>
        <div className="card section rank-rules">
          <div className="card-title"><Ic n="info" /><h3>{tr("Como os pontos são contados", "How points are counted")}</h3></div>
          <p className="muted" style={{ margin: 0 }}>{tr(
            `Por padrão: campeão +${P["1"]}, vice +${P["2"]}, 3º lugar +${P["3"]} e +${P.win} por partida vencida (folga não conta). Cada torneio pode ter seus próprios valores. Empate no total: mais títulos, depois mais vices, mais vitórias e menos derrotas.`,
            `By default: champion +${P["1"]}, runner-up +${P["2"]}, 3rd place +${P["3"]} and +${P.win} per match won (byes don't count). Each tournament can set its own values. Ties: more titles, then more runner-ups, more wins and fewer losses.`)}</p>
        </div>
      </>}
    </>
  );
}
