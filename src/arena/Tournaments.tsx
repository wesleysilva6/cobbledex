// Torneios: lista, criação/edição (admin) e página do torneio com chaveamento ou pontos corridos.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { tr, locale } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { PageHead, EmptyBox, PageLoading, ErrorBox, Select, toast, cssVars, Switch, copyText, MonImg, norm, dexNum } from "../lib/ui";
import { useAsync, dexById, getDex, type Mon } from "../lib/data";
import { TeamPicker, parseTeam } from "../components/TeamPicker";
import {
  supabase, q, useAuth, listTournaments, getTournament, listParticipants, listMatches, listTrainers, allParticipations,
  startTournament, resetTournament, setResult, standings, refreshPodium, DEFAULT_POINTS,
  groupTables, groupLetter, knockoutSlots, generateKnockout, clearKnockout, listSeasons, currentSeason, saveTeam, useLive,
  usesRepechage, repechageCounts, repechagePlan, phaseLocked, bracketEdit, bracketEditError, saveBracket,
  teamIssues, hasTeamRules, setSchedule, upcomingMatches, fmtWhen, submitTeam, listDrafts, draftSteps, draftView, type TeamRules,
  type BracketEdit, type Tournament, type Trainer, type Match, type Prize, type Points, type Participant, type Draft, type DraftMode,
} from "./api";
import { WhoAmI, useMe } from "./me";
import { Avatar, ElementChips, Modal, TypePicker, ConfirmBtn, TrainerLink, TeamStrip } from "./parts";
import { ShareModal, ShareBtn, slug } from "./share";
import { matchImage, matchCaption, bracketImage, tableImage, matchListImage, bracketCaption, tableCaption, roundCaption, championPoster, championPosterCaption } from "./cards";

const FORMAT: Record<string, [string, string, string]> = {
  elimination: ["Mata-mata", "Single elimination", "bracket"],
  league: ["Pontos corridos", "League (round robin)", "list"],
  groups: ["Grupos + mata-mata", "Groups + knockout", "grid"],
};
const FORMAT_HINT: Record<string, [string, string]> = {
  elimination: ["Quem perde sai. Chave com 3º lugar.", "Lose and you're out. Bracket with 3rd place."],
  league: ["Todos contra todos. 3 pts por vitória.", "Everyone plays everyone. 3 pts per win."],
  groups: ["Fase de grupos e os melhores vão para a chave.", "Group stage, then the best go to the bracket."],
};
const KO_DRAW: Record<string, [string, string, string, string]> = {
  cross: ["Chave cruzada", "Crossed bracket", "1º do A × 2º do B, 1º do B × 2º do A…", "1st of A × 2nd of B, 1st of B × 2nd of A…"],
  random: ["Sorteio livre", "Random draw", "Os classificados são sorteados na chave.", "Qualified trainers are drawn at random."],
};
const STATUS: Record<string, [string, string, string]> = {
  draft: ["Inscrições", "Sign-ups", ""], running: ["Em andamento", "In progress", "green"], finished: ["Encerrado", "Finished", "violet"],
};
export const fmtName = (f: string) => tr(FORMAT[f][0], FORMAT[f][1]);
const StatusChip = ({ s }: { s: string }) => <span className={`chip ${STATUS[s][2]}`}>{s === "running" && <span className="live-dot" />}{tr(STATUS[s][0], STATUS[s][1])}</span>;
const placeName = (p: number) => (p === 1 ? tr("Campeão", "Champion") : p === 2 ? tr("Vice", "Runner-up") : p === 3 ? tr("3º lugar", "3rd place") : `${p}º`);

// ================================================================== lista
export default function Tournaments() {
  const { isAdmin } = useAuth();
  const [sp, setSp] = useSearchParams();
  const nav = useNavigate();
  const [creating, setCreating] = useState(sp.get("new") === "1");
  useEffect(() => { if (sp.get("new") === "1") setCreating(true); }, [sp]);
  const [rev, setRev] = useState(0);
  const { data, error } = useAsync(() => Promise.all([listTournaments(), listTrainers(), allParticipations(), listSeasons(), upcomingMatches()]), [rev]);
  useLive("tournaments", [{ table: "tournaments" }, { table: "matches" }], () => setRev((x) => x + 1));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [tours, trainers, parts, seasons, upcoming] = data;
  const scheduled = upcoming.matches.filter((m) => m.scheduled_at).slice(0, 6);
  const seasonName = Object.fromEntries(seasons.map((x) => [x.id, x.name]));
  const byId = Object.fromEntries(trainers.map((t) => [t.id, t]));
  const count = (tid: string) => parts.filter((p) => p.tournament_id === tid).length;
  const groups: [string, Tournament[]][] = [["running", tours.filter((t) => t.status === "running")], ["draft", tours.filter((t) => t.status === "draft")], ["finished", tours.filter((t) => t.status === "finished")]];
  const close = (saved?: Tournament) => { setCreating(false); if (sp.get("new")) setSp({}, { replace: true }); if (saved) nav(`/tournament/${saved.id}`); };

  return (
    <>
      <PageHead title={tr("Torneios", "Tournaments")} eyebrow="Arena" lead={tr("Campeonatos entre os treinadores do servidor. Mata-mata ou pontos corridos, com premiação e pontos para o ranking.", "Championships between the server's trainers. Single elimination or league, with prizes and ranking points.")}
        right={isAdmin ? <button className="btn primary" onClick={() => setCreating(true)}><Ic n="plus" /> {tr("Novo torneio", "New tournament")}</button> : undefined} />
      {scheduled.length > 0 && <section className="section">
        <div className="card-title"><Ic n="calendar" /><h2>{tr("Próximas partidas", "Upcoming matches")}</h2><span className="spacer" /><Link className="btn ghost sm" to="/bolao"><Ic n="ticket" /> {tr("Palpitar no bolão", "Make predictions")}</Link></div>
        <div className="upcoming">{scheduled.map((m) => <Link key={m.id} to={`/tournament/${m.tournament_id}`} className="up-item">
          <span className="up-when"><Ic n="calendar" /> {fmtWhen(m.scheduled_at!)}</span>
          <span className="up-vs"><Avatar t={byId[m.a_id!]} size={28} /><b>{byId[m.a_id!]?.name}</b><i>×</i><b>{byId[m.b_id!]?.name}</b><Avatar t={byId[m.b_id!]} size={28} /></span>
          <small className="muted">{upcoming.tours.find((x) => x.id === m.tournament_id)?.name}</small>
        </Link>)}</div>
      </section>}
      {!tours.length ? (
        <EmptyBox icon="trophy">{tr("Nenhum torneio ainda.", "No tournaments yet.")} {isAdmin ? <><br /><button className="btn primary" style={{ marginTop: 12 }} onClick={() => setCreating(true)}><Ic n="plus" /> {tr("Criar o primeiro", "Create the first one")}</button></> : <><br /><span className="muted">{tr("O admin cria entrando pelo botão no topo.", "The admin creates them after logging in from the top bar.")}</span></>}</EmptyBox>
      ) : groups.filter(([, l]) => l.length).map(([s, l]) => (
        <section key={s} className="section">
          <div className="card-title"><h2>{tr(STATUS[s][0], STATUS[s][1])}</h2><span className="spacer" /><span className="count"><b>{l.length}</b></span></div>
          <div className="tour-grid">{l.map((t) => (
            <Link key={t.id} to={`/tournament/${t.id}`} className={`tour-card s-${t.status}`}>
              <div className="tour-top"><Ic n={FORMAT[t.format][2]} className="tour-ico" /><StatusChip s={t.status} /><span className="spacer" />{t.starts_at && <small className="muted">{new Date(t.starts_at + "T12:00").toLocaleDateString(locale)}</small>}</div>
              <h3>{t.name}</h3>
              <div className="row" style={{ gap: 6 }}><span className="chip">{fmtName(t.format)}</span><span className="chip">MD{t.best_of}</span><span className="chip"><Ic n="users" /> {count(t.id)}</span>{t.season_id && seasonName[t.season_id] && <span className="chip violet">{seasonName[t.season_id]}</span>}{t.type_restriction.length > 0 && <ElementChips types={t.type_restriction.slice(0, 3)} />}</div>
              {t.prizes.length > 0 && <div className="tour-prize"><Ic n="gift" /> <span>{t.prizes[0].prize}</span></div>}
              {t.winner_id && byId[t.winner_id] && <div className="tour-champ"><Avatar t={byId[t.winner_id]} size={30} /><span><small>{tr("Campeão", "Champion")}</small><b>{byId[t.winner_id].name}</b></span><Ic n="crown" /></div>}
            </Link>
          ))}</div>
        </section>
      ))}
      {creating && <Modal title={tr("Novo torneio", "New tournament")} onClose={() => close()} wide><TournamentForm onDone={close} /></Modal>}
    </>
  );
}

