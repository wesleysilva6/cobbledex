// Montador de time: escolha até 6 Pokémon e veja fraquezas, resistências e cobertura de tipos do conjunto.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { PageHead, PageLoading, ErrorBox, TYPES, typeName, tcVar, TypeIcon, MonImg, copyText, toast, useQs } from "../lib/ui";
import { useAsync, getDex, getMisc, type Mon, type Any } from "../lib/data";
import { effectiveness, multClass, multLabel } from "../lib/format";
import { TeamPicker } from "../components/TeamPicker";

type Saved = { name: string; mons: string[] };
const KEY = "cobbledex.teams";
const loadSaved = (): Saved[] => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };

export default function Team() {
  const { data, error } = useAsync(() => Promise.all([getDex(), getMisc()]));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  return <TeamView dex={data[0]} misc={data[1]} />;
}

function TeamView({ dex, misc }: { dex: Mon[]; misc: Any }) {
  const qs = useQs();
  const byId = useMemo(() => Object.fromEntries(dex.map((d) => [d.id, d])), [dex]);
  const [team, setTeam] = useState<string[]>(() => qs.get("t").split(",").filter((x) => byId[x]).slice(0, 6));
  const [saved, setSaved] = useState<Saved[]>(loadSaved);
  useEffect(() => { qs.set({ t: team.join(",") }); }, [team]); // eslint-disable-line react-hooks/exhaustive-deps
  const mons = team.map((id) => byId[id]).filter(Boolean);

  const def = useMemo(() => mons.map((p) => effectiveness(misc.typechart, p.types)), [mons, misc]);
  const rows = TYPES.map((atk) => {
    const ms = def.map((e) => e[atk] ?? 1);
    return { atk, ms, weak: ms.filter((m) => m > 1).length, resist: ms.filter((m) => m < 1).length };
  });
  const danger = rows.filter((r) => r.weak >= 2 && r.weak > r.resist).sort((a, b) => b.weak - b.resist - (a.weak - a.resist));
  // cobertura com golpes do mesmo tipo (STAB) do time
  const stab = [...new Set(mons.flatMap((p) => p.types))];
  const cover = TYPES.map((d) => {
    const eff = effectiveness(misc.typechart, [d]);
    const best = stab.length ? Math.max(...stab.map((a) => eff[a] ?? 1)) : 1;
    return { d, best, by: stab.filter((a) => (eff[a] ?? 1) === best && best > 1) };
  });
  const noSE = cover.filter((c) => c.best < 2);
  const typeCount = TYPES.map((tp) => [tp, mons.filter((p) => p.types.includes(tp)).length] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);

  const save = () => {
    const name = prompt(tr("Nome do time:", "Team name:"), saved.find((s) => s.mons.join() === team.join())?.name || `${tr("Time", "Team")} ${saved.length + 1}`)?.trim();
    if (!name) return;
    const next = [{ name, mons: team }, ...saved.filter((s) => s.name !== name)].slice(0, 30);
    setSaved(next); localStorage.setItem(KEY, JSON.stringify(next)); toast(tr("Time salvo neste navegador!", "Team saved in this browser!"));
  };
  const remove = (name: string) => { const next = saved.filter((s) => s.name !== name); setSaved(next); localStorage.setItem(KEY, JSON.stringify(next)); };

  return (
    <>
      <PageHead title={tr("Montador de time", "Team builder")} eyebrow={tr("Batalha", "Battle")}
        lead={tr("Escolha até 6 Pokémon e veja onde o time é fraco, o que ele resiste e quais tipos ele acerta com golpes do mesmo tipo (STAB). O link da página guarda o time: mande para o admin registrar no torneio.", "Pick up to 6 Pokémon and see where the team is weak, what it resists and which types it hits with same-type moves (STAB). The page link keeps the team: send it to the admin to record in a tournament.")} />

      <section className="card section">
        <TeamPicker value={team} onChange={setTeam} dex={dex} />
        <div className="row" style={{ marginTop: 12, gap: 8 }}>
          <button className="btn primary sm" disabled={!team.length} onClick={save}><Ic n="check" /> {tr("Salvar time", "Save team")}</button>
          <button className="btn sm" disabled={!team.length} onClick={() => copyText(location.href)}><Ic n="copy" /> {tr("Copiar link", "Copy link")}</button>
          <button className="btn ghost sm" disabled={!team.length} onClick={() => setTeam([])}><Ic n="trash" /> {tr("Limpar", "Clear")}</button>
        </div>
        {saved.length > 0 && <div className="saved-teams">
          <small className="muted">{tr("Seus times salvos:", "Your saved teams:")}</small>
          {saved.map((s) => (
            <span key={s.name} className="saved-team">
              <button onClick={() => setTeam(s.mons.filter((x) => byId[x]))} title={tr("Carregar", "Load")}><b>{s.name}</b>{s.mons.map((m) => byId[m] && <MonImg key={m} p={byId[m]} />)}</button>
              <button className="st-x" onClick={() => remove(s.name)} aria-label={tr("Apagar", "Delete")}><Ic n="x" /></button>
            </span>
          ))}
        </div>}
      </section>

      {!mons.length ? <p className="muted">{tr("Adicione Pokémon para ver a análise.", "Add Pokémon to see the analysis.")}</p> : <>
        <div className="grid cols-2">
          <section className="card">
            <div className="card-title"><Ic n="warn" /><h2>{tr("Pontos fracos do time", "Team weak spots")}</h2></div>
            {danger.length ? <div className="weak-list">{danger.map((r) => (
              <div key={r.atk} className="weak-row"><span className="tmini" style={tcVar(r.atk)}><TypeIcon tp={r.atk} />{typeName(r.atk)}</span>
                <span><b className="bad">{r.weak}</b> {tr("fracos", "weak")} · <b className="good">{r.resist}</b> {tr("resistem", "resist")}</span></div>
            ))}</div> : <p className="muted">{tr("Nenhum tipo pega 2 ou mais membros sem alguém resistir. Bem equilibrado!", "No type hits 2+ members without someone resisting. Well balanced!")}</p>}
          </section>
          <section className="card">
            <div className="card-title"><Ic n="sword" /><h2>{tr("Cobertura ofensiva (STAB)", "Offensive coverage (STAB)")}</h2></div>
            <div className="cov-strip">{cover.map((c) => <span key={c.d} className={`cov ${multClass(c.best) || "x1"}`} style={tcVar(c.d)} title={`${typeName(c.d)}: ${multLabel(c.best)}${c.by.length ? ` (${c.by.map(typeName).join(", ")})` : ""}`}><TypeIcon tp={c.d} /><b>{multLabel(c.best)}</b></span>)}</div>
            <p className="muted" style={{ margin: "10px 0 0", fontSize: ".86rem" }}>{noSE.length
              ? <>{tr("Sem golpe supereficaz do mesmo tipo contra:", "No super effective same-type move against:")} {noSE.map((c) => <span key={c.d} className="tmini" style={tcVar(c.d)}><TypeIcon tp={c.d} />{typeName(c.d)}</span>)}</>
              : tr("Acerta todos os tipos de forma supereficaz!", "Hits every type super effectively!")}</p>
            {typeCount.length > 0 && <p className="muted" style={{ margin: "8px 0 0", fontSize: ".82rem" }}>{tr("Tipos no time:", "Types on the team:")} {typeCount.map(([tp, n]) => <span key={tp}>{typeName(tp)} ×{n} </span>)}</p>}
          </section>
        </div>

        <section className="card section">
          <div className="card-title"><Ic n="shield" /><h2>{tr("Dano recebido por tipo", "Damage taken by type")}</h2><span className="spacer" /><small className="muted">{tr("sem contar habilidades", "abilities not included")}</small></div>
          <div className="table-wrap"><table className="def-table">
            <thead><tr><th>{tr("Ataque", "Attack")}</th>{mons.map((p, i) => <th key={i} title={p.name}><Link to={`/pokemon/${p.id}`}><MonImg p={p} alt={p.name} /></Link></th>)}<th className="num">{tr("Fracos", "Weak")}</th><th className="num">{tr("Resistem", "Resist")}</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.atk} className={r.weak >= 3 && !r.resist ? "danger" : undefined}>
                <td><span className="tmini" style={tcVar(r.atk)}><TypeIcon tp={r.atk} />{typeName(r.atk)}</span></td>
                {r.ms.map((m, i) => <td key={i} className={multClass(m) || undefined}>{m === 1 ? "" : multLabel(m)}</td>)}
                <td className="num"><b className={r.weak >= 3 ? "bad" : ""}>{r.weak || ""}</b></td><td className="num"><b className="good">{r.resist || ""}</b></td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
      </>}
    </>
  );
}
