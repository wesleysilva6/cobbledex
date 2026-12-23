// Peças da Arena: avatar do treinador, seletor de elementos, modal, formulário de treinador.
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { TYPES, typeName, TypeIcon, TypeBadge, tcVar, cssVars, Select, MonImg, toast } from "../lib/ui";
import { getDex, useAsync } from "../lib/data";
import { supabase, q, uploadPhoto, adminSetPin, trainersWithPin, type Trainer } from "./api";
import type { Mon } from "../lib/data";
export { Modal } from "../components/Modal";

export const initials = (name: string) => name.replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

/** Foto do treinador com anel na cor do(s) elemento(s); sem foto, as iniciais. */
export function Avatar({ t, size = 48, ring = true }: { t?: Pick<Trainer, "name" | "photo_url" | "types"> | null; size?: number; ring?: boolean }) {
  const [broken, setBroken] = useState(false);
  const c1 = t?.types?.[0] ? `var(--t-${t.types[0]})` : "var(--line-2)";
  const c2 = t?.types?.[1] ? `var(--t-${t.types[1]})` : c1;
  return (
    <span className={`avatar${ring ? " ring" : ""}`} style={cssVars({ "--sz": `${size}px`, "--c1": c1, "--c2": c2 })}>
      {t?.photo_url && !broken ? <img src={t.photo_url} alt="" loading="lazy" onError={() => setBroken(true)} /> : <b>{t ? initials(t.name) : "?"}</b>}
    </span>
  );
}

/** Nome do treinador com link. */
export const TrainerLink = ({ t, avatar = true, size = 28 }: { t?: Trainer | null; avatar?: boolean; size?: number }) =>
  t ? <Link className="trainer-link" to={`/trainer/${t.id}`}>{avatar && <Avatar t={t} size={size} />}<span>{t.name}</span></Link> : <span className="muted">—</span>;

export const ElementChips = ({ types }: { types: string[] }) =>
  <>{types.map((tp) => <span key={tp} className="type" style={tcVar(tp)}><TypeIcon tp={tp} />{typeName(tp)}</span>)}</>;

