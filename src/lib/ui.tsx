// Componentes e utilitários de interface: tipos, imagens, rótulos, blocos de página, selects, listas paginadas.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { EN, t } from "./i18n";
import { Ic } from "./icons";
import { TypeIcon } from "./typeicons";
import { asset, type Any, type Mon } from "./data";

export { TypeIcon, TypeBadge } from "./typeicons";

/** HTML confiável (textos do próprio site, como os do dicionário com <b>). */
export const Html = ({ h, as: Tag = "span", className }: { h: string; as?: "span" | "p" | "div"; className?: string }) =>
  <Tag className={className} dangerouslySetInnerHTML={{ __html: h }} />;

export const cssVars = (v: Record<string, string | number>) => v as CSSProperties;

// ------------------------------------------------------------- tipos
export const TYPES = ["normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy"];
const TYPE_PT: Record<string, string> = {
  normal: "Normal", fire: "Fogo", water: "Água", electric: "Elétrico", grass: "Planta", ice: "Gelo", fighting: "Lutador",
  poison: "Venenoso", ground: "Terrestre", flying: "Voador", psychic: "Psíquico", bug: "Inseto", rock: "Pedra", ghost: "Fantasma",
  dragon: "Dragão", dark: "Sombrio", steel: "Aço", fairy: "Fada",
};
export const typeName = (tp: string) => (EN ? tp.charAt(0).toUpperCase() + tp.slice(1) : TYPE_PT[tp] || tp);
export const tcVar = (tp: string) => cssVars({ "--tc": `var(--t-${tp})` });

export function TypeChip({ tp, link = true }: { tp: string; link?: boolean }) {
  const inner = <><TypeIcon tp={tp} />{typeName(tp)}</>;
  return link
    ? <Link className="type" to={`/pokedex?type=${tp}`} style={tcVar(tp)}>{inner}</Link>
    : <span className="type" style={tcVar(tp)}>{inner}</span>;
}
export const Types = ({ list = [], link = true }: { list?: string[]; link?: boolean }) =>
  <>{list.map((tp, i) => <span key={tp} style={{ display: "contents" }}>{i > 0 && " "}<TypeChip tp={tp} link={link} /></span>)}</>;

// ------------------------------------------------------------- imagens
const SPRITE = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon";
export const FALLBACK = "/assets/img/icon.svg";
/** Ícone do Pokémon: o render do modelo 3D do mod (img/icons) ou, sem modelo, o sprite da PokeAPI. */
export const iconSrc = (p?: Partial<Mon> | null) => (p?.icon ? `/img/icons/${p.id}.png` : `${SPRITE}/${p?.num}.png`);
export function MonImg({ p, className = "", alt = "" }: { p?: Partial<Mon> | null; className?: string; alt?: string }) {
  return (
    <img className={`${p?.icon ? "" : "pixel "}${className}`.trim() || undefined} src={iconSrc(p)} alt={alt} loading="lazy" decoding="async"
      onError={(e) => { const el = e.currentTarget; if (!el.dataset.f) { el.dataset.f = "1"; el.src = FALLBACK; } }} />
  );
}

