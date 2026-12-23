// Roleta: sorteia Pokémon, itens, elementos, naturezas, treinadores da Arena ou uma lista própria (com peso por opção).
// O sorteio usa crypto.getRandomValues (uniforme, proporcional ao peso); a roda só anima até o resultado já escolhido.
// Modo ao vivo: quem gira (admin ou treinador com PIN) grava o sorteio no banco e todo mundo com a página aberta vê a mesma roda girar.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { tr, EN } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { PageHead, ErrorBox, Select, Switch, TYPES, typeName, TypeBadge, TypeChip, iconSrc, itemSrc, norm, copyText, useQs, STAT_SHORT, toast, type Opt } from "../lib/ui";
import { typeSvg } from "../lib/typeicons";
import { useAsync, getDex, getItems, getMisc, type Mon, type Any } from "../lib/data";
import { parseItems, pickIndex, sliceAngles, chances } from "../lib/wheel";
import { useAuth } from "../arena/auth";
import {
  supabase, listTrainers, listWheelLists, saveWheelList, deleteWheelList, adminSaveWheelList, adminDeleteWheelList, liveSpin, lastSpin,
  LEGEND_LABELS, type WheelList, type Trainer,
} from "../arena/api";
import { WhoAmI, useMe } from "../arena/me";
import { ShareBtn, slug } from "../arena/share";
import { wheelResultImage, wheelResultCaption, wheelLiveImage, wheelLiveCaption } from "../arena/cards";

type Mode = "pokemon" | "item" | "type" | "nature" | "trainer" | "custom";
type Entry = { key: string; label: string; color: string; w?: number; img?: string; pixel?: boolean; round?: boolean; tp?: string; types?: string[]; sub?: string; link?: string };
type Hist = { mode: Mode; e: Entry; at: number; live?: boolean };
/** Uma volta da roda: as fatias mostradas, qual ganhou, onde o ponteiro para dentro da fatia e quanto tempo gira. */
type Round = { entries: Entry[]; win: number; jitter: number; secs: number; mode: Mode; nonce?: string };

