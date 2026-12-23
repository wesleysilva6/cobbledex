// Roleta: sorteia Pokémon, itens, elementos, naturezas, treinadores da Arena ou uma lista própria.
// O sorteio usa crypto.getRandomValues (uniforme); a roda só anima até o resultado já escolhido.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { tr, EN } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { PageHead, ErrorBox, Select, Switch, TYPES, typeName, TypeBadge, TypeChip, iconSrc, itemSrc, norm, copyText, useQs, STAT_SHORT, type Opt } from "../lib/ui";
import { typeSvg } from "../lib/typeicons";
import { useAsync, getDex, getItems, getMisc, type Mon, type Any } from "../lib/data";

type Mode = "pokemon" | "item" | "type" | "nature" | "trainer" | "custom";
type Entry = { key: string; label: string; color: string; img?: string; pixel?: boolean; round?: boolean; tp?: string; types?: string[]; sub?: string; link?: string };
type Hist = { mode: Mode; e: Entry; at: number };

const MODES: [Mode, string, string, string][] = [
  ["pokemon", "dex", "Pokémon", "Pokémon"],
  ["item", "bag", "Itens", "Items"],
  ["type", "flame", "Elementos", "Types"],
  ["nature", "leaf", "Naturezas", "Natures"],
  ["trainer", "users", "Treinadores", "Trainers"],
  ["custom", "edit", "Personalizada", "Custom"],
];
const MAX = 24; // fatias visíveis; com mais opções a roda mostra uma amostra que inclui o sorteado
const PALETTE = ["#ff5a4e", "#f7c548", "#2fc4a5", "#5aa3ff", "#a66bff", "#ff7eb6", "#ff9a4d", "#6fcf5a"];
const LEGEND = ["legendary", "mythical", "restricted", "ultra_beast", "paradox"];
const GROUPS: Record<string, [string, string, (p: Mon) => boolean]> = {
  all: ["Todos", "All", () => true],
  nolegend: ["Sem lendários e míticos", "No legendaries/mythicals", (p) => !p.labels?.some((l) => LEGEND.includes(l))],
  legend: ["Só lendários e míticos", "Only legendaries/mythicals", (p) => !!p.labels?.some((l) => LEGEND.includes(l))],
  starter: ["Só iniciais", "Only starters", (p) => !!p.labels?.includes("starter")],
  baby: ["Só bebês", "Only babies", (p) => !!p.labels?.includes("baby")],
  fossil: ["Só fósseis", "Only fossils", (p) => !!p.labels?.includes("fossil")],
};
const MODS: Record<string, string> = { all: "", cobblemon: "Cobblemon", cobblecuisine: "CobbleCuisine", mega_showdown: "Mega Showdown", lumymon: "LumyMon", zamega: "ZA Mega", legendarymonuments: "Legendary Monuments" };
const STAT_IDX: Record<string, number> = { atk: 1, def: 2, spa: 3, spd: 4, spe: 5 };
const PRESETS: [string, string, string][] = [
  ["Cara ou coroa", "Heads or tails", tr("Cara\nCoroa", "Heads\nTails")],
  ["Sim ou não", "Yes or no", tr("Sim\nNão", "Yes\nNo")],
  ["Dado", "Die", "1\n2\n3\n4\n5\n6"],
];
const CUSTOM_KEY = "cobbledex.wheel.custom";
const SOUND_KEY = "cobbledex.wheel.sound";

