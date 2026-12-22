import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { getItems, dexById, getStructures, getBiomes, getBerries, useAsync, type Any, type Ctx } from "../lib/data";
import { t, tr, loc, EN } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, ItemImg, norm, prettyId, useQs, useDebounced, PageHead, Field, SearchInput, Switch, Crumbs, EmptyBox, Paged, Select, tcVar, PageLoading, ErrorBox } from "../lib/ui";
import { ItemChip, ItemName, lootRows, recipeWhere, berryGrove, StructureLink, CraftGui } from "../lib/format";

type CatFn = (i: Any, id: string, locs: Map<string, Any[]>) => unknown;
const CATS: [string, [string, string], CatFn][] = [
  ["summon", ["Invocam lendários (altares)", "Summon legendaries (altars)"], (i) => i.summon],
  ["evo", ["Usado em evolução", "Used in evolution"], (i) => i.evo],
  ["drop", ["Dropado por Pokémon", "Dropped by Pokémon"], (i) => i.drop],
  ["loot", ["Encontrado em baús", "Found in chests"], (i) => i.loot],
  ["craft", ["Tem receita", "Craftable"], (i) => i.recipe],
  ["locator", ["Localizadores de estruturas", "Structure locators"], (_i, id, locs) => locs.has(id)],
  ["berry", ["Frutas", "Berries"], (_i, id) => id.endsWith("_berry")],
  ["ball", ["Poké Bolas", "Poké Balls"], (_i, id) => id.endsWith("_ball")],
  ["fossil", ["Fósseis", "Fossils"], (_i, id) => id.includes("fossil")],
  ["held", ["Itens de batalha", "Battle items"], (i) => i.sd],
  ["mega", ["Pedras de Mega Evolução", "Mega Stones"], (_i, id) => /^(mega_showdown|zamega):.+ite(_?[xyz])?$/.test(id)],
  ["addon", ["Itens de addons do modpack", "Modpack addon items"], (i) => i.mod],
];
const other = (o: Any) => (EN ? (o.en && o.name !== o.en ? o.name : "") : o.en && o.en !== o.name ? o.en : "");

/** item id → estruturas que ele localiza */
let locsP: Promise<Map<string, Any[]>> | null = null;
const locatorMap = () => (locsP ||= getStructures().catch(() => []).then((st) => {
  const m = new Map<string, Any[]>();
  for (const s of st) for (const l of s.locators || []) if (l.kind === "item") { if (!m.has(l.item)) m.set(l.item, []); m.get(l.item)!.push(s); }
  return m;
}));

export default function Items() {
  const { data, error } = useAsync(() => Promise.all([getItems(), locatorMap()]));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  return <ItemsView all={data[0]} locs={data[1]} />;
}

function ItemsView({ all, locs }: { all: Record<string, Any>; locs: Map<string, Any[]> }) {
  const qs = useQs();
  const [q, setQ] = useState(qs.get("q"));
  const [cat, setCat] = useState(qs.get("cat"));
  const [mc, setMc] = useState(qs.get("mc") === "1");
  const dq = useDebounced(q, 120);
  const rows = useMemo(() => Object.entries(all).map(([id, i]) => ({ id, ...i, nm: loc(i), s: norm(i.name + " " + (i.en || "") + " " + id) })).sort((a, b) => a.nm.localeCompare(b.nm)), [all]);
  const list = useMemo(() => {
    const n = norm(dq);
    const catFn = CATS.find(([k]) => k === cat)?.[2];
    return rows.filter((i) => (mc || !i.mc) && (!n || i.s.includes(n)) && (!catFn || catFn(i, i.id, locs)));
  }, [rows, dq, cat, mc, locs]);
  useEffect(() => { qs.set({ q: dq, cat, mc: mc && 1 }); }, [dq, cat, mc]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <PageHead title={t("n_items")} eyebrow={tr("Itens e mundo", "Items & world")} right={<div className="count"><b>{list.length}</b> {tr("itens", "items")}</div>} />
      <div className="filter-panel">
        <div className="filters">
          <Field label={t("search")}><SearchInput value={q} onChange={setQ} ph={t("item_ph")} /></Field>
          <Field label={t("category")}><Select value={cat} onChange={setCat} options={[{ value: "", label: t("all_f") }, ...CATS.map(([k, n]) => ({ value: k, label: n[EN ? 1 : 0] }))]} /></Field>
        </div>
        <div className="row"><Switch label={t("incl_mc")} checked={mc} onChange={setMc} /></div>
      </div>
      {list.length ? (
        <Paged items={list} pageSize={80} wrap={(c) => <div className="item-list">{c}</div>} render={(i) => (
          <Link key={i.id} className="item-row" to={`/item/${i.id}`}>
            <span className="item-ico"><ItemImg k={i.id} it={i} /></span>
            <span className="item-main"><b>{i.nm}</b>{other(i) && <> <small className="muted">{other(i)}</small></>}<small className="desc">{loc(i, "desc") || ""}</small></span>
            <span className="item-tags">
              {i.mod && <span className="chip mono">{i.mod}</span>}
              {i.summon && <span className="chip violet"><Ic n="sparkles" /> {tr("invoca", "summons")} {i.summon.length > 1 ? `(${i.summon.length})` : ""}</span>}
              {locs.has(i.id) && <span className="chip warn"><Ic n="radar" /> {t("locates")}</span>}
              {i.evo && <span className="chip green">{tr("evolução", "evolution")}</span>}
              {i.recipe && <span className="chip"><Ic n="grid" /> {tr("receita", "recipe")}</span>}
              {i.loot && <span className="chip"><Ic n="chest" /> {tr("baús", "chests")}</span>}
              {i.drop && <span className="chip"><Ic n="dex" /> drop</span>}
            </span>
          </Link>
        )} />
      ) : <EmptyBox icon="bag">{t("no_more_info")}</EmptyBox>}
    </>
  );
}

