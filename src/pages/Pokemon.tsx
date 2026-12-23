import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { getPokemon, getMisc, getMoves, getAbilities, getItems, getBiomes, dexById, structById, useAsync, type Any, type Ctx } from "../lib/data";
import { t, tr, loc, EN, num } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, Types, TypeChip, dexNum, labelName, STAT_KEYS, statName, STAT_COLORS, expName, prettyId, TYPES, Bucket, CatChip, Crumbs, EmptyBox, tcVar, cssVars, PageLoading, ErrorBox, FALLBACK } from "../lib/ui";
import { Evo, SpawnBlock, ItemName, MoveName, effectiveness, multClass, multLabel, posText, StructureLink, join } from "../lib/format";
import { SummonCard } from "./Structures";
import { useViewer } from "../components/useViewer";
import { CollectionButtons } from "./Home";

const MOVE_GROUPS: [string, [string, string]][] = [
  ["level", ["Por nível", "Level up"]], ["tm", ["TM", "TM"]], ["egg", ["Ovo", "Egg"]], ["tutor", ["Tutor", "Tutor"]], ["evolution", ["Ao evoluir", "On evolution"]],
  ["legacy", ["Legado", "Legacy"]], ["special", ["Especial", "Special"]], ["form_change", ["Troca de forma", "Form change"]],
];
const maxStat = (k: string, b: number) => (k === "hp" ? 2 * b + 204 : Math.floor((2 * b + 99) * 1.1));
const minStat = (k: string, b: number) => (k === "hp" ? 2 * b + 110 : Math.floor((2 * b + 5) * 0.9));

function spawnLevelRange(spawns: Any[]) {
  let lo = Infinity, hi = -Infinity;
  for (const s of spawns) { const [a, b] = String(s.lv).split("-").map(Number); if (a < lo) lo = a; if ((b || a) > hi) hi = b || a; }
  return isFinite(lo) ? `${lo}–${hi}` : "?";
}
function MonNameLink({ ctx, id, raw }: { ctx: Ctx; id: string; raw: string }) {
  const d = ctx.dex?.[id];
  return d ? <><Link to={`/pokemon/${id}`}>{d.name}</Link>{String(raw).includes(" ") && <> <small>({String(raw).split(" ").slice(1).join(" ")})</small></>}</> : <>{raw}</>;
}

