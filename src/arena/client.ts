// Cliente Supabase. Só é carregado quando alguém abre a Arena ou já tem sessão de admin
// (fica num pedaço separado do bundle, fora do carregamento inicial do guia).
import { createClient } from "@supabase/supabase-js";
import { clientReady, SB_URL, SB_KEY } from "./auth";

export const supabase = createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
clientReady(supabase);
