// Sessão do admin sem puxar o Supabase no carregamento inicial: o cliente vem sob demanda.
import { createContext, useContext, useEffect, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";

export const SB_URL = import.meta.env.VITE_SUPABASE_URL as string;
export const SB_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
const STORE_KEY = `sb-${new URL(SB_URL).hostname.split(".")[0]}-auth-token`;

let client: SupabaseClient | null = null;
const waiting = new Set<(c: SupabaseClient) => void>();
/** Chamado por client.ts assim que o cliente existe (por qualquer caminho de import). */
export function clientReady(c: SupabaseClient) { client = c; waiting.forEach((f) => f(c)); waiting.clear(); }
export const loadClient = (): Promise<SupabaseClient> => (client ? Promise.resolve(client) : import("./client").then((m) => m.supabase));
const hasStoredSession = () => { try { return !!localStorage.getItem(STORE_KEY); } catch { return false; } };

type Auth = { session: Session | null; isAdmin: boolean; ready: boolean; refresh: () => Promise<void> };
export const AuthCtx = createContext<Auth>({ session: null, isAdmin: false, ready: false, refresh: async () => {} });
export const useAuth = () => useContext(AuthCtx);

export function useAuthState(): Auth {
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [ready, setReady] = useState(false);
  const check = async (sb: SupabaseClient, s: Session | null) => {
    setSession(s);
    if (!s) { setIsAdmin(false); setReady(true); return; }
    const { data } = await sb.rpc("claim_admin");
    setIsAdmin(!!data);
    setReady(true);
  };
  useEffect(() => {
    let alive = true;
    let unsub = () => {};
    const attach = (sb: SupabaseClient) => {
      if (!alive) return;
      sb.auth.getSession().then(({ data }) => { if (alive) check(sb, data.session); });
      // não chamar o Supabase de dentro do callback (trava o lock de auth): adia um tique
      const { data: sub } = sb.auth.onAuthStateChange((_e, s) => { setTimeout(() => alive && check(sb, s), 0); });
      unsub = () => sub.subscription.unsubscribe();
    };
    if (client || hasStoredSession()) loadClient().then(attach);
    else { setReady(true); waiting.add(attach); }
    return () => { alive = false; waiting.delete(attach); unsub(); };
  }, []);
  return { session, isAdmin, ready, refresh: async () => { const sb = await loadClient(); const { data } = await sb.auth.getSession(); await check(sb, data.session); } };
}
