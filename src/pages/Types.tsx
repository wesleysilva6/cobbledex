import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { getMisc, getDex, getMoves, getAbilities, useAsync, type Any, type Mon } from "../lib/data";
import { t, tr, loc, EN } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { MonImg, TYPES, typeName, TypeIcon, TypeBadge, useQs, PageHead, tcVar, cssVars, PageLoading, ErrorBox } from "../lib/ui";
import { effectiveness, multClass, multLabel } from "../lib/format";

// habilidades que mudam o dano recebido de um tipo
const ABIL: Record<string, [string, number][]> = {
  levitate: [["ground", 0]], eartheater: [["ground", 0]],
  flashfire: [["fire", 0]], wellbakedbody: [["fire", 0]],
  waterabsorb: [["water", 0]], stormdrain: [["water", 0]], dryskin: [["water", 0], ["fire", 1.25]],
  voltabsorb: [["electric", 0]], lightningrod: [["electric", 0]], motordrive: [["electric", 0]],
  sapsipper: [["grass", 0]],
  thickfat: [["fire", 0.5], ["ice", 0.5]], heatproof: [["fire", 0.5]], waterbubble: [["fire", 0.5]], purifyingsalt: [["ghost", 0.5]],
  fluffy: [["fire", 2]],
  wonderguard: [["*", 0]],
};
const CAT: Record<string, [string, string, string]> = { Physical: ["Físico", "Physical", "sword"], Special: ["Especial", "Special", "spark"], Status: ["Status", "Status", "info"] };

export default function Types() {
  const { data, error } = useAsync(() => Promise.all([getMisc(), getDex(), getMoves(), getAbilities()]));
  if (error) return <ErrorBox error={error} />;
  if (!data) return <PageLoading />;
  return <TypesView misc={data[0]} dex={data[1]} moves={data[2]} abilities={data[3]} />;
}

