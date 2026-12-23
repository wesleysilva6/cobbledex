// "Quem é você?": o treinador se identifica com o PIN que o admin criou (bolão, listas da roleta, roleta ao vivo).
// Fica guardado só neste navegador.
import { useState, useSyncExternalStore } from "react";
import { tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { Select, toast } from "../lib/ui";
import { useAsync } from "../lib/data";
import { verifyPin, trainersWithPin, type Trainer } from "./api";
import { Avatar, Modal } from "./parts";

export type Me = { id: string; pin: string };
const KEY = "cobbledex.me";
const read = (): Me | null => { try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); return v?.id && v?.pin ? v : null; } catch { return null; } };
let current = read();
const subs = new Set<() => void>();
export function setMe(m: Me | null) {
  current = m;
  if (m) localStorage.setItem(KEY, JSON.stringify(m)); else localStorage.removeItem(KEY);
  subs.forEach((f) => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useMe = () => useSyncExternalStore(subscribe, () => current);

/** Barra "Você é: Fulano · trocar" ou o botão de entrar. */
export function WhoAmI({ trainers, hint }: { trainers: Trainer[]; hint?: string }) {
  const me = useMe();
  const [open, setOpen] = useState(false);
  const t = me ? trainers.find((x) => x.id === me.id) : null;
  return (
    <div className="whoami">
      {t ? <>
        <Avatar t={t} size={30} />
        <span><small>{tr("Você é", "You are")}</small><b>{t.name}</b></span>
        <button className="btn ghost sm" onClick={() => { setMe(null); toast(tr("Você saiu.", "Signed out.")); }}><Ic n="logout" /> {tr("Sair", "Sign out")}</button>
      </> : <>
        <Ic n="users" />
        <span className="muted">{hint || tr("Entre com seu PIN de treinador para participar.", "Sign in with your trainer PIN to take part.")}</span>
        <button className="btn primary sm" onClick={() => setOpen(true)}><Ic n="lock" /> {tr("Entrar como treinador", "Sign in as trainer")}</button>
      </>}
      {open && <Modal title={tr("Quem é você?", "Who are you?")} onClose={() => setOpen(false)}><PinForm trainers={trainers} onDone={() => setOpen(false)} /></Modal>}
    </div>
  );
}

function PinForm({ trainers, onDone }: { trainers: Trainer[]; onDone: () => void }) {
  const { data: withPin } = useAsync(() => trainersWithPin());
  const [id, setId] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const list = trainers.filter((t) => t.active && (!withPin || withPin.includes(t.id)));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try { await verifyPin(id, pin); setMe({ id, pin }); toast(tr("Pronto! Você entrou.", "Done! You're in.")); onDone(); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <form className="arena-form" onSubmit={submit}>
      <p className="muted" style={{ margin: 0 }}>{tr("Cada treinador tem um PIN de 4 a 8 números, criado pelo admin. Ele fica salvo só neste navegador.", "Each trainer has a 4–8 digit PIN, set by the admin. It's saved only in this browser.")}</p>
      {withPin && !list.length ? <div className="notice"><Ic n="info" /><div>{tr("Nenhum treinador tem PIN ainda. O admin cria na edição de cada treinador.", "No trainer has a PIN yet. The admin sets it when editing each trainer.")}</div></div> : <>
        <label>{tr("Treinador", "Trainer")}<Select value={id} onChange={setId} placeholder={tr("Escolha você", "Pick yourself")} options={list.map((t) => ({ value: t.id, label: t.name }))} /></label>
        <label>PIN<input className="input mono" inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="••••" /></label>
      </>}
      {err && <div className="form-err"><Ic n="warn" /> {err}</div>}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={onDone}>{tr("Cancelar", "Cancel")}</button>
        <button className="btn primary" disabled={busy || !id || pin.length < 4}><Ic n="check" /> {busy ? tr("Conferindo…", "Checking…") : tr("Entrar", "Sign in")}</button>
      </div>
    </form>
  );
}
