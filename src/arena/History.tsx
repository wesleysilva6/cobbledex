// Rota /history (só admin): o que mudou na Arena, quem mudou e quando, com botão para desfazer.
// Os registros vêm da tabela audit_log, preenchida por gatilhos no banco; desfazer chama a função audit_undo.
import { useState } from "react";
import { Link } from "react-router-dom";
import { tr, locale } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { useAsync } from "../lib/data";
import { PageHead, PageLoading, ErrorBox, EmptyBox, toast } from "../lib/ui";
import { supabase, q, useAuth, listTrainers, listTournaments, listChallenges, type Trainer, type Tournament, type Challenge } from "./api";

type Row = Record<string, unknown>;
export type AuditEntry = {
  id: number; at: string; actor: string | null; via_undo: boolean; tbl: string; op: "INSERT" | "UPDATE" | "DELETE";
  row_key: Row; old_row: Row | null; new_row: Row | null; undone_at: string | null;
};
type Ctx = { tr: Record<string, Trainer>; to: Record<string, Tournament>; ch: Record<string, Challenge> };
type Desc = { text: string; weight: number; tour?: string };

const listAudit = () => q<AuditEntry[]>(supabase.from("audit_log").select("*").order("id", { ascending: false }).limit(500));
const undo = (ids: number[]) => q<number>(supabase.rpc("audit_undo", { p_ids: ids }));

const FIELD: Record<string, [string, string]> = {
  name: ["nome", "name"], description: ["descrição", "description"], rules: ["regras", "rules"], format: ["formato", "format"], best_of: ["melhor de", "best of"],
  type_restriction: ["tipos", "types"], prizes: ["prêmios", "prizes"], points: ["pontuação", "points"], starts_at: ["data", "date"], season_id: ["temporada", "season"],
  group_count: ["grupos", "groups"], qualifiers: ["classificados", "qualifiers"], repechage: ["repescagem", "repechage"], banned_pokemon: ["banidos", "bans"],
  ban_legends: ["lendários", "legends"], allowed_gens: ["gerações", "generations"], self_teams: ["times pelos treinadores", "self teams"],
  draft_mode: ["draft", "draft"], draft_bans: ["bans do draft", "draft bans"], draft_picks: ["picks do draft", "draft picks"], draft_timer: ["tempo do draft", "draft timer"],
  nickname: ["apelido", "nickname"], photo_url: ["foto", "photo"], types: ["elementos", "elements"], favorite_pokemon: ["parceiro", "partner"], bio: ["bio", "bio"],
  active: ["ativo", "active"], ends_on: ["fim", "end"], starts_on: ["início", "start"], champion_id: ["campeão", "champion"], title: ["título", "title"], kind: ["tipo", "kind"],
  params: ["regras", "rules"], ko_draw: ["sorteio do mata-mata", "knockout draw"],
};
const IGNORE = new Set(["created_at", "updated_at", "reminded", "winner_id", "runner_up_id", "third_id", "finished_at", "status"]);
const changed = (e: AuditEntry) => Object.keys(e.new_row || {}).filter((k) => JSON.stringify(e.old_row?.[k]) !== JSON.stringify(e.new_row?.[k]));
const STATUS: Record<string, [string, string]> = { draft: ["inscrições abertas", "sign-ups open"], running: ["em andamento", "in progress"], finished: ["encerrado", "finished"] };

