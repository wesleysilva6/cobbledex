// Janela modal (portal no <body>: a topbar tem backdrop-filter, que prenderia o fundo fixo dentro dela).
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { tr } from "../lib/i18n";
import { Ic } from "../lib/icons";

export function Modal({ title, onClose, children, wide }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    document.documentElement.classList.add("modal-open");
    return () => { document.removeEventListener("keydown", k); document.documentElement.classList.remove("modal-open"); };
  }, [onClose]);
  return createPortal(
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal${wide ? " wide" : ""}`} role="dialog" aria-modal="true">
        <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label={tr("Fechar", "Close")}><Ic n="x" /></button></div>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