function TypesView({ misc, dex, moves, abilities }: { misc: Any; dex: Mon[]; moves: Record<string, Any>; abilities: Record<string, Any> }) {
  const qs = useQs();
  const [sel, setSel] = useState<string[]>(() => qs.get("t").split(",").filter((x) => TYPES.includes(x)).slice(0, 2));
  const pickRef = useRef<HTMLDivElement>(null);
  const [hl, setHl] = useState<{ r?: number; c?: number }>({});
  useEffect(() => { qs.set({ t: sel.join(",") }); }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps

  const pre = useMemo(() => {
    const cache: Record<string, Record<string, number>> = {};
    const defOf = (d: string) => (cache[d] ||= effectiveness(misc.typechart, [d]));
    const atk = (a: string, d: string) => defOf(d)[a] ?? 1;
    const impl = dex.filter((d) => d.impl);
    const moveList = Object.entries(moves).filter(([, m]) => m.n > 0).map(([id, m]) => ({ id, ...m }));
    return {
      atk, impl, moveList,
      strongVs: (a: string) => TYPES.filter((d) => atk(a, d) === 2),
      weakVs: (a: string) => TYPES.filter((d) => atk(a, d) === 0.5),
      noVs: (a: string) => TYPES.filter((d) => atk(a, d) === 0),
      takes: (d: string, m: number) => TYPES.filter((a) => atk(a, d) === m),
      monCount: Object.fromEntries(TYPES.map((x) => [x, impl.filter((d) => d.types.includes(x)).length])),
      moveCount: Object.fromEntries(TYPES.map((x) => [x, moveList.filter((m) => m.type === x).length])),
    };
  }, [misc, dex, moves]);

  const pick = (x: string, replace = false) => setSel((s) => (replace ? [x] : s.includes(x) ? s.filter((y) => y !== x) : [...s, x].slice(-2)));
  const jump = (x: string) => { pick(x, true); pickRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const Mini = ({ x, link = true }: { x: string; link?: boolean }) => link
    ? <button className="tmini" style={tcVar(x)} onClick={() => jump(x)}><TypeIcon tp={x} />{typeName(x)}</button>
    : <span className="tmini" style={tcVar(x)}><TypeIcon tp={x} />{typeName(x)}</span>;
  const Minis = ({ arr, empty = "—" }: { arr: string[]; empty?: string }) => (arr.length ? <>{arr.map((x) => <Mini key={x} x={x} />)}</> : <span className="muted">{empty}</span>);

  const hint = sel.length
    ? (sel.length === 1 ? tr("Clique em outro tipo para combinar (tipo duplo).", "Click another type to combine (dual type).") : tr("Clique num tipo escolhido para tirar.", "Click a chosen type to remove it."))
    : tr("Nenhum tipo escolhido: veja o resumo de todos abaixo.", "No type chosen: see the overview of all types below.");

  return (
    <>
      <PageHead title={t("n_types")} lead={tr("Escolha 1 tipo, ou 2 para um Pokémon de tipo duplo, e veja o que ele aguenta, contra o que ele bate forte e como vencê-lo.", "Pick 1 type, or 2 for a dual-type Pokémon, and see what it withstands, what it hits hard and how to beat it.")} eyebrow={tr("Batalha", "Battle")} />
      <div className="tpick-bar"><span className="muted">{hint}</span><span className="spacer" /><button className="btn ghost sm" style={{ visibility: sel.length ? undefined : "hidden" }} onClick={() => setSel([])}><Ic n="x" /> {t("clear")}</button></div>
      <div className="tpick" ref={pickRef}>
        {TYPES.map((x) => {
          const i = sel.indexOf(x);
          return (
            <button key={x} className={`tpick-btn${i >= 0 ? " on" : ""}${sel.length > 0 && i < 0 ? " dim" : ""}`} style={tcVar(x)} onClick={() => pick(x)}>
              <TypeBadge tp={x} /><span>{typeName(x)}</span><b className="ord">{sel.length === 2 && i >= 0 ? i + 1 : ""}</b>
            </button>
          );
        })}
      </div>
      <div key={sel.join()} className="tab-body">
        {sel.length ? <Analysis {...{ sel, misc, pre, abilities, Mini, Minis, jump }} /> : (
          <div className="tcards">{TYPES.map((x) => (
            <article key={x} className="tcard" style={tcVar(x)}>
              <button className="tcard-head" onClick={() => jump(x)}><TypeIcon tp={x} className="ticon big" /><span className="nm">{typeName(x)}<small>{pre.monCount[x]} Pokémon · {pre.moveCount[x]} {tr("golpes", "moves")}</small></span><Ic n="arrow" /></button>
              <div className="tcard-body">
                <div className="tline good"><small><Ic n="sword" /> {tr("Forte contra", "Strong against")}</small><div><Minis arr={pre.strongVs(x)} /></div></div>
                <div className="tline bad"><small><Ic n="shield" /> {tr("Fraco contra", "Weak to")}</small><div><Minis arr={pre.takes(x, 2)} /></div></div>
                <div className="tline"><small>{tr("Resiste", "Resists")}</small><div><Minis arr={pre.takes(x, 0.5)} /></div></div>
                {pre.takes(x, 0).length > 0 && <div className="tline imm"><small>{tr("Imune a", "Immune to")}</small><div><Minis arr={pre.takes(x, 0)} /></div></div>}
              </div>
            </article>
          ))}</div>
        )}
      </div>
      <section className="section">
        <div className="card-title"><Ic n="grid" /><h2>{t("full_chart")}</h2></div><p className="muted">{t("chart_hint")}</p>
        <div className="tc-legend">
          <span><i className="x2" /> 2× {tr("supereficaz", "super effective")}</span><span><i className="x05" /> ½× {tr("pouco eficaz", "not very effective")}</span><span><i className="x0" /> 0× {tr("sem efeito", "no effect")}</span>
        </div>
        <div className="tc-wrap"><table className="tc" onMouseLeave={() => setHl({})}>
          <thead><tr><th className="corner"><span>{tr("Defesa", "Defense")} →</span><span>{tr("Ataque", "Attack")} ↓</span></th>
            {TYPES.map((d, j) => <th key={d} className={`ch${hl.c === j ? " hl" : ""}`} onMouseOver={() => setHl({ c: j })}><button title={typeName(d)} style={tcVar(d)} onClick={() => jump(d)}><TypeIcon tp={d} /></button></th>)}
          </tr></thead>
          <tbody>{TYPES.map((a, i) => (
            <tr key={a} className={hl.r === i ? "hl" : undefined}>
              <th className="rh" onMouseOver={() => setHl({ r: i })}><button style={tcVar(a)} onClick={() => jump(a)}><TypeIcon tp={a} /><span>{typeName(a)}</span></button></th>
              {TYPES.map((d, j) => {
                const m = pre.atk(a, d);
                return <td key={d} className={[multClass(m), hl.c === j ? "hl" : ""].filter(Boolean).join(" ") || undefined} title={`${typeName(a)} → ${typeName(d)}: ${multLabel(m)}`} onMouseOver={() => setHl({ r: i, c: j })}>{m === 1 ? "" : multLabel(m).replace("×", "")}</td>;
              })}
            </tr>
          ))}</tbody>
        </table></div>
      </section>
    </>
  );
}

type Pre = { atk: (a: string, d: string) => number; impl: Mon[]; moveList: Any[]; strongVs: (a: string) => string[]; weakVs: (a: string) => string[]; noVs: (a: string) => string[]; moveCount: Record<string, number> };
function Analysis({ sel, misc, pre, abilities, Mini, Minis, jump }: { sel: string[]; misc: Any; pre: Pre; abilities: Record<string, Any>; Mini: (p: { x: string; link?: boolean }) => ReactNode; Minis: (p: { arr: string[]; empty?: string }) => ReactNode; jump: (x: string) => void }) {
  const eff = effectiveness(misc.typechart, sel);
  const m = (x: string) => eff[x] ?? 1;
  const lanes = (sel.length === 2 ? [4, 2, 1, 0.5, 0.25, 0] : [2, 1, 0.5, 0]).map((mult) => ({ mult, ts: TYPES.filter((x) => m(x) === mult) }));
  const weak = TYPES.filter((x) => m(x) > 1).sort((a, b) => m(b) - m(a)), res = TYPES.filter((x) => m(x) < 1 && m(x) > 0), imm = TYPES.filter((x) => m(x) === 0);
  const cover = TYPES.map((d) => ({ d, best: Math.max(...sel.map((a) => pre.atk(a, d))) }));
  const superHit = cover.filter((c) => c.best === 2);
  const mons = pre.impl.filter((d) => d.types.length === sel.length && sel.every((x) => d.types.includes(x))).sort((a, b) => a.num - b.num);
  const label = sel.map(typeName).join(" / ");
  const laneName: Record<number, string> = { 4: tr("Muito fraco", "Very weak"), 2: tr("Fraco", "Weak"), 1: tr("Normal", "Neutral"), 0.5: tr("Resiste", "Resists"), 0.25: tr("Resiste muito", "Strongly resists"), 0: tr("Imune", "Immune") };
  const abil = Object.entries(ABIL).map(([id, fx]) => ({ id, fx, who: mons.filter((d) => (d.ab || []).includes(id)) })).filter((x) => x.who.length);
  const topMoves = (tp: string) => pre.moveList.filter((mv) => mv.type === tp && mv.pow > 0).sort((a, b) => b.pow - a.pow || (b.acc || 100) - (a.acc || 100)).slice(0, 6);

  return (
    <>
      <section className="t-hero" style={cssVars({ "--t1": `var(--t-${sel[0]})`, "--t2": `var(--t-${sel[1] || sel[0]})` })}>
        <div className="t-hero-icons">{sel.map((x) => <TypeBadge key={x} tp={x} className="xl" />)}</div>
        <div className="t-hero-main">
          <div className="t-hero-name">{sel.map((x) => <span key={x} className="type big" style={tcVar(x)}><TypeIcon tp={x} />{typeName(x)}</span>)}</div>
          <div className="t-tip">
            {weak.length > 0 && <div><small><Ic n="sword" /> {tr("Para vencer, use golpes de", "To beat it, use moves of")}</small><div>{weak.map((x) => <span key={x} style={{ display: "contents" }}><Mini x={x} />{m(x) === 4 && <b className="x4 tip-x">4×</b>}</span>)}</div></div>}
            {(res.length > 0 || imm.length > 0) && <div><small><Ic n="shield" /> {tr("Evite golpes de", "Avoid moves of")}</small><div><Minis arr={[...imm, ...res]} /></div></div>}
          </div>
        </div>
        <div className="t-stats">
          <div className="bad"><b>{weak.length}</b><span>{tr("fraquezas", "weaknesses")}</span></div>
          <div className="good"><b>{res.length}</b><span>{tr("resistências", "resistances")}</span></div>
          <div className="imm"><b>{imm.length}</b><span>{tr("imunidades", "immunities")}</span></div>
          <div className="atk"><b>{superHit.length}</b><span>{tr("tipos que acerta forte", "types hit hard")}</span></div>
        </div>
      </section>

      <div className="t-grid">
        <section className="card">
          <div className="card-title"><Ic n="shield" /><h2>{tr("Recebendo dano", "Taking damage")}</h2><span className="spacer" /><small className="muted">{tr("golpes de cada tipo contra", "moves of each type against")} {label}</small></div>
          <div className="lanes">{lanes.map((l) => (
            <div key={l.mult} className={`lane ${multClass(l.mult) || "x1"}${l.ts.length ? "" : " lane-none"}`}>
              <div className="lane-head"><b>{multLabel(l.mult)}</b><span>{laneName[l.mult]}</span></div>
              <div className="lane-body">{l.ts.length ? l.ts.map((x) => <Mini key={x} x={x} />) : "—"}</div>
            </div>
          ))}</div>
          {abil.length > 0 && (
            <div className="abil-box"><h3><Ic n="spark" /> {tr("Habilidades que mudam isso", "Abilities that change this")}</h3>
              {abil.map(({ id, fx, who }) => (
                <div key={id} className="abil-row">
                  <Link className="abil-name" to={`/ability/${id}`}>{loc(abilities[id]) || id}</Link>
                  <div className="abil-fx">{fx.map(([tp, mult], i) => (
                    <span key={i}>{i > 0 && " · "}{tp === "*" ? tr("só recebe dano de golpes supereficazes", "only takes damage from super effective moves")
                      : <><Mini x={tp} /> <b className={multClass(mult)}>{mult === 1.25 ? "1,25×" : multLabel(mult)}</b> <small className="muted">({tr("era", "was")} {multLabel(m(tp))})</small></>}</span>
                  ))}</div>
                  <div className="abil-mons">{who.slice(0, 8).map((d) => <Link key={d.id} to={`/pokemon/${d.id}`} title={d.name}><MonImg p={d} alt={d.name} /></Link>)}{who.length > 8 && <small className="muted">+{who.length - 8}</small>}</div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-title"><Ic n="sword" /><h2>{tr("Atacando", "Attacking")}</h2></div>
          {sel.map((a) => (
            <div key={a} className="atk-block">
              <h3><TypeBadge tp={a} /><span>{tr("Golpes de", "Moves of")} <b>{typeName(a)}</b></span></h3>
              <div className="atk-row good"><small>2× {tr("supereficaz", "super effective")}</small><div><Minis arr={pre.strongVs(a)} /></div></div>
              <div className="atk-row bad"><small>½× {tr("pouco eficaz", "not very effective")}</small><div><Minis arr={pre.weakVs(a)} /></div></div>
              {pre.noVs(a).length > 0 && <div className="atk-row none"><small>0× {tr("sem efeito", "no effect")}</small><div><Minis arr={pre.noVs(a)} /></div></div>}
            </div>
          ))}
          {sel.length === 2 && (
            <div className="coverage">
              <h3>{tr("Cobertura juntando os dois tipos", "Combined coverage")} <small className="muted">{tr("(melhor golpe contra cada tipo)", "(best move against each type)")}</small></h3>
              <div className="cov-strip">{cover.map((c) => <button key={c.d} className={`cov ${multClass(c.best) || "x1"}`} style={tcVar(c.d)} title={`${typeName(c.d)}: ${multLabel(c.best)}`} onClick={() => jump(c.d)}><TypeIcon tp={c.d} /><b>{multLabel(c.best)}</b></button>)}</div>
              <p className="muted" style={{ margin: "10px 0 0", fontSize: ".86rem" }}>{superHit.length === TYPES.length ? tr("Acerta todos os tipos de forma supereficaz.", "Hits every type super effectively.")
                : <>{tr("Nenhum dos dois acerta forte", "Neither hits hard")}: <Minis arr={cover.filter((c) => c.best < 2).map((c) => c.d)} /></>}</p>
            </div>
          )}
        </section>
      </div>

      <section className="card t-moves">
        <div className="card-title"><Ic n="star" /><h2>{tr("Golpes mais fortes", "Strongest moves")}</h2></div>
        <div className="t-moves-grid">{sel.map((tp) => (
          <div key={tp}><h3><TypeBadge tp={tp} /> {typeName(tp)}</h3>
            <ol className="mv-rank">{topMoves(tp).map((mv) => {
              const c = CAT[mv.cat] || CAT.Status;
              return <li key={mv.id}><Link to={`/move/${mv.id}`}><span className="mv-n">{loc(mv)}</span><span className="mv-cat" title={c[EN ? 1 : 0]}><Ic n={c[2]} />{c[EN ? 1 : 0]}</span><b className="mv-pow">{mv.pow}</b><span className="mv-acc">{mv.acc ? mv.acc + "%" : "—"}</span></Link></li>;
            })}</ol>
            <Link className="btn ghost sm" to={`/moves?type=${tp}`}>{tr("Todos os golpes", "All moves")} ({pre.moveCount[tp]}) <Ic n="arrow" /></Link>
          </div>
        ))}</div>
      </section>

      <section className="card t-mons">
        <div className="card-title"><Ic n="dex" /><h2>{tr("Pokémon", "Pokémon")} {label}</h2><span className="spacer" /><span className="count"><b>{mons.length}</b></span></div>
        {mons.length ? <>
          <div className="mon-strip">{mons.slice(0, 16).map((d) => <Link key={d.id} to={`/pokemon/${d.id}`} title={d.name}><MonImg p={d} alt={d.name} /><span>{d.name}</span></Link>)}</div>
          <Link className="btn primary" to={`/pokedex?type=${sel[0]}${sel[1] ? "&type2=" + sel[1] : "&type2=none"}`} style={{ marginTop: 12 }}>{t("see_n_mon", { n: mons.length })} <Ic n="arrow" /></Link>
        </> : <p className="muted">{tr("Nenhum Pokémon com essa combinação exata de tipos.", "No Pokémon with this exact type combination.")}</p>}
      </section>
    </>
  );

}