/** Escolha de até `max` elementos (tipos). */
export function TypePicker({ value, onChange, max = 2 }: { value: string[]; onChange: (v: string[]) => void; max?: number }) {
  return (
    <div className="type-picker">
      {TYPES.map((tp) => {
        const on = value.includes(tp);
        return (
          <button type="button" key={tp} className={`tp-opt${on ? " on" : ""}`} style={tcVar(tp)} title={typeName(tp)}
            onClick={() => onChange(on ? value.filter((x) => x !== tp) : [...value, tp].slice(-max))}>
            <TypeBadge tp={tp} /><span>{typeName(tp)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Botão que confirma antes de uma ação destrutiva. */
export function ConfirmBtn({ onConfirm, children, className = "btn ghost sm danger", msg }: { onConfirm: () => void | Promise<void>; children: ReactNode; className?: string; msg: string }) {
  return <button type="button" className={className} onClick={() => { if (confirm(msg)) onConfirm(); }}>{children}</button>;
}

/** Cadastro / edição de treinador (admin). */
export function TrainerForm({ initial, onDone }: { initial?: Trainer | null; onDone: (saved?: Trainer) => void }) {
  const [name, setName] = useState(initial?.name || "");
  const [nickname, setNick] = useState(initial?.nickname || "");
  const [types, setTypes] = useState<string[]>(initial?.types || []);
  const [fav, setFav] = useState(initial?.favorite_pokemon || "");
  const [bio, setBio] = useState(initial?.bio || "");
  const [active, setActive] = useState(initial?.active ?? true);
  const [photo, setPhoto] = useState(initial?.photo_url || "");
  const [file, setFile] = useState<File | null>(null);
  const [pin, setPin] = useState("");
  const [clearPin, setClearPin] = useState(false);
  const { data: withPin } = useAsync(() => trainersWithPin());
  const hasPin = !!initial && !!withPin?.includes(initial.id);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : photo), [file, photo]);
  const { data: dex } = useAsync(() => getDex());
  const monOpts = useMemo(() => (dex || []).filter((d) => d.impl).sort((a, b) => a.name.localeCompare(b.name)).map((d) => ({ value: d.id, label: d.name })), [dex]);
  const favMon = dex?.find((d) => d.id === fav);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setErr(tr("Dê um nome ao treinador.", "Give the trainer a name.")); return; }
    if (!types.length) { setErr(tr("Escolha pelo menos 1 elemento.", "Pick at least 1 element.")); return; }
    if (pin && !/^\d{4,8}$/.test(pin)) { setErr(tr("O PIN precisa ter de 4 a 8 números.", "The PIN needs 4 to 8 digits.")); return; }
    setBusy(true); setErr("");
    try {
      const photo_url = file ? await uploadPhoto(file) : photo || null;
      const row = { name: name.trim(), nickname: nickname.trim() || null, types, favorite_pokemon: fav || null, bio: bio.trim() || null, active, photo_url };
      const saved = initial
        ? await q<Trainer>(supabase.from("trainers").update(row).eq("id", initial.id).select().single())
        : await q<Trainer>(supabase.from("trainers").insert(row).select().single());
      if (pin) await adminSetPin(saved.id, pin); else if (clearPin) await adminSetPin(saved.id, "");
      toast(tr("Treinador salvo!", "Trainer saved!"));
      onDone(saved);
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };

  return (
    <form className="arena-form" onSubmit={save}>
      <div className="tf-top">
        <label className="photo-drop" style={cssVars({ "--c1": types[0] ? `var(--t-${types[0]})` : "var(--line-2)", "--c2": types[1] ? `var(--t-${types[1]})` : types[0] ? `var(--t-${types[0]})` : "var(--line-2)" })}>
          {preview ? <img src={preview} alt="" /> : <span><Ic n="camera" /><small>{tr("Enviar foto", "Upload photo")}</small></span>}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => { const f = e.target.files?.[0]; if (f) { if (f.size > 5 * 1024 * 1024) { setErr(tr("Foto acima de 5 MB.", "Photo over 5 MB.")); return; } setFile(f); } }} />
        </label>
        <div className="tf-fields">
          <label>{tr("Nome do treinador", "Trainer name")}<input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoFocus /></label>
          <label>{tr("Nick no Minecraft", "Minecraft nickname")}<input className="input" value={nickname} onChange={(e) => setNick(e.target.value)} maxLength={40} placeholder="Steve" /></label>
          {(preview) && <button type="button" className="btn ghost sm" onClick={() => { setFile(null); setPhoto(""); }}><Ic n="trash" /> {tr("Tirar foto", "Remove photo")}</button>}
        </div>
      </div>
      <div className="tf-block">
        <div className="tf-label"><Ic n="flame" /> {tr("Elemento do treinador", "Trainer element")} <small className="muted">{tr("(1 ou 2 tipos, como um líder de ginásio)", "(1 or 2 types, like a gym leader)")}</small></div>
        <TypePicker value={types} onChange={setTypes} />
      </div>
      <div className="tf-grid">
        <label>{tr("Pokémon favorito (parceiro)", "Favourite Pokémon (partner)")}
          <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
            {favMon && <span className="fav-mini"><MonImg p={favMon} /></span>}
            <div style={{ flex: 1 }}><Select value={fav} onChange={setFav} options={[{ value: "", label: tr("— nenhum —", "— none —") }, ...monOpts]} /></div>
          </div>
        </label>
        <label className="switch" style={{ alignSelf: "end" }}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> {tr("Ativo (aparece nos torneios)", "Active (shows up in tournaments)")}</label>
      </div>
      <div className="tf-block">
        <div className="tf-label"><Ic n="lock" /> {tr("PIN do treinador", "Trainer PIN")} <small className="muted">{tr("(4 a 8 números · para o bolão, salvar listas e girar a roleta ao vivo)", "(4–8 digits · for predictions, saving lists and live wheel spins)")}</small></div>
        <div className="row" style={{ gap: 8 }}>
          <input className="input mono" style={{ maxWidth: 180 }} inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={(e) => { setPin(e.target.value.replace(/\D/g, "")); setClearPin(false); }} placeholder={hasPin ? tr("•••• (já tem)", "•••• (set)") : tr("novo PIN", "new PIN")} />
          {hasPin && <span className="chip green"><Ic n="check" /> {tr("PIN definido", "PIN set")}</span>}
          {hasPin && <label className="switch"><input type="checkbox" checked={clearPin} onChange={(e) => { setClearPin(e.target.checked); setPin(""); }} /> {tr("Apagar PIN", "Remove PIN")}</label>}
        </div>
        <small className="muted">{tr("O site guarda só uma versão embaralhada (não dá para ver o PIN depois). Esqueceu? Crie outro aqui.", "Only a hashed version is stored (the PIN can't be read back). Forgot it? Set a new one here.")}</small>
      </div>
      <label>{tr("Sobre / lema", "About / motto")}<textarea className="input" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} placeholder={tr("Especialista em Fogo, nunca perde uma revanche…", "Fire specialist, never loses a rematch…")} /></label>
      {err && <div className="form-err"><Ic n="warn" /> {err}</div>}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={() => onDone()}>{tr("Cancelar", "Cancel")}</button>
        <button className="btn primary" disabled={busy}><Ic n="check" /> {busy ? tr("Salvando…", "Saving…") : tr("Salvar treinador", "Save trainer")}</button>
      </div>
    </form>
  );
}

/** Sprites do time (até 6). */
export function TeamStrip({ team, dex, size = 34, empty, link = true }: { team: string[]; dex: Record<string, Mon>; size?: number; empty?: ReactNode; link?: boolean }) {
  if (!team.length) return <>{empty ?? null}</>;
  return (
    <span className="team-strip" style={cssVars({ "--ts": `${size}px` })}>
      {team.map((id, i) => { const p = dex[id]; if (!p) return <span key={i} className="ts-unknown">?</span>;
        // dentro de outro link/botão não pode haver <a>: vira só a imagem
        return link ? <Link key={i} to={`/pokemon/${id}`} title={p.name} onClick={(e) => e.stopPropagation()}><MonImg p={p} alt={p.name} /></Link> : <span key={i} className="ts-mon" title={p.name}><MonImg p={p} alt={p.name} /></span>; })}
    </span>
  );
}