export default function Pokemon() {
  const { id = "" } = useParams();
  const { data, error } = useAsync(async () => {
    const [p, misc, moves, abilities, items, biomes, dex, structures] = await Promise.all([
      getPokemon(id), getMisc(), getMoves(), getAbilities(), getItems(), getBiomes(), dexById(), structById().catch(() => ({})),
    ]);
    const chainIds: string[] = [];
    (function walk(n: Any) { chainIds.push(n.id); (n.to || []).forEach(walk); })(p.chain || { id: p.id });
    const chainData = Object.fromEntries(await Promise.all(chainIds.map(async (cid) => [cid, cid === p.id ? p : await getPokemon(cid).catch(() => null)])));
    return { p, misc, abilities, ctx: { dex, moves, items, biomes, structures } as Ctx, chainData };
  }, [id]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  return <MonView key={id} {...data} />;
}

type Props = { p: Any; misc: Any; abilities: Record<string, Any>; ctx: Ctx; chainData: Record<string, Any> };

function MonView({ p, misc, abilities, ctx, chainData }: Props) {
  const dex = ctx.dex!, items = ctx.items!, structures = ctx.structures!;
  const forms = useMemo(() => [{ name: t("default_form"), base: true }, ...(p.forms || [])] as Any[], [p]);
  const looks: Any[] = p.look || [];
  const [formIdx, setFormIdx] = useState(0);
  const [tab, setTab] = useState("resumo");
  const [shiny, setShiny] = useState(false);
  const [female, setFemale] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [still, setStill] = useState(true);
  const tabsRef = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const { viewer, failed } = useViewer(stage);

  const linkedSt = useMemo(() => {
    const ids = new Set<string>(p.spawns.flatMap((s: Any) => s.str || []).map((s: string) => s.replace(/^#/, "")));
    for (const s of Object.values(structures)) if (s.pokemon?.includes(p.id) || s.summons?.some((m: Any) => m.p === p.id)) ids.add(s.id);
    return [...ids].map((sid) => structures[sid]).filter(Boolean);
  }, [p, structures]);

  const f = forms[formIdx];
  const m: Any = f.base ? p : { ...p, ...f, moves: f.moves || p.moves, abilities: f.abilities || p.abilities, stats: f.stats || p.stats, ev: f.ev || p.ev, desc: f.desc || p.desc, descEn: f.descEn || p.descEn, evolutions: f.evolutions?.length ? f.evolutions : p.evolutions, drops: f.drops || p.drops };
  const look = !f.base
    ? looks.find((l) => l.label === f.name) || looks.find((l) => f.aspects?.length && l.a?.join() === f.aspects.join()) || looks[0]
    : (female && looks.find((l) => l.label === "female")) || looks[0];

  useEffect(() => {
    if (!viewer || !look) return;
    let alive = true;
    viewer.show(look, shiny).then(() => { if (alive) setStill(false); });
    return () => { alive = false; };
  }, [viewer, look, shiny]);

  const megaKeys = useMemo(() => {
    if (!f || f.base || !/mega/i.test(f.name)) return [];
    const suf = f.name.toLowerCase().replace(/^.*mega-?/, "");
    const keys = Object.keys(items).filter((k) => {
      const name = k.split(":").pop()!.replace(/_/g, "");
      return name === `${p.id}ite${suf}` || (!suf && name === `${p.id}ite`);
    });
    const seen = new Set<string>();
    return keys.filter((k) => { const n = loc(items[k] || {}).toLowerCase(); if (seen.has(n)) return false; seen.add(n); return true; });
  }, [f, items, p.id]);

  const all = Object.values(dex);
  const prev = all.find((d) => d.num === p.num - 1);
  const next = all.find((d) => d.num === p.num + 1);
  const total = STAT_KEYS.reduce((a, k) => a + (m.stats?.[k] || 0), 0);
  const ratio = p.maleRatio;
  const abil = (m.abilities || []).filter((a: Any, i: number, arr: Any[]) => arr.findIndex((b) => b.id === a.id) === i);
  const goto = (k: string) => { setTab(k); tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const tabsDef: [string, string, string, number?][] = [["resumo", "chart", t("t_summary")], ["spawn", "map", t("t_spawn"), p.spawns.length], ["evo", "dna", t("t_evo")], ["moves", "sword", t("t_moves")], ["extra", "bag", t("t_extra")]];

  return (
    <>
      <div className="row" style={{ marginBottom: 6 }}>
        <Crumbs items={[[t("n_dex"), "/pokedex"], [p.name]]} />
        <span className="spacer" />
        {prev && <Link className="chip" to={`/pokemon/${prev.id}`}><Ic n="left" /> {prev.name}</Link>}
        {next && <Link className="chip" to={`/pokemon/${next.id}`}>{next.name} <Ic n="right" /></Link>}
      </div>
      {!p.implemented && <div className="notice"><Ic n="warn" /><div>{t("unimpl_notice")}</div></div>}
      <section className="hero">
        <div className="stage" ref={stage} style={tcVar(m.types[0])}>
          <span className="hint">{looks.length > 0 && <><Ic n="cube" /> {t("model_3d")}</>}</span>
          <img className="still" hidden={!still && !failed && looks.length > 0} alt={p.name}
            src={p.icon ? `/img/icons/${p.id}.png` : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${p.num}.png`}
            onError={(e) => { const el = e.currentTarget; if (!el.dataset.f) { el.dataset.f = "1"; el.src = FALLBACK; } }} />
          <div className="stage-tools">
            {looks.some((l) => l.s) && <button className={`pill-btn${shiny ? " on" : ""}`} onClick={() => setShiny(!shiny)}><Ic n="sparkles" /> {t("shiny")}</button>}
            {looks.some((l) => l.label === "female") && <button className={`pill-btn${female ? " on" : ""}`} onClick={() => setFemale(!female)}>♀</button>}
            <span className="spacer" />
            {looks.length > 0 && <>
              <button className="pill-btn" title="Play/Pause" onClick={() => setPlaying(viewer?.toggle() ?? playing)}><Ic n={playing ? "pause" : "play"} /></button>
              <button className="pill-btn" title="Reset" onClick={() => viewer?.reset()}><Ic n="rotate" /></button>
            </>}
          </div>
        </div>
        <div className="hero-info">
          <div className="num">{dexNum(p.num)} · {t("gen_n")} {p.gen}</div>
          <h1>{p.name}{formIdx > 0 && <> <small>{f.name}</small></>}</h1>
          <div className="row">
            <Types list={m.types} />{" "}
            {join((m.labels || []).filter(labelName).map((l: string) => <Link className="chip" to={`/pokedex?label=${l}&all=1`}>{labelName(l)}</Link>))}{" "}
            {p.changedBy && <span className="chip warn" title={t("changed_pack_tip")}><Ic n="star" /> {t("changed_pack")}</span>}
          </div>
          <CollectionButtons id={p.id} />
          {megaKeys.length > 0 && <div className="row" style={{ gap: 6 }}><span className="chip violet"><Ic n="mega" /> {t("mega_stone")}</span> {join(megaKeys.map((k) => <ItemName ctx={ctx} id={k} />), " · ")}</div>}
          {loc(m, "desc") && <p className="desc">{loc(m, "desc")}</p>}
          {forms.length > 1 && (
            <div className="forms-box">
              <div className="k"><Ic n="sparkles" /> {tr("Formas", "Forms")} <span className="badge">{forms.length}</span>{forms.some((x) => x.battleOnly) && <><span className="spacer" /><small><Ic n="sword" /> {tr("só em batalha", "battle only")}</small></>}</div>
              <div className="forms">{forms.map((x, i) => <button key={i} className={`${i === formIdx ? "on" : ""}${x.battleOnly ? " battle" : ""}`} onClick={() => setFormIdx(i)}>{x.name}{x.battleOnly && <Ic n="sword" />}</button>)}</div>
            </div>
          )}
          <div className="facts">
            <div className="fact"><div className="k"><Ic n="spark" /> {t("k_ability")}</div><div className="v abil">{abil.length ? abil.map((a: Any) => <Link key={a.id} to={`/ability/${a.id}`}>{loc(abilities[a.id]) || prettyId(a.id)}{a.hidden && <span className="hid">{t("hidden")}</span>}</Link>) : "—"}</div></div>
            <div className="fact"><div className="k"><Ic n="scale" /> {t("height_weight")}</div><div className="v">{num(m.height / 10)} m · {num(m.weight / 10)} kg</div></div>
            <div className="fact"><div className="k"><Ic n="dna" /> {t("gender")}</div><div className="v">{ratio < 0 ? t("genderless") : `♂ ${+(ratio * 100).toFixed(1)}% · ♀ ${+((1 - ratio) * 100).toFixed(1)}%`}</div>{ratio >= 0 && <div className="gender-bar"><i style={{ width: `${ratio * 100}%` }} /></div>}</div>
            <div className="fact"><div className="k"><Ic n="shield" /> {t("catch_rate")}</div><div className="v">{m.catchRate ?? p.catchRate ?? "—"} <small>/ 255</small></div></div>
          </div>
        </div>
      </section>
      <div className="tabs" ref={tabsRef}>
        {tabsDef.map(([k, icon, n, c]) => <button key={k} className={k === tab ? "on" : ""} onClick={() => setTab(k)}><Ic n={icon} /> {n}{c != null && <> <span className="badge">{c}</span></>}</button>)}
      </div>
      <div key={tab + formIdx} className="tab-body">
        {tab === "resumo" && <Resumo {...{ p, m, misc, ctx, total, linkedSt, goto }} />}
        {tab === "spawn" && <SpawnTab p={p} ctx={ctx} linkedSt={linkedSt} />}
        {tab === "evo" && <EvoTab p={p} ctx={ctx} chainData={chainData} />}
        {tab === "moves" && <MovesTab m={m} ctx={ctx} />}
        {tab === "extra" && <ExtraTab p={p} m={m} ctx={ctx} />}
      </div>
    </>
  );
}

function FindCard({ p, ctx, linkedSt }: { p: Any; ctx: Ctx; linkedSt: Any[] }) {
  if (!linkedSt.length) return null;
  const alt = linkedSt.filter((s) => s.summons?.some((m: Any) => m.p === p.id));
  const rest = linkedSt.filter((s) => !alt.includes(s));
  const radar = (s: Any): ReactNode => {
    const ls = (s.locators || []).filter((l: Any) => l.kind === "item");
    return ls.length ? join(ls.map((l: Any) => <span className="chip warn item"><ItemName ctx={ctx} id={l.item} /></span>)) : null;
  };
  return (
    <div className={`card${alt.length ? " summon-card" : ""}`} style={{ gridColumn: "1/-1" }}>
      <div className="card-title"><Ic n={alt.length ? "sparkles" : "compass"} className={alt.length ? undefined : "compass"} /><h2>{alt.length ? tr("Como invocar", "How to summon") : t("find_legendary")}</h2></div>
      {alt.map((s) => (
        <div key={s.id}>
          <div className="summon-where"><Ic n="castle" /> <Link to={`/structure/${encodeURIComponent(s.id)}`}><b>{loc(s)}</b></Link>
            <span className="spacer" />{radar(s) || <code className="mono muted">/locate structure {s.id}</code>}</div>
          <SummonCard ctx={ctx} s={s} only={p.id} title={false} />
        </div>
      ))}
      {rest.length > 0 && <>
        {alt.length ? <h3 className="muted" style={{ fontSize: ".85rem", margin: "16px 0 8px" }}>{t("find_legendary")}</h3> : <p className="muted">{t("st_legend_tip")}</p>}
        <div className="grid cols-2">{rest.map((s) => (
          <div key={s.id} className="locator">
            <div className="ico"><Ic n="castle" /></div>
            <div><h4><Link to={`/structure/${encodeURIComponent(s.id)}`}>{loc(s)}</Link></h4>
              <div className="chips">{radar(s) || <span className="chip">/locate structure {s.id}</span>}</div>
            </div>
          </div>
        ))}</div>
      </>}
    </div>
  );
}

function Resumo({ p, m, misc, ctx, total, linkedSt, goto }: { p: Any; m: Any; misc: Any; ctx: Ctx; total: number; linkedSt: Any[]; goto: (k: string) => void }) {
  const eff = effectiveness(misc.typechart, m.types);
  const groups: [number, string][] = [[4, t("w4")], [2, t("w2")], [0.5, t("w05")], [0.25, t("w025")], [0, t("w0")]];
  const eggNames = EN ? misc.eggGroupsEn || {} : misc.eggGroups || {};
  const dex = ctx.dex!;
  return (
    <div className="grid cols-2">
      <FindCard p={p} ctx={ctx} linkedSt={linkedSt} />
      <div className="card">
        <div className="card-title"><Ic n="chart" /><h2>{t("base_stats")}</h2></div>
        {STAT_KEYS.map((k, i) => { const v = m.stats?.[k] || 0; return <div key={k} className="stat"><span>{statName(k)}</span><b>{v}</b><div className="bar" title={`Lv.100: ${minStat(k, v)}–${maxStat(k, v)}`}><i style={cssVars({ "--w": `${Math.min(100, (v / 200) * 100)}%`, "--sc": STAT_COLORS[i] })} /></div></div>; })}
        <div className="stat total"><span><b>{t("total")}</b></span><b>{total}</b><span /></div>
        <p className="muted" style={{ fontSize: ".8rem", margin: "8px 0 0" }}>{t("stat_hint")}</p>
        {m.ev && <div className="chips" style={{ marginTop: 12 }}><span className="sub muted" style={{ fontSize: ".8rem" }}>{t("ev_yield")}:</span> {STAT_KEYS.some((k) => m.ev[k]) ? join(STAT_KEYS.filter((k) => m.ev[k]).map((k) => <span className="chip green">+{m.ev[k]} {statName(k)}</span>)) : "—"}</div>}
      </div>
      <div className="card">
        <div className="card-title"><Ic n="shield" /><h2>{t("weak_res")}</h2></div>
        {groups.map(([mult, label]) => {
          const ts = Object.keys(eff).filter((tp) => eff[tp] === mult && TYPES.includes(tp));
          return ts.length ? <div key={mult}><h3 style={{ margin: "12px 0 8px", fontSize: ".85rem" }} className="muted">{label}</h3><div className="weak">{ts.map((tp) => <div key={tp}><TypeChip tp={tp} /><span className={multClass(mult)}>{multLabel(mult)}</span></div>)}</div></div> : null;
        })}
        <p className="muted" style={{ fontSize: ".8rem", margin: "12px 0 0" }}>{t("no_abil_note")}</p>
      </div>
      <div className="card">
        <div className="card-title"><Ic n="egg" /><h2>{t("breeding")}</h2></div>
        <dl className="kv">
          <dt>{t("egg_groups")}</dt><dd>{(p.eggGroups || []).map((g: string) => eggNames[g] || prettyId(g)).join(", ") || "—"}</dd>
          <dt>{t("egg_cycles")}</dt><dd>{p.eggCycles ?? "—"}</dd>
          <dt>{t("growth")}</dt><dd>{expName(p.expGroup)}</dd>
          <dt>{t("base_exp")}</dt><dd>{m.baseExp ?? p.baseExp ?? "—"}</dd>
          <dt>{t("base_friend")}</dt><dd>{p.baseFriendship ?? "—"}</dd>
          {(m.riding || p.riding) && <><dt>{t("rideable")}</dt><dd>{t("can_ride")}</dd></>}
        </dl>
      </div>
      <div className="card">
        <div className="card-title"><Ic n="map" /><h2>{t("spawn_summary")}</h2></div>
        {p.spawns.length ? <>
          <div className="chips" style={{ marginBottom: 10 }}>{join([...new Set<string>(p.spawns.map((s: Any) => s.b))].map((b) => <Bucket b={b} />))} <span className="chip">{t("lv")} {spawnLevelRange(p.spawns)}</span></div>
          <div className="chips" style={{ marginBottom: 14 }}>{join([...new Set<string>(p.spawns.map((s: Any) => posText(s.pos)))].map((x) => <span className="chip"><Ic n="pin" />{x}</span>))}</div>
          <button className="btn" onClick={() => goto("spawn")}>{t("see_where")} <Ic n="arrow" /></button>
        </> : <p className="muted">{t("no_spawn")}{p.evolvesFrom && <> {t("evolve_from")} {join(p.evolvesFrom.map((e: Any) => <Link to={`/pokemon/${e.id}`}>{dex[e.id]?.name || e.id}</Link>), ", ")}.</>}</p>}
      </div>
    </div>
  );
}

function SpawnTab({ p, ctx, linkedSt }: { p: Any; ctx: Ctx; linkedSt: Any[] }) {
  if (!p.spawns.length) {
    return (
      <EmptyBox icon="map">
        {t("no_spawn")}
        {p.evolvesFrom && <><br />{t("evolve_from")}: {join(p.evolvesFrom.map((e: Any) => <><Link to={`/pokemon/${e.id}`}>{ctx.dex![e.id]?.name || e.id}</Link> (<Evo ctx={ctx} e={e.evo} />)</>), "; ")}</>}
        {linkedSt.length > 0 && <><br /><br />{join(linkedSt.map((s) => <StructureLink ctx={ctx} id={s.id} />))}</>}
      </EmptyBox>
    );
  }
  return <><p className="muted">{t("spawn_help")}</p><div className="spawn">{p.spawns.map((s: Any, i: number) => <SpawnBlock key={i} ctx={ctx} s={s} />)}</div></>;
}

function EvoTab({ p, ctx, chainData }: { p: Any; ctx: Ctx; chainData: Record<string, Any> }) {
  const dex = ctx.dex!;
  const Node = ({ n }: { n: Any }) => {
    const d = dex[n.id];
    return <Link className={`evo-node${n.id === p.id ? " cur" : ""}`} to={`/pokemon/${n.id}`}>{d && <MonImg p={d} alt={d.name} />}<b>{d?.name || n.id}</b>{d && <small className="muted">{dexNum(d.num)}</small>}</Link>;
  };
  const Branch = ({ n }: { n: Any }): ReactNode => {
    if (!n.to?.length) return <Node n={n} />;
    const parent = chainData[n.id];
    return (
      <div className="evo-step"><Node n={n} /><div className="evo-branch">{n.to.map((c: Any) => {
        const evs = (parent?.evolutions || []).filter((e: Any) => e.resultId === c.id);
        return <div key={c.id} className="evo-step"><span className="evo-arrow"><Ic n="arrow" /><span>{join(evs.map((e: Any) => <Evo ctx={ctx} e={e} />), <><br /><b>{tr("ou", "or")}</b><br /></>)}</span></span><Branch n={c} /></div>;
      })}</div></div>
    );
  };
  const formEvos = (p.forms || []).filter((f: Any) => f.evolutions?.length);
  return (
    <>
      <div className="card"><div className="evo">{p.chain?.to?.length ? <Branch n={p.chain} /> : <p className="muted">{p.name} {t("no_evo")}</p>}</div></div>
      {formEvos.length > 0 && <div className="card section"><h2>{t("form_evos")}</h2>{formEvos.flatMap((f: Any) => f.evolutions.map((e: Any, i: number) => <p key={f.name + i}><b>{f.name}</b> → <MonNameLink ctx={ctx} id={e.resultId} raw={e.result} />: <Evo ctx={ctx} e={e} /></p>))}</div>}
      {(p.evolutions || []).some((e: Any) => e.moves?.length) && <div className="card section"><h2>{t("evo_moves")}</h2>{p.evolutions.filter((e: Any) => e.moves?.length).map((e: Any, i: number) => <p key={i}><MonNameLink ctx={ctx} id={e.resultId} raw={e.result} />: {join(e.moves.map((mv: string) => <MoveName ctx={ctx} id={mv} />), ", ")}</p>)}</div>}
    </>
  );
}

function MovesTab({ m, ctx }: { m: Any; ctx: Ctx }) {
  const groups = MOVE_GROUPS.filter(([k]) => m.moves?.[k]?.length);
  const [g, setG] = useState(groups[0]?.[0]);
  if (!groups.length) return <EmptyBox icon="sword">{t("no_moves")}</EmptyBox>;
  const moves = ctx.moves!;
  const nm = (x: string) => loc(moves[x]) || x;
  const Row = ({ mv, lv }: { mv: string; lv?: number }) => {
    const d = moves[mv] || {};
    return <tr>{lv !== undefined && <td className="num">{lv}</td>}<td><MoveName ctx={ctx} id={mv} /></td><td>{d.type && <TypeChip tp={d.type} />}</td><td><CatChip c={d.cat} /></td><td className="num">{d.pow ?? "—"}</td><td className="num">{d.acc ?? "—"}</td><td className="num">{d.pp ?? "—"}</td></tr>;
  };
  const k = groups.some(([x]) => x === g) ? g : groups[0][0];
  return (
    <>
      <div className="seg wrap" style={{ marginBottom: 12 }}>{groups.map(([key, n]) => <button key={key} className={key === k ? "on" : ""} onClick={() => setG(key)}>{n[EN ? 1 : 0]} <span className="badge">{m.moves[key].length}</span></button>)}</div>
      <div className="table-wrap"><table>
        <thead><tr>{k === "level" && <th className="num">{t("lv")}</th>}<th>{t("move")}</th><th>{t("type")}</th><th>{t("category")}</th><th className="num">{t("power")}</th><th className="num">{t("accuracy")}</th><th className="num">PP</th></tr></thead>
        <tbody>{k === "level"
          ? m.moves.level.map(([lv, mv]: [number, string], i: number) => <Row key={i} mv={mv} lv={lv} />)
          : [...m.moves[k]].sort((a: string, b: string) => nm(a).localeCompare(nm(b))).map((mv: string) => <Row key={mv} mv={mv} />)}</tbody>
      </table></div>
    </>
  );
}

function ExtraTab({ p, m, ctx }: { p: Any; m: Any; ctx: Ctx }) {
  const drops = m.drops || p.drops;
  const b = p.behaviour || {};
  const yes = (v: unknown) => (v ? t("yes") : t("no"));
  return (
    <div className="grid cols-2">
      <div className="card"><div className="card-title"><Ic n="bag" /><h2>{t("drops")}</h2></div>
        {drops?.entries?.length ? <>
          <p className="muted">{t("up_to_drops", { n: drops.amount ?? "?" })}</p>
          <div className="table-wrap"><table><thead><tr><th>Item</th><th>{t("quantity")}</th><th className="num">{t("chance")}</th></tr></thead><tbody>
            {drops.entries.map((d: Any, i: number) => <tr key={i}><td><ItemName ctx={ctx} id={d.item} /></td><td>{d.quantityRange || "1"}</td><td className="num">{d.percentage != null ? d.percentage + "%" : "—"}</td></tr>)}
          </tbody></table></div>
        </> : <p className="muted">{t("no_drops")}</p>}
      </div>
      <div className="card"><div className="card-title"><Ic n="leaf" /><h2>{t("behaviour")}</h2></div>
        <dl className="kv">
          <dt>{t("sleeps")}</dt><dd>{yes(b.canSleep)}{b.sleepTimes && <> <small>({b.sleepTimes.join(", ")})</small></>}</dd>
          <dt>{t("flies")}</dt><dd>{yes(b.canFly)}</dd>
          <dt>{t("swims")}</dt><dd>{b.canSwim === undefined ? t("yes") : yes(b.canSwim)}{b.breatheUnderwater && ` · ${t("breathes_water")}`}</dd>
          {b.canWalkOnWater && <><dt>{t("walks_water")}</dt><dd>{t("yes")}</dd></>}
          {b.canWalkOnLava && <><dt>{t("walks_lava")}</dt><dd>{t("yes")}</dd></>}
          {b.avoidsLand && <><dt>{t("avoids_land")}</dt><dd>{t("yes")}</dd></>}
          {b.herdMax && <><dt>{t("herd")}</dt><dd>{t("up_to")} {b.herdMax}</dd></>}
          {b.defendsOwner && <><dt>{t("defends")}</dt><dd>{t("yes")}</dd></>}
        </dl>
      </div>
    </div>
  );
}