/** Ícone de um item: textura extraída do mod (img/items) ou, para itens vanilla, a textura do Minecraft. */
const MC_TEX = "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@1.21.1/assets/minecraft/textures";
export function itemSrc(key: string, it?: Any) {
  const k = String(key || "").replace(/^#/, "");
  const [n, id] = k.includes(":") ? k.split(":") : ["cobblemon", k];
  if (it?.img) return `/img/items/${n}/${id}.png`;
  if (n === "minecraft") return `${MC_TEX}/item/${id}.png`;
  return "";
}
export function ItemImg({ k, it, className = "" }: { k: string; it?: Any; className?: string }) {
  const src = itemSrc(k, it);
  const [state, setState] = useState<"main" | "fb" | "none">("main");
  useEffect(() => setState("main"), [src]);
  const key = String(k || "");
  const fb = key.startsWith("minecraft:") ? `${MC_TEX}/block/${key.split(":")[1]}.png` : "";
  if (!src || state === "none") return <i className={`ii ii-none ${className}`} />;
  return (
    <img className={`ii ${className}`} src={state === "fb" ? fb : src} alt="" loading="lazy" decoding="async"
      onError={() => setState(state === "main" && fb ? "fb" : "none")} />
  );
}
export const dexNum = (n: number) => "#" + String(n).padStart(4, "0");

// ------------------------------------------------------------- rótulos
const BUCKETS: Record<string, [string, string]> = { common: ["Comum", "Common"], uncommon: ["Incomum", "Uncommon"], rare: ["Raro", "Rare"], "ultra-rare": ["Ultra-raro", "Ultra-rare"], boss: ["Chefe", "Boss"] };
export const BUCKET_KEYS = Object.keys(BUCKETS);
export const bucketName = (b: string) => (BUCKETS[b] ? BUCKETS[b][EN ? 1 : 0] : b);
export const Bucket = ({ b }: { b: string }) => <span className={`bucket b-${b}`}>{bucketName(b)}</span>;
export const BUCKET_COLOR: Record<string, string> = { common: "#5b6b82", uncommon: "#2f9e61", rare: "#3570d6", "ultra-rare": "#a646d8", boss: "#d64646" };

const LABELS: Record<string, [string, string]> = {
  legendary: ["Lendário", "Legendary"], mythical: ["Mítico", "Mythical"], starter: ["Inicial", "Starter"], fossil: ["Fóssil", "Fossil"],
  baby: ["Bebê", "Baby"], paradox: ["Paradoxo", "Paradox"], ultra_beast: ["Ultracriatura", "Ultra Beast"], restricted: ["Restrito", "Restricted"],
  powerhouse: ["Pseudo-lendário", "Pseudo-legendary"], kantonian_form: ["Forma de Kanto", "Kantonian form"], alolan_form: ["Forma de Alola", "Alolan form"],
  galarian_form: ["Forma de Galar", "Galarian form"], hisuian_form: ["Forma de Hisui", "Hisuian form"], paldean_form: ["Forma de Paldea", "Paldean form"],
  johtonian_form: ["Forma de Johto", "Johtonian form"], hoennian_form: ["Forma de Hoenn", "Hoennian form"], sinnohan_form: ["Forma de Sinnoh", "Sinnohan form"],
  unovan_form: ["Forma de Unova", "Unovan form"], kalosian_form: ["Forma de Kalos", "Kalosian form"], regional: ["Regional", "Regional"],
  mega: ["Mega", "Mega"], gmax: ["Gigantamax", "Gigantamax"], customized_official: ["Customizado", "Customized"],
};
export const labelName = (l: string) => (LABELS[l] ? LABELS[l][EN ? 1 : 0] : null);

export const STAT_KEYS = ["hp", "attack", "defence", "special_attack", "special_defence", "speed"];
const STATS: Record<string, [string, string]> = { hp: ["PV", "HP"], attack: ["Ataque", "Attack"], defence: ["Defesa", "Defense"], special_attack: ["At. Esp.", "Sp. Atk"], special_defence: ["Def. Esp.", "Sp. Def"], speed: ["Velocidade", "Speed"] };
export const statName = (k: string) => (STATS[k] ? STATS[k][EN ? 1 : 0] : k);
export const STAT_SHORT = EN ? ["HP", "Atk", "Def", "SpA", "SpD", "Spe"] : ["PV", "Atq", "Def", "AtE", "DfE", "Vel"];
export const STAT_COLORS = ["#ff5f5f", "#ff9a4d", "#f7d046", "#5aa3ff", "#7bd96b", "#ff6fb1"];

const EXP: Record<string, [string, string]> = { erratic: ["Errático", "Erratic"], fast: ["Rápido", "Fast"], medium_fast: ["Médio-rápido", "Medium fast"], medium_slow: ["Médio-lento", "Medium slow"], slow: ["Lento", "Slow"], fluctuating: ["Flutuante", "Fluctuating"] };
export const expName = (k: string) => (EXP[k] ? EXP[k][EN ? 1 : 0] : prettyId(k));

const CATS: Record<string, [string, string]> = { Physical: ["Físico", "Physical"], Special: ["Especial", "Special"], Status: ["Status", "Status"] };
export const CAT_KEYS = Object.keys(CATS);
export const catName = (c: string) => (CATS[c] ? CATS[c][EN ? 1 : 0] : c);
export const CatChip = ({ c }: { c?: string }) => (c ? <span className={`cat cat-${c}`}>{catName(c)}</span> : null);

export const prettyId = (s: unknown) => String(s ?? "").replace(/^#/, "").replace(/^[a-z0-9_.-]+:/, "").replace(/[/_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const norm = (s: unknown) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// ------------------------------------------------------------- URL (?a=b) como estado
/** Lê e grava parâmetros da URL sem criar histórico (substitui), como o site antigo fazia. */
export function useQs() {
  const [sp, setSp] = useSearchParams();
  const get = (k: string, d = "") => sp.get(k) ?? d;
  const set = (params: Record<string, string | number | boolean | null | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== "" && v != null && v !== false) p.set(k, String(v));
    setSp(p, { replace: true });
  };
  return { sp, get, set };
}

export function useDebounced<T>(value: T, ms = 150) {
  const [v, setV] = useState(value);
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id); }, [value, ms]);
  return v;
}