const MODES: [Mode, string, string, string][] = [
  ["pokemon", "dex", "Pokémon", "Pokémon"],
  ["item", "bag", "Itens", "Items"],
  ["type", "flame", "Elementos", "Types"],
  ["nature", "leaf", "Naturezas", "Natures"],
  ["trainer", "users", "Treinadores", "Trainers"],
  ["custom", "edit", "Personalizada", "Custom"],
];
const modeName = (m: Mode) => { const x = MODES.find(([k]) => k === m) || MODES[0]; return tr(x[2], x[3]); };
const MAX = 24; // fatias visíveis; com mais opções a roda mostra uma amostra que inclui o sorteado
const PALETTE = ["#ff5a4e", "#f7c548", "#2fc4a5", "#5aa3ff", "#a66bff", "#ff7eb6", "#ff9a4d", "#6fcf5a"];
const GROUPS: Record<string, [string, string, (p: Mon) => boolean]> = {
  all: ["Todos", "All", () => true],
  nolegend: ["Sem lendários e míticos", "No legendaries/mythicals", (p) => !p.labels?.some((l) => LEGEND_LABELS.includes(l))],
  legend: ["Só lendários e míticos", "Only legendaries/mythicals", (p) => !!p.labels?.some((l) => LEGEND_LABELS.includes(l))],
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
const weightOf = (e: Entry) => e.w ?? 1;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Sorteio recebido do banco: só aceita links internos e imagens do próprio site/https. */
const clean = (e: Entry): Entry => ({
  ...e, label: String(e.label ?? "?").slice(0, 80), color: String(e.color ?? "#888").slice(0, 40),
  link: typeof e.link === "string" && e.link.startsWith("/") && !e.link.startsWith("//") ? e.link : undefined,
  img: typeof e.img === "string" && (/^\/[^/]/.test(e.img) || e.img.startsWith("https://")) ? e.img : undefined,
  w: Math.max(1, Math.min(20, Number(e.w) || 1)),
});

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
  const live = qs.get("live") === "1";
  const setLive = (v: boolean) => qs.set({ live: v ? "1" : null });
  const { isAdmin } = useAuth();
  const me = useMe();

  // dados só do modo atual (o "mode" junto evita mostrar dados do modo anterior enquanto carrega)
  const src = useAsync<{ mode: Mode; data: Any }>(async () => ({
    mode,
    data: mode === "pokemon" ? await getDex()
      : mode === "item" ? await getItems()
      : mode === "nature" ? (await getMisc()).natures
      : mode === "trainer" ? await listTrainers()
      : null,
  }), [mode]);
  const data = src.data?.mode === mode ? src.data.data : undefined;
  const ready = mode === "type" || mode === "custom" || data !== undefined;
  // treinadores (para o "quem é você") e listas da turma
  const [listsRev, setListsRev] = useState(0);
  const people = useAsync(() => (live || mode === "custom" ? listTrainers() : Promise.resolve([] as Trainer[])), [live, mode]);
  const lists = useAsync(() => (mode === "custom" ? listWheelLists() : Promise.resolve([] as WheelList[])), [mode, listsRev]);

  // filtros
  const [ptype, setPtype] = useState("");
  const [gen, setGen] = useState("");
  const [group, setGroup] = useState("all");
  const [uniqueTypes, setUniqueTypes] = useState(false);
  const [mod, setMod] = useState("all");
  const [iq, setIq] = useState("");
  const [offTypes, setOffTypes] = useState<string[]>([]);
  const [offTrainers, setOffTrainers] = useState<string[]>([]);
  const [custom, setCustom] = useState(() => localStorage.getItem(CUSTOM_KEY) ?? tr("Pizza\nHambúrguer\nSushi\nAçaí", "Pizza\nBurger\nSushi\nTacos"));
  const [loaded, setLoaded] = useState<WheelList | null>(null);
  useEffect(() => { localStorage.setItem(CUSTOM_KEY, custom); }, [custom]);

  const pool = useMemo<Entry[]>(() => {
    if (mode === "type") return TYPES.filter((tp) => !offTypes.includes(tp)).map((tp) => ({ key: tp, label: typeName(tp), color: `var(--t-${tp})`, tp, link: "/types" }));
    if (mode === "custom") return parseItems(custom).map((it, i) => ({ key: `${i}:${it.label}`, label: it.label, w: it.w, color: PALETTE[i % PALETTE.length] }));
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
    return (data as Trainer[]).filter((t) => t.active && !offTrainers.includes(t.id))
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
  const weighted = avail.some((e) => weightOf(e) !== 1);

  // roda
  const [shown, setShown] = useState<Entry[]>([]);
  const [rot, setRot] = useState(0);
  const [dur, setDur] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [win, setWin] = useState<string | null>(null);
  const [batch, setBatch] = useState<Entry[]>([]);
  const [hist, setHist] = useState<Hist[]>([]);
  const [liveInfo, setLiveInfo] = useState<string | null>(null);
  /** de onde veio o último resultado (para a imagem de compartilhar) */
  const [meta, setMeta] = useState<{ title: string; live: boolean; by?: string }>({ title: "", live: false });
  const [lastLive, setLastLive] = useState<{ title: string; res: string } | null>(null);
  const curTitle = () => (mode === "custom" && loaded ? loaded.name : modeName(mode));
  /** convite da roleta ao vivo: o último sorteio ao vivo, ou o que está na tela agora */
  const liveShare = () => ({ title: lastLive?.title || curTitle(), last: lastLive?.res });
  const rotRef = useRef(0);
  const busy = useRef(false); // trava contra clique duplo (o estado "spinning" só muda no próximo render)
  const queue = useRef<Promise<void>>(Promise.resolve());
  const myNonces = useRef(new Set<string>());
  const svgRef = useRef<SVGGElement>(null);
  const shownRef = useRef<Entry[]>([]);
  shownRef.current = shown;
  const soundRef = useRef(sound);
  soundRef.current = sound;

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

  async function spinTo(r: Round) {
    setWin(null);
    setShown(r.entries);
    await sleep(40); // deixa o React desenhar as fatias novas antes de girar
    const sl = sliceAngles(r.entries.map(weightOf))[r.win];
    const target = -(sl.start + sl.size / 2) + r.jitter * sl.size; // posição dentro da fatia é só visual
    const base = rotRef.current;
    const turns = reduce ? 1 : Math.max(3, Math.round(r.secs * 1.3));
    const next = base + turns * 360 + ((((target - base) % 360) + 360) % 360);
    rotRef.current = next;
    setDur(reduce ? 0.8 : r.secs);
    setRot(next);
    await sleep((reduce ? 0.8 : r.secs) * 1000 + 60);
    setWin(r.entries[r.win].key);
  }

  /** Anima uma sequência de voltas (local ou recebida ao vivo) e registra os resultados. */
  async function play(rounds: Round[], isLive: boolean) {
    busy.current = true;
    setSpinning(true);
    setBatch([]);
    const picked: Entry[] = [];
    for (let k = 0; k < rounds.length; k++) {
      await spinTo(rounds[k]);
      const w = rounds[k].entries[rounds[k].win];
      picked.push(w);
      setBatch([...picked]);
      setHist((h) => [{ mode: rounds[k].mode, e: w, at: Date.now(), live: isLive }, ...h].slice(0, 30));
      if (soundRef.current) ding();
      if (k < rounds.length - 1) await sleep(900);
    }
    busy.current = false;
    setSpinning(false);
    return picked;
  }

  /** Escolhe os resultados antes de girar (peso, sem repetir, tipos diferentes no time). */
  function draw(): Round[] {
    const rounds: Round[] = [];
    const picked: Entry[] = [];
    const n = Math.min(+qty, avail.length);
    for (let k = 0; k < n; k++) {
      const usedTypes = new Set(picked.flatMap((e) => e.types || []));
      let left = avail.filter((e) => !picked.includes(e));
      if (mode === "pokemon" && uniqueTypes) left = left.filter((e) => !(e.types || []).some((tp) => usedTypes.has(tp)));
      if (!left.length) break;
      const w = left[pickIndex(left.map(weightOf), rnd)];
      picked.push(w);
      const entries = sampleOf(left, w);
      rounds.push({ entries, win: entries.indexOf(w), jitter: (rnd(1000) / 1000 - 0.5) * 0.7, secs: k === 0 ? 4.6 : 2.6, mode });
    }
    return rounds;
  }

  const canLive = isAdmin || !!me;
  async function go() {
    if (busy.current || !avail.length) return;
    if (live && !canLive) { toast(tr("Para girar ao vivo, entre com seu PIN (ou como admin).", "To spin live, sign in with your PIN (or as admin).")); return; }
    if (sound) { actx ||= new AudioContext(); if (actx.state === "suspended") actx.resume(); }
    const rounds = draw();
    if (!rounds.length) { toast(tr("Não sobrou opção que caiba na regra (tipos diferentes).", "No option left that fits the rule (different types).")); return; }
    if (live) {
      busy.current = true;
      const nonce = crypto.randomUUID();
      rounds[0].nonce = nonce;
      myNonces.current.add(nonce);
      const title = mode === "custom" && loaded ? loaded.name : modeName(mode);
      try { await liveSpin(me?.id ?? null, me?.pin ?? "", title, rounds); }
      catch (x) { busy.current = false; myNonces.current.delete(nonce); toast((x as Error).message); return; }
      setLiveInfo(tr(`Você girou ao vivo: ${title}`, `You spun live: ${title}`));
    }
    setMeta({ title: curTitle(), live, by: live ? (me ? peopleById[me.id]?.name : undefined) ?? (isAdmin ? "admin" : undefined) : undefined });
    const picked = await play(rounds, live);
    if (live) setLastLive({ title: curTitle(), res: picked.map((e) => e.label).join(", ") });
    if (noRepeat) setRemoved((r) => ({ ...r, [mode]: [...(r[mode] || []), ...picked.map((e) => e.key)] }));
  }

  // ao vivo: recebe os sorteios dos outros e gira junto
  const peopleById = useMemo(() => Object.fromEntries((people.data || []).map((t) => [t.id, t])), [people.data]);
  const peopleRef = useRef(peopleById);
  peopleRef.current = peopleById;
  useEffect(() => {
    if (!live) { setLiveInfo(null); return; }
    let alive = true;
    lastSpin().then((s) => {
      if (!alive || !s) return;
      const rs = (Array.isArray(s.rounds) ? s.rounds : []) as Round[];
      const res = rs.map((r) => r.entries?.[r.win]?.label).filter(Boolean).join(", ");
      if (res) setLastLive({ title: s.title || "", res });
      if (res) setLiveInfo(tr(`Último sorteio ao vivo (${new Date(s.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}): ${s.title || ""} → ${res}`, `Last live draw (${new Date(s.created_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}): ${s.title || ""} → ${res}`));
    }).catch(() => {});
    const ch = supabase.channel(`wheel-live:${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes" as never, { event: "INSERT", schema: "public", table: "wheel_spins" }, (payload: { new: { rounds: unknown; title: string | null; by_trainer: string | null; by_admin: boolean } }) => {
        const row = payload.new;
        const rs = (Array.isArray(row.rounds) ? row.rounds : []).slice(0, 6).map((r: Round) => ({ ...r, entries: (r.entries || []).slice(0, MAX).map(clean), secs: Math.min(8, Math.max(1, Number(r.secs) || 3)), jitter: Math.max(-0.4, Math.min(0.4, Number(r.jitter) || 0)) }))
          .filter((r: Round) => r.entries.length && r.win >= 0 && r.win < r.entries.length);
        if (!rs.length || (rs[0].nonce && myNonces.current.has(rs[0].nonce))) return;
        const who = row.by_trainer ? peopleRef.current[row.by_trainer]?.name : null;
        setLiveInfo(tr(`${who || (row.by_admin ? "O admin" : "Alguém")} está girando: ${row.title || ""}`, `${who || (row.by_admin ? "The admin" : "Someone")} is spinning: ${row.title || ""}`));
        queue.current = queue.current.then(() => { setMeta({ title: row.title || "", live: true, by: who || (row.by_admin ? "admin" : undefined) }); return play(rs, true); })
          .then((picked) => { setLastLive({ title: row.title || "", res: picked.map((e) => e.label).join(", ") }); });
      })
      .subscribe();
    return () => { alive = false; supabase.removeChannel(ch); };
  }, [live]); // eslint-disable-line react-hooks/exhaustive-deps

  // listas da turma
  const ownsLoaded = !!loaded && (isAdmin || (!!me && loaded.created_by === me.id));
  async function saveList(asNew: boolean) {
    const items = custom.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 200);
    const name = asNew || !loaded ? prompt(tr("Nome da lista (todos da turma vão ver):", "List name (everyone will see it):"), loaded?.name || "")?.trim() : loaded.name;
    if (!name) return;
    try {
      const id = asNew ? null : loaded?.id ?? null;
      if (isAdmin) await adminSaveWheelList(id, name, items);
      else if (me) await saveWheelList(me.id, me.pin, id, name, items);
      else { toast(tr("Entre com seu PIN para salvar na turma.", "Sign in with your PIN to share lists.")); return; }
      toast(tr("Lista salva para a turma!", "List shared with everyone!"));
      setListsRev((x) => x + 1);
      if (!id) setLoaded(null);
    } catch (x) { toast((x as Error).message); }
  }
  async function removeList() {
    if (!loaded || !confirm(tr(`Apagar a lista "${loaded.name}" da turma?`, `Delete the shared list "${loaded.name}"?`))) return;
    try {
      if (isAdmin) await adminDeleteWheelList(loaded.id); else if (me) await deleteWheelList(me.id, me.pin, loaded.id);
      toast(tr("Lista apagada.", "List deleted.")); setLoaded(null); setListsRev((x) => x + 1);
    } catch (x) { toast((x as Error).message); }
  }

  const gens: Opt[] = [{ value: "", label: tr("Todas as gerações", "All generations") }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => ({ value: String(g), label: `${tr("Geração", "Generation")} ${g}` }))];
  const typesOpt: Opt[] = [{ value: "", label: tr("Qualquer elemento", "Any type") }, ...TYPES.map((tp) => ({ value: tp, label: typeName(tp), color: `var(--t-${tp})` }))];
  const toggle = (xs: string[], x: string) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);
  const team = batch.filter((e) => e.types && e.link?.startsWith("/pokemon/")).map((e) => e.key);
  const pct = chances(avail.map(weightOf));
  const listName = (l: WheelList) => `${l.name}${l.created_by && peopleById[l.created_by] ? ` · ${peopleById[l.created_by].name}` : ""}`;

  return (
    <>
      <PageHead title={tr("Roleta", "Wheel")} eyebrow={tr("Diversão", "Fun")}
        lead={tr("Sorteie Pokémon, itens, elementos, naturezas, treinadores da Arena ou uma lista sua. O resultado é sorteado de forma justa antes da roda girar.", "Draw Pokémon, items, types, natures, Arena trainers or your own list. The result is drawn fairly before the wheel spins.")}
        right={<div className="row" style={{ gap: 8 }}>
          <button className={`btn${live ? " live-on" : ""}`} onClick={() => setLive(!live)} aria-pressed={live} disabled={spinning}><Ic n="live" /> {live ? tr("Ao vivo ligado", "Live on") : tr("Ao vivo", "Live")}</button>
          <button className="btn" onClick={() => setSound(!sound)} aria-pressed={sound}><Ic n={sound ? "sound" : "mute"} /> {sound ? tr("Som ligado", "Sound on") : tr("Som desligado", "Sound off")}</button>
        </div>} />

      {live && <section className="card wheel-live">
        <div className="wl-head"><span className="live-dot" /><b>{tr("Roleta ao vivo", "Live wheel")}</b>
          <small className="muted">{tr("Todo mundo com esta página aberta vê a mesma roda girar e o mesmo resultado. Mande o link:", "Everyone with this page open sees the same spin and result. Share the link:")}</small>
          <button className="btn ghost sm" onClick={() => copyText(`${location.origin}/wheel?live=1`)}><Ic n="copy" /> {tr("Copiar link", "Copy link")}</button>
          <ShareBtn className="btn sm" label={tr("Chamar a turma", "Invite everyone")} title={tr("Compartilhar a roleta ao vivo", "Share the live wheel")} filename="roleta-ao-vivo.png"
            render={() => wheelLiveImage(liveShare())} caption={() => wheelLiveCaption(liveShare())} /></div>
        {liveInfo && <p className="wl-info"><Ic n="info" /> {liveInfo}</p>}
        {!isAdmin && people.data && <WhoAmI trainers={people.data} hint={tr("Qualquer um assiste. Para girar ao vivo, entre com seu PIN.", "Anyone can watch. To spin live, sign in with your PIN.")} />}
      </section>}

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
              <button className="btn primary wheel-go" onClick={go} disabled={spinning || !avail.length || !ready || (live && !canLive)}>
                <Ic n={live ? "live" : "wheel"} /> {spinning ? tr("Girando…", "Spinning…") : live && !canLive ? tr("Assistindo ao vivo", "Watching live") : (live ? tr("Girar ao vivo", "Spin live") : +qty > 1 ? tr(`Sortear ${qty}`, `Draw ${qty}`) : tr("Girar a roleta", "Spin the wheel"))}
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
                {batch.length > 0 && !spinning && <ShareBtn className="btn sm" title={tr("Compartilhar resultado", "Share result")} filename={`roleta-${slug(batch.map((e) => e.label).join("-")).slice(0, 60)}.png`}
                  render={() => wheelResultImage({ title: meta.title || modeName(mode), items: batch, live: meta.live, by: meta.by })}
                  caption={() => wheelResultCaption({ title: meta.title || modeName(mode), items: batch, live: meta.live, by: meta.by })} />}
              </div>
              {!batch.length
                ? <p className="muted">{spinning ? tr("Girando…", "Spinning…") : tr("Gire a roleta para sortear.", "Spin the wheel to draw.")}</p>
                : <div className={`wr-list${batch.length > 1 ? " many" : ""}`}>{batch.map((e, i) => <ResultCard key={e.key + i} e={e} n={batch.length > 1 ? i + 1 : 0} />)}</div>}
              {team.length > 1 && !spinning && <Link className="btn sm" to={`/team?t=${team.join(",")}`} style={{ marginTop: 12 }}><Ic n="ball" /> {tr("Abrir no Montador de time", "Open in Team builder")}</Link>}
            </section>

            <fieldset className="card wheel-opts" disabled={spinning}>
              <div className="card-title"><Ic n="grid" /><h2>{tr("Opções", "Options")}</h2></div>
              {mode === "pokemon" && <>
                <div className="wo-grid">
                  <Select value={ptype} onChange={setPtype} options={typesOpt} ariaLabel={tr("Elemento", "Type")} />
                  <Select value={gen} onChange={setGen} options={gens} ariaLabel={tr("Geração", "Generation")} />
                  <Select value={group} onChange={setGroup} options={Object.entries(GROUPS).map(([k, v]) => ({ value: k, label: tr(v[0], v[1]) }))} ariaLabel={tr("Grupo", "Group")} />
                </div>
                <div className="wo-row">
                  <Switch label={tr("Sem repetir tipo entre os sorteados", "No shared types among the drawn")} checked={uniqueTypes} onChange={setUniqueTypes} />
                  <button className="btn ghost sm" onClick={() => { setQty("6"); setUniqueTypes(true); if (group === "all") setGroup("nolegend"); }}><Ic n="dice" /> {tr("Time aleatório de 6", "Random team of 6")}</button>
                </div>
              </>}
              {mode === "item" && <div className="wo-grid">
                <Select value={mod} onChange={setMod} options={Object.entries(MODS).map(([k, v]) => ({ value: k, label: v || tr("Todos os mods", "All mods") }))} ariaLabel="Mod" />
                <input className="input" value={iq} onChange={(e) => setIq(e.target.value)} placeholder={tr("Nome contém… (ex.: ball, mint, berry)", "Name contains… (e.g. ball, mint, berry)")} />
              </div>}
              {mode === "type" && <div className="wo-chips">
                {TYPES.map((tp) => <button key={tp} className={`wo-chip${offTypes.includes(tp) ? " off" : ""}`} style={{ "--tc": `var(--t-${tp})` } as CSSProperties} onClick={() => setOffTypes(toggle(offTypes, tp))}><TypeBadge tp={tp} /> {typeName(tp)}</button>)}
              </div>}
              {mode === "trainer" && (data ? <div className="wo-chips">
                {(data as Trainer[]).filter((t) => t.active).map((t) => <button key={t.id} className={`wo-chip${offTrainers.includes(t.id) ? " off" : ""}`} style={{ "--tc": `var(--t-${t.types[0] || "normal"})` } as CSSProperties} onClick={() => setOffTrainers(toggle(offTrainers, t.id))}>{t.name}</button>)}
              </div> : <p className="muted">{tr("Carregando treinadores…", "Loading trainers…")}</p>)}
              {mode === "custom" && <>
                <div className="wo-lists">
                  <Select value={loaded?.id || ""} onChange={(id) => { const l = lists.data?.find((x) => x.id === id) || null; setLoaded(l); if (l) setCustom(l.items.join("\n")); }}
                    placeholder={lists.data?.length ? tr("Listas da turma…", "Shared lists…") : tr("Nenhuma lista da turma ainda", "No shared lists yet")}
                    options={(lists.data || []).map((l) => ({ value: l.id, label: listName(l) }))} ariaLabel={tr("Listas da turma", "Shared lists")} />
                  {ownsLoaded && <button className="btn ghost sm" onClick={() => saveList(false)}><Ic n="check" /> {tr("Atualizar", "Update")}</button>}
                  <button className="btn ghost sm" onClick={() => saveList(true)} title={tr("Salva esta lista para todos da turma usarem", "Saves this list for everyone")}><Ic n="plus" /> {tr("Salvar na turma", "Share")}</button>
                  {ownsLoaded && <button className="btn ghost sm danger" onClick={removeList}><Ic n="trash" /></button>}
                </div>
                <textarea className="input wo-text" rows={7} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={tr("Uma opção por linha", "One option per line")} />
                <small className="muted">{tr("Uma opção por linha. Para dar mais chance, ponha *peso no fim: “Pizza *3” vale 3 vezes.", "One option per line. For more chance, add *weight at the end: “Pizza *3” counts 3 times.")}</small>
                <div className="wo-presets"><small className="muted">{tr("Prontas:", "Presets:")}</small>
                  {PRESETS.map(([pt, en, v]) => <button key={pt} className="btn ghost sm" onClick={() => { setCustom(v); setLoaded(null); }}>{tr(pt, en)}</button>)}
                </div>
                {!isAdmin && !me && people.data && <WhoAmI trainers={people.data} hint={tr("Entre com seu PIN para salvar listas para a turma.", "Sign in with your PIN to share lists.")} />}
                {weighted && <ul className="wo-odds">{avail.slice(0, 12).map((e, i) => <li key={e.key}><i style={{ background: e.color }} /><span>{e.label}</span><b>{Math.round(pct[i] * 100)}%</b></li>)}</ul>}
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
              <ol>{hist.map((h) => <li key={h.at + h.e.key}><Thumb e={h.e} /><span>{h.e.label}</span><small className="muted">{h.live && <><Ic n="live" /> </>}{modeName(h.mode)} · {new Date(h.at).toLocaleTimeString(EN ? "en-US" : "pt-BR", { hour: "2-digit", minute: "2-digit" })}</small></li>)}</ol>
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
  const slices = sliceAngles(entries.map(weightOf));
  const pics = entries.some((e) => e.img || e.tp);
  const arc = (r: number, size: number) => (2 * Math.PI * r * size) / 360; // largura da fatia no raio r
  const imgR = R * 0.79;
  const maxChars = pics ? 13 : 18;
  const longest = Math.min(maxChars, Math.max(6, ...entries.map((e) => e.label.length)));
  const baseFont = Math.min(n <= 8 ? 15 : 9.5, ((pics ? 118 : 165) / longest) * 0.95);
  const centered = !pics && longest <= 9; // rótulos curtos (dado, sim/não…) ficam no meio da fatia
  return (
    <svg className="wheel-svg" viewBox="-104 -104 208 208" onClick={onClick} role="img" aria-label={entries.map((e) => e.label).join(", ")}>
      <defs><clipPath id="wheel-round" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5" /></clipPath></defs>
      <g ref={svgRef} className="wheel-rot" style={{ transform: `rotate(${rot}deg)`, transitionDuration: `${dur}s` }}>
      <circle r={R + 3} className="wheel-rim" />
      {!n && <circle r={R} className="wheel-empty" />}
      {entries.map((e, i) => {
        const { start: s, size: a } = slices[i];
        const mid = s + a / 2;
        const img = Math.min(34, arc(imgR, a) * 0.78);
        const font = Math.max(4.5, Math.min(baseFont, arc(R * 0.55, a) * 0.55));
        const label = e.label.length > maxChars ? e.label.slice(0, maxChars - 1) + "…" : e.label;
        return (
          <g key={e.key + i} className={`wheel-slice${win === e.key ? " win" : ""}${win && win !== e.key ? " dim" : ""}`}>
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
