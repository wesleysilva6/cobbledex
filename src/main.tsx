import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./styles/style.css";
import "./styles/arena.css";

// links antigos do GitHub Pages usavam hash (#/pokemon/x): converte para a rota nova
if (location.hash.startsWith("#/")) history.replaceState(null, "", location.hash.slice(1));

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