// ------------------------------------------------------------- blocos
export function PageHead({ title, lead, eyebrow, right }: { title: ReactNode; lead?: ReactNode; eyebrow?: string; right?: ReactNode }) {
  return (
    <header className="page-head">
      <div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{lead && <p>{lead}</p>}</div>
      {right}
    </header>
  );
}
export function Crumbs({ items }: { items: [string, string?][] }) {
  return (
    <nav className="crumbs">
      {items.map(([label, href], i) => (
        <span key={i} style={{ display: "contents" }}>
          {i > 0 && <Ic n="right" />}
          {href ? <Link to={href}>{label}</Link> : <span>{label}</span>}
        </span>
      ))}
    </nav>
  );
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => <label>{label}{children}</label>;
export function SearchInput({ value, onChange, ph, autoFocus, id }: { value: string; onChange: (v: string) => void; ph?: string; autoFocus?: boolean; id?: string }) {
  return (
    <div className="field">
      <Ic n="search" />
      <input className="input" id={id} type="search" value={value} placeholder={ph} autoComplete="off" autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
export const Switch = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) =>
  <label className="switch"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}</label>;
export const EmptyBox = ({ children, icon = "search" }: { children: ReactNode; icon?: string }) =>
  <div className="empty"><Ic n={icon} /><div>{children}</div></div>;
export const LoadingGrid = ({ n = 12 }: { n?: number }) =>
  <div className="loading-grid">{Array.from({ length: n }, (_, i) => <div key={i} className="skeleton" />)}</div>;
export const PageLoading = () => <><div className="skeleton" style={{ height: 46, width: "40%", marginBottom: 22 }} /><LoadingGrid n={10} /></>;
export const ErrorBox = ({ error }: { error: Error }) =>
  <EmptyBox icon="warn"><h2>{t("oops")}</h2><p>{error.message}</p><Link className="btn" to="/">{t("back_home")}</Link></EmptyBox>;

/** Lista grande em partes ("mostrar mais"), carregando sozinha ao rolar. */
export function Paged<T>({ items, render, pageSize = 120, wrap }: { items: T[]; render: (x: T, i: number) => ReactNode; pageSize?: number; wrap: (children: ReactNode) => ReactNode }) {
  const [shown, setShown] = useState(pageSize);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => setShown(pageSize), [items, pageSize]);
  const more = shown < items.length;
  useEffect(() => {
    if (!more || !btn.current || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((es) => { if (es[0].isIntersecting) setShown((s) => s + pageSize); }, { rootMargin: "600px" });
    io.observe(btn.current);
    return () => io.disconnect();
  }, [more, pageSize, shown]);
  return (
    <>
      {wrap(items.slice(0, shown).map(render))}
      {more && <button ref={btn} className="btn more-btn" onClick={() => setShown((s) => s + pageSize)}><Ic n="chev" /> {t("show_more")} <small>({items.length - shown} {t("remaining")})</small></button>}
    </>
  );
}

/** Tabela ordenável pelos cabeçalhos. */
export function useSort<T extends Record<string, Any>>(rows: T[], initial?: { key?: string; dir?: number }) {
  const [key, setKey] = useState(initial?.key);
  const [dir, setDir] = useState(initial?.dir || 1);
  const sorted = useMemo(() => (key ? [...rows].sort((a, b) => {
    const x = a[key], y = b[key];
    if (x == null) return 1; if (y == null) return -1;
    return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), EN ? "en" : "pt")) * dir;
  }) : rows), [rows, key, dir]);
  const th = (k: string, label: ReactNode, opts: { desc?: boolean; className?: string } = {}) => (
    <th className={[opts.className, key === k && dir > 0 ? "sorted-asc" : "", key === k && dir < 0 ? "sorted-desc" : ""].filter(Boolean).join(" ") || undefined}
      onClick={() => { setDir(key === k ? -dir : opts.desc ? -1 : 1); setKey(k); }} data-sort={k}>{label}</th>
  );
  return { sorted, th };
}