// ================================================================== formulário
function TournamentForm({ initial, onDone }: { initial?: Tournament; onDone: (t?: Tournament) => void }) {
  const [name, setName] = useState(initial?.name || "");
  const [description, setDesc] = useState(initial?.description || "");
  const [rules, setRules] = useState(initial?.rules || "");
  const [format, setFormat] = useState<Tournament["format"]>(initial?.format || "elimination");
  const [bestOf, setBestOf] = useState(String(initial?.best_of || 1));
  const [groupCount, setGroupCount] = useState(String(initial?.group_count || 2));
  const [qualifiers, setQualifiers] = useState(String(initial?.qualifiers || 2));
  const [koDraw, setKoDraw] = useState<Tournament["ko_draw"]>(initial?.ko_draw || "cross");
  const [repechage, setRepechage] = useState(initial?.repechage ?? true);
  const [startsAt, setStarts] = useState(initial?.starts_at || "");
  const [types, setTypes] = useState<string[]>(initial?.type_restriction || []);
  const [banned, setBanned] = useState<string[]>(initial?.banned_pokemon || []);
  const [banLegends, setBanLegends] = useState(initial?.ban_legends ?? false);
  const [gens, setGens] = useState<number[]>(initial?.allowed_gens || []);
  const [selfTeams, setSelfTeams] = useState(initial?.self_teams ?? true);
  const [draftMode, setDraftMode] = useState<DraftMode | null>(initial?.draft_mode ?? null);
  const [draftBans, setDraftBans] = useState(String(initial?.draft_bans ?? 1));
  const [draftPicks, setDraftPicks] = useState(String(initial?.draft_picks ?? 0));
  const [draftTimer, setDraftTimer] = useState(String(initial?.draft_timer ?? 0));
  const [prizes, setPrizes] = useState<Prize[]>(initial?.prizes?.length ? initial.prizes : [{ place: 1, prize: "" }]);
  const [points, setPoints] = useState<Points>({ ...DEFAULT_POINTS, ...(initial?.points || {}) });
  const { data: seasons } = useAsync(() => listSeasons());
  const [season, setSeason] = useState<string | null>(initial ? initial.season_id : null);
  useEffect(() => { if (!initial && seasons && season === null) setSeason(currentSeason(seasons)?.id ?? ""); }, [seasons]); // eslint-disable-line react-hooks/exhaustive-deps
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const locked = initial && initial.status !== "draft";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setErr(tr("Dê um nome ao torneio.", "Name the tournament.")); return; }
    if (draftMode && !draftSteps(draftMode, +draftBans, +draftPicks).length) { setErr(tr("O draft precisa de pelo menos 1 ban ou 1 escolha.", "The draft needs at least 1 ban or 1 pick.")); return; }
    setBusy(true); setErr("");
    try {
      const row = {
        name: name.trim(), description: description.trim() || null, rules: rules.trim() || null, format, best_of: +bestOf, group_count: +groupCount, qualifiers: +qualifiers, ko_draw: koDraw, repechage,
        starts_at: startsAt || null, season_id: season || null, type_restriction: types, banned_pokemon: banned, ban_legends: banLegends, allowed_gens: gens, self_teams: selfTeams, draft_mode: draftMode, draft_bans: +draftBans, draft_picks: +draftPicks, draft_timer: +draftTimer, prizes: prizes.filter((p) => p.prize.trim()).map((p) => ({ place: p.place, prize: p.prize.trim() })), points,
      };
      const saved = initial
        ? await q<Tournament>(supabase.from("tournaments").update(row).eq("id", initial.id).select().single())
        : await q<Tournament>(supabase.from("tournaments").insert(row).select().single());
      toast(tr("Torneio salvo!", "Tournament saved!"));
      onDone(saved);
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  const setPrize = (i: number, v: Partial<Prize>) => setPrizes(prizes.map((p, j) => (j === i ? { ...p, ...v } : p)));

  return (
    <form className="arena-form" onSubmit={save}>
      <label>{tr("Nome do torneio", "Tournament name")}<input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={tr("Copa Kanto, Liga do Servidor…", "Kanto Cup, Server League…")} required autoFocus /></label>
      <div className="tf-grid fmt-row">
        <label>{tr("Formato", "Format")}
          <div className="fmt-pick">{(["elimination", "league", "groups"] as const).map((f) => (
            <button type="button" key={f} disabled={!!locked} className={format === f ? "on" : ""} onClick={() => setFormat(f)}>
              <Ic n={FORMAT[f][2]} /><b>{fmtName(f)}</b><small>{tr(FORMAT_HINT[f][0], FORMAT_HINT[f][1])}</small>
            </button>
          ))}</div>
        </label>
        <div className="tf-col">
          <label>{tr("Partidas: melhor de", "Matches: best of")}<Select value={bestOf} onChange={setBestOf} options={["1", "3", "5", "7"].map((v) => ({ value: v, label: v === "1" ? tr("1 batalha", "1 battle") : tr(`melhor de ${v}`, `best of ${v}`) }))} /></label>
          <label>{tr("Data", "Date")}<input className="input" type="date" value={startsAt} onChange={(e) => setStarts(e.target.value)} /></label>
          <label>{tr("Temporada", "Season")}<Select value={season || ""} onChange={setSeason} options={[...(seasons || []).map((x) => ({ value: x.id, label: x.name + (x.ends_on ? tr(" (encerrada)", " (ended)") : "") })), { value: "", label: tr("— sem temporada (só no Geral) —", "— no season (All-time only) —") }]} /></label>
        </div>
      </div>
      {format === "elimination" && (
        <div className="tf-block">
          <Switch label={tr("Repescagem", "Repechage")} checked={repechage} onChange={(v) => { if (!locked) setRepechage(v); }} />
          <small className="muted">{tr("Quando o número de treinadores não fecha a chave (6, 10, 12…), ninguém passa direto: todos jogam a 1ª rodada, os vencedores entram na chave e os perdedores disputam as vagas que faltam na repescagem (todos contra todos).", "When the number of trainers doesn't fill the bracket (6, 10, 12…), nobody gets a bye: everyone plays round 1, winners enter the bracket and losers fight for the remaining spots in a round-robin repechage.")}{locked ? tr(" Para mudar, reabra as inscrições.", " To change it, reopen sign-ups.") : ""}</small>
        </div>
      )}
      {format === "groups" && (
        <div className="tf-block groups-cfg">
          <div className="tf-label"><Ic n="grid" /> {tr("Fase de grupos", "Group stage")}</div>
          <div className="points-row">
            <label>{tr("Grupos", "Groups")}<Select value={groupCount} onChange={setGroupCount} options={[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ value: String(n), label: n === 1 ? tr("1 grupo", "1 group") : tr(`${n} grupos (A–${groupLetter(n)})`, `${n} groups (A–${groupLetter(n)})`) }))} /></label>
            <label>{tr("Classificam por grupo", "Qualify per group")}<Select value={qualifiers} onChange={setQualifiers} options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: tr(`${n} melhor${n > 1 ? "es" : ""}`, `top ${n}`) }))} /></label>
          </div>
          <div className="tf-label"><Ic n="bracket" /> {tr("Mata-mata", "Knockout")}</div>
          <div className="fmt-pick two">{(["cross", "random"] as const).map((k) => (
            <button type="button" key={k} className={koDraw === k ? "on" : ""} onClick={() => setKoDraw(k)}>
              <Ic n={k === "cross" ? "bracket" : "rotate"} /><b>{tr(KO_DRAW[k][0], KO_DRAW[k][1])}</b><small>{tr(KO_DRAW[k][2], KO_DRAW[k][3])}</small>
            </button>
          ))}</div>
          <small className="muted">{tr(`${+groupCount * +qualifiers} classificados no total. A chave cruzada clássica funciona com 2 por grupo e 1, 2, 4 ou 8 grupos; nos outros casos os 1ºs viram cabeças de chave.`, `${+groupCount * +qualifiers} qualifiers in total. The classic crossed bracket works with 2 per group and 1, 2, 4 or 8 groups; otherwise group winners are seeded.`)}</small>
        </div>
      )}
      <label>{tr("Descrição", "Description")}<textarea className="input" rows={2} value={description} onChange={(e) => setDesc(e.target.value)} placeholder={tr("Torneio de fim de semana no servidor…", "Weekend tournament on the server…")} /></label>
      <label>{tr("Regras", "Rules")}<textarea className="input" rows={3} value={rules} onChange={(e) => setRules(e.target.value)} placeholder={tr("Nível máximo 50, 6 Pokémon, sem lendários, sem itens de cura…", "Level cap 50, 6 Pokémon, no legendaries, no healing items…")} /></label>
      <div className="tf-block">
        <div className="tf-label"><Ic n="flame" /> {tr("Tipos permitidos", "Allowed types")} <small className="muted">{tr("(opcional: deixe vazio para livre, ou escolha p/ um torneio monotipo)", "(optional: leave empty for open, or pick for a monotype cup)")}</small></div>
        <TypePicker value={types} onChange={setTypes} max={18} />
      </div>
      <div className="tf-block">
        <div className="tf-label"><Ic n="shield" /> {tr("Regras do time", "Team rules")} <small className="muted">{tr("(o site avisa quando um time cadastrado quebrar a regra)", "(the site warns when a recorded team breaks a rule)")}</small></div>
        <Switch label={tr("Proibir lendários, míticos, ultracriaturas e paradoxos", "Ban legendaries, mythicals, ultra beasts and paradoxes")} checked={banLegends} onChange={setBanLegends} />
        <div className="gen-pick"><small className="muted">{tr("Gerações permitidas (nenhuma marcada = todas):", "Allowed generations (none = all):")}</small>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => <button type="button" key={g} className={`chip-btn${gens.includes(g) ? " on" : ""}`} onClick={() => setGens(gens.includes(g) ? gens.filter((x) => x !== g) : [...gens, g].sort((a, b) => a - b))}>{tr("Ger.", "Gen")} {g}</button>)}
        </div>
        <BannedPicker value={banned} onChange={setBanned} />
        <Switch label={tr("Cada treinador envia o próprio time com o PIN (até o torneio começar)", "Trainers submit their own team with their PIN (until the tournament starts)")} checked={selfTeams} onChange={setSelfTeams} />
      </div>
      <DraftConfig mode={draftMode} bans={draftBans} picks={draftPicks} timer={draftTimer} onTimer={setDraftTimer} onMode={(m) => { setDraftMode(m); if (m === "open" && draftPicks === "0") setDraftPicks("3"); }} onBans={setDraftBans} onPicks={setDraftPicks} />
      <div className="tf-block">
        <div className="tf-label"><Ic n="gift" /> {tr("Premiação", "Prizes")}</div>
        {prizes.map((p, i) => (
          <div key={i} className="prize-row">
            <Select value={String(p.place)} onChange={(v) => setPrize(i, { place: +v })} options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: placeName(n) }))} />
            <input className="input" value={p.prize} onChange={(e) => setPrize(i, { prize: e.target.value })} placeholder={tr("Ex.: Master Ball + 50 diamantes", "e.g. Master Ball + 50 diamonds")} />
            <button type="button" className="icon-btn" onClick={() => setPrizes(prizes.filter((_, j) => j !== i))} aria-label={tr("Remover", "Remove")}><Ic n="x" /></button>
          </div>
        ))}
        {prizes.length < 4 && <button type="button" className="btn ghost sm" onClick={() => setPrizes([...prizes, { place: Math.min(4, prizes.length + 1), prize: "" }])}><Ic n="plus" /> {tr("Adicionar prêmio", "Add prize")}</button>}
      </div>
      <div className="tf-block">
        <div className="tf-label"><Ic n="medal" /> {tr("Pontos para o ranking", "Ranking points")}</div>
        <div className="points-row">
          {([["1", tr("Campeão", "Champion")], ["2", tr("Vice", "Runner-up")], ["3", tr("3º lugar", "3rd")], ["win", tr("Por vitória", "Per win")]] as [keyof Points, string][]).map(([k, l]) => (
            <label key={k}>{l}<input className="input" type="number" min={0} max={100} value={points[k]} onChange={(e) => setPoints({ ...points, [k]: Math.max(0, +e.target.value || 0) })} /></label>
          ))}
        </div>
      </div>
      {err && <div className="form-err"><Ic n="warn" /> {err}</div>}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={() => onDone()}>{tr("Cancelar", "Cancel")}</button>
        <button className="btn primary" disabled={busy}><Ic n="check" /> {busy ? tr("Salvando…", "Saving…") : tr("Salvar torneio", "Save tournament")}</button>
      </div>
    </form>
  );
}