function describe(e: AuditEntry, c: Ctx): Desc {
  const r = (e.new_row || e.old_row || {}) as Row, o = (e.old_row || {}) as Row;
  const nm = (id: unknown) => (typeof id === "string" && c.tr[id]?.name) || "?";
  const tn = (id: unknown) => (typeof id === "string" && c.to[id]?.name) || tr("torneio apagado", "deleted tournament");
  const fields = () => changed(e).filter((k) => !IGNORE.has(k)).map((k) => tr(...(FIELD[k] || [k, k]))).join(", ");
  switch (e.tbl) {
    case "matches": {
      const tour = String(r.tournament_id);
      if (e.op === "INSERT") return { text: tr("Partida criada", "Match created"), weight: 1, tour };
      if (e.op === "DELETE") return { text: tr(`Partida apagada: ${nm(o.a_id)} × ${nm(o.b_id)}`, `Match deleted: ${nm(o.a_id)} × ${nm(o.b_id)}`), weight: 1, tour };
      const ch = changed(e);
      if (ch.includes("winner_id")) {
        if (!r.winner_id) return { text: tr(`Resultado apagado: ${nm(r.a_id)} × ${nm(r.b_id)}`, `Result cleared: ${nm(r.a_id)} × ${nm(r.b_id)}`), weight: 5, tour };
        const aw = r.winner_id === r.a_id, ws = aw ? r.a_score : r.b_score, ls = aw ? r.b_score : r.a_score;
        return { text: r.walkover ? tr(`Resultado: ${nm(r.winner_id)} venceu ${nm(aw ? r.b_id : r.a_id)} por W.O.`, `Result: ${nm(r.winner_id)} beat ${nm(aw ? r.b_id : r.a_id)} by walkover`)
          : tr(`Resultado: ${nm(r.winner_id)} venceu ${nm(aw ? r.b_id : r.a_id)} (${ws}–${ls})`, `Result: ${nm(r.winner_id)} beat ${nm(aw ? r.b_id : r.a_id)} (${ws}–${ls})`), weight: 5, tour };
      }
      if (ch.includes("a_score") || ch.includes("b_score")) return { text: tr(`Placar: ${nm(r.a_id)} ${r.a_score}–${r.b_score} ${nm(r.b_id)}`, `Score: ${nm(r.a_id)} ${r.a_score}–${r.b_score} ${nm(r.b_id)}`), weight: 4, tour };
      if (ch.includes("scheduled_at")) return { text: r.scheduled_at ? tr(`Partida agendada: ${nm(r.a_id)} × ${nm(r.b_id)}`, `Match scheduled: ${nm(r.a_id)} × ${nm(r.b_id)}`) : tr(`Horário removido: ${nm(r.a_id)} × ${nm(r.b_id)}`, `Schedule removed: ${nm(r.a_id)} × ${nm(r.b_id)}`), weight: 4, tour };
      if (ch.includes("a_id") || ch.includes("b_id")) return { text: tr(`Confronto: ${nm(r.a_id)} × ${nm(r.b_id)}`, `Matchup: ${nm(r.a_id)} × ${nm(r.b_id)}`), weight: 2, tour };
      return { text: tr("Partida alterada", "Match changed"), weight: 1, tour };
    }
    case "tournaments": {
      const tour = String(r.id), name = String(r.name || "?");
      if (e.op === "INSERT") return { text: tr(`Torneio criado: ${name}`, `Tournament created: ${name}`), weight: 8, tour };
      if (e.op === "DELETE") return { text: tr(`Torneio apagado: ${name}`, `Tournament deleted: ${name}`), weight: 9, tour };
      const f = fields();
      if (f) return { text: tr(`Torneio editado: ${name} (${f})`, `Tournament edited: ${name} (${f})`), weight: 6, tour };
      if (changed(e).includes("status")) {
        const s = STATUS[String(r.status)] || [String(r.status), String(r.status)];
        return { text: r.status === "finished" && r.winner_id ? tr(`${name}: encerrado, campeão ${nm(r.winner_id)}`, `${name}: finished, champion ${nm(r.winner_id)}`) : `${name}: ${tr(...s)}`, weight: 3, tour };
      }
      return { text: tr(`${name}: pódio atualizado`, `${name}: podium updated`), weight: 2, tour };
    }
    case "tournament_participants": {
      const tour = String(r.tournament_id);
      if (e.op === "INSERT") return { text: tr(`${nm(r.trainer_id)} inscrito em ${tn(tour)}`, `${nm(r.trainer_id)} signed up for ${tn(tour)}`), weight: 4, tour };
      if (e.op === "DELETE") return { text: tr(`${nm(r.trainer_id)} removido de ${tn(tour)}`, `${nm(r.trainer_id)} removed from ${tn(tour)}`), weight: 4, tour };
      if (changed(e).includes("team")) return { text: tr(`Time de ${nm(r.trainer_id)} atualizado`, `${nm(r.trainer_id)}'s team updated`), weight: 4, tour };
      return { text: tr(`Grupo/semente de ${nm(r.trainer_id)}`, `${nm(r.trainer_id)}'s group/seed`), weight: 1, tour };
    }
    case "trainers": {
      const name = String(r.name || "?");
      if (e.op === "INSERT") return { text: tr(`Treinador cadastrado: ${name}`, `Trainer registered: ${name}`), weight: 7 };
      if (e.op === "DELETE") return { text: tr(`Treinador apagado: ${name}`, `Trainer deleted: ${name}`), weight: 9 };
      return { text: tr(`Treinador editado: ${name} (${fields()})`, `Trainer edited: ${name} (${fields()})`), weight: 6 };
    }
    case "seasons": {
      const name = String(r.name || "?");
      if (e.op === "INSERT") return { text: tr(`Temporada criada: ${name}`, `Season created: ${name}`), weight: 7 };
      if (e.op === "DELETE") return { text: tr(`Temporada apagada: ${name}`, `Season deleted: ${name}`), weight: 9 };
      if (changed(e).includes("ends_on") && r.ends_on) return { text: tr(`Temporada encerrada: ${name}`, `Season closed: ${name}`), weight: 6 };
      return { text: tr(`Temporada editada: ${name} (${fields()})`, `Season edited: ${name} (${fields()})`), weight: 6 };
    }
    case "challenges": {
      const name = String(r.title || "?");
      if (e.op === "INSERT") return { text: tr(`Desafio criado: ${name}`, `Challenge created: ${name}`), weight: 7 };
      if (e.op === "DELETE") return { text: tr(`Desafio apagado: ${name}`, `Challenge deleted: ${name}`), weight: 9 };
      return { text: tr(`Desafio editado: ${name} (${fields()})`, `Challenge edited: ${name} (${fields()})`), weight: 6 };
    }
    case "challenge_completions": {
      const cn = (typeof r.challenge_id === "string" && c.ch[r.challenge_id]?.title) || tr("desafio", "challenge");
      return e.op === "DELETE" ? { text: tr(`${nm(r.trainer_id)}: "${cn}" desmarcado`, `${nm(r.trainer_id)}: "${cn}" unmarked`), weight: 4 }
        : { text: tr(`${nm(r.trainer_id)} cumpriu "${cn}"`, `${nm(r.trainer_id)} completed "${cn}"`), weight: 4 };
    }
    case "predictions": return { text: tr(`Palpite de ${nm(r.trainer_id)} apagado`, `${nm(r.trainer_id)}'s pick deleted`), weight: 0 };
  }
  return { text: `${e.tbl} · ${e.op}`, weight: 0 };
}

