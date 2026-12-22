// Acesso do admin pela topbar: "Entrar" abre um modal de login; logado, vira um menu com os atalhos.
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { toast } from "../lib/ui";
import { supabase, useAuth } from "../arena/api";
import { Modal } from "../arena/parts";

/** Formulário de login (usado no modal e na rota /admin). */
export function LoginForm({ onDone }: { onDone?: () => void }) {
  const { refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
    if (error) { setErr(/invalid login/i.test(error.message) ? tr("E-mail ou senha incorretos.", "Wrong e-mail or password.") : error.message); setBusy(false); return; }
    await refresh();
    setBusy(false);
    toast(tr("Autenticado! Os botões de cadastro já aparecem nas telas de Treinadores e Torneios.", "Logged in! The create buttons now show on the Trainers and Tournaments pages."));
    onDone?.();
  };
  return (
    <form className="login-form" onSubmit={submit}>
      <div className="lf-head">
        <span className="lf-badge"><Ic n="shield" /></span>
        <div><h2>{tr("Entrar como admin", "Admin login")}</h2><p>{tr("Para cadastrar treinadores, criar torneios e lançar resultados.", "To register trainers, create tournaments and record results.")}</p></div>
      </div>
      <label className="lf-field"><Ic n="globe" /><input type="email" autoComplete="username" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></label>
      <label className="lf-field"><Ic n="lock" /><input type={show ? "text" : "password"} autoComplete="current-password" placeholder={tr("Senha", "Password")} value={pass} onChange={(e) => setPass(e.target.value)} required />
        <button type="button" className="lf-eye" onClick={() => setShow(!show)}>{show ? tr("ocultar", "hide") : tr("mostrar", "show")}</button></label>
      {err && <div className="form-err"><Ic n="warn" /> {err}</div>}
      <button className="btn primary lf-submit" disabled={busy}>{busy ? tr("Entrando…", "Logging in…") : <><Ic n="check" /> {tr("Entrar", "Log in")}</>}</button>
    </form>
  );
}

function ChangePassword({ onDone }: { onDone: () => void }) {
  const [pass, setPass] = useState("");
  const [pass2, setPass2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pass !== pass2) { setErr(tr("As senhas não batem.", "Passwords don't match.")); return; }
    setBusy(true); setErr("");
    const { error } = await supabase.auth.updateUser({ password: pass });
    setBusy(false);
    if (error) { setErr(error.message); return; }
    toast(tr("Senha alterada!", "Password changed!"));
    onDone();
  };
  return (
    <form className="login-form" onSubmit={save}>
      <label className="lf-field"><Ic n="lock" /><input type="password" autoComplete="new-password" minLength={8} placeholder={tr("Nova senha (mín. 8)", "New password (min. 8)")} value={pass} onChange={(e) => setPass(e.target.value)} required autoFocus /></label>
      <label className="lf-field"><Ic n="lock" /><input type="password" autoComplete="new-password" minLength={8} placeholder={tr("Repita a nova senha", "Repeat new password")} value={pass2} onChange={(e) => setPass2(e.target.value)} required /></label>
      {err && <div className="form-err"><Ic n="warn" /> {err}</div>}
      <button className="btn primary lf-submit" disabled={busy}><Ic n="check" /> {busy ? "…" : tr("Salvar nova senha", "Save new password")}</button>
    </form>
  );
}

export function AdminMenu() {
  const { session, isAdmin } = useAuth();
  const nav = useNavigate();
  const [modal, setModal] = useState<"login" | "password" | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  const go = (to: string) => { setOpen(false); nav(to); };
  const logout = async () => { setOpen(false); await supabase.auth.signOut(); toast(tr("Você saiu do modo admin.", "You left admin mode.")); };

  return (
    <div className="admin-menu" ref={box}>
      {session ? (
        <button type="button" className={`admin-btn on${open ? " active" : ""}`} onClick={() => setOpen(!open)} aria-expanded={open}>
          <Ic n="shield" /><span>Admin</span><Ic n="chev" className="am-chev" />
        </button>
      ) : (
        <button type="button" className="admin-btn" onClick={() => setModal("login")} title={tr("Entrar como admin", "Admin login")}>
          <Ic n="lock" /><span>{tr("Entrar", "Log in")}</span>
        </button>
      )}

      {open && session && (
        <div className="am-pop" role="menu">
          <div className="am-who">
            <span className="am-dot" />
            <div><b>{isAdmin ? tr("Modo admin ativo", "Admin mode on") : tr("Conta sem permissão", "No permission")}</b><small>{session.user.email}</small></div>
          </div>
          {isAdmin && <>
            <button role="menuitem" onClick={() => go("/trainers?new=1")}><Ic n="users" /> {tr("Cadastrar treinador", "Register trainer")}</button>
            <button role="menuitem" onClick={() => go("/tournaments?new=1")}><Ic n="trophy" /> {tr("Criar torneio", "Create tournament")}</button>
            <div className="am-sep" />
          </>}
          <button role="menuitem" onClick={() => { setOpen(false); setModal("password"); }}><Ic n="lock" /> {tr("Trocar senha", "Change password")}</button>
          <button role="menuitem" className="am-out" onClick={logout}><Ic n="logout" /> {tr("Sair", "Log out")}</button>
        </div>
      )}

      {modal === "login" && <Modal title="" onClose={() => setModal(null)}><LoginForm onDone={() => setModal(null)} /></Modal>}
      {modal === "password" && <Modal title={tr("Trocar senha", "Change password")} onClose={() => setModal(null)}><ChangePassword onDone={() => setModal(null)} /></Modal>}
    </div>
  );
}