// ================================================================== página do torneio
export function TournamentPage() {
  const { id = "" } = useParams();
  const { isAdmin } = useAuth();
  const nav = useNavigate();
  const [rev, setRev] = useState(0);
  const reload = () => setRev((x) => x + 1);
  const { data, error } = useAsync(() => Promise.all([getTournament(id), listParticipants(id), listMatches(id), listTrainers(), dexById(), listSeasons(), listDrafts(id)]), [id, rev]);
  useLive(`t:${id}`, [{ table: "matches", filter: `tournament_id=eq.${id}` }, { table: "tournaments", filter: `id=eq.${id}` }, { table: "tournament_participants", filter: `tournament_id=eq.${id}` }, { table: "drafts", filter: `tournament_id=eq.${id}` }], reload);
  const me = useMe();
  const [editing, setEditing] = useState(false);
  const [teamOf, setTeamOf] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [match, setMatch] = useState<Match | null>(null);
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [editingBracket, setEditingBracket] = useState(false);
  // saiu o campeão com a página aberta (o admin lançou a final ou chegou pelo ao vivo): já abre o pôster
  const st = data?.[0], prevStatus = useRef<string | null>(null);
  useEffect(() => {
    if (!st) return;
    const prev = prevStatus.current;
    prevStatus.current = st.status;
    if (prev === "running" && st.status === "finished" && st.winner_id) { setSharing(true); toast(tr("🏆 Temos campeão!", "🏆 We have a champion!")); }
  }, [st?.status, st?.winner_id]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [t, parts, matches, trainers, dex, seasons, drafts] = data;
  const draftOf: Record<string, Draft> = Object.fromEntries(drafts.map((d) => [d.match_id, d]));
  /** times da partida: os escalados no draft, se houver, senão o time inteiro */
  const matchTeams = (m: Match) => {
    const teams = { a: m.a_id ? team(m.a_id) : [], b: m.b_id ? team(m.b_id) : [] };
    const d = draftOf[m.id];
    return d && d.status === "done" ? draftView(d, teams).lineup : teams;
  };
  const selfOpen = t.status === "draft" && t.self_teams;
  const season = seasons.find((x) => x.id === t.season_id);
  const team = (pid: string) => parts.find((p) => p.trainer_id === pid)?.team || [];
  /** time do campeão para o pôster: o inscrito; se não mandou, o escalado no draft da final */
  const matchTeamsOf = (pid: string) => {
    if (team(pid).length) return team(pid);
    const fin = matches.filter((m) => m.winner_id === pid && draftOf[m.id]?.status === "done").sort((a, b) => b.round - a.round)[0];
    return fin ? matchTeams(fin)[fin.a_id === pid ? "a" : "b"] : [];
  };
  const byId: Record<string, Trainer> = Object.fromEntries(trainers.map((x) => [x.id, x]));
  const players = parts.map((p) => p.trainer_id).filter((x) => byId[x]);
  const sent = players.filter((pid) => team(pid).length).length;
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try { await fn(); if (ok) toast(ok); reload(); } catch (x) { alert((x as Error).message); } finally { setBusy(false); }
  };
  const podium = [t.winner_id, t.runner_up_id, t.third_id];
  const prizeFor = (place: number) => t.prizes.find((p) => p.place === place)?.prize;
  const decided = matches.filter((m) => m.winner_id && !m.is_bye).length, totalM = matches.filter((m) => !m.is_bye).length;
  const bEdit = t.status !== "draft" ? bracketEdit(t, players, matches) : null;

  return (
    <>
      <nav className="crumbs"><Link to="/tournaments">{tr("Torneios", "Tournaments")}</Link><Ic n="right" /><span>{t.name}</span></nav>
      <header className="page-head tour-head"><div>
        <div className="eyebrow"><Ic n={FORMAT[t.format][2]} /> {fmtName(t.format)} · {tr("melhor de", "best of")} {t.best_of}</div>
        <h1>{t.name}</h1>
        <div className="row" style={{ marginTop: 10, gap: 6 }}>
          <StatusChip s={t.status} />
          <span className="chip"><Ic n="users" /> {players.length} {tr("treinadores", "trainers")}</span>
          {t.starts_at && <span className="chip"><Ic n="clock" /> {new Date(t.starts_at + "T12:00").toLocaleDateString(locale, { day: "2-digit", month: "long", year: "numeric" })}</span>}
          {t.status !== "draft" && totalM > 0 && <span className="chip">{decided}/{totalM} {tr("partidas", "matches")}</span>}
          {season && <Link className="chip violet" to={`/ranking?s=${season.id}`}>{season.name}</Link>}
          {t.status === "running" && <span className="chip live" title={tr("A página atualiza sozinha quando sai um resultado.", "This page updates on its own when a result comes in.")}><Ic n="live" /> {tr("ao vivo", "live")}</span>}
          {t.type_restriction.length > 0 && <><span className="muted" style={{ fontSize: ".82rem" }}>{tr("Só tipos:", "Types only:")}</span><ElementChips types={t.type_restriction} /></>}
          {t.status === "running" && <Link className="chip" to="/bolao"><Ic n="ticket" /> {tr("Palpitar no bolão", "Make predictions")}</Link>}
        </div>
        {t.description && <p className="lead" style={{ marginTop: 12 }}>{t.description}</p>}
      </div>
      <div className="tour-admin">
        <ShareButtons t={t} byId={byId} matches={matches} />
      {isAdmin && <>
        <button className="btn sm" onClick={() => setEditing(true)}><Ic n="edit" /> {tr("Editar", "Edit")}</button>
        {bEdit && <button className="btn sm" disabled={bEdit.locked} onClick={() => setEditingBracket(true)}
          title={bEdit.locked ? tr("Essa fase já tem resultado. Limpe os resultados dela para editar os confrontos.", "This phase already has results. Clear them to edit the matchups.") : undefined}><Ic n="bracket" /> {tr("Editar chaveamento", "Edit bracket")}</button>}
        {t.status !== "draft" && <ConfirmBtn msg={tr("Voltar para inscrições? TODAS as partidas e resultados deste torneio serão apagados.", "Back to sign-ups? ALL matches and results of this tournament will be deleted.")} onConfirm={() => run(() => resetTournament(t))}><Ic n="rotate" /> {tr("Reabrir inscrições", "Reopen sign-ups")}</ConfirmBtn>}
        <ConfirmBtn msg={tr(`Apagar o torneio "${t.name}"?`, `Delete tournament "${t.name}"?`)} onConfirm={async () => { await q(supabase.from("tournaments").delete().eq("id", t.id).select()); nav("/tournaments"); }}><Ic n="trash" /> {tr("Apagar", "Delete")}</ConfirmBtn>
      </>}
      </div>
      </header>

      {t.status === "finished" && t.winner_id && (
        <section className="champion-banner" style={cssVars({ "--c1": `var(--t-${byId[t.winner_id]?.types[0] || "normal"})` })}>
          <div className="cb-glow" />
          <button className="btn sm cb-share" onClick={() => setSharing(true)}><Ic n="share" /> {tr("Compartilhar", "Share")}</button>
          {podium.map((pid, i) => pid && byId[pid] ? (
            <Link key={i} to={`/trainer/${pid}`} className={`cb-place p${i + 1}`}>
              {i === 0 && <span className="cb-crown"><Ic n="crown" /></span>}
              <Avatar t={byId[pid]} size={i === 0 ? 96 : 64} />
              <small>{placeName(i + 1)}</small><b>{byId[pid].name}</b>
              {prizeFor(i + 1) && <span className="cb-prize"><Ic n="gift" /> {prizeFor(i + 1)}</span>}
            </Link>
          ) : null)}
        </section>
      )}

      <div className="grid cols-2">
        <section className="card">
          <div className="card-title"><Ic n="gift" /><h2>{tr("Premiação", "Prizes")}</h2></div>
          {t.prizes.length ? <ul className="prize-list">{[...t.prizes].sort((a, b) => a.place - b.place).map((p, i) => <li key={i} className={`pl${p.place}`}><span className="pl-medal">{["🥇", "🥈", "🥉", "🎖️"][p.place - 1] || "🎖️"}</span><span><small>{placeName(p.place)}</small><b>{p.prize}</b></span></li>)}</ul> : <p className="muted">{tr("Sem premiação definida.", "No prizes set.")}</p>}
          <p className="muted" style={{ fontSize: ".82rem", margin: "10px 0 0" }}>{tr("Ranking:", "Ranking:")} {tr("campeão", "champion")} +{t.points["1"]} · {tr("vice", "runner-up")} +{t.points["2"]} · 3º +{t.points["3"]} · {tr("vitória", "win")} +{t.points.win}</p>
        </section>
        <section className="card">
          <div className="card-title"><Ic n="scroll" /><h2>{tr("Regras", "Rules")}</h2></div>
          {t.rules ? <p className="pre">{t.rules}</p> : !hasTeamRules(t) && <p className="muted">{tr("Sem regras especiais.", "No special rules.")}</p>}
          <RulesSummary t={t} dex={dex} />
        </section>
      </div>

      <section className="card section">
        <div className="card-title"><Ic n="users" /><h2>{tr("Participantes", "Participants")}</h2><span className="spacer" />
          {players.length > 0 && t.status === "draft" && <span className="chip" title={tr("Treinadores que já têm time cadastrado", "Trainers with a recorded team")}><Ic n="ball" /> {sent}/{players.length} {tr("times", "teams")}</span>}
          {isAdmin && t.status === "draft" && <button className="btn sm" onClick={() => setPicking(true)}><Ic n="plus" /> {tr("Escolher participantes", "Pick participants")}</button>}
        </div>
        {selfOpen && players.length > 0 && !isAdmin && <WhoAmI trainers={trainers} hint={tr("Está inscrito? Entre com seu PIN para enviar o seu time.", "Signed up? Sign in with your PIN to submit your team.")} />}
        {players.length ? <div className="part-teams">{players.map((pid) => (
          <div key={pid} className="pt-row">
            <TrainerLink t={byId[pid]} size={34} />
            <TeamStrip team={team(pid)} dex={dex} size={34} empty={<small className="muted">{tr("time não informado", "team not set")}</small>} />
            <IssuesChip t={t} team={team(pid)} dex={dex} />
            {isAdmin ? <button className="btn ghost sm" onClick={() => setTeamOf(pid)}><Ic n="ball" /> {team(pid).length ? tr("Editar time", "Edit team") : tr("Time", "Team")}</button>
              : selfOpen && me?.id === pid && <button className="btn primary sm" onClick={() => setTeamOf(pid)}><Ic n="ball" /> {team(pid).length ? tr("Editar meu time", "Edit my team") : tr("Enviar meu time", "Submit my team")}</button>}
          </div>
        ))}</div> : <p className="muted">{tr("Ninguém inscrito ainda.", "Nobody signed up yet.")}</p>}
        {isAdmin && t.status === "draft" && <StartBar t={t} players={players} busy={busy} onStart={(shuffle) => run(() => startTournament(t, players, shuffle), tr("Torneio iniciado!", "Tournament started!"))} />}
      </section>

      {t.status === "running" && <UpcomingHere matches={matches} byId={byId} />}

      <TourCtx.Provider value={{ t, dex, byId, matches, teams: matchTeams }}>
      <DraftCtx.Provider value={{ on: !!t.draft_mode && t.status === "running", byMatch: draftOf }}>
      {t.status !== "draft" && (t.format === "elimination"
        ? matches.some((m) => m.stage === "rep")
          ? <RepechageView players={players} matches={matches} byId={byId} isAdmin={isAdmin} onPick={setMatch} />
          : <Bracket matches={matches} byId={byId} canEdit={isAdmin} onPick={setMatch} />
        : t.format === "groups"
          ? <GroupsView t={t} parts={parts} matches={matches} byId={byId} isAdmin={isAdmin} busy={busy} onPick={setMatch}
              onKnockout={(mode) => run(() => generateKnockout(t, parts, matches, mode), tr("Mata-mata gerado!", "Knockout created!"))}
              onClearKnockout={() => run(() => clearKnockout(t), tr("Mata-mata desfeito.", "Knockout removed."))} />
          : <League t={t} players={players} matches={matches} byId={byId} canEdit={isAdmin} onPick={setMatch} />)}
      </DraftCtx.Provider>
      </TourCtx.Provider>

      {editing && <Modal title={tr("Editar torneio", "Edit tournament")} onClose={() => setEditing(false)} wide><TournamentForm initial={t} onDone={(s) => { setEditing(false); if (s) { reload(); if (s.status !== "draft") refreshPodium(s.id).then(reload); } }} /></Modal>}
      {picking && <Modal title={tr("Participantes", "Participants")} onClose={() => setPicking(false)} wide><ParticipantPicker t={t} trainers={trainers} current={players} onDone={() => { setPicking(false); reload(); }} /></Modal>}
      {editingBracket && bEdit && <Modal title={tr("Editar chaveamento", "Edit bracket")} onClose={() => setEditingBracket(false)} wide>
        <BracketEditor e={bEdit} byId={byId} onCancel={() => setEditingBracket(false)}
          onSave={async (slots) => { await saveBracket(t, bEdit, slots); setEditingBracket(false); toast(tr("Chaveamento salvo!", "Bracket saved!")); reload(); }} />
      </Modal>}
      {sharing && <ShareModal title={tr("Compartilhar campeão", "Share champion")} filename={`campeao-${t.name.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "torneio"}.png`}
        render={() => championPoster({ t, byId, formatName: fmtName(t.format), matches, team: t.winner_id ? matchTeamsOf(t.winner_id) : [], dex })}
        caption={championPosterCaption({ t, byId, matches, team: t.winner_id ? matchTeamsOf(t.winner_id) : [], dex })} onClose={() => setSharing(false)} />}
      {teamOf && byId[teamOf] && <Modal title={<>{tr("Time de", "Team of")} {byId[teamOf].name}</>} onClose={() => setTeamOf(null)} wide>
        <TeamEditor t={t} initial={team(teamOf)} strict={!isAdmin}
          onSave={(tm) => isAdmin ? saveTeam(t.id, teamOf, tm) : me ? submitTeam(me.id, me.pin, t.id, tm) : Promise.reject(new Error(tr("Entre com seu PIN.", "Sign in with your PIN.")))}
          onDone={(saved) => { setTeamOf(null); if (saved) reload(); }} />
      </Modal>}
      {match && <Modal title={tr("Resultado da partida", "Match result")} onClose={() => setMatch(null)}><ResultForm t={t} m={match} byId={byId} teams={matchTeams(match)} draft={draftOf[match.id]} dex={dex} onDone={async (a, b, w, wo) => { setMatch(null); await run(() => setResult(t, matches, match, a, b, w, wo), wo ? tr("W.O. registrado!", "Walkover recorded!") : tr("Resultado salvo!", "Result saved!")); }}
        onSchedule={async (when) => { setMatch(null); await run(() => setSchedule(match.id, when), when ? tr("Partida marcada!", "Match scheduled!") : tr("Horário removido.", "Schedule removed.")); }} /></Modal>}
    </>
  );
}

