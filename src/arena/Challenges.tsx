// Desafios da semana: o admin sorteia (ou escreve) uma regra, a turma cumpre e quem cumpriu ganha pontos no ranking.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { tr, locale } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { PageHead, PageLoading, ErrorBox, EmptyBox, Select, TYPES, typeName, toast } from "../lib/ui";
import { useAsync, dexById, getDex, type Mon } from "../lib/data";
import {
  supabase, q, useAuth, useLive, listChallenges, listCompletions, listTrainers, listSeasons, currentSeason, toggleCompletion,
  LEGEND_LABELS, type Challenge, type Trainer,
} from "./api";
import { Avatar, Modal, ConfirmBtn, TeamStrip } from "./parts";
import { ShareBtn, slug } from "./share";
import { challengeImage, challengeCaption, challengeBoardImage, challengeBoardCaption } from "./cards";

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (d: string, n: number) => { const x = new Date(d + "T12:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const fmt = (d: string) => new Date(d + "T12:00").toLocaleDateString(locale, { day: "2-digit", month: "short" });
const isOpen = (c: Challenge) => !c.ends_on || c.ends_on >= today();

// ------------------------------------------------------------------ gerador de desafios
type Draft = { title: string; description: string; kind: string; params: Record<string, unknown> };
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const LETTERS = "ABCDEGHKLMPRST".split("");

function drawChallenge(dex: Mon[]): Draft {
  const impl = dex.filter((p) => p.impl);
  const common = impl.filter((p) => !p.labels?.some((l) => LEGEND_LABELS.includes(l)));
  const kinds: (() => Draft)[] = [
    () => { const tp = pick(TYPES); return { kind: "monotype", params: { type: tp }, title: tr(`Monotipo ${typeName(tp)}`, `${typeName(tp)} monotype`), description: tr(`Vença uma batalha usando só Pokémon do tipo ${typeName(tp)}.`, `Win a battle using only ${typeName(tp)}-type Pokémon.`) }; },
    () => { const g = 1 + Math.floor(Math.random() * 9); return { kind: "gen", params: { gen: g }, title: tr(`Só geração ${g}`, `Generation ${g} only`), description: tr(`Vença uma batalha com um time só de Pokémon da geração ${g}.`, `Win a battle with a team of generation ${g} Pokémon only.`) }; },
    () => { const team = [...common].sort(() => Math.random() - 0.5).slice(0, 3).map((p) => p.id); return { kind: "team", params: { team }, title: tr("Trio sorteado", "Drawn trio"), description: tr("Capture estes 3 Pokémon e vença uma batalha com os três no time.", "Catch these 3 Pokémon and win a battle with all three on your team.") }; },
    () => { const l = pick(LETTERS); return { kind: "letter", params: { letter: l }, title: tr(`Letra ${l}`, `Letter ${l}`), description: tr(`Vença uma batalha só com Pokémon cujo nome começa com ${l}.`, `Win a battle using only Pokémon whose name starts with ${l}.`) }; },
    () => ({ kind: "unevolved", params: {}, title: tr("Sem evolução final", "No final evolutions"), description: tr("Vença uma batalha sem usar nenhum Pokémon totalmente evoluído.", "Win a battle without using any fully evolved Pokémon.") }),
    () => { const n = pick([3, 4]); return { kind: "small", params: { size: n }, title: tr(`Time de ${n}`, `Team of ${n}`), description: tr(`Vença uma batalha 6 contra ${n}: você só pode usar ${n} Pokémon.`, `Win a 6-vs-${n} battle: you can only use ${n} Pokémon.`) }; },
    () => { const p = pick(common); return { kind: "partner", params: { mon: p.id }, title: tr(`Parceiro: ${p.name}`, `Partner: ${p.name}`), description: tr(`Capture um ${p.name} e vença uma batalha com ele no time.`, `Catch a ${p.name} and win a battle with it on your team.`) }; },
    () => ({ kind: "shiny", params: {}, title: tr("Caçada shiny", "Shiny hunt"), description: tr("Capture qualquer Pokémon shiny durante a semana (print ou não valeu).", "Catch any shiny Pokémon this week (screenshot or it didn't happen).") }),
  ];
  return pick(kinds)();
}

// ------------------------------------------------------------------ página
export default function Challenges() {
  const { isAdmin } = useAuth();
  const [sp, setSp] = useSearchParams();
  const [rev, setRev] = useState(0);
  const reload = () => setRev((x) => x + 1);
  const { data, error } = useAsync(() => Promise.all([listChallenges(), listCompletions(), listTrainers(), listSeasons(), dexById()]), [rev]);
  useLive("challenges", [{ table: "challenges" }, { table: "challenge_completions" }], reload);
  const [editing, setEditing] = useState<Challenge | "new" | null>(sp.get("new") === "1" ? "new" : null);
  useEffect(() => { if (sp.get("new") === "1") setEditing("new"); }, [sp]);
  const close = (saved?: boolean) => { setEditing(null); if (sp.get("new")) setSp({}, { replace: true }); if (saved) reload(); };
  const board = useMemo(() => {
    if (!data) return [];
    const [chs, done, trainers, seasons] = data;
    const cur = currentSeason(seasons);
    const pts = new Map<string, { n: number; pts: number }>();
    for (const c of done) {
      const ch = chs.find((x) => x.id === c.challenge_id);
      if (!ch || (cur && ch.season_id !== cur.id)) continue;
      const r = pts.get(c.trainer_id) || { n: 0, pts: 0 };
      r.n++; r.pts += ch.points; pts.set(c.trainer_id, r);
    }
    return trainers.filter((t) => pts.has(t.id)).map((t) => ({ t, ...pts.get(t.id)! })).sort((a, b) => b.pts - a.pts || b.n - a.n);
  }, [data]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [chs, done, trainers, seasons, dex] = data;
  const open = chs.filter(isOpen), past = chs.filter((c) => !isOpen(c));
  const cur = currentSeason(seasons);
  const who = (cid: string) => done.filter((d) => d.challenge_id === cid).map((d) => d.trainer_id);

  return (
    <>
      <PageHead title={tr("Desafios", "Challenges")} eyebrow="Arena"
        lead={tr("Uma regra diferente por semana. Quem cumprir ganha pontos no ranking da temporada e conta para a conquista Desafiante.", "A different rule every week. Whoever completes it earns season ranking points and progress towards the Challenger badge.")}
        right={isAdmin ? <button className="btn primary" onClick={() => setEditing("new")}><Ic n="plus" /> {tr("Novo desafio", "New challenge")}</button> : undefined} />

      {!chs.length ? <EmptyBox icon="target">{tr("Nenhum desafio ainda.", "No challenges yet.")}{isAdmin ? <><br /><button className="btn primary" style={{ marginTop: 12 }} onClick={() => setEditing("new")}><Ic n="dice" /> {tr("Sortear o primeiro", "Draw the first one")}</button></> : <><br /><span className="muted">{tr("O admin sorteia os desafios.", "The admin draws the challenges.")}</span></>}</EmptyBox> : <>
        {open.length > 0 && <section className="section">
          <div className="card-title"><Ic n="target" /><h2>{tr("Valendo agora", "Active now")}</h2></div>
          <div className="ch-grid">{open.map((c) => <ChallengeCard key={c.id} c={c} done={who(c.id)} trainers={trainers} dex={dex} isAdmin={isAdmin} onEdit={() => setEditing(c)} onChange={reload} big />)}</div>
        </section>}

        <div className="grid cols-2 section">
          <section className="card">
            <div className="card-title"><Ic n="medal" /><h2>{tr("Quem mais cumpriu", "Top challengers")}</h2><span className="spacer" /><small className="muted">{cur?.name || tr("geral", "all-time")}</small>
              {board.length > 0 && <ShareBtn className="btn ghost sm" label="" title={tr("Compartilhar quem mais cumpriu", "Share top challengers")} filename="desafios-ranking.png" render={() => challengeBoardImage(board, cur?.name || tr("geral", "all-time"))} caption={() => challengeBoardCaption(board, cur?.name || tr("geral", "all-time"))} />}</div>
            {board.length ? <ol className="ch-board">{board.map((r, i) => (
              <li key={r.t.id}><b className="cb-pos">{i + 1}</b><Link className="trainer-link" to={`/trainer/${r.t.id}`}><Avatar t={r.t} size={30} /><span>{r.t.name}</span></Link><span className="spacer" /><small className="muted">{r.n} {r.n === 1 ? tr("desafio", "challenge") : tr("desafios", "challenges")}</small><b className="pts">+{r.pts}</b></li>
            ))}</ol> : <p className="muted">{tr("Ninguém cumpriu um desafio nesta temporada ainda.", "Nobody has completed a challenge this season yet.")}</p>}
          </section>
          <section className="card">
            <div className="card-title"><Ic n="info" /><h2>{tr("Como funciona", "How it works")}</h2></div>
            <ul className="ch-how">
              <li>{tr("O admin sorteia ou escreve o desafio, com prazo e pontos.", "The admin draws or writes the challenge, with a deadline and points.")}</li>
              <li>{tr("Cumpriu? Mande o print no grupo; o admin marca você aqui.", "Done it? Post a screenshot in the group; the admin ticks you here.")}</li>
              <li>{tr("Os pontos entram no ranking da temporada do desafio.", "Points go to the challenge's season ranking.")}</li>
              <li>{tr("3 desafios cumpridos dão a conquista 🎯 Desafiante.", "3 completed challenges unlock the 🎯 Challenger badge.")}</li>
            </ul>
          </section>
        </div>

        {past.length > 0 && <section className="section">
          <div className="card-title"><Ic n="clock" /><h2>{tr("Desafios anteriores", "Past challenges")}</h2><span className="spacer" /><span className="count"><b>{past.length}</b></span></div>
          <div className="ch-grid">{past.map((c) => <ChallengeCard key={c.id} c={c} done={who(c.id)} trainers={trainers} dex={dex} isAdmin={isAdmin} onEdit={() => setEditing(c)} onChange={reload} />)}</div>
        </section>}
      </>}

      {editing && <Modal title={editing === "new" ? tr("Novo desafio", "New challenge") : tr("Editar desafio", "Edit challenge")} onClose={() => close()} wide>
        <ChallengeForm initial={editing === "new" ? null : editing} seasons={seasons} onDone={close} />
      </Modal>}
    </>
  );
}

function ChallengeCard({ c, done, trainers, dex, isAdmin, onEdit, onChange, big }: { c: Challenge; done: string[]; trainers: Trainer[]; dex: Record<string, Mon>; isAdmin: boolean; onEdit: () => void; onChange: () => void; big?: boolean }) {
  const [busy, setBusy] = useState<string | null>(null);
  const team = Array.isArray(c.params.team) ? (c.params.team as string[]) : c.params.mon ? [String(c.params.mon)] : [];
  const tp = typeof c.params.type === "string" ? c.params.type : null;
  const list = isAdmin ? trainers.filter((t) => t.active || done.includes(t.id)) : trainers.filter((t) => done.includes(t.id));
  const toggle = async (id: string) => {
    setBusy(id);
    try { await toggleCompletion(c.id, id, !done.includes(id)); onChange(); } catch (x) { alert((x as Error).message); } finally { setBusy(null); }
  };
  return (
    <article className={`ch-card${big ? " big" : ""}`} style={tp ? { "--tc": `var(--t-${tp})` } as React.CSSProperties : undefined}>
      <div className="ch-top">
        <span className="ch-ico"><Ic n="target" /></span>
        <div><h3>{c.title}</h3><small className="muted">{fmt(c.starts_on)}{c.ends_on ? ` – ${fmt(c.ends_on)}` : ""}</small></div>
        <span className="spacer" /><span className="chip violet">+{c.points} pts</span>
        <ShareBtn className="btn ghost sm" label="" title={`${tr("Compartilhar desafio", "Share challenge")}: ${c.title}`} filename={`desafio-${slug(c.title)}.png`}
          render={() => challengeImage({ c, done: trainers.filter((t) => done.includes(t.id)), dex, open: isOpen(c), fmt })} caption={() => challengeCaption({ c, done: trainers.filter((t) => done.includes(t.id)), dex, open: isOpen(c), fmt })} />
      </div>
      {c.description && <p className="ch-desc">{c.description}</p>}
      {team.length > 0 && <TeamStrip team={team} dex={dex} size={40} />}
      <div className="ch-done">
        <small className="muted">{done.length ? tr(`${done.length} cumpriram`, `${done.length} completed`) : tr("Ninguém cumpriu ainda", "Nobody has done it yet")}{isAdmin ? tr(" · toque para marcar", " · tap to tick") : ""}</small>
        <div className="ch-people">{list.map((t) => {
          const on = done.includes(t.id);
          return isAdmin
            ? <button key={t.id} type="button" className={`ch-person${on ? " on" : ""}`} disabled={busy === t.id} onClick={() => toggle(t.id)} title={t.name}><Avatar t={t} size={28} /><span>{t.name}</span>{on && <Ic n="check" />}</button>
            : <Link key={t.id} to={`/trainer/${t.id}`} className="ch-person on" title={t.name}><Avatar t={t} size={28} /><span>{t.name}</span></Link>;
        })}</div>
      </div>
      {isAdmin && <div className="ch-admin">
        <button className="btn ghost sm" onClick={onEdit}><Ic n="edit" /> {tr("Editar", "Edit")}</button>
        <ConfirmBtn msg={tr(`Apagar o desafio "${c.title}"? Os pontos dele saem do ranking.`, `Delete challenge "${c.title}"? Its points leave the ranking.`)} onConfirm={async () => { await q(supabase.from("challenges").delete().eq("id", c.id).select()); onChange(); }}><Ic n="trash" /> {tr("Apagar", "Delete")}</ConfirmBtn>
      </div>}
    </article>
  );
}

function ChallengeForm({ initial, seasons, onDone }: { initial: Challenge | null; seasons: { id: string; name: string; ends_on: string | null }[]; onDone: (saved?: boolean) => void }) {
  const { data: dex } = useAsync(() => getDex());
  const [d, setD] = useState<Draft>(initial ? { title: initial.title, description: initial.description || "", kind: initial.kind, params: initial.params } : { title: "", description: "", kind: "custom", params: {} });
  const [points, setPoints] = useState(initial?.points ?? 3);
  const [starts, setStarts] = useState(initial?.starts_on || today());
  const [ends, setEnds] = useState(initial?.ends_on || plusDays(today(), 7));
  const [season, setSeason] = useState(initial ? initial.season_id || "" : seasons.find((s) => !s.ends_on)?.id || "");
  const [rolling, setRolling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const { data: byId } = useAsync(() => dexById());

  const roll = async () => {
    if (!dex) return;
    setRolling(true);
    for (let i = 0; i < 12; i++) { setD(drawChallenge(dex)); await new Promise((r) => setTimeout(r, 60 + i * 12)); }
    setRolling(false);
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!d.title.trim()) { setErr(tr("Dê um título ao desafio.", "Give the challenge a title.")); return; }
    setBusy(true); setErr("");
    try {
      const row = { title: d.title.trim(), description: d.description.trim() || null, kind: d.kind, params: d.params, points, starts_on: starts, ends_on: ends || null, season_id: season || null };
      if (initial) await q(supabase.from("challenges").update(row).eq("id", initial.id).select());
      else await q(supabase.from("challenges").insert(row).select());
      toast(tr("Desafio salvo!", "Challenge saved!"));
      onDone(true);
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  const team = Array.isArray(d.params.team) ? (d.params.team as string[]) : d.params.mon ? [String(d.params.mon)] : [];

  return (
    <form className="arena-form" onSubmit={save}>
      {!initial && <div className="ch-roll">
        <button type="button" className={`btn primary${rolling ? " rolling" : ""}`} onClick={roll} disabled={!dex || rolling}><Ic n="dice" /> {rolling ? tr("Sorteando…", "Drawing…") : tr("Sortear desafio", "Draw a challenge")}</button>
        <small className="muted">{tr("Sorteia um tipo, uma geração, um trio de Pokémon, uma letra… Depois dá para editar o texto.", "Draws a type, a generation, a Pokémon trio, a letter… You can edit the text afterwards.")}</small>
      </div>}
      <label>{tr("Título", "Title")}<input className="input" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value, kind: d.kind })} maxLength={100} placeholder={tr("Monotipo Fogo, Só geração 3…", "Fire monotype, Gen 3 only…")} required /></label>
      <label>{tr("Descrição / regra", "Description / rule")}<textarea className="input" rows={3} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} maxLength={1000} /></label>
      {team.length > 0 && byId && <div className="row" style={{ gap: 8 }}><TeamStrip team={team} dex={byId} size={40} link={false} /><small className="muted">{team.map((id) => byId[id]?.name).filter(Boolean).join(", ")}</small></div>}
      <div className="points-row">
        <label>{tr("Pontos no ranking", "Ranking points")}<input className="input" type="number" min={0} max={50} value={points} onChange={(e) => setPoints(Math.max(0, Math.min(50, +e.target.value || 0)))} /></label>
        <label>{tr("Começa", "Starts")}<input className="input" type="date" value={starts} onChange={(e) => setStarts(e.target.value)} required /></label>
        <label>{tr("Termina", "Ends")}<input className="input" type="date" value={ends} min={starts} onChange={(e) => setEnds(e.target.value)} /></label>
        <label>{tr("Temporada", "Season")}<Select value={season} onChange={setSeason} options={[...seasons.map((s) => ({ value: s.id, label: s.name })), { value: "", label: tr("— sem temporada —", "— no season —") }]} /></label>
      </div>
      {err && <div className="form-err"><Ic n="warn" /> {err}</div>}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={() => onDone()}>{tr("Cancelar", "Cancel")}</button>
        <button className="btn primary" disabled={busy}><Ic n="check" /> {busy ? tr("Salvando…", "Saving…") : tr("Salvar desafio", "Save challenge")}</button>
      </div>
    </form>
  );
}
