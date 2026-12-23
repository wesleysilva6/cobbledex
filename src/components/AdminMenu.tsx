// Acesso do admin pela topbar: "Entrar" abre um modal de login; logado, vira um menu com os atalhos.
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { tr } from "../lib/i18n";
import { Ic } from "../lib/icons";
import { toast } from "../lib/ui";
import { useAuth, loadClient } from "../arena/auth";
import { Modal } from "./Modal";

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
    const sb = await loadClient();
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: pass });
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
    const { error } = await (await loadClient()).auth.updateUser({ password: pass });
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

type Settings = { discord_webhook: string; site_url: string; notify_matches: string; notify_start: string; notify_finish: string; notify_reminders: string; notify_challenges: string };
/** Avisos automáticos no Discord (o banco manda a mensagem quando sai resultado, começa ou termina torneio). */
function Notifications({ onDone }: { onDone: () => void }) {
  const [s, setS] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { loadClient().then((sb) => sb.rpc("admin_settings")).then(({ data, error }) => { if (error) setErr(error.message); else setS(data as Settings); }); }, []);
  const set = (k: keyof Settings, v: string) => setS((x) => (x ? { ...x, [k]: v } : x));
  const save = async (test = false) => {
    if (!s) return;
    setBusy(true); setErr("");
    const sb = await loadClient();
    const { error } = await sb.rpc("admin_set_settings", { p: { ...s, discord_webhook: s.discord_webhook.trim(), site_url: s.site_url.trim().replace(/\/$/, "") } });
    if (!error && test) {
      const r = await sb.rpc("admin_test_notify");
      if (r.error) setErr(r.error.message); else toast(tr("Mensagem de teste enviada! Confira o canal.", "Test message sent! Check the channel."));
    }
    setBusy(false);
    if (error) { setErr(error.message); return; }
    if (!test) { toast(tr("Notificações salvas!", "Notifications saved!")); onDone(); }
  };
  if (!s) return err ? <div className="form-err"><Ic n="warn" /> {err}</div> : <p className="muted">{tr("Carregando…", "Loading…")}</p>;
  const sw = (k: keyof Settings, label: string) => <label className="switch"><input type="checkbox" checked={s[k] === "true"} onChange={(e) => set(k, String(e.target.checked))} /> {label}</label>;
  return (
    <form className="arena-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <p className="muted" style={{ margin: 0 }}>{tr("Cole o link de um webhook do Discord e o site avisa o grupo sozinho. Para criar: no canal do Discord, ⚙️ Editar canal → Integrações → Webhooks → Novo webhook → Copiar URL.", "Paste a Discord webhook link and the site will post to your group on its own. To create one: on the Discord channel, ⚙️ Edit channel → Integrations → Webhooks → New webhook → Copy URL.")}</p>
      <label>{tr("Webhook do Discord", "Discord webhook")}<input className="input mono" value={s.discord_webhook} onChange={(e) => set("discord_webhook", e.target.value)} placeholder="https://discord.com/api/webhooks/…" /></label>
      <div className="notif-opts">
        {sw("notify_matches", tr("⚔️ Cada resultado de partida", "⚔️ Every match result"))}
        {sw("notify_start", tr("🔥 Quando um torneio começa", "🔥 When a tournament starts"))}
        {sw("notify_finish", tr("🏆 Campeão e pódio no fim do torneio", "🏆 Champion and podium when it ends"))}
        {sw("notify_reminders", tr("⏰ Lembrete 1 hora antes de cada partida marcada", "⏰ Reminder 1 hour before each scheduled match"))}
        {sw("notify_challenges", tr("🎯 Quando sai um desafio novo", "🎯 When a new challenge is posted"))}
      </div>
      <label>{tr("Endereço do site (vai nos links)", "Site address (used in links)")}<input className="input mono" value={s.site_url} onChange={(e) => set("site_url", e.target.value)} /></label>
      <div className="notice"><Ic n="info" /><div>{tr("WhatsApp não aceita mensagens automáticas de graça; para ele, use o botão “WhatsApp” na página do torneio, que monta o resumo pronto para mandar.", "WhatsApp doesn't allow free automated messages; use the “WhatsApp” button on the tournament page, which prepares a summary to send.")}</div></div>
      {err && <div className="form-err"><Ic n="warn" /> {err}</div>}
      <div className="form-actions">
        <button type="button" className="btn ghost" disabled={busy || !s.discord_webhook.trim()} onClick={() => save(true)}><Ic n="play" /> {tr("Salvar e testar", "Save & test")}</button>
        <button className="btn primary" disabled={busy}><Ic n="check" /> {tr("Salvar", "Save")}</button>
      </div>
    </form>
  );
}

/** Baixa tudo da Arena num JSON (para guardar uma cópia). */
async function downloadBackup() {
  const sb = await loadClient();
  const tables = ["seasons", "trainers", "tournaments", "tournament_participants", "matches", "challenges", "challenge_completions", "predictions", "wheel_lists", "drafts"] as const;
  const out: Record<string, unknown> = { app: "CobbleDex Arena", exported_at: new Date().toISOString() };
  for (const t of tables) {
    const { data, error } = await sb.from(t).select("*");
    if (error) { toast(error.message); return; }
    out[t] = data;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
  a.download = `cobbledex-arena-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(tr("Backup baixado!", "Backup downloaded!"));
}

export function AdminMenu() {
  const { session, isAdmin } = useAuth();
  const nav = useNavigate();
  const [modal, setModal] = useState<"login" | "password" | "notify" | null>(null);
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
  const logout = async () => { setOpen(false); await (await loadClient()).auth.signOut(); toast(tr("Você saiu do modo admin.", "You left admin mode.")); };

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
            <button role="menuitem" onClick={() => go("/challenges?new=1")}><Ic n="target" /> {tr("Criar desafio", "Create challenge")}</button>
            <button role="menuitem" onClick={() => go("/ranking?season=new")}><Ic n="medal" /> {tr("Nova temporada", "New season")}</button>
            <div className="am-sep" />
            <button role="menuitem" onClick={() => { setOpen(false); setModal("notify"); }}><Ic n="bell" /> {tr("Avisos no Discord", "Discord alerts")}</button>
            <button role="menuitem" onClick={() => go("/history")}><Ic n="clock" /> {tr("Histórico de alterações", "Change history")}</button>
            <button role="menuitem" onClick={() => { setOpen(false); downloadBackup(); }}><Ic n="download" /> {tr("Baixar backup", "Download backup")}</button>
            <div className="am-sep" />
          </>}
          <button role="menuitem" onClick={() => { setOpen(false); setModal("password"); }}><Ic n="lock" /> {tr("Trocar senha", "Change password")}</button>
          <button role="menuitem" className="am-out" onClick={logout}><Ic n="logout" /> {tr("Sair", "Log out")}</button>
        </div>
      )}

      {modal === "login" && <Modal title="" onClose={() => setModal(null)}><LoginForm onDone={() => setModal(null)} /></Modal>}
      {modal === "notify" && <Modal title={tr("Avisos no Discord", "Discord alerts")} onClose={() => setModal(null)}><Notifications onDone={() => setModal(null)} /></Modal>}
      {modal === "password" && <Modal title={tr("Trocar senha", "Change password")} onClose={() => setModal(null)}><ChangePassword onDone={() => setModal(null)} /></Modal>}
    </div>
  );
}