function StartBar({ t, players, busy, onStart }: { t: Tournament; players: string[]; busy: boolean; onStart: (shuffle: boolean) => void }) {
  const [shuffle, setShuffle] = useState(true);
  const enough = players.length >= 2;
  const G = t.group_count;
  const groups = t.format === "groups";
  const minSize = Math.floor(players.length / G);
  const groupErr = groups && (players.length < G * 2 ? tr(`Com ${G} grupos, inscreva pelo menos ${G * 2} treinadores.`, `With ${G} groups, sign up at least ${G * 2} trainers.`)
    : t.qualifiers > minSize ? tr(`Classificam ${t.qualifiers} por grupo, mas algum grupo teria só ${minSize}. Edite o torneio.`, `${t.qualifiers} qualify per group, but a group would have only ${minSize}. Edit the tournament.`) : "");
  const groupMatches = Array.from({ length: G }, (_, i) => { const n = Math.floor(players.length / G) + (i < players.length % G ? 1 : 0); return (n * (n - 1)) / 2; }).reduce((a, b) => a + b, 0);
  const nMatches = t.format === "elimination" ? Math.max(0, players.length - 1) : groups ? groupMatches : (players.length * (players.length - 1)) / 2;
  const rep = usesRepechage(t, players.length) ? repechageCounts(players.length) : null;
  return (
    <div className="start-bar">
      <Switch label={groups ? tr("Sortear os grupos", "Random groups") : tr("Sortear a chave", "Random draw")} checked={shuffle} onChange={setShuffle} />
      <small className="muted">{!enough ? tr("Escolha pelo menos 2 treinadores.", "Pick at least 2 trainers.")
        : groupErr ? <span className="warn-text">{groupErr}</span>
        : rep ? tr(`${players.length} treinadores · com repescagem: ${rep.opening} partidas na 1ª rodada, ${rep.pool} na repescagem disputando ${rep.spots} vaga(s), chave de ${rep.size} · ~${rep.total} partidas`, `${players.length} trainers · with repechage: ${rep.opening} round-1 matches, ${rep.pool} in the repechage for ${rep.spots} spot(s), bracket of ${rep.size} · ~${rep.total} matches`)
        : groups ? tr(`${players.length} treinadores em ${G} grupo(s) · ${nMatches} partidas na fase de grupos · ${G * t.qualifiers} vão ao mata-mata${shuffle ? "" : " · sem sorteio: potes pela ordem de inscrição"}`, `${players.length} trainers in ${G} group(s) · ${nMatches} group matches · ${G * t.qualifiers} reach the knockout${shuffle ? "" : " · no draw: pots by sign-up order"}`)
        : tr(`${players.length} treinadores · ${nMatches} partidas${t.format === "elimination" && players.length >= 4 ? " + disputa de 3º" : ""}`, `${players.length} trainers · ${nMatches} matches${t.format === "elimination" && players.length >= 4 ? " + 3rd place match" : ""}`)}</small>
      <span className="spacer" />
      <button className="btn primary" disabled={!enough || busy || !!groupErr} onClick={() => onStart(shuffle)}><Ic n="play" /> {tr("Iniciar torneio", "Start tournament")}</button>
    </div>
  );
}

function ParticipantPicker({ t, trainers, current, onDone }: { t: Tournament; trainers: Trainer[]; current: string[]; onDone: () => void }) {
  const [sel, setSel] = useState<string[]>(current);
  const [busy, setBusy] = useState(false);
  const list = trainers.filter((x) => x.active || current.includes(x.id));
  const save = async () => {
    setBusy(true);
    try {
      const add = sel.filter((x) => !current.includes(x)).map((trainer_id, i) => ({ tournament_id: t.id, trainer_id, seed: current.length + i + 1 }));
      const del = current.filter((x) => !sel.includes(x));
      if (del.length) await q(supabase.from("tournament_participants").delete().eq("tournament_id", t.id).in("trainer_id", del).select());
      if (add.length) await q(supabase.from("tournament_participants").insert(add).select());
      onDone();
    } catch (x) { alert((x as Error).message); } finally { setBusy(false); }
  };
  if (!list.length) return <EmptyBox icon="users">{tr("Cadastre treinadores primeiro.", "Register trainers first.")} <Link to="/trainers?new=1">{tr("Novo treinador", "New trainer")}</Link></EmptyBox>;
  return (
    <div className="arena-form">
      <div className="row"><small className="muted">{sel.length} {tr("selecionados", "selected")}</small><span className="spacer" />
        <button className="btn ghost sm" onClick={() => setSel(list.filter((x) => !t.type_restriction.length || x.types.some((tp) => t.type_restriction.includes(tp))).map((x) => x.id))}>{tr("Todos", "All")}</button><button className="btn ghost sm" onClick={() => setSel([])}>{tr("Nenhum", "None")}</button></div>
      <div className="pick-grid">{list.map((x) => {
        const on = sel.includes(x.id);
        const ok = !t.type_restriction.length || x.types.some((tp) => t.type_restriction.includes(tp));
        return <button key={x.id} type="button" disabled={!ok && !on} title={ok ? undefined : tr("Elemento fora da regra do torneio", "Element not allowed in this tournament")} className={`pick-tr${on ? " on" : ""}${ok ? "" : " off"}`} onClick={() => setSel(on ? sel.filter((y) => y !== x.id) : [...sel, x.id])}><Avatar t={x} size={40} /><span><b>{x.name}</b><span className="row" style={{ gap: 4 }}><ElementChips types={x.types} /></span></span>{on && <Ic n="check" className="pick-check" />}</button>;
      })}</div>
      <div className="form-actions"><button className="btn ghost" onClick={onDone}>{tr("Cancelar", "Cancel")}</button><button className="btn primary" disabled={busy} onClick={save}><Ic n="check" /> {tr("Salvar", "Save")}</button></div>
    </div>
  );
}

function ResultForm({ t, m, byId, teams, draft, dex, onDone, onSchedule }: { t: Tournament; m: Match; byId: Record<string, Trainer>; teams: { a: string[]; b: string[] }; draft?: Draft; dex: Record<string, Mon>; onDone: (a: number, b: number, w: string | null, wo: boolean) => void; onSchedule: (when: string | null) => void }) {
  const [when, setWhen] = useState(m.scheduled_at ? toLocalInput(m.scheduled_at) : "");
  const [wo, setWo] = useState(m.walkover);
  const need = Math.ceil(t.best_of / 2);
  const [a, setA] = useState(m.a_score);
  const [b, setB] = useState(m.b_score);
  const [w, setW] = useState<string | null>(m.winner_id);
  const A = m.a_id ? byId[m.a_id] : null, B = m.b_id ? byId[m.b_id] : null;
  const pickW = (id: string | null) => { setW(id); if (t.best_of === 1 && id) { setA(id === m.a_id ? 1 : 0); setB(id === m.b_id ? 1 : 0); } };
  const setScore = (side: "a" | "b", v: number) => {
    const na = side === "a" ? v : a, nb = side === "b" ? v : b;
    if (side === "a") setA(v); else setB(v);
    if (na >= need && na > nb) setW(m.a_id); else if (nb >= need && nb > na) setW(m.b_id);
  };
  const renderSide = (x: Trainer | null, id: string | null, score: number, side: "a" | "b") => (
    <button type="button" className={`rf-side${w && w === id ? " win" : ""}`} onClick={() => pickW(id)} disabled={!id}>
      <Avatar t={x} size={64} /><b>{x?.name || "?"}</b>
      {t.best_of > 1 && !wo && <span className="rf-score" onClick={(e) => e.stopPropagation()}>
        {Array.from({ length: need + 1 }, (_, i) => <i key={i} className={i === score ? "on" : ""} onClick={() => setScore(side, i)}>{i}</i>)}
      </span>}
      <TeamStrip team={teams[side]} dex={dex} size={26} link={false} />
      {w && w === id && <span className="rf-win"><Ic n="crown" /> {wo ? tr("Vence por W.O.", "Wins by walkover") : tr("Vencedor", "Winner")}</span>}
    </button>
  );
  return (
    <div className="arena-form">
      <p className="muted" style={{ margin: 0 }}>{t.best_of > 1 ? tr(`Melhor de ${t.best_of}: quem fizer ${need} vence. Marque o placar ou clique no vencedor.`, `Best of ${t.best_of}: first to ${need} wins. Set the score or click the winner.`) : tr("Clique em quem venceu a batalha.", "Click who won the battle.")}</p>
      <div className="rf-vs">{renderSide(A, m.a_id, a, "a")}<span className="vs">VS</span>{renderSide(B, m.b_id, b, "b")}</div>
      <div className="rf-wo">
        <Switch label={tr("W.O.: o adversário não apareceu", "Walkover: the opponent didn't show up")} checked={wo} onChange={setWo} />
        <small className="muted">{tr("Marque quem compareceu como vencedor. Vale como vitória no torneio e no ranking, mas não entra nas estatísticas de batalha e anula os palpites do bolão.", "Mark who showed up as the winner. It counts as a win in the tournament and ranking, but stays out of battle stats and voids bolão predictions.")}</small>
      </div>
      {t.draft_mode && <div className="rf-draft">
        <Link className="btn ghost sm" to={`/draft/${m.id}`}><Ic n="sword" /> {draft ? (draft.status === "done" ? tr("Ver draft", "View draft") : tr("Draft em andamento", "Draft in progress")) : tr("Abrir draft", "Open draft")}</Link>
        {draft?.status === "done" && <small className="muted">{tr("Os times acima são os escalados no draft.", "The teams above are the ones drafted.")}</small>}
      </div>}
      {!m.winner_id && <div className="rf-sched">
        <label><span><Ic n="calendar" /> {tr("Marcar dia e hora", "Schedule")}</span><input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>
        <button type="button" className="btn ghost sm" disabled={!when || (!!m.scheduled_at && toLocalInput(m.scheduled_at) === when)} onClick={() => onSchedule(new Date(when).toISOString())}><Ic n="check" /> {tr("Salvar horário", "Save time")}</button>
        {m.scheduled_at && <button type="button" className="btn ghost sm" onClick={() => onSchedule(null)}><Ic n="x" /> {tr("Desmarcar", "Unschedule")}</button>}
        <small className="muted">{tr("Com os avisos ligados, o Discord lembra a turma 1 hora antes. O bolão fecha nesse horário.", "With alerts on, Discord reminds everyone 1 hour before. Predictions close at that time.")}</small>
      </div>}
      <div className="form-actions">
        {m.winner_id && <button className="btn ghost danger" onClick={() => onDone(0, 0, null, false)}><Ic n="rotate" /> {tr("Limpar resultado", "Clear result")}</button>}
        <span className="spacer" />
        <button className="btn primary" disabled={!w} onClick={() => wo && w ? onDone(w === m.a_id ? need : 0, w === m.b_id ? need : 0, w, true) : onDone(a, b, w, false)}><Ic n="check" /> {wo ? tr("Salvar W.O.", "Save walkover") : tr("Salvar resultado", "Save result")}</button>
      </div>
    </div>
  );
}

