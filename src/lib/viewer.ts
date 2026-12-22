// @ts-nocheck -- portado do JS original; os tipos do three são verificados só onde importa
// Visualizador 3D dos modelos do Cobblemon: three.js para desenhar, model-core.js para
// montar a geometria Bedrock e tocar a animação "idle" do mod (pose calculada na CPU).
import { compileGeo, animate, posedVertices } from "./model-core.js";
import { asset } from "./data";

let threeP = null;
const getThree = () => (threeP ||= import("three"));

const modelCache = new Map();
function loadModel(url) {
  if (!modelCache.has(url)) {
    modelCache.set(url, fetch(asset(url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((m) => {
      const model = compileGeo(m.geo);
      // bones escondidos pela pose (e todos os filhos deles)
      const hide = new Set(m.hide || []);
      const hidden = new Set();
      model.bones.forEach((b, i) => { if (hide.has(b.n.toLowerCase()) || (b.p >= 0 && hidden.has(b.p))) hidden.add(i); });
      return { model, idle: m.idle, hidden };
    }).catch((e) => { modelCache.delete(url); throw e; }));
  }
  return modelCache.get(url);
}

const DEG = Math.PI / 180;

/**
 * Cria um visualizador dentro de `stage` (posição relativa). Retorna { show(look, shiny), dispose() }.
 * Se WebGL ou o three.js não carregarem, chama onFail() para a página mostrar a imagem estática.
 */
export async function createViewer(stage, { onFail, autoRotate = false, yaw = 145 } = {}) {
  let THREE;
  try { THREE = await getThree(); } catch (e) { onFail?.(e); return null; }
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  } catch (e) { onFail?.(e); return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  stage.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 5000);
  scene.add(new THREE.AmbientLight(0xffffff, 1.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-0.6, 1, 1.2);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffffff, 0.5);
  rim.position.set(1, 0.3, -1);
  scene.add(rim);

  const pivot = new THREE.Group();
  scene.add(pivot);
  let mesh = null, current = null, token = 0;
  let rotY = yaw * DEG, rotX = 8 * DEG, targetY = rotY, targetX = rotX;
  const t0 = performance.now();
  const texLoader = new THREE.TextureLoader();
  const texCache = new Map();
  const loadTex = (url) => {
    if (!texCache.has(url)) texCache.set(url, new Promise((res, rej) => texLoader.load(asset(url), (tx) => {
      tx.magFilter = THREE.NearestFilter; tx.minFilter = THREE.NearestFilter; tx.generateMipmaps = false;
      tx.flipY = false; tx.colorSpace = THREE.SRGBColorSpace;
      res(tx);
    }, undefined, rej)));
    return texCache.get(url);
  };

  const resize = () => {
    const w = stage.clientWidth || 300, h = stage.clientHeight || 300;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  resize();

  function build(m, tex) {
    const { model, hidden } = m;
    const quads = model.quads;
    const pos = new Float32Array(quads.length * 12);
    const uv = new Float32Array(quads.length * 8);
    const idx = [];
    quads.forEach((q, i) => {
      for (let k = 0; k < 4; k++) { uv[i * 8 + k * 2] = q.uv[k][0]; uv[i * 8 + k * 2 + 1] = q.uv[k][1]; }
      if (hidden.has(q.b)) return;
      const o = i * 4;
      idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mat = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, transparent: false });
    return new THREE.Mesh(g, mat);
  }

  function pose(t) {
    if (!mesh || !current) return;
    const p = current.m.idle ? animate(current.m.idle, t) : {};
    const v = posedVertices(current.m.model, p);
    const attr = mesh.geometry.getAttribute("position");
    attr.array.set(v);
    attr.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
  }

  function frame() {
    const g = mesh.geometry;
    pose(0);
    g.computeBoundingBox();
    // caixa só dos vértices visíveis
    const box = new THREE.Box3();
    const a = g.getAttribute("position").array, id = g.getIndex().array;
    const v = new THREE.Vector3();
    for (let i = 0; i < id.length; i++) { v.set(a[id[i] * 3], a[id[i] * 3 + 1], a[id[i] * 3 + 2]); box.expandByPoint(v); }
    if (box.isEmpty()) box.copy(g.boundingBox);
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    mesh.position.set(-c.x, -c.y, -c.z);
    const radius = Math.max(s.x, s.y, s.z) * 0.54 + 1;
    camera.position.set(0, radius * 0.18, radius / Math.tan((camera.fov / 2) * DEG));
    camera.lookAt(0, 0, 0);
  }

  async function show(look, shiny = false) {
    const my = ++token;
    try {
      const [m, tex] = await Promise.all([loadModel(look.m), loadTex(shiny && look.s ? look.s : look.t)]);
      if (my !== token) return;
      if (mesh) { pivot.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); }
      current = { m, look };
      mesh = build(m, tex);
      pivot.add(mesh);
      frame();
      stage.classList.add("ready");
    } catch (e) {
      if (my === token) onFail?.(e);
    }
  }

  // arrastar para girar
  let drag = null, lastMove = 0;
  const el = renderer.domElement;
  el.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, ry: targetY, rx: targetX }; el.setPointerCapture(e.pointerId); });
  el.addEventListener("pointermove", (e) => {
    if (!drag) return;
    targetY = drag.ry + (e.clientX - drag.x) * 0.012;
    targetX = Math.max(-0.5, Math.min(0.9, drag.rx + (e.clientY - drag.y) * 0.008));
    lastMove = performance.now();
  });
  const end = () => { drag = null; };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("dblclick", () => { targetY = yaw * DEG; targetX = 8 * DEG; });

  let visible = true, raf = 0, disposed = false, playing = true;
  const io = new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible && !raf) loop(); });
  io.observe(stage);

  function loop() {
    raf = 0;
    if (disposed) return;
    if (!stage.isConnected) { dispose(); return; }
    if (!visible) return;
    const now = performance.now();
    if (autoRotate && !drag && now - lastMove > 2500) targetY += 0.004;
    rotY += (targetY - rotY) * 0.15;
    rotX += (targetX - rotX) * 0.15;
    pivot.rotation.set(rotX, rotY, 0, "XYZ");
    if (playing) pose((now - t0) / 1000);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  }
  loop();

  function dispose() {
    disposed = true;
    cancelAnimationFrame(raf);
    io.disconnect(); ro.disconnect();
    if (mesh) { mesh.geometry.dispose(); mesh.material.dispose(); }
    texCache.forEach((p) => p.then((tx) => tx.dispose()).catch(() => {}));
    renderer.dispose();
    renderer.domElement.remove();
  }

  return {
    show,
    dispose,
    toggle() { playing = !playing; return playing; },
    reset() { targetY = yaw * DEG; targetX = 8 * DEG; },
  };
}
