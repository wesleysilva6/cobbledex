// Bolão (sem dinheiro): cada treinador palpita quem vence as partidas; 1 ponto por acerto.
import { useState } from "react";
import { Link } from "react-router-dom";
import { tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { PageHead, PageLoading, ErrorBox, EmptyBox, toast, cssVars } from "../lib/ui";
import { useAsync } from "../lib/data";
import { useLive, bolaoMatches, listPredictions, listTrainers, predict, predictionTable, fmtWhen, type Match, type Prediction, type Trainer } from "./api";
import { Avatar, TrainerLink } from "./parts";
import { WhoAmI, useMe } from "./me";
import { ShareBtn } from "./share";
import { bolaoImage, bolaoOpenImage, bolaoOpenCaption, type OpenMatch } from "./cards";

const isOpen = (m: Match) => !m.winner_id && (!m.scheduled_at || new Date(m.scheduled_at) > new Date());

export default function Bolao() {
  const [rev, setRev] = useState(0);
  const reload = () => setRev((x) => x + 1);
  const { data, error } = useAsync(() => Promise.all([bolaoMatches(), listPredictions(), listTrainers()]), [rev]);
  useLive("bolao", [{ table: "predictions" }, { table: "matches" }, { table: "tournaments" }], reload);
  const me = useMe();
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [{ tours, matches }, preds, trainers] = data;
  const tourById = Object.fromEntries(tours.map((t) => [t.id, t]));
  const byId: Record<string, Trainer> = Object.fromEntries(trainers.map((t) => [t.id, t]));
  const running = matches.filter((m) => tourById[m.tournament_id]?.status === "running");
  const sortWhen = (a: Match, b: Match) => (a.scheduled_at || "9999").localeCompare(b.scheduled_at || "9999") || a.round - b.round || a.slot - b.slot;
  const open = running.filter(isOpen).sort(sortWhen);
  const waiting = running.filter((m) => !m.winner_id && !isOpen(m)).sort(sortWhen);
  const decided = matches.filter((m) => m.winner_id && preds.some((p) => p.match_id === m.id)).sort((a, b) => (b.played_at || "").localeCompare(a.played_at || "")).slice(0, 12);
  const table = predictionTable(preds, matches);
  const predsOf = (mid: string) => preds.filter((p) => p.match_id === mid);
  const openList: OpenMatch[] = open.map((m) => ({ m, tour: tourById[m.tournament_id]?.name || "", a: predsOf(m.id).filter((p) => p.pick === m.a_id).length, b: predsOf(m.id).filter((p) => p.pick === m.b_id).length, when: m.scheduled_at ? fmtWhen(m.scheduled_at) : undefined }));

  return (
    <>
      <PageHead title={tr("Bolão", "Predictions")} eyebrow="Arena"
        lead={tr("Palpite em quem vence cada partida dos torneios em andamento. Vale 1 ponto por acerto, sem dinheiro, só pela zoeira. Os palpites fecham quando sai o resultado (ou no horário marcado da partida).", "Predict who wins each match of running tournaments. 1 point per correct pick, no money, just bragging rights. Predictions close when the result comes in (or at the match's scheduled time).")} />
      <WhoAmI trainers={trainers} hint={tr("Para palpitar, entre com seu PIN de treinador. Sem PIN? Peça ao admin.", "To predict, sign in with your trainer PIN. No PIN? Ask the admin.")} />

      <section className="section">
        <div className="card-title"><Ic n="ticket" /><h2>{tr("Partidas abertas", "Open matches")}</h2><span className="spacer" /><span className="count"><b>{open.length}</b></span>
          {open.length > 0 && <ShareBtn className="btn sm" label={tr("Chamar pra palpitar", "Invite to predict")} title={tr("Compartilhar partidas abertas do bolão", "Share open matches")} filename="bolao-aberto.png" render={() => bolaoOpenImage(openList, byId)} caption={() => bolaoOpenCaption(openList, byId)} />}</div>
        {open.length ? <div className="bolao-grid">{open.map((m) => <PredictCard key={m.id} m={m} tour={tourById[m.tournament_id]?.name} byId={byId} preds={predsOf(m.id)} canPick={!!me} myId={me?.id} pin={me?.pin} onDone={reload} />)}</div>
          : <EmptyBox icon="ticket">{tours.some((t) => t.status === "running") ? tr("Nenhuma partida aberta para palpite agora. Elas aparecem quando os dois lados da partida estão definidos.", "No match open for predictions right now. They show up once both sides are known.") : tr("Quando um torneio estiver em andamento, as partidas aparecem aqui.", "When a tournament is running, its matches show up here.")}</EmptyBox>}
      </section>

      {waiting.length > 0 && <section className="section">
        <div className="card-title"><Ic n="clock" /><h2>{tr("Esperando resultado", "Waiting for result")}</h2></div>
        <div className="bolao-grid">{waiting.map((m) => <PredictCard key={m.id} m={m} tour={tourById[m.tournament_id]?.name} byId={byId} preds={predsOf(m.id)} canPick={false} myId={me?.id} />)}</div>
      </section>}

      <div className="grid cols-2 section">
        <section className="card">
          <div className="card-title"><Ic n="medal" /><h2>{tr("Placar do bolão", "Leaderboard")}</h2><span className="spacer" />
            {table.length > 0 && <ShareBtn className="btn ghost sm" label="" title={tr("Compartilhar placar do bolão", "Share prediction leaderboard")} filename="placar-do-bolao.png" render={() => bolaoImage(table, byId)}
              caption={() => [tr("🎟️ Placar do bolão da Arena", "🎟️ Arena prediction leaderboard"), ...table.slice(0, 5).map((r, i) => `${["🥇", "🥈", "🥉"][i] || `${i + 1}.`} ${byId[r.id]?.name || "?"}: ${r.hits}/${r.total}`), "", `${location.origin}/bolao`].join("\n")} />}</div>
          {table.length ? <div className="table-wrap"><table className="rank-table">
            <thead><tr><th className="num">#</th><th>{tr("Treinador", "Trainer")}</th><th className="num">{tr("Acertos", "Hits")}</th><th className="num">{tr("Palpites", "Picks")}</th><th className="num">%</th></tr></thead>
            <tbody>{table.map((r, i) => (
              <tr key={r.id} className={i === 0 && r.hits > 0 ? "top" : undefined}>
                <td className="num"><b>{i + 1}</b></td><td><TrainerLink t={byId[r.id]} size={30} /></td>
                <td className="num"><b className="pts">{r.hits}</b></td><td className="num">{r.total}{r.pending ? <small className="muted"> +{r.pending}</small> : null}</td>
                <td className="num">{r.total ? Math.round((r.hits / r.total) * 100) : 0}%</td>
              </tr>
            ))}</tbody>
          </table></div> : <p className="muted">{tr("Nenhum palpite ainda.", "No predictions yet.")}</p>}
        </section>
        <section className="card">
          <div className="card-title"><Ic n="check" /><h2>{tr("Últimos resultados", "Latest results")}</h2></div>
          {decided.length ? <ul className="hist-list">{decided.map((m) => {
            const ps = predsOf(m.id), hit = ps.filter((p) => p.pick === m.winner_id);
            const loser = m.winner_id === m.a_id ? m.b_id : m.a_id;
            return <li key={m.id}><Link to={`/tournament/${m.tournament_id}`}>
              <Avatar t={byId[m.winner_id!]} size={30} />
              <span><b>{byId[m.winner_id!]?.name} {tr("venceu", "beat")} {byId[loser || ""]?.name}</b>
                <small className="muted">{tourById[m.tournament_id]?.name} · {m.walkover ? tr("W.O.: palpites anulados", "walkover: predictions voided") : hit.length ? tr(`acertaram: ${hit.map((p) => byId[p.trainer_id]?.name).join(", ")}`, `got it right: ${hit.map((p) => byId[p.trainer_id]?.name).join(", ")}`) : tr("ninguém acertou", "nobody got it right")}</small></span>
            </Link></li>;
          })}</ul> : <p className="muted">{tr("Os resultados com palpites aparecem aqui.", "Results with predictions show up here.")}</p>}
        </section>
      </div>
    </>
  );
}

/** Cartão de uma partida: dois lados para escolher, quanto cada um recebeu de palpites e quem escolheu. */
export function PredictCard({ m, tour, byId, preds, canPick, myId, pin, onDone }: { m: Match; tour?: string; byId: Record<string, Trainer>; preds: Pick<Prediction, "trainer_id" | "pick">[]; canPick: boolean; myId?: string; pin?: string; onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  const mine = preds.find((p) => p.trainer_id === myId)?.pick ?? null;
  const total = preds.length;
  const choose = async (side: string) => {
    if (!myId || !pin || busy) return;
    setBusy(true);
    try { await predict(myId, pin, m.id, mine === side ? null : side); toast(mine === side ? tr("Palpite tirado.", "Prediction removed.") : tr("Palpite salvo!", "Prediction saved!")); onDone?.(); }
    catch (x) { toast((x as Error).message); } finally { setBusy(false); }
  };
  const side = (id: string) => {
    const t = byId[id]; const who = preds.filter((p) => p.pick === id); const share = total ? Math.round((who.length / total) * 100) : 0;
    const won = m.winner_id === id, lost = !!m.winner_id && !won;
    return (
      <button type="button" className={`pc-side${mine === id ? " mine" : ""}${won ? " won" : ""}${lost ? " lost" : ""}`} disabled={!canPick || busy} onClick={() => choose(id)} aria-pressed={mine === id}>
        <Avatar t={t} size={46} /><b>{t?.name || "?"}</b>
        <span className="pc-bar" style={cssVars({ "--w": `${share}%` })}><i /></span>
        <small>{share}% · {who.length} {who.length === 1 ? tr("palpite", "pick") : tr("palpites", "picks")}</small>
        <span className="pc-who">{who.slice(0, 8).map((p) => <span key={p.trainer_id} title={byId[p.trainer_id]?.name}><Avatar t={byId[p.trainer_id]} size={20} ring={false} /></span>)}</span>
        {mine === id && <span className="pc-mine"><Ic n="check" /> {tr("seu palpite", "your pick")}</span>}
      </button>
    );
  };
  return (
    <article className="predict-card">
      <div className="pc-head"><small className="muted">{tour}</small><span className="spacer" />{m.scheduled_at && <span className="chip"><Ic n="calendar" /> {fmtWhen(m.scheduled_at)}</span>}</div>
      <div className="pc-vs">{side(m.a_id!)}<span className="vs">VS</span>{side(m.b_id!)}</div>
    </article>
  );
}