// ================================================================== editar chaveamento
function BracketEditor({ e, byId, onSave, onCancel }: { e: BracketEdit; byId: Record<string, Trainer>; onSave: (slots: (string | null)[]) => Promise<void>; onCancel: () => void }) {
  const [slots, setSlots] = useState<(string | null)[]>(e.slots);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const problem = bracketEditError(e, slots);
  const used = slots.filter(Boolean);
  const out = e.pool.filter((p) => !used.includes(p));
  const empty = e.allowBye ? tr("— folga —", "— bye —") : tr("— escolha —", "— pick —");
  const opts = [{ value: "", label: empty }, ...e.pool.map((p) => ({ value: p, label: byId[p]?.name || "?" }))];
  const set = (i: number, v: string) => setSlots(slots.map((x, j) => (j === i ? v || null : x)));
  const save = async () => {
    setBusy(true); setErr("");
    try { await onSave(slots); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="arena-form">
      <p className="muted" style={{ margin: 0 }}>{e.stage === "rep"
        ? tr("Escolha quem joga contra quem na 1ª rodada. Quem vence vai para a chave, quem perde vai para a repescagem.", "Choose who plays whom in round 1. Winners go to the bracket, losers to the repechage.")
        : tr("Escolha quem joga contra quem na 1ª rodada da chave. Lado vazio é folga: o treinador avança direto.", "Choose who plays whom in the bracket's first round. An empty side is a bye: the trainer advances.")}</p>
      <div className="bracket-edit">{Array.from({ length: slots.length / 2 }, (_, k) => (
        <div key={k} className="be-row">
          <small className="muted">{tr("Partida", "Match")} {k + 1}</small>
          <Select value={slots[k * 2] || ""} onChange={(v) => set(k * 2, v)} options={opts} ariaLabel={`${tr("Partida", "Match")} ${k + 1} A`} />
          <span className="vs">×</span>
          <Select value={slots[k * 2 + 1] || ""} onChange={(v) => set(k * 2 + 1, v)} options={opts} ariaLabel={`${tr("Partida", "Match")} ${k + 1} B`} />
        </div>
      ))}</div>
      {!e.allowBye && out.length > 0 && !problem && <p className="muted" style={{ margin: 0, fontSize: ".85rem" }}><Ic n="info" /> {tr(`${out.map((p) => byId[p]?.name).join(", ")} fica sem adversário e vai direto para a repescagem.`, `${out.map((p) => byId[p]?.name).join(", ")} has no opponent and goes to the repechage.`)}</p>}
      {(problem || err) && <div className="form-err"><Ic n="warn" /> {err || problem}</div>}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={() => setSlots(e.slots)}><Ic n="rotate" /> {tr("Desfazer mudanças", "Reset")}</button>
        <span className="spacer" />
        <button type="button" className="btn ghost" onClick={onCancel}>{tr("Cancelar", "Cancel")}</button>
        <button type="button" className="btn primary" disabled={busy || !!problem} onClick={save}><Ic n="check" /> {busy ? tr("Salvando…", "Saving…") : tr("Salvar chave", "Save bracket")}</button>
      </div>
    </div>
  );
}

// ================================================================== chaveamento
const roundName = (r: number, R: number) => (r === R ? tr("Final", "Final") : r === R - 1 ? tr("Semifinal", "Semifinal") : r === R - 2 ? tr("Quartas de final", "Quarterfinals") : r === R - 3 ? tr("Oitavas de final", "Round of 16") : tr(`Rodada ${r}`, `Round ${r}`));

const DraftCtx = createContext<{ on: boolean; byMatch: Record<string, Draft> }>({ on: false, byMatch: {} });
/** Dados do torneio para as imagens de compartilhar (partida, chave, tabelas). */
const TourCtx = createContext<{ t: Tournament; dex: Record<string, Mon>; byId: Record<string, Trainer>; matches: Match[]; teams: (m: Match) => { a: string[]; b: string[] } } | null>(null);

/** Nome da fase de uma partida, para a imagem: "Final", "Grupo B · Rodada 2", "Repescagem"… */
function matchLabel(m: Match, all: Match[], format: Tournament["format"]) {
  if (m.stage === "group") return `${tr("Grupo", "Group")} ${groupLetter(m.group_no)} · ${tr("Rodada", "Round")} ${m.round}`;
  if (m.stage === "rep") return m.group_no === 0 ? tr("1ª rodada", "Round 1") : m.group_no === 1 ? tr("Repescagem", "Repechage") : tr("Desempate da repescagem", "Repechage tiebreak");
  const same = all.filter((x) => x.stage === m.stage);
  const R = Math.max(1, ...same.map((x) => x.round));
  if (m.stage === "main" && format !== "elimination") return `${tr("Rodada", "Round")} ${m.round}`;
  if (m.round === R && m.slot === 1) return tr("Disputa de 3º lugar", "3rd place match");
  return roundName(m.round, R);
}

function MatchShare({ m }: { m: Match }) {
  const c = useContext(TourCtx);
  if (!c) return null;
  const label = matchLabel(m, c.matches, c.t.format);
  const o = { tName: c.t.name, bestOf: c.t.best_of, m, byId: c.byId, teams: c.teams(m), dex: c.dex, label, formatName: fmtName(c.t.format) };
  const n = (id: string | null) => (id && c.byId[id]?.name) || "x";
  return <span className="mb-share-wrap" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
    <ShareBtn className="mb-share" label="" title={tr("Compartilhar partida", "Share match")} filename={`${slug(n(m.a_id))}-x-${slug(n(m.b_id))}.png`}
      render={() => matchImage(o)} caption={() => matchCaption(o, c.t.id)} />
  </span>;
}

function MatchBox({ m, byId, canEdit, onPick, label }: { m: Match; byId: Record<string, Trainer>; canEdit: boolean; onPick: (m: Match) => void; label?: ReactNode }) {
  const ready = !!(m.a_id && m.b_id) && !m.is_bye;
  const dc = useContext(DraftCtx);
  const d = dc.byMatch[m.id];
  const showDraft = ready && (d || (dc.on && !m.winner_id));
  const row = (id: string | null, score: number) => {
    const t = id ? byId[id] : null;
    const win = !!m.winner_id && m.winner_id === id, lose = !!m.winner_id && !!id && m.winner_id !== id;
    return (
      <div className={`mb-row${win ? " win" : ""}${lose ? " lose" : ""}`}>
        {t ? <><Avatar t={t} size={24} /><span className="mb-name">{t.name}</span></> : <span className="mb-name muted">{m.is_bye ? tr("folga", "bye") : tr("a definir", "TBD")}</span>}
        {ready && m.winner_id && (m.walkover ? win && <b className="mb-score mb-wo" title={tr("Vitória por W.O.", "Walkover win")}>W.O.</b> : <b className="mb-score">{score}</b>)}
      </div>
    );
  };
  const click = canEdit && ready ? () => onPick(m) : undefined;
  return (
    <div className={`match${click ? " editable" : ""}${m.winner_id ? " done" : ready ? " ready" : ""}${m.is_bye ? " bye" : ""}`} onClick={click} role={click ? "button" : undefined} tabIndex={click ? 0 : undefined}>
      {label && <div className="mb-label">{label}</div>}
      {m.scheduled_at && !m.winner_id && <div className="mb-when"><Ic n="calendar" /> {fmtWhen(m.scheduled_at)}</div>}
      {row(m.a_id, m.a_score)}{row(m.b_id, m.b_score)}
      {(showDraft || (ready && m.winner_id)) && <div className="mb-foot">
      {showDraft && <Link className={`mb-draft${d ? ` ${d.status}` : ""}`} to={`/draft/${m.id}`} onClick={(e) => e.stopPropagation()} title={tr("Draft da partida", "Match draft")}><Ic n="sword" /> {d ? (d.status === "done" ? tr("draft feito", "drafted") : tr("draft ao vivo", "live draft")) : "draft"}</Link>}
      {ready && m.winner_id && <MatchShare m={m} />}
      </div>}
      {click && <span className="mb-edit"><Ic n="edit" /></span>}
    </div>
  );
}

function Bracket({ matches, byId, canEdit, onPick, title, shareTitle }: { matches: Match[]; byId: Record<string, Trainer>; canEdit: boolean; onPick: (m: Match) => void; title?: ReactNode; shareTitle?: string }) {
  const c = useContext(TourCtx);
  const R = Math.max(...matches.map((m) => m.round), 1);
  const rounds = Array.from({ length: R }, (_, i) => matches.filter((m) => m.round === i + 1 && !(m.round === R && m.slot === 1)).sort((a, b) => a.slot - b.slot));
  const third = matches.find((m) => m.round === R && m.slot === 1);
  return (
    <section className="section">
      <div className="card-title"><Ic n="bracket" /><h2>{title || tr("Chaveamento", "Bracket")}</h2><span className="spacer" />{canEdit && <small className="muted hide-sm">{tr("Clique numa partida para lançar o resultado.", "Click a match to record the result.")}</small>}
        {c && <ShareBtn className="btn ghost sm" title={tr("Compartilhar chave", "Share bracket")} filename={`chave-${slug(c.t.name)}.png`}
          render={() => bracketImage({ tName: c.t.name, matches, byId, title: shareTitle || tr("Chaveamento", "Bracket"), roundName, bestOf: c.t.best_of })}
          caption={() => bracketCaption({ tName: c.t.name, tid: c.t.id, title: shareTitle || tr("Chaveamento", "Bracket"), matches, byId, bestOf: c.t.best_of, roundName })} />}</div>
      <div className="bracket-wrap"><div className="bracket" style={cssVars({ "--rounds": R })}>
        {rounds.map((ms, i) => (
          <div key={i} className="b-round">
            <div className="b-title">{roundName(i + 1, R)}</div>
            <div className="b-matches">{ms.map((m) => <div key={m.id} className="b-cell"><MatchBox m={m} byId={byId} canEdit={canEdit} onPick={onPick} /></div>)}</div>
          </div>
        ))}
      </div></div>
      {third && <div className="third-place"><MatchBox m={third} byId={byId} canEdit={canEdit} onPick={onPick} label={<><span>🥉</span> {tr("Disputa de 3º lugar", "3rd place match")}</>} /></div>}
    </section>
  );
}

// ================================================================== pontos corridos
function League({ t, players, matches, byId, canEdit, onPick }: { t: Tournament; players: string[]; matches: Match[]; byId: Record<string, Trainer>; canEdit: boolean; onPick: (m: Match) => void }) {
  const table = useMemo(() => standings(players, matches), [players, matches]);
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b);
  const [round, setRound] = useState(() => rounds.find((r) => matches.some((m) => m.round === r && !m.winner_id)) ?? rounds[0]);
  return (
    <>
      <section className="section">
        <div className="card-title"><Ic n="list" /><h2>{tr("Classificação", "Standings")}</h2><span className="spacer" />
          <ShareBtn className="btn ghost sm" title={tr("Compartilhar classificação", "Share standings")} filename={`classificacao-${slug(t.name)}.png`}
            render={() => tableImage({ kicker: t.name, title: tr("Classificação", "Standings"), groups: [{ rows: table }], byId, showDiff: t.best_of > 1 })} caption={() => tableCaption({ tName: t.name, tid: t.id, title: tr("Classificação", "Standings"), groups: [{ rows: table }], byId })} /></div>
        <div className="table-wrap"><table className="rank-table">
          <thead><tr><th className="num">#</th><th>{tr("Treinador", "Trainer")}</th><th className="num">{tr("Pts", "Pts")}</th><th className="num">{tr("J", "P")}</th><th className="num">{tr("V", "W")}</th><th className="num">{tr("D", "L")}</th>{t.best_of > 1 && <th className="num">{tr("Saldo", "Diff")}</th>}</tr></thead>
          <tbody>{table.map((s, i) => (
            <tr key={s.id} className={i < 3 && s.played ? `lg${i + 1}` : undefined}>
              <td className="num"><b>{i + 1}</b></td><td><TrainerLink t={byId[s.id]} size={30} /></td>
              <td className="num"><b className="pts">{s.pts}</b></td><td className="num">{s.played}</td><td className="num">{s.wins}</td><td className="num">{s.losses}</td>
              {t.best_of > 1 && <td className="num">{s.gf - s.ga > 0 ? "+" : ""}{s.gf - s.ga}</td>}
            </tr>
          ))}</tbody>
        </table></div>
      </section>
      <section className="section">
        <div className="card-title"><Ic n="sword" /><h2>{tr("Rodadas", "Rounds")}</h2><span className="spacer" />{canEdit && <small className="muted hide-sm">{tr("Clique numa partida para lançar o resultado.", "Click a match to record the result.")}</small>}
          <ShareBtn className="btn ghost sm" title={tr("Compartilhar rodada", "Share round")} filename={`rodada-${round}-${slug(t.name)}.png`}
            render={() => matchListImage({ kicker: t.name, title: `${tr("Rodada", "Round")} ${round}`, matches: matches.filter((m) => m.round === round), byId, bestOf: t.best_of })}
            caption={() => roundCaption({ tName: t.name, tid: t.id, title: `${tr("Rodada", "Round")} ${round}`, matches: matches.filter((m) => m.round === round), byId, bestOf: t.best_of })} /></div>
        <div className="seg wrap" style={{ marginBottom: 12 }}>{rounds.map((r) => {
          const ms = matches.filter((m) => m.round === r);
          return <button key={r} className={r === round ? "on" : ""} onClick={() => setRound(r)}>{tr("Rodada", "Round")} {r} {ms.every((m) => m.winner_id) && <Ic n="check" />}</button>;
        })}</div>
        <div className="league-round">{matches.filter((m) => m.round === round).map((m) => <MatchBox key={m.id} m={m} byId={byId} canEdit={canEdit} onPick={onPick} />)}</div>
      </section>
    </>
  );
}