const Section = ({ icon, title, count, children }: { icon: string; title: string; count?: number; children: ReactNode }) => (
  <section className="card find-sec"><div className="card-title"><Ic n={icon} /><h2>{title}</h2>{!!count && <><span className="spacer" /><span className="count"><b>{count}</b></span></>}</div>{children}</section>
);
export const SrcList = ({ rows, sm }: { rows: [string, ReactNode][]; sm?: boolean }) =>
  <ul className={`src-list${sm ? " sm" : ""}`}>{rows.map(([icon, node], i) => <li key={i}><Ic n={icon} /><span>{node}</span></li>)}</ul>;

export function ItemDetail() {
  const { id = "" } = useParams();
  const { data, error } = useAsync(() => Promise.all([getItems(), dexById(), locatorMap(), getStructures(), getBiomes(), getBerries().catch(() => [])]), [id]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [all, dex, locs, structures, biomes, berries] = data;
  const i = all[id];
  if (!i) return <ErrorBox error={new Error(tr("Item não encontrado.", "Item not found."))} />;
  const stMap = Object.fromEntries(structures.map((s) => [s.id, s]));
  const ctx: Ctx = { items: all, dex, structures: stMap, biomes };
  const Mon = ({ sid }: { sid: string }) => (dex[sid] ? <Link className="mon-cell" to={`/pokemon/${sid}`}><MonImg p={dex[sid]} />{dex[sid].name}</Link> : <>{prettyId(sid)}</>);
  const evo: [string, string, string][] = (i.evo || []).filter(([a]: [string]) => dex[a]);
  const drop: [string, number?, string?][] = (i.drop || []).filter(([a]: [string]) => dex[a]).sort((a: Any[], b: Any[]) => (b[1] ?? 100) - (a[1] ?? 100));
  const st = locs.get(id) || [];
  const berry = berries.find((b) => b.id === id);
  const grove = berry ? berryGrove(ctx, berry) : [];
  const loot = lootRows(ctx, i.loot);
  const summons: [string, string][] = (i.summon || []).filter(([p]: [string]) => dex[p]);

  const where: [string, ReactNode][] = [];
  for (const g of grove) where.push(["leaf", g]);
  for (const [a, b] of i.mut || []) where.push(["dna", <>{tr("Mutação: plante", "Mutation: plant")} <ItemName ctx={ctx} id={a} /> {tr("ao lado de", "next to")} <ItemName ctx={ctx} id={b} /></>]);
  if (i.recipe) where.push(["grid", `${tr("Fabricação", "Crafting")} · ${recipeWhere(i.recipe.type)}`]);
  if (drop.length) where.push(["dex", tr(`Drop de ${drop.length} Pokémon (veja abaixo)`, `Dropped by ${drop.length} Pokémon (see below)`)]);
  for (const r of loot) where.push([r.icon, r.node]);
  if (berry && !grove.length && !(i.mut || []).length) where.push(["info", tr("Não nasce em arbustos naturais: consiga em baús, drops ou trocas.", "Doesn't grow in wild bushes: get it from chests, drops or trades.")]);

  return (
    <>
      <Crumbs items={[[t("n_items"), "/items"], [loc(i)]]} />
      <header className="page-head item-head"><div className="item-hero"><ItemImg k={id} it={i} className="xl" /></div><div>
        <div className="eyebrow">{i.mod || "Item"}</div>
        <h1>{loc(i)} {other(i) && <small className="muted" style={{ fontSize: ".5em" }}>{other(i)}</small>}</h1>
        {loc(i, "desc") && <p className="lead">{loc(i, "desc")}</p>}
        <div className="row" style={{ marginTop: 10, gap: 6 }}>
          {summons.length > 0 && <span className="chip violet"><Ic n="sparkles" /> {tr("Item de invocação", "Summoning item")}</span>}
          {st.length > 0 && <span className="chip warn"><Ic n="radar" /> {t("locates")}</span>}
          <span className="chip mono">{id.includes(":") ? id : "cobblemon:" + id}</span>
        </div>
      </div></header>

      <div className="grid cols-2">
        {summons.length > 0 && (
          <section className="card summon-card" style={{ gridColumn: "1/-1" }}><div className="card-title"><Ic n="sparkles" /><h2>{tr("Usado para invocar", "Used to summon")}</h2></div>
            <div className="summon-mini">{summons.map(([p, sid]) => {
              const s = stMap[sid]; const m = s?.summons?.find((x: Any) => x.p === p);
              const d = dex[p];
              return (
                <div key={p + sid} className="sm" style={tcVar(d.types[0])}><Link to={`/pokemon/${p}`}><MonImg p={d} alt={d.name} /></Link><div>
                  <Link to={`/pokemon/${p}`}><b>{d.name}</b></Link>{m?.lv && <> <small className="muted">{t("lv")} {m.lv}</small></>}
                  <div className="muted" style={{ fontSize: ".85rem" }}><Ic n="sparkles" /> {m?.blockName ? (EN ? m.blockEn || m.blockName : m.blockName) : tr("Altar", "Altar")}</div>
                  {s && <div style={{ marginTop: 6 }}><StructureLink ctx={ctx} id={sid} /></div>}
                  {m && m.items.length > 1 && <div className="chips" style={{ marginTop: 6 }}><small className="muted">{tr("junto com", "together with")}</small> {m.items.filter((k: string) => k !== id).map((k: string) => <ItemChip key={k} ctx={ctx} x={k} />)}</div>}
                </div></div>
              );
            })}</div>
          </section>
        )}

        <Section icon="pin" title={tr("Onde encontrar", "Where to find")}>
          {where.length ? <SrcList rows={where} /> : <p className="muted">{tr("Nenhuma fonte encontrada nos dados do modpack (pode vir de trocas, lojas ou comandos).", "No source found in the modpack data (may come from trades, shops or commands).")}</p>}
        </Section>

        {i.recipe && <Section icon="grid" title={tr("Receita", "Recipe")}><CraftGui ctx={ctx} r={i.recipe} resultKey={id} /></Section>}

        {berry && (
          <Section icon="berry" title={tr("Plantio", "Farming")}>
            <dl className="kv">
              <dt>{t("yield")}</dt><dd>{berry.yield ? `${berry.yield.min}–${berry.yield.max}` : "—"}</dd>
              <dt>{t("growth")}</dt><dd>{berry.growth ? `${berry.growth.min}–${berry.growth.max} min` : "—"}</dd>
              <dt>{t("mulch")}</dt><dd>{(berry.mulch || []).map(prettyId).join(", ") || "—"}</dd>
            </dl>
            <Link className="btn ghost sm" to="/berries" style={{ marginTop: 10 }}>{t("n_berries")} <Ic n="arrow" /></Link>
          </Section>
        )}

        {st.length > 0 && (
          <section className="card" style={{ gridColumn: "1/-1" }}><div className="card-title"><Ic n="compass" className="compass" /><h2>{t("locates")}</h2></div>
            <div className="st-grid">{st.map((s) => (
              <Link key={s.id} className={`st-card c-${s.cat || "other"}`} to={`/structure/${encodeURIComponent(s.id)}`}><Ic n="castle" className="st-ico" /><h3>{loc(s)}</h3><small className="muted mono">{s.id}</small>
                {s.pokemon?.length > 0 && <div className="mons">{s.pokemon.map((p: string) => dex[p]).filter(Boolean).slice(0, 8).map((d: Any) => <MonImg key={d.id} p={d} />)}</div>}
              </Link>
            ))}</div>
          </section>
        )}

        {evo.length > 0 && (
          <section className="card" style={{ gridColumn: "1/-1" }}><div className="card-title"><Ic n="dna" /><h2>{t("used_evolve")}</h2></div>
            <div className="table-wrap"><table><thead><tr><th>{t("from")}</th><th>{t("to")}</th><th>{t("how")}</th></tr></thead><tbody>
              {evo.map(([a, b, how], k) => <tr key={k}><td><Mon sid={a} /></td><td><Mon sid={b} /></td><td>{how === "use" ? t("use_item") : t("hold_item")}</td></tr>)}
            </tbody></table></div>
          </section>
        )}

        {drop.length > 0 && (
          <section className="card" style={{ gridColumn: "1/-1" }}><div className="card-title"><Ic n="dex" /><h2>{t("who_drops")}</h2><span className="spacer" /><span className="count"><b>{drop.length}</b></span></div>
            <div className="drop-grid">{drop.map(([a, pct, q]) => (
              <Link key={a} className="drop" to={`/pokemon/${a}`}><MonImg p={dex[a]} /><span><b>{dex[a].name}</b><small className="muted">{[pct != null ? pct + "%" : "", q ? `${q}×` : ""].filter(Boolean).join(" · ")}</small></span></Link>
            ))}</div>
          </section>
        )}
      </div>
    </>
  );
}
