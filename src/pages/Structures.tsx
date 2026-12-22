import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getStructures, getItems, getBiomes, getSpawns, dexById, structById, useAsync, type Any, type Ctx, type Mon } from "../lib/data";
import { t, tr, loc, EN, num } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, ItemImg, Types, prettyId, norm, useQs, useDebounced, PageHead, Field, SearchInput, Switch, EmptyBox, Crumbs, copyText, Select, tcVar, PageLoading, ErrorBox, Html } from "../lib/ui";
import { biomeName, ItemName, ItemChip, SpawnCard, CraftGui, join } from "../lib/format";

export const CATS: Record<string, [[string, string], string]> = {
  gym: [["Ginásios", "Gyms"], "gym"],
  legendary: [["Lendários e míticos", "Legendaries & mythicals"], "crown"],
  habitat: [["Habitats", "Habitats"], "tree"],
  ruins: [["Ruínas", "Ruins"], "ruins"],
  mega: [["Mega Evolução", "Mega Evolution"], "mega"],
  village: [["Vilas", "Villages"], "village"],
  ocean: [["Oceano", "Ocean"], "wave"],
  fossil: [["Fósseis", "Fossils"], "bone"],
  other: [["Outras", "Other"], "castle"],
};
const catName = (c?: string) => (CATS[c || ""] || CATS.other)[0][EN ? 1 : 0];
const catIcon = (c?: string) => (CATS[c || ""] || CATS.other)[1];
const DIMS = ["overworld", "nether", "end"];

/** 1 (comum) a 5 (muito rara), pela distância média entre estruturas e a frequência. */
function rarity(s: Any) {
  if (!s.spacing) return 0;
  const eff = s.spacing / Math.sqrt(s.frequency || 1);
  return eff <= 16 ? 1 : eff <= 32 ? 2 : eff <= 64 ? 3 : eff <= 128 ? 4 : 5;
}
const RarityDots = ({ r }: { r: number }) => (r ? <span className="rarity" title={`${r}/5`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= r ? "on" : ""} />)}</span> : null);
const nsLabel = (ns: string) => ({ minecraft: "Minecraft", cobbleverse: "COBBLEVERSE", cobblemon: "Cobblemon", lumymon: "LumyMon", mega_showdown: "Mega Showdown", legendarymonuments: "Legendary Monuments" } as Record<string, string>)[ns] || prettyId(ns);

export default function Structures() {
  const { data, error } = useAsync(() => Promise.all([getStructures(), dexById(), getItems()]));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  return <ListView all={data[0]} dex={data[1]} itemsAll={data[2]} />;
}

