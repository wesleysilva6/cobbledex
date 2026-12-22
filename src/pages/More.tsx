import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { getBerries, getFossils, getMisc, getBiomes, getItems, dexById, useAsync, type Any, type Ctx } from "../lib/data";
import { t, tr, loc, EN } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, ItemImg, Types, statName, prettyId, PageHead, dexNum, norm, Field, SearchInput, EmptyBox, Select, useQs, useDebounced, tcVar, cssVars, PageLoading, ErrorBox, Html } from "../lib/ui";
import { berryGrove, ItemName, join } from "../lib/format";
import { SrcList } from "./Items";

const MULCH: Record<string, [string, string]> = { humid: ["Úmido", "Humid"], growth: ["Crescimento", "Growth"], rich: ["Rico", "Rich"], loamy: ["Argiloso", "Loamy"], coarse: ["Grosso", "Coarse"], peat: ["Turfa", "Peat"], sandy: ["Arenoso", "Sandy"], surprise: ["Surpresa", "Surprise"] };
const FLAVOR: Record<string, [string, string, string]> = { SPICY: ["Picante", "Spicy", "#ff6a4d"], DRY: ["Seco", "Dry", "#5aa3ff"], SWEET: ["Doce", "Sweet", "#ff7eb6"], BITTER: ["Amargo", "Bitter", "#7bd96b"], SOUR: ["Azedo", "Sour", "#f7d046"] };
const L = (a: string[]) => a[EN ? 1 : 0];

export function Berries() {
  const { data, error } = useAsync(() => Promise.all([getBerries(), getBiomes(), getItems()]));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  return <BerriesView list={data[0]} ctx={{ biomes: data[1], items: data[2] }} />;
}

function BerriesView({ list, ctx }: { list: Any[]; ctx: Ctx }) {
  const qs = useQs();
  const [q, setQ] = useState(qs.get("q"));
  const [fl, setFl] = useState(qs.get("fl"));
  const [src, setSrc] = useState(qs.get("src"));
  const dq = useDebounced(q, 120);
  const range = (r: Any) => (r ? (r.min === r.max ? r.min : `${r.min}–${r.max}`) : "—");
  const rows = useMemo(() => list.map((b) => ({ ...b, it: ctx.items![b.id] || {}, s: norm([b.name, b.en, b.desc, b.descEn].join(" ")) })).sort((a, b) => loc(a).localeCompare(loc(b))), [list, ctx]);
  const f = useMemo(() => {
    const n = norm(dq);
    const out = rows.filter((b) => (!n || b.s.includes(n)) && (!fl || b.flavours?.[fl])
      && (!src || (src === "wild" ? (b.spawn || []).length : src === "mut" ? (b.it.mut || []).length : !(b.spawn || []).length)));
    if (fl) out.sort((a, b) => (b.flavours?.[fl] || 0) - (a.flavours?.[fl] || 0));
    return out;
  }, [rows, dq, fl, src]);
  useEffect(() => { qs.set({ q: dq, fl, src }); }, [dq, fl, src]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <PageHead title={t("n_berries")} lead={<Html h={t("berries_lead")} />} eyebrow={tr("Itens e mundo", "Items & world")} right={<div className="count"><b>{f.length}</b> {t("n_berries").toLowerCase()}</div>} />
      <div className="filter-panel"><div className="filters">
        <Field label={t("search")}><SearchInput value={q} onChange={setQ} ph={tr("Oran, Sitrus, cura…", "Oran, Sitrus, heal…")} /></Field>
        <Field label={t("flavours")}><Select value={fl} onChange={setFl} options={[{ value: "", label: t("all_f") }, ...Object.keys(FLAVOR).map((k) => ({ value: k, label: L(FLAVOR[k]) }))]} /></Field>
        <Field label={tr("Como conseguir", "How to get")}><Select value={src} onChange={setSrc} options={[{ value: "", label: t("all_f") }, { value: "wild", label: tr("Arbustos naturais", "Wild bushes") }, { value: "mut", label: tr("Mutação", "Mutation") }, { value: "nowild", label: tr("Só baús/drops", "Chests/drops only") }]} /></Field>
      </div></div>
      {f.length ? <div className="berry-grid">{f.map((b) => {
        const grove = berryGrove(ctx, b);
        const mut: [string, string][] = b.it.mut || [];
        const fls = Object.entries(b.flavours || {}).filter(([, v]) => v).sort((x: Any, y: Any) => y[1] - x[1]) as [string, number][];
        const how: [string, ReactNode][] = [
          ...grove.map((g) => ["leaf", g] as [string, ReactNode]),
          ...mut.map(([x, y]) => ["dna", <>{tr("Mutação", "Mutation")}: <ItemName ctx={ctx} id={x} /> + <ItemName ctx={ctx} id={y} /></>] as [string, ReactNode]),
          ...(b.it.drop ? [["dex", tr(`Drop de ${b.it.drop.length} Pokémon`, `Dropped by ${b.it.drop.length} Pokémon`)] as [string, ReactNode]] : []),
          ...(b.it.loot ? [["chest", `${tr("Baús e recompensas", "Chests & rewards")} (${b.it.loot.length})`] as [string, ReactNode]] : []),
        ];
        return (
          <div key={b.id} className="berry-card">
            <Link className="bc-head" to={`/item/${b.id}`}><span className="bc-ico"><ItemImg k={b.id} it={b.it} className="lg" /></span><div><b>{loc(b)}</b><small className="muted">{EN ? b.name : b.en || ""}</small></div><Ic n="right" className="bc-go" /></Link>
            <p className="bc-desc">{loc(b, "desc")}</p>
            {fls.length > 0 && <div className="flavours">{fls.map(([k, v]) => <span key={k} style={cssVars({ "--fc": FLAVOR[k]?.[2] || "var(--muted)", "--fw": `${Math.min(100, v * 2.5)}%` })}><i />{FLAVOR[k] ? L(FLAVOR[k]) : k} <b>{v}</b></span>)}</div>}
            <div className="bc-stats"><span><Ic n="berry" /> {t("yield")} <b>{range(b.yield)}</b></span><span><Ic n="clock" /> {t("growth")} <b>{range(b.growth)}</b></span>{(b.mulch || []).length > 0 && <span><Ic n="leaf" /> {b.mulch.map((m: string) => (MULCH[m] ? L(MULCH[m]) : prettyId(m))).join(", ")}</span>}</div>
            <div className="bc-where"><small><Ic n="pin" /> {tr("Onde encontrar", "Where to find")}</small>{how.length ? <SrcList sm rows={how} /> : <ul className="src-list sm"><li><Ic n="info" /><span className="muted">—</span></li></ul>}</div>
          </div>
        );
      })}</div> : <EmptyBox icon="berry">{t("no_more_info")}</EmptyBox>}
    </>
  );
}

