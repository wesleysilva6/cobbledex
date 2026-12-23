// Estatísticas da Arena: Pokémon mais usados, vitórias por tipo, rivalidades, carrasco e freguês de cada treinador.
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { PageHead, PageLoading, ErrorBox, EmptyBox, MonImg, Select, TypeBadge, typeName, useQs } from "../lib/ui";
import { useAsync, dexById } from "../lib/data";
import { listTournaments, allParticipations, allMatches, listTrainers, listSeasons, currentSeason, usageCounts, typeWinRates, rivalries, nemesis, victim, type Trainer } from "./api";
import { Avatar, TrainerLink } from "./parts";
import { HBars } from "./charts";
import { ShareBtn } from "./share";
import { pl, rivalriesImage, typeRatesImage, usageImage, statsSummaryImage, statsSummaryCaption, nemesisImage, nemesisCaption, type NemRow, type Highlight } from "./cards";

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export default function Stats() {
  const { data, error } = useAsync(() => Promise.all([listTournaments(), allParticipations(), allMatches(), listTrainers(), dexById(), listSeasons()]));
  const qs = useQs();
  const sel = qs.get("s") || "all";
  const view = useMemo(() => {
    if (!data) return null;
    const [tours, parts, matches, trainers, dex, seasons] = data;
    const inSeason = new Set(tours.filter((t) => sel === "all" || t.season_id === sel).map((t) => t.id));
    const ps = parts.filter((p) => inSeason.has(p.tournament_id));
    const ms = matches.filter((m) => inSeason.has(m.tournament_id));
    return {
      tours: tours.filter((t) => inSeason.has(t.id)), parts: ps, matches: ms, trainers, dex, seasons,
      usage: usageCounts(ps).slice(0, 12),
      types: typeWinRates(ms, ps, dex).filter((r) => r.played >= 2),
      rivals: rivalries(ms).slice(0, 6),
    };
  }, [data, sel]);
  if (error) return <ErrorBox error={error} />;
  if (!data || !view) return <PageLoading />;
  const { tours, parts, matches, trainers, dex, seasons, usage, types, rivals } = view;
  const byId: Record<string, Trainer> = Object.fromEntries(trainers.map((t) => [t.id, t]));
  const cur = currentSeason(seasons);
  const distinctMons = new Set(parts.flatMap((p) => p.team)).size;
  const people = trainers.filter((t) => matches.some((m) => m.a_id === t.id || m.b_id === t.id));
  const seasonName = sel === "all" ? tr("todas as temporadas", "all seasons") : seasons.find((s) => s.id === sel)?.name || "";
  const cards: [string, string][] = [
    [String(tours.filter((t) => t.status === "finished").length), tr("torneios encerrados", "finished tournaments")],
    [String(matches.length), tr("partidas jogadas", "matches played")],
    [String(people.length), tr("treinadores em ação", "active trainers")],
    [String(distinctMons), tr("Pokémon diferentes escalados", "different Pokémon picked")],
  ];
  const tally = (f: (id: string) => number) => people.map((t) => ({ id: t.id, v: f(t.id) })).sort((a, b) => b.v - a.v)[0];
  const battles = matches.filter((m) => m.winner_id && !m.walkover);
  const mostWins = tally((id) => battles.filter((m) => m.winner_id === id).length);
  const mostPlayed = tally((id) => battles.filter((m) => m.a_id === id || m.b_id === id).length);
  const bestRate = people.map((t) => { const p = battles.filter((m) => m.a_id === t.id || m.b_id === t.id); return { id: t.id, p: p.length, v: p.length ? p.filter((m) => m.winner_id === t.id).length / p.length : 0 }; }).filter((x) => x.p >= 3).sort((a, b) => b.v - a.v)[0];
  const highlights: Highlight[] = [
    ...(mostWins?.v ? [{ emoji: "⚔️", label: tr("Mais vitórias", "Most wins"), id: mostWins.id, value: pl(mostWins.v, ["vitória", "vitórias"], ["win", "wins"]) }] : []),
    ...(bestRate ? [{ emoji: "🎯", label: tr("Melhor aproveitamento", "Best win rate"), id: bestRate.id, value: `${Math.round(bestRate.v * 100)}% · ${pl(bestRate.p, ["jogo", "jogos"], ["game", "games"])}` }] : []),
    ...(mostPlayed?.v ? [{ emoji: "👥", label: tr("Mais partidas", "Most matches"), id: mostPlayed.id, value: pl(mostPlayed.v, ["partida", "partidas"], ["match", "matches"]) }] : []),
    ...(rivals[0] ? [{ emoji: "🔥", label: tr("Duelo mais repetido", "Most repeated duel"), id: rivals[0].a, value: `× ${byId[rivals[0].b]?.name || "?"} · ${pl(rivals[0].total, ["jogo", "jogos"], ["game", "games"])}` }] : []),
  ];
  const summary = { season: seasonName, cards, rivals, usage: usage.filter(([id]) => dex[id]), types, byId, dex, highlights };
  const nemRows: NemRow[] = people.map((t) => {
    const n = nemesis(t.id, matches), v = victim(t.id, matches);
    return { t, nem: n && byId[n.id] ? { t: byId[n.id], n: n.losses } : null, vic: v && byId[v.id] ? { t: byId[v.id], n: v.wins } : null };
  }).filter((r) => r.nem || r.vic);

  return (
    <>
      <PageHead title={tr("Estatísticas", "Stats")} eyebrow="Arena" lead={tr("Os números da Arena: quem a turma mais escala, que tipos vencem mais, as maiores rivalidades e o carrasco de cada um.", "The Arena in numbers: most picked Pokémon, which types win most, the biggest rivalries and everyone's nemesis.")}
        right={<div className="row" style={{ gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
          {matches.length > 0 && <ShareBtn title={tr("Compartilhar resumo das estatísticas", "Share stats summary")} filename="estatisticas-arena.png" render={() => statsSummaryImage(summary)} caption={() => statsSummaryCaption(summary)} />}
          <div style={{ minWidth: 220 }}><Select value={sel} onChange={(v) => qs.set({ s: v === "all" ? null : v })} ariaLabel={tr("Temporada", "Season")}
          options={[{ value: "all", label: tr("Todas as temporadas", "All seasons") }, ...seasons.map((s) => ({ value: s.id, label: s.name + (s.id === cur?.id ? tr(" (atual)", " (current)") : "") }))]} /></div></div>} />

      <div className="stat-cards">
        <div><b>{tours.filter((t) => t.status === "finished").length}</b><span>{tr("torneios encerrados", "finished tournaments")}</span></div>
        <div><b>{matches.length}</b><span>{tr("partidas jogadas", "matches played")}</span></div>
        <div><b>{people.length}</b><span>{tr("treinadores em ação", "active trainers")}</span></div>
        <div><b>{distinctMons}</b><span>{tr("Pokémon diferentes escalados", "different Pokémon picked")}</span></div>
      </div>

      {!matches.length && !parts.some((p) => p.team.length) ? <EmptyBox icon="chart">{tr("Ainda não tem partidas nem times registrados nesse período.", "No matches or teams recorded in this period yet.")}</EmptyBox> : <>
        <div className="grid cols-2">
          <section className="card">
            <div className="card-title"><Ic n="ball" /><h2>{tr("Pokémon mais usados", "Most used Pokémon")}</h2><span className="spacer" />
              {usage.length > 0 && <ShareBtn className="btn ghost sm" label="" title={tr("Compartilhar Pokémon mais usados", "Share most used Pokémon")} filename="pokemon-mais-usados.png" render={() => usageImage(usage.filter(([id]) => dex[id]), dex)}
                caption={() => [tr("📊 Pokémon mais usados na Arena", "📊 Most used Pokémon in the Arena"), ...usage.slice(0, 5).map(([id, c], i) => `${i + 1}. ${dex[id]?.name || id} (${c})`), "", `${location.origin}/stats`].join("\n")} />}</div>
            {usage.length ? <HBars ariaLabel={tr("Pokémon mais usados", "Most used Pokémon")} rows={usage.filter(([id]) => dex[id]).map(([id, c]) => ({
              key: id, value: c, text: String(c),
              label: <Link to={`/pokemon/${id}`} className="hb-mon"><MonImg p={dex[id]} />{dex[id].name}</Link>,
              tip: tr(`${dex[id].name}: em ${c} time(s)`, `${dex[id].name}: in ${c} team(s)`),
            }))} /> : <p className="muted">{tr("Quando os times forem registrados nos torneios, aparecem aqui.", "Once teams are recorded in tournaments, they show up here.")}</p>}
          </section>
          <section className="card">
            <div className="card-title"><Ic n="flame" /><h2>{tr("Vitórias por tipo", "Wins by type")}</h2><span className="spacer" />
              {types.length > 0 && <ShareBtn className="btn ghost sm" label="" title={tr("Compartilhar vitórias por tipo", "Share wins by type")} filename="vitorias-por-tipo.png" render={() => typeRatesImage(types)}
                caption={() => [tr("🔥 Aproveitamento por tipo na Arena", "🔥 Win rate by type in the Arena"), ...types.slice(0, 5).map((r) => `${typeName(r.type)}: ${pct(r.wins, r.played)}% (${r.wins}/${r.played})`), "", `${location.origin}/stats`].join("\n")} />}</div>
            {types.length ? <>
              <HBars ariaLabel={tr("Aproveitamento por tipo", "Win rate by type")} max={100} rows={types.map((r) => ({
                key: r.type, value: pct(r.wins, r.played), text: `${pct(r.wins, r.played)}%`,
                label: <span className="hb-mon"><TypeBadge tp={r.type} />{typeName(r.type)}</span>,
                tip: tr(`${typeName(r.type)}: ${r.wins} vitórias em ${r.played} partidas (${pct(r.wins, r.played)}%)`, `${typeName(r.type)}: ${r.wins} wins in ${r.played} matches (${pct(r.wins, r.played)}%)`),
              }))} />
              <p className="muted small-note">{tr("Partidas em que o time tinha pelo menos um Pokémon do tipo (só tipos com 2 partidas ou mais). Precisa dos times registrados.", "Matches where the team had at least one Pokémon of the type (types with 2+ matches). Needs recorded teams.")}</p>
            </> : <p className="muted">{tr("Aparece quando houver partidas com os times registrados.", "Shows up once there are matches with recorded teams.")}</p>}
          </section>
        </div>

        <section className="card section">
          <div className="card-title"><Ic n="versus" /><h2>{tr("Maiores rivalidades", "Biggest rivalries")}</h2><span className="spacer" />
            {rivals.length > 0 && <ShareBtn className="btn ghost sm" label="" title={tr("Compartilhar rivalidades", "Share rivalries")} filename="rivalidades.png" render={() => rivalriesImage(rivals, byId)}
              caption={() => [tr("⚔️ Maiores rivalidades da Arena", "⚔️ Biggest rivalries in the Arena"), ...rivals.slice(0, 5).map((r) => `${byId[r.a]?.name} ${r.aw} × ${r.bw} ${byId[r.b]?.name}`), "", `${location.origin}/stats`].join("\n")} />}</div>
          {rivals.length ? <div className="rival-grid">{rivals.map((r) => (
            <Link key={r.a + r.b} to={`/versus?a=${r.a}&b=${r.b}`} className="rival">
              <span className="rv-side"><Avatar t={byId[r.a]} size={40} /><b>{byId[r.a]?.name || "?"}</b></span>
              <span className="rv-score"><b>{r.aw}</b><small>×</small><b>{r.bw}</b><em>{r.total} {tr("jogos", "games")}</em></span>
              <span className="rv-side right"><b>{byId[r.b]?.name || "?"}</b><Avatar t={byId[r.b]} size={40} /></span>
            </Link>
          ))}</div> : <p className="muted">{tr("Sem partidas ainda.", "No matches yet.")}</p>}
        </section>

        <section className="card section">
          <div className="card-title"><Ic n="sword" /><h2>{tr("Carrasco e freguês", "Nemesis and favourite victim")}</h2><span className="spacer" />
            {nemRows.length > 0 && <ShareBtn className="btn ghost sm" label="" title={tr("Compartilhar carrasco e freguês", "Share nemesis and victims")} filename="carrasco-e-fregues.png" render={() => nemesisImage(nemRows)} caption={() => nemesisCaption(nemRows)} />}</div>
          <p className="muted small-note" style={{ marginTop: 0 }}>{tr("Carrasco: quem mais venceu o treinador. Freguês: quem o treinador mais venceu.", "Nemesis: who beat the trainer the most. Victim: who the trainer beat the most.")}</p>
          <div className="table-wrap"><table className="rank-table">
            <thead><tr><th>{tr("Treinador", "Trainer")}</th><th>{tr("Carrasco", "Nemesis")}</th><th>{tr("Freguês", "Victim")}</th></tr></thead>
            <tbody>{people.map((t) => {
              const n = nemesis(t.id, matches), v = victim(t.id, matches);
              return <tr key={t.id}>
                <td><TrainerLink t={t} size={30} /></td>
                <td>{n ? <span className="nv"><TrainerLink t={byId[n.id]} size={26} /><small className="muted">{tr(`perdeu ${n.losses}×`, `lost ${n.losses}×`)}{n.wins ? tr(`, ganhou ${n.wins}×`, `, won ${n.wins}×`) : ""}</small></span> : <span className="muted">—</span>}</td>
                <td>{v ? <span className="nv"><TrainerLink t={byId[v.id]} size={26} /><small className="muted">{tr(`ganhou ${v.wins}×`, `won ${v.wins}×`)}{v.losses ? tr(`, perdeu ${v.losses}×`, `, lost ${v.losses}×`) : ""}</small></span> : <span className="muted">—</span>}</td>
              </tr>;
            })}</tbody>
          </table></div>
        </section>
      </>}
    </>
  );
}
