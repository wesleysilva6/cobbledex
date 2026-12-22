// Liga o visualizador 3D (three.js) a um elemento da página e o desmonta ao sair.
import { useEffect, useRef, useState, type RefObject } from "react";
import { createViewer as create } from "../lib/viewer";

// o viewer é JS sem tipos: descreve aqui só o que o hook usa
const createViewer = create as unknown as (el: HTMLElement, o: { autoRotate?: boolean; yaw?: number; onFail?: () => void }) => Promise<Viewer | null>;

export type Viewer = { show: (look: unknown, shiny?: boolean) => Promise<void>; dispose: () => void; toggle: () => boolean; reset: () => void };

export function useViewer(stage: RefObject<HTMLElement | null>, opts: { autoRotate?: boolean; yaw?: number } = {}) {
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [failed, setFailed] = useState(false);
  const optsRef = useRef(opts);
  useEffect(() => {
    if (!stage.current) return;
    let alive = true;
    let v: Viewer | null = null;
    setFailed(false);
    createViewer(stage.current, { ...optsRef.current, onFail: () => alive && setFailed(true) }).then((x: Viewer | null) => {
      v = x;
      if (!alive) { x?.dispose(); return; }
      if (x) setViewer(x); else setFailed(true);
    });
    return () => { alive = false; v?.dispose(); setViewer(null); };
  }, [stage]);
  return { viewer, failed };
}
