// Draft ao vivo antes da partida: os dois jogadores (com o PIN) banem e escolhem Pokémon na vez de cada um.
// Todo mundo com a página aberta vê as ações na hora (Supabase Realtime).
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { EmptyBox, PageLoading, ErrorBox, MonImg, norm, dexNum, toast } from "../lib/ui";
import { useAsync, getDex, type Mon } from "../lib/data";
import {
  useAuth, useLive, getMatch, getTournament, listParticipants, listTrainers, getDraft, draftStart, draftAct, draftUndo, draftReset, draftTimeout,
  draftView, draftSteps, teamIssues, type Side, type Trainer, type DraftStep,
} from "./api";
import { Avatar, ConfirmBtn } from "./parts";
import { WhoAmI, useMe } from "./me";
import { ShareBtn, slug } from "./share";
import { draftImage, draftCaption } from "./cards";

const stepLabel = (x: DraftStep) => (x.k === "ban" ? tr("bane", "bans") : tr("escolhe", "picks"));

export default function DraftPage() {
  const { id = "" } = useParams();
  const { isAdmin } = useAuth();
  const me = useMe();
  const [rev, setRev] = useState(0);
  const reload = () => setRev((x) => x + 1);
  const { data, error } = useAsync(async () => {
    const m = await getMatch(id);
    const [t, parts, trainers, dex, draft] = await Promise.all([getTournament(m.tournament_id), listParticipants(m.tournament_id), listTrainers(), getDex(), getDraft(id)]);
    return { m, t, parts, trainers, dex, draft };
  }, [id, rev]);
  useLive(`draft:${id}`, [{ table: "drafts", filter: `match_id=eq.${id}` }, { table: "matches", filter: `id=eq.${id}` }], reload);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [qq, setQ] = useState("");
  const byDex = useMemo(() => Object.fromEntries((data?.dex || []).map((d) => [d.id, d])), [data?.dex]);

  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const { m, t, parts, trainers, dex, draft } = data;
  const byId: Record<string, Trainer> = Object.fromEntries(trainers.map((x) => [x.id, x]));
  const sideId: Record<Side, string | null> = { a: m.a_id, b: m.b_id };
  const teams: Record<Side, string[]> = { a: parts.find((p) => p.trainer_id === m.a_id)?.team || [], b: parts.find((p) => p.trainer_id === m.b_id)?.team || [] };
  const A = m.a_id ? byId[m.a_id] : undefined, B = m.b_id ? byId[m.b_id] : undefined;
  const name = (s: Side) => byId[sideId[s] || ""]?.name || "?";
  const mode = draft?.mode ?? t.draft_mode;
  const steps = draft?.steps ?? (t.draft_mode ? draftSteps(t.draft_mode, t.draft_bans, t.draft_picks) : []);
  const v = draftView({ mode: mode || "team", steps, actions: draft?.actions || [] }, teams);
  const actor = v.next ? sideId[v.next.s] : null;
  const amPlayer = !!me && (me.id === m.a_id || me.id === m.b_id);
  const canAct = !!draft && draft.status === "open" && !m.winner_id && (isAdmin || (!!me && me.id === actor));
  const myTurn = !isAdmin && !!me && me.id === actor && draft?.status === "open";

  const call = async (fn: () => Promise<unknown>, ok?: string) => {
    setBusy(true);
    try { await fn(); if (ok) toast(ok); setSel(null); reload(); } catch (x) { alert((x as Error).message); } finally { setBusy(false); }
  };
  const who = isAdmin ? null : me?.id ?? null, pin = isAdmin ? "" : me?.pin ?? "";

  const crumbs = <nav className="crumbs"><Link to="/tournaments">{tr("Torneios", "Tournaments")}</Link><Ic n="right" /><Link to={`/tournament/${t.id}`}>{t.name}</Link><Ic n="right" /><span>Draft</span></nav>;
  if (!t.draft_mode && !draft) return <>{crumbs}<EmptyBox icon="sword">{tr("Este torneio não usa draft. O admin liga na edição do torneio.", "This tournament doesn't use a draft. The admin can turn it on in the tournament settings.")}</EmptyBox></>;
  if (!m.a_id || !m.b_id || m.is_bye) return <>{crumbs}<EmptyBox icon="sword">{tr("Essa partida ainda não tem os dois jogadores definidos.", "This match doesn't have both players yet.")}</EmptyBox></>;

  // candidatos da próxima ação
  const rules = t;
  const n = norm(qq.trim());
  const candidates: Mon[] = !v.next ? [] : v.pool
    ? v.pool.map((x) => byDex[x]).filter(Boolean)
    : dex.filter((d) => d.impl && !v.taken.a.has(d.id) && !teamIssues(rules, [d.id], byDex).length && (!n || norm(d.name).includes(n) || String(d.num) === n)).slice(0, n ? 60 : 36);
  const verb = v.next?.k === "ban" ? tr("banir", "ban") : tr("escolher", "pick");
  /** Acabou o tempo: avisa o banco (que confere o prazo). Ban é perdido; escolha sai aleatória entre os permitidos. */
  const onExpire = async () => {
    if (!v.next) return;
    const allowed = v.next.k === "ban" ? [] : v.pool ?? dex.filter((d) => d.impl && !v.taken.a.has(d.id) && !teamIssues(rules, [d.id], byDex).length).map((d) => d.id);
    for (let i = 0; i < 20; i++) {
      const mon = v.next.k === "ban" ? null : allowed[Math.floor(Math.random() * allowed.length)] ?? null;
      const code = await draftTimeout(m.id, mon).catch(() => "error");
      if (code === "not_yet" || code === "taken") { await new Promise((r) => setTimeout(r, 1500)); continue; }
      break;
    }
    reload();
  };

  const sideCard = (s: Side, tt: Trainer | undefined) => {
    const lineup = v.lineup[s];
    const fullTeam = mode === "team" ? teams[s] : [];
    return (
      <div className={`dr-side ${s}${v.next?.s === s && draft?.status === "open" ? " turn" : ""}`}>
        <div className="dr-who"><Avatar t={tt} size={56} /><div><small>{s === "a" ? "A" : "B"}</small><b>{tt?.name || "?"}</b></div>
          {v.next?.s === s && draft?.status === "open" && <span className="chip live"><span className="live-dot" /> {tr("na vez", "on turn")}</span>}</div>
        <div className="dr-label">{mode === "team" ? tr("Time na partida", "Team for the match") : tr("Escolhidos", "Picks")}</div>
        <div className="dr-mons">
          {lineup.map((x) => byDex[x] && <Link key={x} to={`/pokemon/${x}`} className="dr-mon" title={byDex[x].name}><MonImg p={byDex[x]} alt={byDex[x].name} /><small>{byDex[x].name}</small></Link>)}
          {!lineup.length && <small className="muted">{tr("ninguém ainda", "nobody yet")}</small>}
        </div>
        {mode === "team" && v.bansBy[s === "a" ? "b" : "a"].length > 0 && <>
          <div className="dr-label">{tr("Banidos pelo adversário", "Banned by the opponent")}</div>
          <div className="dr-mons banned">{v.bansBy[s === "a" ? "b" : "a"].map((x) => byDex[x] && <span key={x} className="dr-mon" title={byDex[x].name}><MonImg p={byDex[x]} alt={byDex[x].name} /><small>{byDex[x].name}</small></span>)}</div>
        </>}
        {mode === "open" && v.bansBy[s].length > 0 && <>
          <div className="dr-label">{tr("Baniu", "Banned")}</div>
          <div className="dr-mons banned">{v.bansBy[s].map((x) => byDex[x] && <span key={x} className="dr-mon" title={byDex[x].name}><MonImg p={byDex[x]} alt={byDex[x].name} /><small>{byDex[x].name}</small></span>)}</div>
        </>}
        {mode === "team" && !draft && fullTeam.length > 0 && <>
          <div className="dr-label">{tr("Time cadastrado", "Recorded team")}</div>
          <div className="dr-mons">{fullTeam.map((x) => byDex[x] && <span key={x} className="dr-mon"><MonImg p={byDex[x]} alt={byDex[x].name} /><small>{byDex[x].name}</small></span>)}</div>
        </>}
      </div>
    );
  };

  return (
    <>
      {crumbs}
      <header className="page-head"><div>
        <div className="eyebrow"><Ic n="sword" /> Draft · {mode === "open" ? tr("draft livre", "open draft") : tr("banir do time do outro", "ban from the other team")}</div>
        <h1>{A?.name || "?"} <span className="muted">×</span> {B?.name || "?"}</h1>
        <p className="lead">{mode === "open"
          ? tr("Os dois banem e escolhem Pokémon de toda a Pokédex (respeitando as regras do torneio), um de cada vez. O que um pega o outro não pode pegar.", "Both ban and pick Pokémon from the whole Pokédex (following the tournament rules), one at a time. What one takes, the other can't.")
          : tr("Cada um bane Pokémon do time cadastrado do adversário e depois escolhe quem leva, um de cada vez.", "Each bans Pokémon from the opponent's recorded team, then picks who to bring, one at a time.")}</p>
      </div>
      {draft && A && B && draft.actions.length > 0 && <div className="tour-admin">
        <ShareBtn title={tr("Compartilhar draft", "Share draft")} filename={`draft-${slug(A.name)}-x-${slug(B.name)}.png`}
          render={() => draftImage({ tName: t.name, A, B, view: v, mode: mode || "team", dex: byDex, done: draft.status === "done" })}
          caption={() => draftCaption(t.name, A.name, B.name, draft.status === "done", m.id)} />
      </div>}
      </header>

      {!isAdmin && <WhoAmI trainers={trainers} hint={tr("Vai jogar essa partida? Entre com seu PIN para fazer o seu draft.", "Playing this match? Sign in with your PIN to draft.")} />}

      <section className="section dr-steps" aria-label={tr("Ordem do draft", "Draft order")}>
        {steps.map((x, i) => {
          const act = draft?.actions[i];
          const done = !!act, cur = draft?.status === "open" && i === v.idx;
          const title = act?.auto ? (act.m ? tr(`${name(x.s)}: escolhido no tempo esgotado`, `${name(x.s)}: auto-picked when time ran out`) : tr(`${name(x.s)} perdeu o ban (tempo esgotado)`, `${name(x.s)} lost the ban (time ran out)`)) : `${name(x.s)} ${stepLabel(x)}`;
          return <span key={i} className={`dr-step ${x.k}${done ? " done" : ""}${cur ? " cur" : ""}${act?.auto ? " auto" : ""}`} title={title}>
            <small>{x.s.toUpperCase()} {x.k === "ban" ? "ban" : "pick"}</small>
            {act?.m && byDex[act.m] ? <MonImg p={byDex[act.m]} alt={byDex[act.m].name} /> : act ? <i>—</i> : <i>{i + 1}</i>}
            {act?.auto && <em className="dr-auto"><Ic n="clock" /></em>}
          </span>;
        })}
      </section>

      <section className="dr-board">
        {sideCard("a", A)}
        <div className="dr-mid">
          {m.winner_id ? <div className="dr-status"><Ic n="check" /><b>{tr("Partida encerrada", "Match over")}</b></div>
          : !draft ? <div className="dr-status">
              <b>{tr("O draft ainda não começou", "The draft hasn't started")}</b>
              {t.status !== "running" ? <small className="muted">{tr("Abre quando o torneio estiver em andamento.", "Opens when the tournament is running.")}</small>
              : isAdmin || amPlayer ? <button className="btn primary" disabled={busy} onClick={() => call(() => draftStart(who, pin, m.id), tr("Draft começou!", "Draft started!"))}><Ic n="play" /> {tr("Começar draft", "Start draft")}</button>
              : <small className="muted">{tr("Um dos dois jogadores (ou o admin) começa por aqui.", "One of the two players (or the admin) starts it here.")}</small>}
            </div>
          : draft.status === "done" ? <div className="dr-status ok"><Ic n="check" /><b>{tr("Draft concluído", "Draft complete")}</b><small className="muted">{tr("Times definidos. Boa batalha!", "Teams are set. Good battle!")}</small></div>
          : <div className={`dr-status${myTurn ? " mine" : ""}`}>
              <small>{tr("Agora", "Now")}</small>
              <b>{myTurn ? tr(`Sua vez de ${verb}!`, `Your turn to ${verb}!`) : `${name(v.next!.s)} ${stepLabel(v.next!)}`}</b>
              {t.draft_timer > 0 && <TurnClock deadline={new Date(draft.updated_at).getTime() + t.draft_timer * 1000} total={t.draft_timer} stepKey={`${draft.match_id}:${draft.actions.length}`} onExpire={onExpire}
                hint={v.next!.k === "ban" ? tr("Se acabar, perde o ban.", "If it runs out, the ban is lost.") : tr("Se acabar, sai um Pokémon aleatório.", "If it runs out, a random Pokémon is picked.")} />}
              <small className="muted">{v.idx + 1}/{steps.length}</small>
            </div>}
          {isAdmin && draft && <div className="dr-admin">
            <button className="btn ghost sm" disabled={busy || !draft.actions.length} onClick={() => call(() => draftUndo(draft), tr("Última ação desfeita.", "Last action undone."))}><Ic n="rotate" /> {tr("Desfazer", "Undo")}</button>
            <ConfirmBtn msg={tr("Apagar o draft dessa partida e começar do zero?", "Delete this match's draft and start over?")} onConfirm={() => call(() => draftReset(m.id), tr("Draft apagado.", "Draft deleted."))}><Ic n="trash" /> {tr("Recomeçar", "Restart")}</ConfirmBtn>
          </div>}
        </div>
        {sideCard("b", B)}
      </section>

      {draft && draft.status === "open" && !m.winner_id && v.next && (
        <section className="section card">
          <div className="card-title"><Ic n={v.next.k === "ban" ? "shield" : "ball"} /><h2>{v.next.k === "ban"
            ? mode === "team" ? tr(`${name(v.next.s)} bane do time de ${name(v.target!)}`, `${name(v.next.s)} bans from ${name(v.target!)}'s team`) : tr(`${name(v.next.s)} bane`, `${name(v.next.s)} bans`)
            : tr(`${name(v.next.s)} escolhe`, `${name(v.next.s)} picks`)}</h2>
            {isAdmin && <><span className="spacer" /><small className="muted">{tr("Como admin, você faz a ação pelo jogador da vez.", "As admin, you act for the player on turn.")}</small></>}</div>
          {!canAct && <p className="muted" style={{ marginTop: 0 }}>{tr(`Aguardando ${name(v.next.s)}…`, `Waiting for ${name(v.next.s)}…`)}</p>}
          {mode === "open" && canAct && <input className="input" value={qq} onChange={(e) => setQ(e.target.value)} placeholder={tr("Buscar Pokémon…", "Search Pokémon…")} style={{ marginBottom: 10 }} />}
          {(canAct || mode === "team") && <div className="dr-pool">{candidates.map((d) => (
            <button type="button" key={d.id} className={`dr-cand${sel === d.id ? " on" : ""}`} disabled={!canAct} onClick={() => setSel(sel === d.id ? null : d.id)}>
              <MonImg p={d} alt={d.name} /><b>{d.name}</b><small>{dexNum(d.num)}</small>
            </button>
          ))}{!candidates.length && <small className="muted">{tr("Nenhum Pokémon disponível.", "No Pokémon available.")}</small>}</div>}
          {canAct && <div className="form-actions">
            <span className="muted">{sel && byDex[sel] ? <>{v.next.k === "ban" ? tr("Banir", "Ban") : tr("Escolher", "Pick")} <b>{byDex[sel].name}</b>?</> : tr("Clique num Pokémon.", "Click a Pokémon.")}</span>
            <span className="spacer" />
            <button className={`btn ${v.next.k === "ban" ? "danger" : "primary"}`} disabled={!sel || busy} onClick={() => sel && call(() => draftAct(who, pin, m.id, sel))}>
              <Ic n={v.next.k === "ban" ? "x" : "check"} /> {v.next.k === "ban" ? tr("Confirmar ban", "Confirm ban") : tr("Confirmar escolha", "Confirm pick")}
            </button>
          </div>}
        </section>
      )}
    </>
  );
}

/** Contagem regressiva da vez; ao zerar chama onExpire uma vez por ação (todas as páginas abertas tentam, o banco aceita só a primeira). */
function TurnClock({ deadline, total, stepKey, hint, onExpire }: { deadline: number; total: number; stepKey: string; hint: string; onExpire: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const iv = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(iv); }, []);
  const fired = useRef("");
  const cb = useRef(onExpire);
  cb.current = onExpire;
  useEffect(() => {
    const to = setTimeout(() => { if (fired.current === stepKey) return; fired.current = stepKey; cb.current(); }, Math.max(0, deadline - Date.now() + 400 + Math.random() * 1200));
    return () => clearTimeout(to);
  }, [deadline, stepKey]);
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  const pct = Math.max(0, Math.min(100, ((deadline - now) / (total * 1000)) * 100));
  return (
    <div className={`dr-clock${left <= 10 ? " low" : ""}`} role="timer" aria-live="off">
      <b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</b>
      <span className="dr-clock-bar"><i style={{ width: `${pct}%` }} /></span>
      <small>{left ? hint : tr("Tempo esgotado…", "Time's up…")}</small>
    </div>
  );
}