function ListView({ all, dex, itemsAll }: { all: Any[]; dex: Record<string, Mon>; itemsAll: Record<string, Any> }) {
  const qs = useQs();
  const [q, setQ] = useState(qs.get("q"));
  const [cat, setCat] = useState(qs.get("cat"));
  const [dim, setDim] = useState(qs.get("dim"));
  const [ns, setNs] = useState(qs.get("ns"));
  const [hasLoc, setLoc] = useState(qs.get("loc") === "1");
  const [mon, setMon] = useState(qs.get("mon") === "1");
  const [alt, setAlt] = useState(qs.get("alt") === "1");
  const dq = useDebounced(q, 120);
  const nss = useMemo(() => [...new Set(all.map((s) => s.ns))].sort(), [all]);
  const counts = useMemo(() => Object.fromEntries(Object.keys(CATS).map((c) => [c, all.filter((s) => (s.cat || "other") === c).length])), [all]);

  const list = useMemo(() => {
    const n = norm(dq);
    return all.filter((s) => {
      if (cat && (s.cat || "other") !== cat) return false;
      if (dim && (s.dim || "overworld") !== dim) return false;
      if (ns && s.ns !== ns) return false;
      if (hasLoc && !(s.locators || []).length) return false;
      if (mon && !(s.pokemon || []).length) return false;
      if (alt && !(s.summons || []).length) return false;
      if (n) {
        const hay = norm([s.name, s.en, s.id, ...(s.pokemon || []).map((id: string) => dex[id]?.name || id), ...(s.locators || []).map((l: Any) => (l.name || "") + " " + (l.en || "")), ...(s.summons || []).map((m: Any) => (dex[m.p]?.name || m.p) + " " + m.items.join(" "))].join(" "));
        if (!hay.includes(n)) return false;
      }
      return true;
    }).sort((a, b) => (b.summons?.length ? 1 : 0) - (a.summons?.length ? 1 : 0) || (b.locators?.length ? 1 : 0) - (a.locators?.length ? 1 : 0) || (b.pokemon?.length || 0) - (a.pokemon?.length || 0) || loc(a).localeCompare(loc(b)));
  }, [all, dex, dq, cat, dim, ns, hasLoc, mon, alt]);
  useEffect(() => { qs.set({ q: dq, cat, dim, ns, loc: hasLoc && 1, mon: mon && 1, alt: alt && 1 }); }, [dq, cat, dim, ns, hasLoc, mon, alt]); // eslint-disable-line react-hooks/exhaustive-deps
  const clear = () => { setQ(""); setCat(""); setDim(""); setNs(""); setLoc(false); setMon(false); setAlt(false); };

  return (
    <>
      <PageHead title={t("n_structures")} lead={t("st_lead")} eyebrow={tr("Mundo", "World")} right={<div className="count"><b>{list.length}</b> {t("structures_n")}</div>} />
      <div className="cat-tiles">
        <button className={`c-all${!cat ? " on" : ""}`} onClick={() => setCat("")}><Ic n="globe" /><span>{t("all_f")}</span><b>{all.length}</b></button>
        {Object.keys(CATS).filter((c) => counts[c]).map((c) => (
          <button key={c} className={`c-${c}${cat === c ? " on" : ""}`} onClick={() => setCat(c)}><Ic n={catIcon(c)} /><span>{catName(c)}</span><b>{counts[c]}</b></button>
        ))}
      </div>
      <div className="filter-panel">
        <div className="filters">
          <Field label={t("search")}><SearchInput value={q} onChange={setQ} ph={tr("Torre, ginásio, Pokémon…", "Tower, gym, Pokémon…")} /></Field>
          <Field label={t("dimension")}><Select value={dim} onChange={setDim} options={[{ value: "", label: t("all_f") }, ...DIMS.map((d) => ({ value: d, label: t(d) }))]} /></Field>
          <Field label={t("source")}><Select value={ns} onChange={setNs} options={[{ value: "", label: t("all_f") }, ...nss.map((n) => ({ value: n, label: nsLabel(n) }))]} /></Field>
        </div>
        <div className="row">
          <Switch label={t("with_locator")} checked={hasLoc} onChange={setLoc} /> <Switch label={t("with_pokemon")} checked={mon} onChange={setMon} /> <Switch label={tr("Com altar de invocação", "With summoning altar")} checked={alt} onChange={setAlt} />
          <span className="spacer" /><button className="btn ghost sm" onClick={clear}><Ic n="x" /> {t("clear")}</button>
        </div>
      </div>
      {list.length ? <div className="st-grid">{list.map((s) => <StCard key={s.id} s={s} dex={dex} itemsAll={itemsAll} />)}</div> : <EmptyBox icon="castle">{t("no_st")}</EmptyBox>}
    </>
  );
}