// ------------------------------------------------------------- sorteio e som
/** Inteiro uniforme em [0, n) com rejeição (sem viés de módulo). */
function rnd(n: number) {
  const a = new Uint32Array(1);
  const lim = Math.floor(0x100000000 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}
function shuffled<T>(xs: T[]) { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const sampleOf = (xs: Entry[], keep?: Entry) => {
  if (xs.length <= MAX) return xs;
  const rest = shuffled(keep ? xs.filter((x) => x !== keep) : xs).slice(0, keep ? MAX - 1 : MAX);
  if (keep) rest.splice(rnd(rest.length + 1), 0, keep);
  return rest;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let actx: AudioContext | null = null;
function beep(freq: number, dur: number, vol: number, type: OscillatorType = "triangle") {
  if (!actx) return;
  const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(actx.destination); o.start(t); o.stop(t + dur);
}
const ding = () => { beep(880, 0.4, 0.12); setTimeout(() => beep(1320, 0.5, 0.1), 110); };

// ------------------------------------------------------------- página
export default function Wheel() {
  const qs = useQs();
  const mode = (MODES.some(([m]) => m === qs.get("m")) ? qs.get("m") : "pokemon") as Mode;
  const setMode = (m: Mode) => qs.set({ m: m === "pokemon" ? null : m });

  // dados só do modo atual (o "mode" junto evita mostrar dados do modo anterior enquanto carrega)
  const src = useAsync<{ mode: Mode; data: Any }>(async () => ({
    mode,
    data: mode === "pokemon" ? await getDex()
      : mode === "item" ? await getItems()
      : mode === "nature" ? (await getMisc()).natures
      : mode === "trainer" ? await import("../arena/api").then((m) => m.listTrainers())
      : null,
  }), [mode]);
  const data = src.data?.mode === mode ? src.data.data : undefined;
  const ready = mode === "type" || mode === "custom" || data !== undefined;

  // filtros
  const [ptype, setPtype] = useState("");
  const [gen, setGen] = useState("");
  const [group, setGroup] = useState("all");
  const [mod, setMod] = useState("all");
  const [iq, setIq] = useState("");
  const [offTypes, setOffTypes] = useState<string[]>([]);
  const [offTrainers, setOffTrainers] = useState<string[]>([]);
  const [custom, setCustom] = useState(() => localStorage.getItem(CUSTOM_KEY) ?? tr("Pizza\nHambúrguer\nSushi\nAçaí", "Pizza\nBurger\nSushi\nTacos"));
  useEffect(() => { localStorage.setItem(CUSTOM_KEY, custom); }, [custom]);

  const pool = useMemo<Entry[]>(() => {
    if (mode === "type") return TYPES.filter((tp) => !offTypes.includes(tp)).map((tp) => ({ key: tp, label: typeName(tp), color: `var(--t-${tp})`, tp, link: "/types" }));
    if (mode === "custom") return custom.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 200).map((s, i) => ({ key: `${i}:${s}`, label: s, color: PALETTE[i % PALETTE.length] }));
    if (!data) return [];
    if (mode === "pokemon") {
      const ok = GROUPS[group]?.[2] || (() => true);
      return (data as Mon[]).filter((p) => p.impl && (!ptype || p.types.includes(ptype)) && (!gen || p.gen === +gen) && ok(p))
        .map((p) => ({ key: p.id, label: p.name, color: `var(--t-${p.types[0]})`, img: iconSrc(p), pixel: !p.icon, types: p.types, link: `/pokemon/${p.id}` }));
    }
    if (mode === "item") {
      const n = norm(iq);
      return Object.entries(data as Record<string, Any>)
        .filter(([k, it]) => (mod === "all" || (it.mod || "cobblemon") === mod) && (!n || norm(it.name).includes(n) || norm(it.en).includes(n) || norm(k).includes(n)))
        .map(([k, it], i) => ({ key: k, label: (EN ? it.en : it.name) || k, color: PALETTE[i % PALETTE.length], img: itemSrc(k, it) || undefined, pixel: true, link: `/item/${k}` }));
    }
    if (mode === "nature") {
      return (data as Any[]).map((n, i) => ({
        key: n.id, label: EN ? n.en : n.name, color: PALETTE[i % PALETTE.length], link: "/natures",
        sub: n.plus ? `+${STAT_SHORT[STAT_IDX[n.plus]]} −${STAT_SHORT[STAT_IDX[n.minus]]}` : tr("neutra", "neutral"),
      }));
    }
    return (data as Any[]).filter((t) => t.active && !offTrainers.includes(t.id))
      .map((t) => ({ key: t.id, label: t.name, color: `var(--t-${t.types[0] || "normal"})`, img: t.photo_url || undefined, round: true, types: t.types, link: `/trainer/${t.id}` }));
  }, [mode, data, ptype, gen, group, mod, iq, offTypes, offTrainers, custom]);

  // opções
  const [qty, setQty] = useState("1");
  const [noRepeat, setNoRepeat] = useState(false);
  const [removed, setRemoved] = useState<Record<string, string[]>>({});
  const [sound, setSound] = useState(() => localStorage.getItem(SOUND_KEY) !== "0");
  useEffect(() => { localStorage.setItem(SOUND_KEY, sound ? "1" : "0"); }, [sound]);
  const out = useMemo(() => removed[mode] || [], [removed, mode]);
  const avail = useMemo(() => (noRepeat ? pool.filter((e) => !out.includes(e.key)) : pool), [pool, noRepeat, out]);

  // roda
  const [shown, setShown] = useState<Entry[]>([]);
  const [rot, setRot] = useState(0);
  const [dur, setDur] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [win, setWin] = useState<string | null>(null);
  const [batch, setBatch] = useState<Entry[]>([]);
  const [hist, setHist] = useState<Hist[]>([]);
  const rotRef = useRef(0);
  const busy = useRef(false); // trava contra clique duplo (o estado "spinning" só muda no próximo render)
  const svgRef = useRef<SVGGElement>(null);
  const shownRef = useRef<Entry[]>([]);
  shownRef.current = shown;

  useEffect(() => { if (!spinning) { setShown(sampleOf(avail)); setWin(null); } }, [avail]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setBatch([]); }, [mode]);

  // "tic" a cada fatia que passa pelo ponteiro
  useEffect(() => {
    if (!spinning || !sound) return;
    let raf = 0, prev: number | null = null, acc = 0, last = -1, lastT = 0;
    const loop = (now: number) => {
      const el = svgRef.current;
      if (el) {
        const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
        const ang = (Math.atan2(m.b, m.a) * 180) / Math.PI;
        if (prev !== null) acc += ((ang - prev + 540) % 360) - 180;
        prev = ang;
        const seg = 360 / Math.max(1, shownRef.current.length);
        const idx = Math.floor(acc / seg);
        if (idx !== last) { if (last !== -1 && now - lastT > 28) { beep(1500, 0.03, 0.05); lastT = now; } last = idx; }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [spinning, sound]);

  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  async function spinTo(disp: Entry[], w: Entry, secs: number) {
    setWin(null);
    setShown(disp);
    await sleep(40); // deixa o React desenhar as fatias novas antes de girar
    const a = 360 / disp.length;
    const idx = disp.indexOf(w);
    const target = -(idx + 0.5) * a + (Math.random() - 0.5) * a * 0.7; // posição dentro da fatia é só visual
    const base = rotRef.current;
    const turns = reduce ? 1 : Math.max(3, Math.round(secs * 1.3));
    const next = base + turns * 360 + ((((target - base) % 360) + 360) % 360);
    rotRef.current = next;
    setDur(reduce ? 0.8 : secs);
    setRot(next);
    await sleep((reduce ? 0.8 : secs) * 1000 + 60);
    setWin(w.key);
  }

  async function go() {
    if (busy.current || !avail.length) return;
    busy.current = true;
    if (sound) { actx ||= new AudioContext(); if (actx.state === "suspended") actx.resume(); }
    setSpinning(true);
    setBatch([]);
    const picked: Entry[] = [];
    const n = Math.min(+qty, avail.length);
    for (let k = 0; k < n; k++) {
      const left = avail.filter((e) => !picked.includes(e));
      if (!left.length) break;
      const w = left[rnd(left.length)];
      await spinTo(sampleOf(left, w), w, k === 0 ? 4.6 : 2.6);
      picked.push(w);
      setBatch([...picked]);
      setHist((h) => [{ mode, e: w, at: Date.now() }, ...h].slice(0, 30));
      if (sound) ding();
      if (k < n - 1) await sleep(900);
    }
    if (noRepeat) setRemoved((r) => ({ ...r, [mode]: [...(r[mode] || []), ...picked.map((e) => e.key)] }));
    busy.current = false;
    setSpinning(false);
  }

  const gens: Opt[] = [{ value: "", label: tr("Todas as gerações", "All generations") }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => ({ value: String(g), label: `${tr("Geração", "Generation")} ${g}` }))];
  const typesOpt: Opt[] = [{ value: "", label: tr("Qualquer elemento", "Any type") }, ...TYPES.map((tp) => ({ value: tp, label: typeName(tp), color: `var(--t-${tp})` }))];
  const toggle = (xs: string[], x: string) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
  const team = batch.filter((e) => e.types && mode === "pokemon").map((e) => e.key);

  return (
    <>
      <PageHead title={tr("Roleta", "Wheel")} eyebrow={tr("Diversão", "Fun")}
        lead={tr("Sorteie Pokémon, itens, elementos, naturezas, treinadores da Arena ou uma lista sua. O resultado é sorteado de forma justa antes da roda girar.", "Draw Pokémon, items, types, natures, Arena trainers or your own list. The result is drawn fairly before the wheel spins.")}
        right={<button className="btn" onClick={() => setSound(!sound)} aria-pressed={sound}><Ic n={sound ? "sound" : "mute"} /> {sound ? tr("Som ligado", "Sound on") : tr("Som desligado", "Sound off")}</button>} />

      <div className="seg wrap wheel-modes">
        {MODES.map(([m, icon, pt, en]) => <button key={m} className={mode === m ? "on" : ""} disabled={spinning} onClick={() => setMode(m)}><Ic n={icon} /> {tr(pt, en)}</button>)}
      </div>

      {src.error && mode !== "type" && mode !== "custom" ? <ErrorBox error={src.error} /> : (
        <div className="wheel-layout">
          <section className="card wheel-card">
            <div className={`wheel-box${spinning ? " spinning" : ""}`}>
              <span className="wheel-pointer" aria-hidden="true" />
              <WheelSvg entries={shown} rot={rot} dur={dur} win={win} svgRef={svgRef} onClick={go} />
              <button className="wheel-hub" onClick={go} disabled={spinning || !avail.length} aria-label={tr("Girar", "Spin")}><Ic n="ball" /></button>
            </div>
            <div className="wheel-actions">
              <button className="btn primary wheel-go" onClick={go} disabled={spinning || !avail.length || !ready}>
                <Ic n="wheel" /> {spinning ? tr("Girando…", "Spinning…") : +qty > 1 ? tr(`Sortear ${qty}`, `Draw ${qty}`) : tr("Girar a roleta", "Spin the wheel")}
              </button>
              <small className="muted">
                {!ready ? tr("Carregando…", "Loading…")
                  : avail.length > MAX ? tr(`${avail.length} opções · a roda mostra ${MAX} de cada vez`, `${avail.length} options · the wheel shows ${MAX} at a time`)
                  : tr(`${avail.length} opção(ões) na roleta`, `${avail.length} option(s) on the wheel`)}
              </small>
            </div>
          </section>

          <div className="wheel-side">
            <section className="card wheel-result" aria-live="polite">
              <div className="card-title"><Ic n="sparkles" /><h2>{tr("Resultado", "Result")}</h2><span className="spacer" />
                {batch.length > 0 && !spinning && <button className="btn ghost sm" onClick={() => copyText(batch.map((e) => e.label).join(", "))}><Ic n="copy" /> {tr("Copiar", "Copy")}</button>}
              </div>
              {!batch.length
                ? <p className="muted">{spinning ? tr("Girando…", "Spinning…") : tr("Gire a roleta para sortear.", "Spin the wheel to draw.")}</p>
                : <div className={`wr-list${batch.length > 1 ? " many" : ""}`}>{batch.map((e, i) => <ResultCard key={e.key} e={e} n={batch.length > 1 ? i + 1 : 0} />)}</div>}
              {team.length > 1 && !spinning && <Link className="btn sm" to={`/team?t=${team.join(",")}`} style={{ marginTop: 12 }}><Ic n="ball" /> {tr("Abrir no Montador de time", "Open in Team builder")}</Link>}
            </section>

            <fieldset className="card wheel-opts" disabled={spinning}>
              <div className="card-title"><Ic n="grid" /><h2>{tr("Opções", "Options")}</h2></div>
              {mode === "pokemon" && <div className="wo-grid">
                <Select value={ptype} onChange={setPtype} options={typesOpt} ariaLabel={tr("Elemento", "Type")} />
                <Select value={gen} onChange={setGen} options={gens} ariaLabel={tr("Geração", "Generation")} />
                <Select value={group} onChange={setGroup} options={Object.entries(GROUPS).map(([k, v]) => ({ value: k, label: tr(v[0], v[1]) }))} ariaLabel={tr("Grupo", "Group")} />
              </div>}
              {mode === "item" && <div className="wo-grid">
                <Select value={mod} onChange={setMod} options={Object.entries(MODS).map(([k, v]) => ({ value: k, label: v || tr("Todos os mods", "All mods") }))} ariaLabel="Mod" />
                <input className="input" value={iq} onChange={(e) => setIq(e.target.value)} placeholder={tr("Nome contém… (ex.: ball, mint, berry)", "Name contains… (e.g. ball, mint, berry)")} />
              </div>}
              {mode === "type" && <div className="wo-chips">
                {TYPES.map((tp) => <button key={tp} className={`wo-chip${offTypes.includes(tp) ? " off" : ""}`} style={{ "--tc": `var(--t-${tp})` } as CSSProperties} onClick={() => setOffTypes(toggle(offTypes, tp))}><TypeBadge tp={tp} /> {typeName(tp)}</button>)}
              </div>}
              {mode === "trainer" && (data ? <div className="wo-chips">
                {(data as Any[]).filter((t) => t.active).map((t) => <button key={t.id} className={`wo-chip${offTrainers.includes(t.id) ? " off" : ""}`} style={{ "--tc": `var(--t-${t.types[0] || "normal"})` } as CSSProperties} onClick={() => setOffTrainers(toggle(offTrainers, t.id))}>{t.name}</button>)}
              </div> : <p className="muted">{tr("Carregando treinadores…", "Loading trainers…")}</p>)}
              {mode === "custom" && <>
                <textarea className="input wo-text" rows={7} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={tr("Uma opção por linha", "One option per line")} />
                <div className="wo-presets"><small className="muted">{tr("Prontas:", "Presets:")}</small>
                  {PRESETS.map(([pt, en, v]) => <button key={pt} className="btn ghost sm" onClick={() => setCustom(v)}>{tr(pt, en)}</button>)}
                </div>
              </>}
              {(mode === "type" || mode === "trainer") && <small className="muted">{tr("Toque para tirar ou recolocar na roleta.", "Tap to remove from or put back on the wheel.")}</small>}

              <div className="wo-row">
                <label className="wo-qty">{tr("Quantidade", "How many")}
                  <Select value={qty} onChange={setQty} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))} ariaLabel={tr("Quantidade", "How many")} />
                </label>
                <Switch label={tr("Tirar da roleta o que já saiu", "Remove what was drawn")} checked={noRepeat} onChange={setNoRepeat} />
                {noRepeat && out.length > 0 && <button className="btn ghost sm" onClick={() => setRemoved((r) => ({ ...r, [mode]: [] }))}><Ic n="rotate" /> {tr(`Recolocar ${out.length}`, `Put back ${out.length}`)}</button>}
              </div>
            </fieldset>

            {hist.length > 0 && <section className="card wheel-hist">
              <div className="card-title"><Ic n="clock" /><h2>{tr("Histórico", "History")}</h2><span className="spacer" />
                <button className="btn ghost sm" onClick={() => setHist([])}><Ic n="trash" /> {tr("Limpar", "Clear")}</button></div>
              <ol>{hist.map((h) => <li key={h.at + h.e.key}><Thumb e={h.e} /><span>{h.e.label}</span><small className="muted">{tr(...(MODES.find(([m]) => m === h.mode)!.slice(2) as [string, string]))} · {new Date(h.at).toLocaleTimeString(EN ? "en-US" : "pt-BR", { hour: "2-digit", minute: "2-digit" })}</small></li>)}</ol>
            </section>}
          </div>
        </div>
      )}
    </>
  );
}

