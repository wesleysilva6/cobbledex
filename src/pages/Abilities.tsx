import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getAbilities, dexById, useAsync, type Any } from "../lib/data";
import { t, tr, loc } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, Types, norm, useQs, useDebounced, useSort, PageHead, Field, SearchInput, Crumbs, EmptyBox, PageLoading, ErrorBox } from "../lib/ui";
import { other } from "./Moves";

export default function Abilities() {
  const { data, error } = useAsync(() => getAbilities());
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  return <AbilitiesView all={data} />;
}

function AbilitiesView({ all }: { all: Record<string, Any> }) {
  const qs = useQs();
  const [q, setQ] = useState(qs.get("q"));
  const dq = useDebounced(q, 120);
  const rows = useMemo(() => Object.entries(all).filter(([, a]) => a.holders).map(([id, a]) => ({ id, ...a, nm: loc(a), n: a.holders.length, s: norm(a.name + " " + a.en + " " + loc(a, "desc")) })), [all]);
  const filtered = useMemo(() => rows.filter((a) => !dq || a.s.includes(norm(dq))), [rows, dq]);
  const { sorted, th } = useSort(filtered, { key: "nm" });
  useEffect(() => { qs.set({ q: dq }); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <PageHead title={t("n_abilities")} eyebrow={tr("Batalha", "Battle")} right={<div className="count"><b>{filtered.length}</b></div>} />
      <div className="filter-panel"><div className="filters" style={{ margin: 0 }}><Field label={t("search")}><SearchInput value={q} onChange={setQ} ph={t("name_or_effect")} /></Field></div></div>
      <div className="table-wrap"><table>
        <thead><tr>{th("nm", t("k_ability"))}<th>{t("effect")}</th>{th("n", "Pokémon", { desc: true, className: "num" })}</tr></thead>
        <tbody>{sorted.map((a) => (
          <tr key={a.id}><td><Link to={`/ability/${a.id}`}><b>{a.nm}</b></Link>{other(a) && <><br /><small className="muted">{other(a)}</small></>}</td><td><small className="muted">{loc(a, "desc")}</small></td><td className="num">{a.n}</td></tr>
        ))}</tbody>
      </table></div>
    </>
  );
}

export function AbilityDetail() {
  const { id = "" } = useParams();
  const { data, error } = useAsync(() => Promise.all([getAbilities(), dexById()]), [id]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [all, dex] = data;
  const a = all[id];
  if (!a) return <ErrorBox error={new Error(tr("Habilidade não encontrada.", "Ability not found."))} />;
  const holders: [string, number][] = (a.holders || []).filter(([sid]: [string]) => dex[sid]).sort((x: [string], y: [string]) => dex[x[0]].num - dex[y[0]].num);
  return (
    <>
      <Crumbs items={[[t("n_abilities"), "/abilities"], [loc(a)]]} />
      <header className="page-head"><div><div className="eyebrow">{t("k_ability")}</div><h1>{loc(a)} {other(a) && <small className="muted" style={{ fontSize: ".5em" }}>{other(a)}</small>}</h1></div></header>
      <div className="card"><div className="card-title"><Ic n="spark" /><h3>{t("effect")}</h3></div><p style={{ margin: 0 }}>{loc(a, "desc") || t("no_desc")}</p></div>
      <section className="section">
        <div className="card-title"><h2>{t("with_ability")}</h2><span className="spacer" /><span className="count"><b>{holders.length}</b></span></div>
        {holders.length ? (
          <div className="table-wrap"><table><thead><tr><th>Pokémon</th><th>{t("types")}</th><th>{t("ability_kind")}</th></tr></thead><tbody>
            {holders.map(([sid, h]) => <tr key={sid}><td><Link className="mon-cell" to={`/pokemon/${sid}`}><MonImg p={dex[sid]} />{dex[sid].name}</Link></td><td><Types list={dex[sid].types} link={false} /></td><td>{h ? <span className="chip violet">{t("hidden_cap")}</span> : t("normal")}</td></tr>)}
          </tbody></table></div>
        ) : <EmptyBox icon="spark">{t("nobody_ability")}</EmptyBox>}
      </section>
    </>
  );
}
