import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { getDex, getMisc, useAsync, type Any, type Mon } from "../lib/data";
import { t, tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, Types, TypeChip, statName, STAT_KEYS, TYPES, useQs, PageHead, EmptyBox, Select, tcVar, cssVars, PageLoading, ErrorBox } from "../lib/ui";
import { effectiveness, multClass, multLabel, join } from "../lib/format";

const COLORS = ["#ff5a4e", "#3fd0b2", "#5aa3ff", "#f7c548"];

export default function Compare() {
  const { data, error } = useAsync(() => Promise.all([getDex(), getMisc()]));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  return <CompareView dex={data[0]} misc={data[1]} />;
}

function CompareView({ dex, misc }: { dex: Mon[]; misc: Any }) {
  const qs = useQs();
  const byId = useMemo(() => Object.fromEntries(dex.map((d) => [d.id, d])), [dex]);
  const urlP = qs.get("p");
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => setIds(urlP.split(",").filter((id) => byId[id]).slice(0, 4)), [urlP, byId]);
  const update = (next: string[]) => { setIds(next); qs.set({ p: next.join(",") }); };
  const opts = useMemo(() => dex.filter((d) => d.impl).sort((a, b) => a.name.localeCompare(b.name)).map((d) => ({ value: d.id, label: d.name })), [dex]);
  const mons = ids.map((id) => byId[id]);
  const max = Math.max(...mons.flatMap((m) => m.st || [0]), 150);
  const effs = mons.map((m) => effectiveness(misc.typechart, m.types));

  return (
    <>
      <PageHead title={t("n_compare")} lead={t("compare_lead")} eyebrow={tr("Batalha", "Battle")} />
      <div className="filter-panel"><div className="filters" style={{ margin: 0, gridTemplateColumns: "minmax(220px,360px)" }}>
        <label>{tr("Adicionar Pokémon", "Add Pokémon")}
          <Select value="" placeholder={`— ${tr("escolha", "choose")} —`} options={opts} onChange={(id) => { if (id && !ids.includes(id)) update([...ids, id].slice(-4)); }} />
        </label>
      </div></div>
      {!ids.length ? (
        <EmptyBox icon="scale">{t("compare_empty")} <Link to="/compare?p=garchomp,dragonite,tyranitar">Garchomp × Dragonite × Tyranitar</Link></EmptyBox>
      ) : <>
        <div className="grid" style={{ gridTemplateColumns: `repeat(${mons.length},minmax(150px,1fr))` }}>
          {mons.map((m, i) => (
            <div key={m.id} className="mon" style={{ ...tcVar(m.types[0]), borderTop: `3px solid ${COLORS[i]}` }}>
              <Link to={`/pokemon/${m.id}`}><MonImg p={m} alt={m.name} /></Link><Link className="name" to={`/pokemon/${m.id}`}>{m.name}</Link><span className="types"><Types list={m.types} link={false} /></span>
              <button className="btn sm ghost" style={{ marginTop: 6 }} onClick={() => update(ids.filter((x) => x !== m.id))}><Ic n="x" /> {t("remove")}</button>
            </div>
          ))}
        </div>
        <div className="card section"><div className="card-title"><Ic n="chart" /><h2>{t("base_stats")}</h2></div>
          {STAT_KEYS.map((k, si) => (
            <div key={k} style={{ margin: "12px 0" }}>
              <div className="row" style={{ justifyContent: "space-between", marginBottom: 4 }}><b>{statName(k)}</b><span className="mono">{join(mons.map((m, i) => <span style={{ color: COLORS[i] }}>{m.st?.[si] ?? "—"}</span>), " · ")}</span></div>
              {mons.map((m, i) => <div key={m.id} className="stat" style={{ gridTemplateColumns: "1fr", margin: "3px 0" }}><div className="bar"><i style={cssVars({ "--w": `${((m.st?.[si] || 0) / max) * 100}%`, "--sc": COLORS[i] })} /></div></div>)}
            </div>
          ))}
          <div className="row" style={{ justifyContent: "space-between", borderTop: "1px dashed var(--line-2)", paddingTop: 10 }}><b>{t("total")}</b><span className="mono">{join(mons.map((m, i) => <span style={{ color: COLORS[i] }}>{(m.st || []).reduce((a: number, b: number) => a + b, 0)}</span>), " · ")}</span></div>
        </div>
        <div className="section"><div className="card-title"><Ic n="shield" /><h2>{t("dmg_taken")}</h2></div>
          <div className="table-wrap"><table><thead><tr><th>{t("move_type")}</th>{mons.map((m, i) => <th key={m.id} className="num" style={{ color: COLORS[i] }}>{m.name}</th>)}</tr></thead><tbody>
            {TYPES.map((x) => <tr key={x}><td><TypeChip tp={x} /></td>{effs.map((e, i) => <td key={i} className={`num ${multClass(e[x])}`}>{e[x] === 1 ? "1×" : multLabel(e[x])}</td>)}</tr>)}
          </tbody></table></div>
        </div>
      </>}
    </>
  );
}
