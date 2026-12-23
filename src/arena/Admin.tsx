// Rota /admin: só um login centralizado. Logado, volta para o início (o resto fica no menu da topbar).
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "./auth";
import { LoginForm } from "../components/AdminMenu";

export default function Admin() {
  const { session, ready } = useAuth();
  const nav = useNavigate();
  if (!ready) return null;
  if (session) return <Navigate to="/" replace />;
  return <div className="login-page"><div className="card"><LoginForm onDone={() => nav("/")} /></div></div>;
}