// ================================================================== mata-mata com repescagem
function RepechageView({ players, matches, byId, isAdmin, onPick }: { players: string[]; matches: Match[]; byId: Record<string, Trainer>; isAdmin: boolean; onPick: (m: Match) => void }) {
  const c = useContext(TourCtx);
  const plan = useMemo(() => repechagePlan(players, matches), [players, matches]);
  const opening = matches.filter((m) => m.stage === "rep" && m.group_no === 0).sort((a, b) => a.slot - b.slot);
  const main = matches.filter((m) => m.stage === "main");
  const editable = (m: Match) => isAdmin && !phaseLocked(m, matches);
  const lockedSome = isAdmin && matches.some((m) => m.stage === "rep" && phaseLocked(m, matches));
  const name = (id: string | null) => (id && byId[id]?.name) || "?";

  return (
    <>
      <section className="section">
        <div className="card-title"><Ic n="sword" /><h2>{tr("1ª rodada", "Round 1")}</h2><span className="spacer" />
          <small className="muted">{opening.filter((m) => m.winner_id).length}/{opening.length} {tr("partidas", "matches")} · {tr("quem vence vai para a chave, quem perde vai para a repescagem", "winners go to the bracket, losers to the repechage")}</small>
          {c && <ShareBtn className="btn ghost sm" label="" title={tr("Compartilhar 1ª rodada", "Share round 1")} filename={`1a-rodada-${slug(c.t.name)}.png`}
            render={() => matchListImage({ kicker: c.t.name, title: tr("1ª rodada", "Round 1"), matches: opening, byId, bestOf: c.t.best_of })}
            caption={() => roundCaption({ tName: c.t.name, tid: c.t.id, title: tr("1ª rodada", "Round 1"), matches: opening, byId, bestOf: c.t.best_of, note: tr("Quem vence vai para a chave, quem perde vai para a repescagem.", "Winners go to the bracket, losers to the repechage.") })} />}</div>
        <div className="league-round">{opening.map((m) => <MatchBox key={m.id} m={m} byId={byId} canEdit={editable(m)} onPick={onPick} />)}</div>
        {plan.leftover && <p className="muted" style={{ fontSize: ".82rem", marginTop: 10 }}><Ic n="info" /> {tr(`Número ímpar: ${name(plan.leftover)} ficou sem adversário e disputa a repescagem.`, `Odd number: ${name(plan.leftover)} had no opponent and plays the repechage.`)}</p>}
      </section>

      <section className="section">
        <div className="card-title"><Ic n="rotate" /><h2>{tr("Repescagem", "Repechage")}</h2><span className="spacer" />
          <small className="muted">{tr(`${plan.spots} vaga(s) na chave · todos contra todos`, `${plan.spots} bracket spot(s) · round robin`)}</small>
          {c && plan.openingDone && plan.levels.length > 0 && <ShareBtn className="btn ghost sm" label="" title={tr("Compartilhar repescagem", "Share repechage")} filename={`repescagem-${slug(c.t.name)}.png`}
            render={() => tableImage({ kicker: c.t.name, title: tr("Repescagem", "Repechage"), groups: plan.levels.map((lv) => ({ name: lv.g === 1 ? tr("Repescagem", "Repechage") : tr("Desempate", "Tiebreak"), rows: lv.table, q: lv.matches.every((m) => m.winner_id) ? lv.table.filter((s) => plan.qualifiers?.includes(s.id)).length : undefined })), byId, showDiff: c.t.best_of > 1 })}
            caption={() => tableCaption({ tName: c.t.name, tid: c.t.id, title: tr(`Repescagem · ${plan.spots} vaga(s) na chave`, `Repechage · ${plan.spots} bracket spot(s)`), groups: plan.levels.map((lv) => ({ name: lv.g === 1 ? tr("Repescagem", "Repechage") : tr("Desempate", "Tiebreak"), rows: lv.table, q: lv.matches.every((m) => m.winner_id) ? lv.table.filter((s) => plan.qualifiers?.includes(s.id)).length : undefined })), byId })} />}</div>
        {!plan.openingDone ? (
          <div className="card ko-wait"><p className="muted" style={{ margin: 0 }}>{tr("Começa quando a 1ª rodada terminar: os perdedores jogam todos contra todos e os melhores completam a chave.", "Starts when round 1 is over: the losers play each other and the best fill the bracket.")}</p></div>
        ) : (
          <div className="group-grid">{plan.levels.map((lv) => {
            const done = lv.matches.every((m) => m.winner_id);
            return (
              <div key={lv.g} className="group-card">
                <div className="gc-head"><span className="gc-letter">{lv.g === 1 ? "R" : "D"}</span><b>{lv.g === 1 ? tr("Repescagem", "Repechage") : tr(`Desempate${lv.g > 2 ? ` ${lv.g - 1}` : ""}`, `Tiebreak${lv.g > 2 ? ` ${lv.g - 1}` : ""}`)}</b><span className="spacer" />
                  {done ? <span className="chip green"><Ic n="check" /> {tr("fechado", "done")}</span> : <small className="muted">{lv.matches.filter((m) => m.winner_id).length}/{lv.matches.length}</small>}</div>
                {lv.g > 1 && <p className="muted" style={{ fontSize: ".8rem", margin: "0 0 8px" }}>{tr(`Empate que a tabela não desfaz: os empatados jogam de novo por ${lv.need} vaga(s).`, `Tie the table can't break: the tied trainers play again for ${lv.need} spot(s).`)}</p>}
                <table className="gc-table">
                  <thead><tr><th className="num">#</th><th>{tr("Treinador", "Trainer")}</th><th className="num">{tr("Pts", "Pts")}</th><th className="num">{tr("V", "W")}</th><th className="num">{tr("D", "L")}</th></tr></thead>
                  <tbody>{lv.table.map((s, i) => (
                    <tr key={s.id} className={done && plan.qualifiers?.includes(s.id) ? "q" : undefined}>
                      <td className="num"><b>{i + 1}</b></td><td><TrainerLink t={byId[s.id]} size={26} /></td>
                      <td className="num"><b className="pts">{s.pts}</b></td><td className="num">{s.wins}</td><td className="num">{s.losses}</td>
                    </tr>
                  ))}</tbody>
                </table>
                <div className="gc-matches">{lv.matches.map((m) => <MatchBox key={m.id} m={m} byId={byId} canEdit={editable(m)} onPick={onPick} label={<>{tr("Rodada", "Round")} {m.round}</>} />)}</div>
              </div>
            );
          })}</div>
        )}
        {lockedSome && <p className="muted" style={{ fontSize: ".82rem", marginTop: 10 }}><Ic n="info" /> {tr("Para mudar um resultado de uma fase anterior, limpe primeiro os resultados da fase seguinte.", "To change a result from an earlier phase, clear the next phase's results first.")}</p>}
      </section>

      {main.length ? <Bracket matches={main} byId={byId} canEdit={isAdmin} onPick={onPick} shareTitle={tr("Chave", "Bracket")} /> : (
        <section className="section"><div className="card ko-wait">
          <div className="card-title"><Ic n="bracket" /><h2>{tr("Chave", "Bracket")}</h2></div>
          <p className="muted" style={{ margin: 0 }}>{tr(`Sai quando a repescagem terminar: ${plan.size - plan.spots} vencedores da 1ª rodada + ${plan.spots} da repescagem, chave de ${plan.size}.`, `Created when the repechage ends: ${plan.size - plan.spots} round-1 winners + ${plan.spots} from the repechage, bracket of ${plan.size}.`)}</p>
        </div></section>
      )}
    </>
  );
}