// ------------------------------------------------------------- desenho da roda
const R = 100;
const pt = (deg: number, r: number) => { const a = (deg * Math.PI) / 180; return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`; };

function WheelSvg({ entries, rot, dur, win, svgRef, onClick }: { entries: Entry[]; rot: number; dur: number; win: string | null; svgRef: React.Ref<SVGGElement>; onClick: () => void }) {
  const n = entries.length;
  const a = 360 / Math.max(1, n);
  const pics = entries.some((e) => e.img || e.tp);
  const arc = (r: number) => (2 * Math.PI * r) / Math.max(1, n); // largura da fatia no raio r
  const imgR = R * 0.79;
  const img = Math.min(34, arc(imgR) * 0.78);
  const maxChars = pics ? 13 : 18;
  const longest = Math.min(maxChars, Math.max(6, ...entries.map((e) => e.label.length)));
  const font = Math.max(4.5, Math.min(n <= 8 ? 15 : 9.5, arc(R * 0.55) * 0.55, ((pics ? 118 : 165) / longest) * 0.95));
  const centered = !pics && longest <= 9; // rótulos curtos (dado, sim/não…) ficam no meio da fatia
  return (
    <svg className="wheel-svg" viewBox="-104 -104 208 208" onClick={onClick} role="img" aria-label={entries.map((e) => e.label).join(", ")}>
      <defs><clipPath id="wheel-round" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5" /></clipPath></defs>
      <g ref={svgRef} className="wheel-rot" style={{ transform: `rotate(${rot}deg)`, transitionDuration: `${dur}s` }}>
      <circle r={R + 3} className="wheel-rim" />
      {!n && <circle r={R} className="wheel-empty" />}
      {entries.map((e, i) => {
        const s = i * a, mid = s + a / 2;
        const label = e.label.length > maxChars ? e.label.slice(0, maxChars - 1) + "…" : e.label;
        return (
          <g key={e.key} className={`wheel-slice${win === e.key ? " win" : ""}${win && win !== e.key ? " dim" : ""}`}>
            {n === 1 ? <circle r={R} style={{ fill: e.color }} />
              : <path d={`M0 0 L${pt(s, R)} A${R} ${R} 0 ${a > 180 ? 1 : 0} 1 ${pt(s + a, R)} Z`} style={{ fill: e.color }} />}
            <g transform={`rotate(${mid})`}>
              {e.tp ? <g transform={`translate(${-img / 2} ${-imgR - img / 2}) scale(${img / 24})`} style={{ color: "#fff", "--tc": `var(--t-${e.tp})` } as CSSProperties} fill="#fff" dangerouslySetInnerHTML={{ __html: typeSvg(e.tp) }} />
                : e.img && <image href={e.img} x={-img / 2} y={-imgR - img / 2} width={img} height={img} clipPath={e.round ? "url(#wheel-round)" : undefined} style={e.pixel ? { imageRendering: "pixelated" } : undefined} preserveAspectRatio="xMidYMid meet" />}
              {n <= MAX && <text className="wheel-label" transform="rotate(-90)" x={pics ? imgR - img / 2 - 3 : centered ? R * 0.62 : R - 7} y={0} fontSize={font} textAnchor={centered ? "middle" : "end"} dominantBaseline="central">{label}</text>}
            </g>
          </g>
        );
      })}
      <circle r={16} className="wheel-center" />
      </g>
    </svg>
  );
}

function Thumb({ e }: { e: Entry }) {
  if (e.tp) return <TypeBadge tp={e.tp} />;
  if (e.img) return <img className={`wr-thumb${e.pixel ? " pixel" : ""}${e.round ? " round" : ""}`} src={e.img} alt="" loading="lazy" />;
  return <i className="wr-dot" style={{ background: e.color }} />;
}

function ResultCard({ e, n }: { e: Entry; n: number }) {
  const body = <>
    {n > 0 && <b className="wr-n">{n}</b>}
    <span className="wr-pic" style={{ "--c": e.color } as CSSProperties}>
      {e.tp ? <TypeBadge tp={e.tp} className="xl" /> : e.img ? <img className={`${e.pixel ? "pixel" : ""}${e.round ? " round" : ""}`} src={e.img} alt="" /> : <Ic n="sparkles" />}
    </span>
    <span className="wr-txt">
      <strong>{e.label}</strong>
      {e.types && <span className="wr-types">{e.types.map((tp) => <TypeChip key={tp} tp={tp} link={false} />)}</span>}
      {e.sub && <small className="muted">{e.sub}</small>}
    </span>
    {e.link && <Ic n="right" className="wr-go" />}
  </>;
  return e.link ? <Link to={e.link} className="wr-item">{body}</Link> : <div className="wr-item">{body}</div>;
}