/** Junta registros seguidos do mesmo autor (um clique no site costuma gerar várias alterações em sequência). */
export function groupAudit(list: AuditEntry[], gapMs = 8000): AuditEntry[][] {
  const out: AuditEntry[][] = [];
  for (const e of list) {
    const g = out[out.length - 1], last = g?.[g.length - 1];
    if (last && last.actor === e.actor && last.via_undo === e.via_undo && Math.abs(new Date(last.at).getTime() - new Date(e.at).getTime()) <= gapMs) g.push(e);
    else out.push([e]);
  }
  return out;
}

const when = (iso: string) => {
  const d = new Date(iso), today = new Date();
  const day = d.toDateString() === today.toDateString() ? tr("hoje", "today") : d.toLocaleDateString(locale, { day: "2-digit", month: "short" });
  return `${day} ${d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}`;
};

export default function History() {
  const { isAdmin, ready } = useAuth();
  const [rev, setRev] = useState(0);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState(false);
  const { data, error } = useAsync(() => (isAdmin ? Promise.all([listAudit(), listTrainers(), listTournaments(), listChallenges()]) : Promise.resolve(null)), [isAdmin, rev]);
  if (!ready) return <PageLoading />;
  if (!isAdmin) return <EmptyBox icon="lock">{tr("Só o admin vê o histórico de alterações.", "Only the admin can see the change history.")}</EmptyBox>;
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [log, trainers, tours, chs] = data;
  const ctx: Ctx = { tr: Object.fromEntries(trainers.map((t) => [t.id, t])), to: Object.fromEntries(tours.map((t) => [t.id, t])), ch: Object.fromEntries(chs.map((c) => [c.id, c])) };
  // nomes de quem já foi apagado continuam aparecendo
  for (const e of log) {
    const r = (e.old_row || e.new_row) as Row | null;
    if (!r) continue;
    if (e.tbl === "trainers" && !ctx.tr[String(r.id)]) ctx.tr[String(r.id)] = r as unknown as Trainer;
    if (e.tbl === "tournaments" && !ctx.to[String(r.id)]) ctx.to[String(r.id)] = r as unknown as Tournament;
  }
  const groups = groupAudit(log.filter((e) => !(e.tbl === "predictions" && !e.actor)));

  const doUndo = async (g: AuditEntry[]) => {
    setBusy(true);
    try { const n = await undo(g.map((e) => e.id)); toast(tr(`Desfeito (${n} ${n === 1 ? "alteração" : "alterações"}).`, `Undone (${n} ${n === 1 ? "change" : "changes"}).`)); setRev((x) => x + 1); }
    catch (x) { alert((x as Error).message); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHead title={tr("Histórico de alterações", "Change history")} eyebrow="Admin"
        lead={tr("Tudo o que mudou na Arena: resultados, torneios, treinadores, desafios e temporadas. Lançou algo errado? Desfaça aqui. Os registros ficam guardados por 180 dias.", "Everything that changed in the Arena: results, tournaments, trainers, challenges and seasons. Entered something wrong? Undo it here. Records are kept for 180 days.")} />
      {!groups.length ? <EmptyBox icon="clock">{tr("Nada registrado ainda. As próximas alterações aparecem aqui.", "Nothing recorded yet. Upcoming changes will show up here.")}</EmptyBox> : (
        <ol className="audit-list">
          {groups.map((g) => {
            const ds = g.map((e) => describe(e, ctx));
            const main = ds.reduce((a, b) => (b.weight > a.weight ? b : a), ds[0]);
            const inserted = g.filter((e) => e.tbl === "matches" && e.op === "INSERT").length;
            const done = g.every((e) => e.undone_at), key = g[0].id, tour = main.tour && ctx.to[main.tour] && tours.some((t) => t.id === main.tour) ? main.tour : null;
            return (
              <li key={key} className={`audit-item${done ? " undone" : ""}`}>
                <div className="ai-head">
                  <span className={`ai-ico${g[0].via_undo ? " undo" : ""}`}><Ic n={g[0].via_undo ? "rotate" : g.some((e) => e.op === "DELETE" && e.tbl !== "predictions") ? "trash" : g.some((e) => e.op === "INSERT") ? "plus" : "edit"} /></span>
                  <div className="ai-main">
                    <b>{g[0].via_undo ? `${tr("Desfeito", "Undone")}: ${main.text}` : main.text}</b>
                    <small className="muted">
                      {when(g[0].at)} · {g[0].actor ? "Admin" : tr("Treinador (PIN)", "Trainer (PIN)")}
                      {g[0].via_undo && <> · {tr("desfazer", "undo")}</>}
                      {inserted > 1 && <> · {tr(`${inserted} partidas criadas`, `${inserted} matches created`)}</>}
                      {g.length > 1 && <> · <button type="button" className="linkish" onClick={() => setOpen((o) => ({ ...o, [key]: !o[key] }))}>{open[key] ? tr("esconder", "hide") : tr(`+${g.length - 1} ${g.length === 2 ? "alteração" : "alterações"}`, `+${g.length - 1} ${g.length === 2 ? "change" : "changes"}`)}</button></>}
                      {tour && <> · <Link to={`/tournament/${tour}`}>{ctx.to[tour].name}</Link></>}
                    </small>
                  </div>
                  {done ? <span className="chip">{tr("desfeito", "undone")}</span>
                    : <button type="button" className="btn ghost sm" disabled={busy} onClick={() => { if (confirm(tr(`Desfazer "${main.text}"${g.length > 1 ? ` e as outras ${g.length - 1} alterações juntas` : ""}?`, `Undo "${main.text}"${g.length > 1 ? ` and the other ${g.length - 1} changes with it` : ""}?`))) doUndo(g); }}><Ic n="rotate" /> {tr("Desfazer", "Undo")}</button>}
                </div>
                {open[key] && <ul className="ai-details">{g.map((e, i) => <li key={e.id} className={e.undone_at ? "undone" : ""}>{ds[i].text}</li>)}</ul>}
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