// ================================================================== grupos + mata-mata
function GroupsView({ t, parts, matches, byId, isAdmin, busy, onPick, onKnockout, onClearKnockout }: {
  t: Tournament; parts: Participant[]; matches: Match[]; byId: Record<string, Trainer>; isAdmin: boolean; busy: boolean;
  onPick: (m: Match) => void; onKnockout: (mode: "cross" | "random") => void; onClearKnockout: () => void;
}) {
  const tables = groupTables(parts, matches);
  const gm = matches.filter((m) => m.stage === "group");
  const ko = matches.filter((m) => m.stage === "ko");
  const groupsDone = gm.length > 0 && gm.every((m) => m.winner_id);
  const koStarted = ko.some((m) => m.winner_id && !m.is_bye);
  const [mode, setMode] = useState<"cross" | "random">(t.ko_draw);
  const [open, setOpen] = useState<number | null>(null);
  const preview = useMemo(() => { try { return groupsDone && !ko.length && mode === "cross" ? knockoutSlots(t, parts, matches, "cross") : null; } catch { return null; } }, [groupsDone, ko.length, mode, t, parts, matches]);
  const placeOf = (id: string | null) => { for (const { g, table } of tables) { const i = table.findIndex((s) => s.id === id); if (i >= 0) return `${i + 1}º ${groupLetter(g)}`; } return ""; };

  return (
    <>
      <section className="section">
        <div className="card-title"><Ic n="grid" /><h2>{tr("Fase de grupos", "Group stage")}</h2><span className="spacer" />
          <small className="muted">{gm.filter((m) => m.winner_id).length}/{gm.length} {tr("partidas", "matches")} · {tr(`classificam ${t.qualifiers} por grupo`, `top ${t.qualifiers} per group qualify`)}</small>
          <ShareBtn className="btn ghost sm" label="" title={tr("Compartilhar grupos", "Share groups")} filename={`grupos-${slug(t.name)}.png`}
            render={() => tableImage({ kicker: t.name, title: tr("Fase de grupos", "Group stage"), groups: tables.map(({ g, table }) => ({ name: `${tr("Grupo", "Group")} ${groupLetter(g)}`, rows: table, q: t.qualifiers })), byId, showDiff: t.best_of > 1 })}
            caption={() => tableCaption({ tName: t.name, tid: t.id, title: tr(`Fase de grupos · classificam ${t.qualifiers} por grupo`, `Group stage · top ${t.qualifiers} per group qualify`), groups: tables.map(({ g, table }) => ({ name: `${tr("Grupo", "Group")} ${groupLetter(g)}`, rows: table, q: t.qualifiers })), byId })} /></div>
        <div className="group-grid">{tables.map(({ g, table }) => {
          const ms = gm.filter((m) => m.group_no === g);
          const done = ms.every((m) => m.winner_id);
          return (
            <div key={g} className="group-card">
              <div className="gc-head"><span className="gc-letter">{groupLetter(g)}</span><b>{tr("Grupo", "Group")} {groupLetter(g)}</b><span className="spacer" />{done ? <span className="chip green"><Ic n="check" /> {tr("fechado", "done")}</span> : <small className="muted">{ms.filter((m) => m.winner_id).length}/{ms.length}</small>}</div>
              <table className="gc-table">
                <thead><tr><th className="num">#</th><th>{tr("Treinador", "Trainer")}</th><th className="num">{tr("Pts", "Pts")}</th><th className="num">{tr("V", "W")}</th><th className="num">{tr("D", "L")}</th>{t.best_of > 1 && <th className="num">{tr("Sd", "Df")}</th>}</tr></thead>
                <tbody>{table.map((s, i) => (
                  <tr key={s.id} className={i < t.qualifiers ? "q" : undefined}>
                    <td className="num"><b>{i + 1}</b></td><td><TrainerLink t={byId[s.id]} size={26} /></td>
                    <td className="num"><b className="pts">{s.pts}</b></td><td className="num">{s.wins}</td><td className="num">{s.losses}</td>
                    {t.best_of > 1 && <td className="num">{s.gf - s.ga > 0 ? "+" : ""}{s.gf - s.ga}</td>}
                  </tr>
                ))}</tbody>
              </table>
              <button type="button" className="gc-toggle" onClick={() => setOpen(open === g ? null : g)}><Ic n={open === g ? "chev" : "right"} /> {open === g ? tr("Esconder partidas", "Hide matches") : tr(`Ver partidas (${ms.length})`, `Show matches (${ms.length})`)}</button>
              {open === g && <div className="gc-matches">{ms.map((m) => <MatchBox key={m.id} m={m} byId={byId} canEdit={isAdmin && !ko.length} onPick={onPick} label={<>{tr("Rodada", "Round")} {m.round}</>} />)}</div>}
            </div>
          );
        })}</div>
        {isAdmin && ko.length > 0 && <p className="muted" style={{ fontSize: ".82rem", marginTop: 10 }}><Ic n="info" /> {tr("Para mudar um resultado dos grupos, desfaça o mata-mata primeiro.", "To change a group result, remove the knockout first.")}</p>}
      </section>

      <section className="section">
        {ko.length ? (
          <>
            <Bracket matches={ko} byId={byId} canEdit={isAdmin} onPick={onPick} shareTitle={tr("Mata-mata", "Knockout")} title={<>{tr("Mata-mata", "Knockout")} <span className="chip">{tr(KO_DRAW[t.ko_draw][0], KO_DRAW[t.ko_draw][1])}</span></>} />
            {isAdmin && <div className="row" style={{ justifyContent: "flex-end", marginTop: 8 }}>
              <ConfirmBtn msg={koStarted ? tr("Desfazer o mata-mata? Os resultados já lançados nele serão apagados.", "Remove the knockout? Results already recorded in it will be deleted.") : tr("Desfazer o mata-mata para sortear de novo?", "Remove the knockout to draw again?")} onConfirm={onClearKnockout}><Ic n="rotate" /> {tr("Desfazer mata-mata", "Remove knockout")}</ConfirmBtn>
            </div>}
          </>
        ) : (
          <div className="card ko-wait">
            <div className="card-title"><Ic n="bracket" /><h2>{tr("Mata-mata", "Knockout")}</h2></div>
            {!groupsDone ? <p className="muted" style={{ margin: 0 }}>{tr(`A chave sai quando todas as partidas dos grupos tiverem resultado. Os ${t.qualifiers} melhores de cada grupo se classificam.`, `The bracket is drawn once every group match has a result. The top ${t.qualifiers} of each group qualify.`)}</p>
            : !isAdmin ? <p className="muted" style={{ margin: 0 }}>{tr("Fase de grupos encerrada. Aguardando o admin gerar a chave.", "Group stage over. Waiting for the admin to create the bracket.")}</p>
            : <>
              <p className="muted" style={{ marginTop: 0 }}>{tr("Fase de grupos encerrada! Escolha como montar a chave:", "Group stage over! Choose how to build the bracket:")}</p>
              <div className="fmt-pick two">{(["cross", "random"] as const).map((k) => (
                <button type="button" key={k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}>
                  <Ic n={k === "cross" ? "bracket" : "rotate"} /><b>{tr(KO_DRAW[k][0], KO_DRAW[k][1])}</b><small>{tr(KO_DRAW[k][2], KO_DRAW[k][3])}</small>
                </button>
              ))}</div>
              {preview && <div className="ko-preview">{Array.from({ length: preview.length / 2 }, (_, i) => (
                <div key={i} className="kp-pair"><span>{preview[i * 2] ? <><b>{byId[preview[i * 2]!]?.name}</b><small>{placeOf(preview[i * 2])}</small></> : <small>{tr("folga", "bye")}</small>}</span><i>×</i><span>{preview[i * 2 + 1] ? <><b>{byId[preview[i * 2 + 1]!]?.name}</b><small>{placeOf(preview[i * 2 + 1])}</small></> : <small>{tr("folga", "bye")}</small>}</span></div>
              ))}</div>}
              <div className="form-actions"><button className="btn primary" disabled={busy} onClick={() => onKnockout(mode)}><Ic n={mode === "cross" ? "bracket" : "rotate"} /> {mode === "cross" ? tr("Gerar chave cruzada", "Create crossed bracket") : tr("Sortear chave", "Draw bracket")}</button></div>
            </>}
          </div>
        )}
      </section>
    </>
  );
}

// ================================================================== time do treinador no torneio
function TeamEditor({ t, initial, strict, onSave, onDone }: { t: Tournament; initial: string[]; strict?: boolean; onSave: (team: string[]) => Promise<unknown>; onDone: (saved?: boolean) => void }) {
  const { data: dex } = useAsync(() => getDex());
  const byId = useMemo(() => Object.fromEntries((dex || []).map((d) => [d.id, d])), [dex]);
  const [team, setTeam] = useState<string[]>(initial);
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  if (!dex) return <p className="muted">{tr("Carregando Pokédex…", "Loading Pokédex…")}</p>;
  const importText = () => { const ids = parseTeam(paste, dex); if (!ids.length) { toast(tr("Não reconheci nenhum Pokémon.", "No Pokémon recognised.")); return; } setTeam(ids); setPaste(""); };
  const blocked = !!strict && teamIssues(t, team, byId).length > 0;
  const save = async () => { setBusy(true); try { await onSave(team); toast(tr("Time salvo!", "Team saved!")); onDone(true); } catch (x) { alert((x as Error).message); } finally { setBusy(false); } };
  return (
    <div className="arena-form">
      <TeamPicker value={team} onChange={setTeam} dex={dex} allowed={t.type_restriction} />
      <TeamIssuesList t={t} team={team} dex={dex} />
      <div className="tp-import">
        <input className="input" value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={tr("Ou cole o link do Montador de time (ou nomes separados por vírgula)", "Or paste a Team builder link (or names separated by commas)")} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); importText(); } }} />
        <button type="button" className="btn ghost" disabled={!paste.trim()} onClick={importText}><Ic n="download" /> {tr("Importar", "Import")}</button>
      </div>
      <div className="form-actions">
        {initial.length > 0 && <button type="button" className="btn ghost danger" onClick={() => setTeam([])}><Ic n="trash" /> {tr("Limpar", "Clear")}</button>}
        <span className="spacer" />
        <button type="button" className="btn ghost" onClick={() => onDone()}>{tr("Cancelar", "Cancel")}</button>
        <button type="button" className="btn primary" disabled={busy || blocked} title={blocked ? tr("Ajuste o time às regras do torneio para enviar.", "Fix the team to follow the rules before submitting.") : undefined} onClick={save}><Ic n="check" /> {tr("Salvar time", "Save team")}</button>
      </div>
    </div>
  );
}