function StCard({ s, dex, itemsAll }: { s: Any; dex: Record<string, Mon>; itemsAll: Record<string, Any> }) {
  const items = (s.locators || []).filter((l: Any) => l.kind === "item");
  const r = rarity(s);
  const mons: Mon[] = (s.pokemon || []).map((id: string) => dex[id]).filter(Boolean);
  const sum = (s.summons || []).filter((m: Any) => dex[m.p]);
  return (
    <Link className={`st-card c-${s.cat || "other"}`} to={`/structure/${encodeURIComponent(s.id)}`}>
      <Ic n={catIcon(s.cat)} className="st-ico" />
      <div className="row" style={{ gap: 6 }}><span className="chip"><Ic n={catIcon(s.cat)} /> {catName(s.cat)}</span>{s.dim && s.dim !== "overworld" && <span className="chip red">{t(s.dim)}</span>}</div>
      <h3>{loc(s)}</h3>
      <div className="row" style={{ gap: 8, fontSize: ".8rem" }}><span className="muted mono">{nsLabel(s.ns)}</span>{r > 0 && <><span className="spacer" /><RarityDots r={r} /></>}</div>
      {sum.length > 0 && (
        <div className="st-summon">
          {sum.slice(0, 3).map((m: Any, i: number) => (
            <span key={i} className="ss"><MonImg p={dex[m.p]} alt={dex[m.p].name} /><span><b>{dex[m.p].name}</b><small>{m.items.length ? m.items.map((k: string) => <ItemImg key={k} k={k} it={itemsAll[k.replace(/^cobblemon:/, "")]} />) : <Ic n="sparkles" />}</small></span></span>
          ))}
          <span className="st-summon-tag"><Ic n="sparkles" /> {tr("Altar", "Altar")}</span>
        </div>
      )}
      {mons.length > 0 && <div className="mons">{mons.slice(0, 8).map((d) => <MonImg key={d.id} p={d} alt={d.name} />)}{mons.length > 8 && <small className="muted" style={{ alignSelf: "center", marginLeft: 10 }}>+{mons.length - 8}</small>}</div>}
      {items.length ? <div className="chips">{items.slice(0, 3).map((l: Any, i: number) => <span key={i} className="chip warn"><Ic n="radar" /> {loc(l)}</span>)}</div>
        : (s.locators || []).length ? <div className="chips"><span className="chip green"><Ic n="scroll" /> {t("cartographer")}</span></div> : null}
    </Link>
  );
}

// ---------------------------------------------------------------- detalhe
const Recipe = ({ ctx, recipe, item }: { ctx: Ctx; recipe: Any; item: string }) =>
  recipe ? <details className="recipe-drop" open><summary><Ic n="grid" /> {t("recipe")}</summary><CraftGui ctx={ctx} r={recipe} resultKey={item} /></details> : null;

/** Card "Invocação": Pokémon do altar + itens necessários. Usado também na página do Pokémon. */
export function SummonCard({ ctx, s, only, title = true }: { ctx: Ctx; s: Any; only?: string; title?: boolean }) {
  const list = (s.summons || []).filter((m: Any) => ctx.dex?.[m.p] && (!only || m.p === only));
  if (!list.length) return null;
  const body = list.map((m: Any, i: number) => {
    const d = ctx.dex![m.p];
    return (
      <div key={i} className="summon" style={tcVar(d.types[0])}>
        <Link className="summon-mon" to={`/pokemon/${d.id}`}><MonImg p={d} alt={d.name} /><b>{d.name}</b><span className="types"><Types list={d.types} link={false} /></span></Link>
        <div className="summon-body">
          <div className="summon-steps">
            {m.items.length > 0 && <div className="step"><span className="n">1</span><div><small>{tr("Itens necessários", "Required items")}</small><div className="chips">{m.items.map((k: string) => <ItemChip key={k} ctx={ctx} x={k} className="chip item big" />)}</div></div></div>}
            <div className="step"><span className="n">{m.items.length ? 2 : 1}</span><div><small>{tr("Onde usar", "Where to use")}</small><div><Ic n="sparkles" /> {EN ? m.blockEn || m.blockName || prettyId(m.block) : m.blockName || prettyId(m.block)}{m.anchor && <> <span className="muted">· {tr("precisa do bloco Summon Anchor embaixo", "needs a Summon Anchor block below")}</span></>}</div></div></div>
            {m.lv && <div className="step"><span className="n"><Ic n="chart" /></span><div><small>{tr("Nível ao aparecer", "Level when summoned")}</small><div><b>{t("lv")} {m.lv}</b></div></div></div>}
          </div>
          <p className="summon-how">{(EN ? m.noteEn : m.note) || tr("Clique com o botão direito no altar segurando o item para invocar o Pokémon.", "Right-click the altar while holding the item to summon the Pokémon.")}</p>
        </div>
      </div>
    );
  });
  if (!title) return <div className="summons">{body}</div>;
  return (
    <div className="card summon-card" style={{ gridColumn: "1/-1" }}>
      <div className="card-title"><Ic n="sparkles" /><h2>{tr("Invocação no altar", "Altar summoning")}</h2><span className="spacer" /><span className="chip violet">{tr("não nasce sozinho", "doesn't spawn naturally")}</span></div>
      <p className="muted" style={{ margin: "-4px 0 14px" }}>{tr("Nesta estrutura o Pokémon não nasce sozinho: você invoca ele no altar com os itens abaixo.", "Here the Pokémon doesn't spawn on its own: you summon it at the altar with the items below.")}</p>
      <div className="summons">{body}</div>
    </div>
  );
}

