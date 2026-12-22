// Aparência dos Pokémon: resolve modelo/textura de cada espécie e forma (igual ao Cobblemon),
// exporta os arquivos para o visualizador 3D do site e renderiza os ícones.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { compileGeo, animate } from "../../assets/js/model-core.js";
import { decodePNG, encodePNG } from "./png.mjs";
import { renderIcon } from "./render.mjs";

const toId = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const ns = (id, def = "cobblemon") => (String(id).includes(":") ? String(id).split(":") : [def, String(id)]);

export function buildLooks(V, species, { root, log = console.log, iconSize = 160 }) {
  const list = (re) => V.list(re);
  // índices por nome de arquivo
  const models = new Map(), posers = new Map(), animIndex = new Map();
  for (const p of list(/^assets\/[^/]+\/bedrock\/pokemon\/models\/.+\.json$/)) {
    const [, n] = p.match(/^assets\/([^/]+)\//);
    const base = path.posix.basename(p, ".json");
    models.set(`${n}:${base}`, p);
    if (!models.has(`*:${base}`)) models.set(`*:${base}`, p);
  }
  for (const p of list(/^assets\/[^/]+\/bedrock\/pokemon\/posers\/.+\.json$/)) {
    const [, n] = p.match(/^assets\/([^/]+)\//);
    const base = path.posix.basename(p, ".json");
    posers.set(`${n}:${base}`, p);
    if (!posers.has(`*:${base}`)) posers.set(`*:${base}`, p);
  }
  const animFiles = list(/^assets\/[^/]+\/bedrock\/pokemon\/animations\/.+\.json$/);
  const animCache = new Map();
  const findAnim = (group, name) => {
    const key = `animation.${group}.${name}`;
    if (animIndex.has(key)) return animIndex.get(key);
    // procura primeiro nos arquivos com o nome do grupo
    const cand = animFiles.filter((f) => path.posix.basename(f).startsWith(group + ".") || f.includes(`/${group}`)).concat(animFiles);
    for (const f of cand) {
      if (!animCache.has(f)) animCache.set(f, V.json(f)?.animations || {});
      const a = animCache.get(f)[key];
      if (a) { animIndex.set(key, a); return a; }
    }
    animIndex.set(key, null);
    return null;
  };

  // resolvers por espécie
  const resolvers = new Map();
  for (const p of list(/^assets\/[^/]+\/bedrock\/pokemon\/resolvers\/.+\.json$/)) {
    const r = V.json(p);
    if (!r?.species) continue;
    const id = toId(ns(r.species)[1]);
    if (!resolvers.has(id)) resolvers.set(id, []);
    resolvers.get(id).push(r);
  }
  for (const arr of resolvers.values()) arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const resolve = (id, aspects) => {
    const out = {};
    for (const r of resolvers.get(id) || []) {
      for (const v of r.variations || []) {
        if ((v.aspects || []).every((a) => aspects.includes(a))) {
          if (v.model) out.model = v.model;
          if (v.texture) out.texture = v.texture;
          if (v.poser) out.poser = v.poser;
        }
      }
    }
    return out.model && out.texture ? out : null;
  };

  const texPath = (t) => {
    if (t && typeof t === "object") t = (t.frames || [])[0];
    if (!t) return null;
    const [n, rest] = ns(t);
    return `assets/${n}/${rest}`;
  };

  // saída
  const modelsOut = path.join(root, "data", "models");
  const texOut = path.join(root, "data", "tex");
  const iconOut = path.join(root, "img", "icons");
  for (const d of [modelsOut, texOut]) fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(iconOut, { recursive: true });

  const writtenModels = new Map(), writtenTex = new Map();
  const exportTex = (t) => {
    const src = texPath(t);
    if (!src || !V.has(src)) return null;
    if (writtenTex.has(src)) return writtenTex.get(src);
    const rel = src.replace(/^assets\/([^/]+)\/textures\//, "$1/");
    const dest = path.join(texOut, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, V.read(src));
    const url = `data/tex/${rel}`;
    writtenTex.set(src, url);
    return url;
  };

  const loadPoser = (poserId) => {
    if (!poserId) return null;
    const [n, base] = ns(poserId);
    const p = posers.get(`${n}:${base}`) || posers.get(`*:${base}`);
    return p ? V.json(p) : null;
  };
  // pose "parado": primeira animação q.bedrock(grupo, nome) da pose de pé
  const idleOf = (poser) => {
    if (!poser?.poses) return { anim: null, hide: [] };
    const poses = Object.values(poser.poses);
    const stand = poses.find((p) => (p.poseTypes || []).includes("PORTRAIT") && !p.isBattle)
      || poses.find((p) => (p.poseTypes || []).includes("STAND") && !p.isBattle)
      || poses.find((p) => !p.isBattle) || poses[0];
    let anim = null;
    for (const a of stand?.animations || []) {
      const m = String(a).match(/bedrock\(\s*'([^']+)'\s*,\s*'([^']+)'/);
      if (m) { anim = findAnim(m[1], m[2]); if (anim) break; }
    }
    const hide = (stand?.transformedParts || []).filter((t) => t.isVisible === false).map((t) => String(t.part).toLowerCase());
    return { anim, hide };
  };

  const exportModel = (modelId, poserId) => {
    const key = `${modelId}|${poserId || ""}`;
    if (writtenModels.has(key)) return writtenModels.get(key);
    const [n, base] = ns(modelId);
    const p = models.get(`${n}:${base}`) || models.get(`*:${base}`);
    if (!p) { writtenModels.set(key, null); return null; }
    const geo = V.json(p);
    const g = geo?.["minecraft:geometry"]?.[0];
    if (!g) { writtenModels.set(key, null); return null; }
    // só o necessário para desenhar
    const slim = {
      "minecraft:geometry": [{
        description: { texture_width: g.description?.texture_width, texture_height: g.description?.texture_height },
        bones: (g.bones || []).map((b) => strip({ name: b.name, parent: b.parent, pivot: b.pivot, rotation: b.rotation, mirror: b.mirror,
          cubes: (b.cubes || []).map((c) => strip({ origin: c.origin, size: c.size, uv: c.uv, inflate: c.inflate, pivot: c.pivot, rotation: c.rotation, mirror: c.mirror })) })),
      }],
    };
    const { anim, hide } = idleOf(loadPoser(poserId));
    const idle = anim ? strip({ bones: anim.bones, animation_length: anim.animation_length, loop: anim.loop }) : null;
    const file = `${n}/${base.replace(/\.geo$/, "")}${poserId ? "__" + ns(poserId)[1] : ""}.json`;
    const dest = path.join(modelsOut, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, JSON.stringify({ geo: slim, idle, hide }));
    const out = { url: `data/models/${file}`, geo: slim, idle, hide };
    writtenModels.set(key, out);
    return out;
  };

  let icons = 0, looks = 0;
  const failures = [];
  for (const s of species) {
    if (!resolvers.has(s.id)) continue;
    const variants = [];
    const seen = new Set();
    const addVariant = (label, aspects) => {
      const r = resolve(s.id, aspects);
      if (!r) return;
      const sh = resolve(s.id, [...aspects, "shiny"]);
      const m = exportModel(r.model, r.poser);
      const t = exportTex(r.texture);
      if (!m || !t) return;
      const sig = `${m.url}|${t}`;
      if (seen.has(sig) && label) return; // forma sem visual próprio
      seen.add(sig);
      variants.push(strip({ label, a: aspects.length ? aspects : undefined, m: m.url, t, s: sh ? exportTex(sh.texture) : undefined }));
    };
    addVariant(null, []);
    if (resolve(s.id, ["female"])) addVariant("female", ["female"]);
    for (const f of s.forms || []) if (f.aspects?.length) addVariant(f.name, f.aspects);
    if (!variants.length) continue;
    s.look = variants;
    looks++;

    // ícone da forma padrão
    try {
      const base = variants[0];
      const r = resolve(s.id, []) || resolve(s.id, base.a || []);
      const m = exportModel(r.model, r.poser);
      const tex = decodePNG(V.read(texPath(r.texture)));
      const model = compileGeo(m.geo);
      const hidden = new Set(model.bones.map((b, i) => (m.hide.includes(b.n.toLowerCase()) ? i : -1)).filter((i) => i >= 0));
      // esconde também os filhos de bones escondidos
      model.bones.forEach((b, i) => { if (b.p >= 0 && hidden.has(b.p)) hidden.add(i); });
      const pose = m.idle ? animate(m.idle, 0) : {};
      const img = renderIcon(model, tex, { pose, size: iconSize, yaw: 145, pitch: 10, hidden });
      if (img) {
        const png = encodePNG(img);
        const dest = path.join(iconOut, `${s.id}.png`);
        // só regrava se mudou (evita commits desnecessários)
        if (!fs.existsSync(dest) || hash(fs.readFileSync(dest)) !== hash(png)) fs.writeFileSync(dest, png);
        s.icon = `img/icons/${s.id}.png`;
        icons++;
      }
      void base;
    } catch (e) {
      failures.push(`${s.id}: ${e.message}`);
    }
  }
  // remove ícones de espécies que não existem mais
  const keep = new Set(species.filter((s) => s.icon).map((s) => `${s.id}.png`));
  for (const f of fs.readdirSync(iconOut)) if (!keep.has(f)) fs.rmSync(path.join(iconOut, f));
  log(`  aparência: ${looks} espécies com modelo 3D, ${icons} ícones, ${writtenModels.size} modelos, ${writtenTex.size} texturas`);
  if (failures.length) log(`  ! ${failures.length} ícones falharam: ${failures.slice(0, 5).join("; ")}`);
}

const hash = (b) => crypto.createHash("sha1").update(b).digest("hex");
function strip(o) {
  const r = {};
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null || v === false) continue;
    if (Array.isArray(v) && !v.length) continue;
    r[k] = v;
  }
  return r;
}