// ================================================================== compartilhar
function ShareButtons({ t, byId, matches }: { t: Tournament; byId: Record<string, Trainer>; matches: Match[] }) {
  const url = `${location.origin}/tournament/${t.id}`;
  const name = (id: string | null) => (id && byId[id]?.name) || "?";
  const summary = () => {
    if (t.status === "finished" && t.winner_id) {
      return [`🏆 *${t.name}*`, `🥇 ${name(t.winner_id)}`, t.runner_up_id ? `🥈 ${name(t.runner_up_id)}` : null, t.third_id ? `🥉 ${name(t.third_id)}` : null, "", url].filter((x) => x !== null).join("\n");
    }
    const last = matches.filter((m) => m.winner_id && !m.is_bye).sort((a, b) => (b.played_at || "").localeCompare(a.played_at || "")).slice(0, 5);
    const lines = last.map((m) => { const w = m.winner_id!, l = w === m.a_id ? m.b_id : m.a_id; const ws = w === m.a_id ? m.a_score : m.b_score, ls = w === m.a_id ? m.b_score : m.a_score; return `⚔️ ${name(w)} venceu ${name(l)}${t.best_of > 1 ? ` (${ws}–${ls})` : ""}`; });
    return [`🔥 *${t.name}*${t.status === "running" ? tr(" — em andamento", " — in progress") : ""}`, ...(lines.length ? ["", tr("Últimos resultados:", "Latest results:"), ...lines] : []), "", url].join("\n");
  };
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ title: t.name, url }); return; } catch { /* cancelado */ } }
    copyText(url);
  };
  return <>
    <button className="btn sm" onClick={share}><Ic n="share" /> {tr("Compartilhar", "Share")}</button>
    <a className="btn sm wa" href={`https://wa.me/?text=${encodeURIComponent(summary())}`} target="_blank" rel="noopener"><Ic n="share" /> WhatsApp</a>
  </>;
}

// ================================================================== regras do time e agenda
const toLocalInput = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

/** Configuração do draft no formulário do torneio. */
function DraftConfig({ mode, bans, picks, timer, onMode, onBans, onPicks, onTimer }: { mode: DraftMode | null; bans: string; picks: string; timer: string; onMode: (m: DraftMode | null) => void; onBans: (v: string) => void; onPicks: (v: string) => void; onTimer: (v: string) => void }) {
  const steps = mode ? draftSteps(mode, +bans, +picks) : [];
  const order = steps.map((x) => `${x.s.toUpperCase()} ${x.k === "ban" ? tr("bane", "bans") : tr("escolhe", "picks")}`).join(" → ");
  const MODES: [DraftMode | null, string, string, string][] = [
    [null, tr("Sem draft", "No draft"), tr("Cada um leva o time que cadastrou.", "Everyone brings their recorded team."), "x"],
    ["team", tr("Banir do time do outro", "Ban from the other team"), tr("Cada um bane Pokémon do time cadastrado do adversário e escolhe quem leva.", "Each bans Pokémon from the opponent's recorded team and picks who to bring."), "shield"],
    ["open", tr("Draft livre", "Open draft"), tr("Os dois banem e escolhem Pokémon de toda a Pokédex, alternando. Ninguém repete.", "Both ban and pick from the whole Pokédex, alternating. No repeats."), "sword"],
  ];
  return (
    <div className="tf-block">
      <div className="tf-label"><Ic n="sword" /> {tr("Draft antes da partida", "Pre-match draft")} <small className="muted">{tr("(ao vivo: os dois jogadores entram com o PIN e fazem na hora)", "(live: both players sign in with their PIN and do it on the spot)")}</small></div>
      <div className="fmt-pick">{MODES.map(([k, l, h, ic]) => (
        <button type="button" key={k || "off"} className={mode === k ? "on" : ""} onClick={() => onMode(k)}><Ic n={ic} /><b>{l}</b><small>{h}</small></button>
      ))}</div>
      {mode && <div className="points-row">
        <label>{tr("Bans por treinador", "Bans per trainer")}<Select value={bans} onChange={onBans} options={[0, 1, 2, 3].map((n) => ({ value: String(n), label: String(n) }))} /></label>
        <label>{mode === "team" ? tr("Quantos leva para a partida", "How many to bring") : tr("Escolhas por treinador", "Picks per trainer")}
          <Select value={picks} onChange={onPicks} options={(mode === "team" ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6]).map((n) => ({ value: String(n), label: n === 0 ? tr("todos os que sobrarem", "all that remain") : String(n) }))} /></label>
        <label>{tr("Tempo por vez", "Time per turn")}<Select value={timer} onChange={onTimer} options={[0, 30, 45, 60, 90, 120, 180, 300].map((n) => ({ value: String(n), label: n === 0 ? tr("sem cronômetro", "no timer") : n < 60 ? `${n}s` : n % 60 ? `${Math.floor(n / 60)}min ${n % 60}s` : `${n / 60} min` }))} /></label>
      </div>}
      {mode && +timer > 0 && <small className="muted">{tr("Quando o tempo da vez acaba, o ban é perdido e a escolha sai aleatória entre os permitidos.", "When a turn's time runs out, the ban is lost and the pick is random among the allowed ones.")}</small>}
      {mode && <small className="muted">{steps.length ? <>{tr("Ordem", "Order")} ({tr("A é o primeiro da partida", "A is the match's first player")}): {order}</> : <span className="warn-text">{tr("Escolha pelo menos 1 ban ou 1 escolha.", "Pick at least 1 ban or 1 pick.")}</span>}</small>}
    </div>
  );
}

/** Escolha dos Pokémon proibidos no torneio. */
function BannedPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const { data: dex } = useAsync(() => getDex());
  const [qq, setQ] = useState("");
  const byId = useMemo(() => Object.fromEntries((dex || []).map((d) => [d.id, d])), [dex]);
  const n = norm(qq.trim());
  const hits = useMemo(() => (!dex || !n ? [] : dex.filter((d) => d.impl && !value.includes(d.id) && (norm(d.name).includes(n) || String(d.num) === n)).slice(0, 12)), [dex, n, value]);
  return (
    <div className="banned-pick">
      <small className="muted">{tr("Pokémon proibidos:", "Banned Pokémon:")}</small>
      <div className="row" style={{ gap: 6 }}>
        {value.map((id) => <button type="button" key={id} className="chip ban-chip" onClick={() => onChange(value.filter((x) => x !== id))} title={tr("Tirar da lista", "Remove")}>{byId[id] && <MonImg p={byId[id]} />}{byId[id]?.name || id}<Ic n="x" /></button>)}
        {!value.length && <small className="muted">{tr("nenhum", "none")}</small>}
      </div>
      <input className="input" value={qq} onChange={(e) => setQ(e.target.value)} placeholder={tr("Buscar Pokémon para proibir…", "Search a Pokémon to ban…")} />
      {hits.length > 0 && <div className="tp-hits">{hits.map((d) => (
        <button type="button" key={d.id} className="tp-hit" onClick={() => { onChange([...value, d.id]); setQ(""); }}><MonImg p={d} /><span><b>{d.name}</b><small>{dexNum(d.num)}</small></span></button>
      ))}</div>}
    </div>
  );
}

/** Resumo das regras de time na página do torneio. */
function RulesSummary({ t, dex }: { t: TeamRules; dex: Record<string, Mon> }) {
  if (!hasTeamRules(t)) return null;
  return (
    <div className="rules-sum">
      {t.ban_legends && <span className="chip warn"><Ic n="shield" /> {tr("Sem lendários e míticos", "No legendaries or mythicals")}</span>}
      {t.allowed_gens.length > 0 && <span className="chip">{tr("Só gerações", "Generations")} {t.allowed_gens.join(", ")}</span>}
      {t.type_restriction.length > 0 && <span className="chip">{tr("Só tipos:", "Types only:")} {t.type_restriction.length}</span>}
      {t.banned_pokemon.length > 0 && <div className="rs-banned"><small className="muted">{tr("Proibidos:", "Banned:")}</small>{t.banned_pokemon.map((id) => dex[id] ? <Link key={id} to={`/pokemon/${id}`} className="ban-mon" title={dex[id].name}><MonImg p={dex[id]} alt={dex[id].name} /></Link> : null)}</div>}
    </div>
  );
}

/** Selo "2 fora da regra" ao lado do time. */
function IssuesChip({ t, team, dex }: { t: TeamRules; team: string[]; dex: Record<string, Mon> }) {
  const issues = teamIssues(t, team, dex);
  if (!issues.length) return null;
  return <span className="chip warn issues-chip" title={issues.map((x) => `${dex[x.id]?.name}: ${x.reason}`).join("\n")}><Ic n="warn" /> {issues.length} {tr("fora da regra", "breaking rules")}</span>;
}

/** Lista dos problemas do time no editor. */
function TeamIssuesList({ t, team, dex }: { t: TeamRules; team: string[]; dex: Mon[] }) {
  const byId = useMemo(() => Object.fromEntries(dex.map((d) => [d.id, d])), [dex]);
  const issues = teamIssues(t, team, byId);
  if (!issues.length) return hasTeamRules(t) && team.length ? <p className="ok-text"><Ic n="check" /> {tr("Time dentro das regras do torneio.", "Team follows the tournament rules.")}</p> : null;
  return <div className="form-err"><Ic n="warn" /><div>{issues.map((x) => <div key={x.id}><b>{byId[x.id]?.name}</b>: {x.reason}</div>)}</div></div>;
}

/** Partidas marcadas deste torneio. */
function UpcomingHere({ matches, byId }: { matches: Match[]; byId: Record<string, Trainer> }) {
  const list = matches.filter((m) => m.scheduled_at && !m.winner_id && m.a_id && m.b_id).sort((a, b) => a.scheduled_at!.localeCompare(b.scheduled_at!));
  if (!list.length) return null;
  return (
    <section className="section">
      <div className="card-title"><Ic n="calendar" /><h2>{tr("Agenda", "Schedule")}</h2></div>
      <div className="upcoming">{list.map((m) => <div key={m.id} className="up-item">
        <span className="up-when"><Ic n="calendar" /> {fmtWhen(m.scheduled_at!)}</span>
        <span className="up-vs"><Avatar t={byId[m.a_id!]} size={28} /><b>{byId[m.a_id!]?.name}</b><i>×</i><b>{byId[m.b_id!]?.name}</b><Avatar t={byId[m.b_id!]} size={28} /></span>
      </div>)}</div>
    </section>
  );
}