export function StructureDetail() {
  const { id = "" } = useParams();
  const { data, error } = useAsync(() => Promise.all([structById(), getItems(), getBiomes(), getSpawns(), dexById()]), [id]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  const [byId, items, biomes, spawns, dex] = data;
  const s = byId[id];
  if (!s) return <ErrorBox error={new Error(tr("Estrutura não encontrada.", "Structure not found."))} />;
  const ctx: Ctx = { items, biomes, dex, structures: byId };
  const r = rarity(s);
  const rules = spawns.filter((x) => (x.str || []).some((st: string) => st.replace(/^#/, "") === s.id) && dex[x.p]);
  const monIds = [...new Set([...(s.pokemon || []), ...rules.map((x) => x.p)])].filter((m) => dex[m]) as string[];
  const cmd = `/locate structure ${s.id}`;

  return (
    <>
      <Crumbs items={[[t("n_structures"), "/structures"], [catName(s.cat), `/structures?cat=${s.cat || "other"}`], [loc(s)]]} />
      <header className="page-head"><div>
        <div className="eyebrow"><Ic n={catIcon(s.cat)} /> {catName(s.cat)}</div>
        <h1>{loc(s)}</h1>
        <div className="row" style={{ marginTop: 10 }}>
          <span className="chip"><Ic n="globe" /> {t(s.dim || "overworld")}</span>
          <span className="chip">{nsLabel(s.ns)}</span>
          {r > 0 && <span className="chip">{t("rarity_lbl")} <RarityDots r={r} /></span>}
          {monIds.length > 0 && <span className="chip green">{monIds.length} Pokémon</span>}
          {(s.summons || []).length > 0 && <span className="chip violet"><Ic n="sparkles" /> {tr("Altar de invocação", "Summoning altar")}</span>}
        </div>
      </div></header>

      <div className="grid cols-2">
        <div className="card" style={{ gridColumn: "1/-1" }}>
          <div className="card-title"><Ic n="compass" className="compass" /><h2>{t("how_locate")}</h2></div>
          <div className="grid cols-2">
            {(s.locators || []).map((l: Any, i: number) => {
              if (l.kind === "item") return (
                <div key={i} className="locator"><div className="ico"><Ic n="radar" /></div><div>
                  <h4><ItemName ctx={ctx} id={l.item} /> <span className="chip warn" style={{ marginLeft: 6 }}>{t("locator_item")}</span></h4>
                  {loc(l, "desc") && <p style={{ margin: "0 0 6px" }}>{loc(l, "desc")}</p>}
                  <p className="muted" style={{ margin: 0, fontSize: ".88rem" }}>{t("locator_item_how")}</p>
                  <Recipe ctx={ctx} recipe={l.recipe} item={l.item} />
                </div></div>
              );
              if (l.kind === "trade") return (
                <div key={i} className="locator map"><div className="ico"><Ic n="scroll" /></div><div>
                  <h4>{t("cartographer")}</h4>
                  <Html as="p" h={t("cartographer_how", { v: `<b>${prettyId(l.source).replace(/</g, "&lt;")}</b>` })} />
                  {l.cost?.length > 0 && <div className="chips"><span className="sub muted" style={{ fontSize: ".78rem" }}>{t("pays")}:</span> {join(l.cost.map((c: string) => <ItemChip ctx={ctx} x={c} />))}</div>}
                </div></div>
              );
              if (l.kind === "loot") return (
                <div key={i} className="locator map"><div className="ico"><Ic n="chest" /></div><div>
                  <h4>{t("chest_map")}</h4><Html as="p" h={t("chest_map_how", { s: `<span class="mono">${String(l.source).replace(/</g, "&lt;")}</span>` })} />
                </div></div>
              );
              return null;
            })}
            <div className="locator cmd"><div className="ico"><Ic n="terminal" /></div><div>
              <h4>{t("cmd")}</h4><p className="muted" style={{ margin: "0 0 8px", fontSize: ".88rem" }}>{t("cmd_how")}</p>
              <div className="cmdline"><code>{cmd}</code><button className="btn sm" onClick={() => copyText(cmd)}><Ic n="copy" /> {t("copy")}</button></div>
            </div></div>
          </div>
        </div>

        <SummonCard ctx={ctx} s={s} />

        {monIds.length > 0 && (
          <div className="card" style={{ gridColumn: "1/-1" }}>
            <div className="card-title"><Ic n="dex" /><h2>{t("spawns_here")}</h2><span className="spacer" /><span className="count"><b>{monIds.length}</b></span></div>
            <div className="spawn-list">{monIds.map((m) => <SpawnCard key={m} ctx={ctx} d={dex[m]} rules={rules.filter((x) => x.p === m)} max={2} empty={t("only_spawn_rule")} />)}</div>
          </div>
        )}

        <div className="card">
          <div className="card-title"><Ic n="map" /><h2>{t("where_gen")}</h2></div>
          {(s.biomes || []).length ? <>
            <div className="chips">{join(s.biomes.slice(0, 60).map((b: string) => { const raw = b.includes(":") ? b : `minecraft:${b}`; return <Link className="chip" to={`/spawns?biome=${encodeURIComponent(raw)}`}>{biomeName(ctx, raw)}</Link>; }))}</div>
            {s.biomes.length > 60 && <p className="muted">+{s.biomes.length - 60}</p>}
          </> : <p className="muted">{t("st_none_biome")}</p>}
          {s.biomeTag && <p className="muted mono" style={{ margin: "12px 0 0", fontSize: ".8rem" }}>#{s.biomeTag}</p>}
        </div>

        <div className="card">
          <div className="card-title"><Ic n="info" /><h2>{t("tech")}</h2></div>
          <dl className="kv">
            <dt>{t("st_id")}</dt><dd className="mono">{s.id}</dd>
            {s.spacing && <><dt>{t("spacing")}</dt><dd>~{num(s.spacing)} {t("chunks")} <small className="muted">({num(s.spacing * 16)} {t("blocks")})</small></dd></>}
            {s.separation && <><dt>{tr("Separação mínima", "Minimum separation")}</dt><dd>{num(s.separation)} {t("chunks")}</dd></>}
            {s.frequency != null && s.frequency < 1 && <><dt>{t("frequency")}</dt><dd>{num(s.frequency * 100)}%</dd></>}
            {s.type && <><dt>{t("st_type")}</dt><dd>{prettyId(s.type)}</dd></>}
            {s.layer && <><dt>{t("st_ns")}</dt><dd><small>{s.layer.replace(/^(mod|datapack|resourcepack):/, "")}</small></dd></>}
          </dl>
        </div>
      </div>
    </>
  );
}