// ------------------------------------------------------------- select personalizado
export type Opt = { value: string; label: string; color?: string; group?: string };
/** Dropdown estilizado (mesmas classes do site antigo). Com mais de 12 opções, ganha busca. */
export function Select({ value, onChange, options, placeholder, className = "", ariaLabel }: { value: string; onChange: (v: string) => void; options: Opt[]; placeholder?: string; className?: string; ariaLabel?: string }) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [q, setQ] = useState("");
  const [hl, setHl] = useState(-1);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const many = options.length > 12;
  const cur = options.find((o) => o.value === value);
  const visible = useMemo(() => { const n = norm(q); return options.filter((o) => !n || norm(o.label).includes(n)); }, [options, q]);

  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("click", click); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("click", click); document.removeEventListener("keydown", key); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector(".select-opt.hl, .select-opt.sel")?.scrollIntoView({ block: "nearest" });
  }, [open, hl]);

  const doOpen = () => {
    const r = btn.current!.getBoundingClientRect();
    setUp(window.innerHeight - r.bottom < 320 && r.top > 340);
    setQ(""); setHl(options.findIndex((o) => o.value === value)); setOpen(true);
  };
  const choose = (o?: Opt) => { if (!o) return; onChange(o.value); setOpen(false); btn.current?.focus(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key) && e.target === btn.current) { e.preventDefault(); doOpen(); } return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setHl((h) => Math.min(visible.length - 1, h + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHl((h) => Math.max(0, h - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); choose(visible[hl]); }
    else if (e.key === "Tab") setOpen(false);
  };
  let lastGroup: string | undefined;
  return (
    <div ref={wrap} className={`select${open ? " open" : ""}${up ? " up" : ""} ${className}`} onKeyDown={onKey}>
      <button ref={btn} type="button" className="select-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel} onClick={() => (open ? setOpen(false) : doOpen())}>
        <span className={`val${!value ? " placeholder" : ""}`}>
          {cur?.color && <span className="dot" style={{ display: "inline-block", width: 9, height: 9, borderRadius: "50%", marginRight: 7, background: cur.color, boxShadow: `0 0 8px ${cur.color}` }} />}
          {cur ? cur.label : placeholder || ""}
        </span>
        <Ic n="chev" className="chev" />
      </button>
      {open && (
        <div className="select-menu" role="listbox">
          {many && <input className="input search" type="search" placeholder={`${t("search")}…`} value={q} autoFocus onChange={(e) => { setQ(e.target.value); setHl(0); }} />}
          <div className="opts">
            {visible.map((o, i) => {
              const head = o.group && o.group !== lastGroup ? <div className="select-group">{o.group}</div> : null;
              lastGroup = o.group;
              return (
                <span key={o.value + i} style={{ display: "contents" }}>
                  {head}
                  <div className={`select-opt${o.value === value ? " sel" : ""}${i === hl ? " hl" : ""}`} role="option" aria-selected={o.value === value} onClick={() => choose(o)}>
                    {o.color && <span className="dot" style={{ background: o.color, color: o.color }} />}<span>{o.label}</span>
                  </div>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------- aviso rápido
let toastEl: HTMLDivElement | null = null;
let toastTimer = 0;
export function toast(msg: string) {
  if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "toast"; document.body.append(toastEl); }
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl!.classList.remove("show"), 1800);
}
export function copyText(txt: string) {
  (navigator.clipboard?.writeText(txt) || Promise.reject()).then(() => toast(t("copied")), () => toast(txt));
}
export { asset };