export function Fossils() {
  const { data, error } = useAsync(() => Promise.all([getFossils(), dexById(), getItems()]));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [list, dex, items] = data;
  return (
    <>
      <PageHead title={t("n_fossils")} lead={t("fossils_lead")} eyebrow={tr("Itens e mundo", "Items & world")} />
      <div className="dex">{list.filter((f) => dex[f.result]).sort((a, b) => dex[a.result].num - dex[b.result].num).map((f) => {
        const d = dex[f.result];
        return (
          <div key={f.result + f.fossils.join()} className="mon" style={tcVar(d.types[0])}>
            <span className="num">{dexNum(d.num)}</span><Link to={`/pokemon/${f.result}`}><MonImg p={d} alt={d.name} /></Link><Link className="name" to={`/pokemon/${f.result}`}>{d.name}</Link>
            <span className="types"><Types list={d.types} link={false} /></span>
            <small className="muted fossil-items">{join(f.fossils.map((x: string) => <ItemName ctx={{ items }} id={x.replace(/^cobblemon:/, "")} />), " + ")}</small>
          </div>
        );
      })}</div>
    </>
  );
}

export function Natures() {
  const { data: misc, error } = useAsync(() => getMisc());
  if (error) return <ErrorBox error={error} />;
  if (!misc) return <PageLoading />;
  const short: Record<string, string> = { atk: "attack", def: "defence", spa: "special_attack", spd: "special_defence", spe: "speed" };
  return (
    <>
      <PageHead title={t("n_natures")} lead={t("natures_lead")} eyebrow={tr("Batalha", "Battle")} />
      <div className="table-wrap"><table><thead><tr><th>{t("nature")}</th><th>{t("other_lang")}</th><th>{t("raises")}</th><th>{t("lowers")}</th></tr></thead><tbody>
        {[...misc.natures].sort((a: Any, b: Any) => loc(a).localeCompare(loc(b))).map((n: Any) => (
          <tr key={n.name}><td><b>{loc(n)}</b></td><td><small className="muted">{EN ? n.name : n.en}</small></td>
            <td>{n.plus ? <span className="chip green">▲ {statName(short[n.plus])}</span> : <span className="muted">{t("neutral")}</span>}</td>
            <td>{n.minus ? <span className="chip red">▼ {statName(short[n.minus])}</span> : <span className="muted">{t("neutral")}</span>}</td></tr>
        ))}
      </tbody></table></div>
    </>
  );
}
