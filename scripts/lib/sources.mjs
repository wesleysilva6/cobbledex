// Fontes de dados: leitor de .zip/.jar sem dependências, sistema de arquivos em camadas
// (igual ao Minecraft: mod base → addons → datapacks) e download de modpacks do Modrinth.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";

// ---------------------------------------------------------------- zip
/** Lê o diretório central de um zip. Retorna Map<nome, () => Buffer>. */
export function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("zip inválido (EOCD não encontrado)");
  let count = buf.readUInt16LE(eocd + 10);
  let cdOff = buf.readUInt32LE(eocd + 16);
  if (cdOff === 0xffffffff || count === 0xffff) {
    // zip64
    const loc = buf.readUInt32LE(eocd - 20) === 0x07064b50 ? eocd - 20 : -1;
    if (loc < 0) throw new Error("zip64 sem localizador");
    const z64 = Number(buf.readBigUInt64LE(loc + 8));
    count = Number(buf.readBigUInt64LE(z64 + 32));
    cdOff = Number(buf.readBigUInt64LE(z64 + 48));
  }
  const files = new Map();
  let p = cdOff;
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("diretório central corrompido");
    const method = buf.readUInt16LE(p + 10);
    let csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), comLen = buf.readUInt16LE(p + 32);
    let lho = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    if (csize === 0xffffffff || lho === 0xffffffff) {
      // campos zip64 no "extra"
      let e = p + 46 + nameLen;
      const end = e + extraLen;
      while (e < end) {
        const id = buf.readUInt16LE(e), sz = buf.readUInt16LE(e + 2);
        if (id === 1) {
          let q = e + 4;
          if (buf.readUInt32LE(p + 24) === 0xffffffff) q += 8; // usize
          if (csize === 0xffffffff) { csize = Number(buf.readBigUInt64LE(q)); q += 8; }
          if (lho === 0xffffffff) lho = Number(buf.readBigUInt64LE(q));
        }
        e += 4 + sz;
      }
    }
    p += 46 + nameLen + extraLen + comLen;
    if (name.endsWith("/")) continue;
    files.set(name.replace(/\\/g, "/"), () => {
      const ln = buf.readUInt16LE(lho + 26), le = buf.readUInt16LE(lho + 28);
      const start = lho + 30 + ln + le;
      const data = buf.subarray(start, start + csize);
      if (method === 0) return Buffer.from(data);
      if (method === 8) return zlib.inflateRawSync(data);
      throw new Error(`compressão ${method} não suportada (${name})`);
    });
  }
  return files;
}

// ---------------------------------------------------------------- camadas
export class Layered {
  constructor() { this.files = new Map(); this.stack = new Map(); this.layers = []; }
  /** Adiciona uma camada: arquivos dela sobrescrevem os de camadas anteriores. */
  add(name, files, filter = () => true) {
    let n = 0;
    for (const [p, get] of files) {
      if (!filter(p)) continue;
      const entry = { get, layer: name };
      this.files.set(p, entry);
      if (!this.stack.has(p)) this.stack.set(p, []);
      this.stack.get(p).push(entry);
      n++;
    }
    this.layers.push({ name, files: n });
    return n;
  }
  /** Todas as versões de um arquivo, da camada mais baixa para a mais alta (tags se somam assim). */
  allJSON(p) { return (this.stack.get(p) || []).map((e) => parseJSON(e.get().toString("utf8").replace(/^\uFEFF/, ""), p)).filter(Boolean); }
  has(p) { return this.files.has(p); }
  read(p) { const f = this.files.get(p); return f ? f.get() : null; }
  text(p) { const b = this.read(p); return b ? b.toString("utf8").replace(/^\uFEFF/, "") : null; }
  json(p) { const t = this.text(p); return t == null ? null : parseJSON(t, p); }
  list(re) { return [...this.files.keys()].filter((p) => re.test(p)).sort(); }
  layerOf(p) { return this.files.get(p)?.layer; }
  /** Visão só com as camadas permitidas: cada arquivo vem da camada permitida mais alta (usado para assets publicados). */
  view(allow) {
    const v = new Layered();
    for (const [p, entries] of this.stack) {
      const ok = entries.filter((e) => allow(e.layer));
      if (ok.length) { v.stack.set(p, ok); v.files.set(p, ok[ok.length - 1]); }
    }
    v.layers = this.layers.filter((l) => allow(l.name));
    return v;
  }
}

export function parseJSON(txt, where = "") {
  try { return JSON.parse(txt); }
  catch {
    // JSON "relaxado" comum em datapacks: comentários e vírgulas sobrando
    const fixed = txt.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/,\s*([}\]])/g, "$1")
      .replace(/([:\[,]\s*-?)\.(\d)/g, "$10.$2").replace(/(\d)\.(\s*[,}\]])/g, "$1$2"); // números como ".3" e "1."
    try { return JSON.parse(fixed); }
    catch (e) { console.warn(`  ! JSON inválido ignorado: ${where} (${e.message})`); return null; }
  }
}

/** Arquivos de uma pasta como Map<caminho relativo, () => Buffer>. */
export function dirFiles(dir, prefix = "") {
  const out = new Map();
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, e.name);
      if (e.isDirectory()) walk(full);
      else out.set(prefix + path.relative(dir, full).replace(/\\/g, "/"), () => fs.readFileSync(full));
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return out;
}

/** Remove um prefixo de todos os caminhos (ex.: "overrides/"). */
export function strip(files, prefix) {
  const out = new Map();
  for (const [p, g] of files) if (p.startsWith(prefix)) out.set(p.slice(prefix.length), g);
  return out;
}

// ---------------------------------------------------------------- downloads
const UA = "cobbledex-site-builder (github pages)";

export async function download(url, dest, sha1) {
  if (fs.existsSync(dest)) {
    if (!sha1 || crypto.createHash("sha1").update(fs.readFileSync(dest)).digest("hex") === sha1) return dest;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (sha1 && crypto.createHash("sha1").update(buf).digest("hex") !== sha1) throw new Error("sha1 não confere");
      fs.writeFileSync(dest, buf);
      return dest;
    } catch (e) {
      if (attempt >= 3) throw new Error(`Falha ao baixar ${url}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
}

export async function modrinthJSON(pathname) {
  const r = await fetch(`https://api.modrinth.com/v2/${pathname}`, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`Modrinth ${pathname}: HTTP ${r.status}`);
  return r.json();
}

// ---------------------------------------------------------------- modpack do Modrinth
/**
 * Monta as camadas de um modpack do Modrinth:
 *   1. jar do Cobblemon  2. outros mods relevantes  3. datapacks do pack  4. resourcepacks (só traduções)
 */
export async function loadModrinthPack({ slug, version, cacheDir, modFilter, log = console.log }) {
  const versions = await modrinthJSON(`project/${slug}/version`);
  const v = version
    ? versions.find((x) => x.version_number === version || x.id === version)
    : versions.find((x) => x.version_type === "release") || versions[0];
  if (!v) throw new Error(`Versão "${version}" do modpack ${slug} não encontrada.`);
  const file = v.files.find((f) => f.primary) || v.files[0];
  log(`Modpack: ${slug} ${v.version_number} (${v.date_published.slice(0, 10)})`);
  const mrpack = await download(file.url, path.join(cacheDir, `${slug}-${v.version_number}.mrpack`), file.hashes?.sha1);
  const pack = readZip(fs.readFileSync(mrpack));
  const index = JSON.parse(pack.get("modrinth.index.json")().toString("utf8"));
  const overrides = new Map([...strip(pack, "overrides/"), ...strip(pack, "server-overrides/")]);

  const fs_ = new Layered();
  const isLang = (p) => /^assets\/[^/]+\/lang\/(pt_br|en_us)\.json$/.test(p);
  // modelos, texturas e animações dos Pokémon (e ícones de itens)
  const isAsset = (p) => /^assets\/[^/]+\/(bedrock\/pokemon|textures\/pokemon|models\/item|textures\/item|textures\/block)\//.test(p);
  const dataOrLang = (p) => p.startsWith("data/") || isLang(p) || isAsset(p);
  const rpFilter = (p) => isLang(p) || isAsset(p);
  const jars = new Map(); // nome do mod (namespace) -> arquivos, para resourcepacks embutidos

  // mods (do índice + overrides), Cobblemon primeiro
  const mods = index.files
    .filter((f) => f.path.startsWith("mods/") && f.env?.server !== "unsupported")
    .map((f) => ({ name: path.basename(f.path), url: f.downloads[0], sha1: f.hashes?.sha1 }));
  for (const p of overrides.keys()) if (/^mods\/[^/]+\.jar$/.test(p)) mods.push({ name: path.basename(p), local: overrides.get(p) });
  const isCobblemon = (m) => /^cobblemon-(fabric|neoforge|forge)-/i.test(m.name);
  const relevant = mods.filter((m) => isCobblemon(m) || modFilter.test(m.name))
    .sort((a, b) => (isCobblemon(b) - isCobblemon(a)) || a.name.localeCompare(b.name));
  let cobblemonVersion = null;
  for (const m of relevant) {
    const buf = m.local ? m.local() : fs.readFileSync(await download(m.url, path.join(cacheDir, "mods", m.name), m.sha1));
    let files;
    try { files = readZip(buf); } catch (e) { log(`  ! ${m.name}: ${e.message}`); continue; }
    const n = fs_.add(`mod:${m.name}`, files, dataOrLang);
    jars.set(m.name, files);
    if (isCobblemon(m)) cobblemonVersion = (m.name.match(/-(\d+\.\d+\.\d+[^+]*)/) || [])[1];
    if (n) log(`  + ${m.name} (${n} arquivos)`);
  }
  if (!cobblemonVersion) throw new Error("O modpack não tem o jar do Cobblemon.");

  // datapacks: zips ou pastas em overrides/datapacks (obrigatórios antes dos opcionais em /extra)
  const dpEntries = [...overrides.keys()].filter((p) => p.startsWith("datapacks/"));
  const zips = dpEntries.filter((p) => p.endsWith(".zip")).sort((a, b) => (a.includes("/extra/") - b.includes("/extra/")) || a.localeCompare(b));
  for (const z of zips) {
    const n = fs_.add(`datapack:${path.basename(z)}`, readZip(overrides.get(z)()), dataOrLang);
    if (n) log(`  + ${z} (${n} arquivos)`);
  }
  const folders = new Set(dpEntries.filter((p) => !p.endsWith(".zip")).map((p) => p.split("/").slice(0, p.includes("/extra/") ? 3 : 2).join("/")));
  for (const f of folders) {
    const n = fs_.add(`datapack:${f}`, strip(overrides, f + "/"), dataOrLang);
    if (n) log(`  + ${f}/ (${n} arquivos)`);
  }
  for (const f of index.files.filter((f) => f.path.startsWith("datapacks/") && f.path.endsWith(".zip"))) {
    const buf = fs.readFileSync(await download(f.downloads[0], path.join(cacheDir, "datapacks", path.basename(f.path)), f.hashes?.sha1));
    const n = fs_.add(`datapack:${path.basename(f.path)}`, readZip(buf), dataOrLang);
    if (n) log(`  + ${f.path} (${n} arquivos)`);
  }

  // resourcepacks, na ordem do options.txt do pack (o último tem prioridade): traduções e modelos
  const optTxt = ["config/defaultoptions/options.txt", "options.txt"].map((p) => overrides.get(p)).find(Boolean);
  let order = [];
  try { order = JSON.parse((optTxt?.().toString("utf8").match(/^resourcePacks:(.*)$/m) || [])[1] || "[]"); } catch { /* sem ordem */ }
  const rpZips = new Map();
  for (const p of overrides.keys()) if (/^resourcepacks\/[^/]+\.zip$/.test(p)) rpZips.set(path.basename(p), () => overrides.get(p)());
  for (const f of index.files) {
    if (!/^resourcepacks\/[^/]+\.zip$/.test(f.path) || f.fileSize > 10e6) continue; // pula packs grandes (músicas, ícones de minimapa)
    rpZips.set(path.basename(f.path), async () => fs.readFileSync(await download(f.downloads[0], path.join(cacheDir, "resourcepacks", path.basename(f.path)), f.hashes?.sha1)));
  }
  const used = new Set();
  const addRp = async (name, getBuf) => {
    try { const n = fs_.add(`rp:${name}`, readZip(await getBuf()), rpFilter); if (n) log(`  + resourcepack ${name} (${n} arquivos)`); } catch { /* zip não lido */ }
  };
  for (const entry of order) {
    if (entry.startsWith("file/")) {
      const name = entry.slice(5);
      if (rpZips.has(name)) { used.add(name); await addRp(name, rpZips.get(name)); }
    } else if (entry.includes(":")) {
      // resourcepack embutido num mod: <jar>/resourcepacks/<nome>/
      const [, rp] = entry.split(":");
      for (const [jar, files] of jars) {
        const sub = strip(files, `resourcepacks/${rp}/`);
        if (sub.size) { const n = fs_.add(`rp:${entry}`, sub, rpFilter); if (n) log(`  + resourcepack ${entry} (${n} arquivos)`); }
      }
    }
  }
  for (const [name, get] of rpZips) if (!used.has(name) && overrides.has(`resourcepacks/${name}`)) await addRp(name, get);

  // configs do Cobblemon que o pack altera (shiny, raridades)
  const config = {
    main: overrides.has("config/cobblemon/main.json") ? parseJSON(overrides.get("config/cobblemon/main.json")().toString("utf8")) : null,
    spawning: overrides.has("config/cobblemon/spawning/best-spawner-config.json") ? parseJSON(overrides.get("config/cobblemon/spawning/best-spawner-config.json")().toString("utf8")) : null,
  };

  return {
    fs: fs_,
    config,
    jars,
    meta: {
      kind: "modrinth", pack: slug, packName: index.name || slug, packVersion: v.version_number, packDate: v.date_published,
      packUrl: `https://modrinth.com/modpack/${slug}`, minecraft: index.dependencies?.minecraft, cobblemonVersion,
    },
  };
}

// ---------------------------------------------------------------- repositório do Cobblemon (GitLab)
export function loadGitlab({ src, ref, repoUrl, log = console.log }) {
  const git = (...args) => execFileSync("git", args, { cwd: src, encoding: "utf8" }).trim();
  if (!process.env.COBBLEMON_SRC) {
    if (!fs.existsSync(path.join(src, ".git"))) {
      fs.mkdirSync(path.dirname(src), { recursive: true });
      execFileSync("git", ["clone", "--depth", "1", "--filter=blob:none", "--sparse", "--branch", ref, repoUrl, src], { stdio: "inherit" });
      git("sparse-checkout", "set", "common/src/main/resources/data/cobblemon", "common/src/main/resources/assets/cobblemon/lang");
    } else {
      execFileSync("git", ["fetch", "--depth", "1", "origin", ref], { cwd: src, stdio: "inherit" });
      git("checkout", "-f", "FETCH_HEAD");
    }
  }
  const res = path.join(src, "common", "src", "main", "resources");
  const fs_ = new Layered();
  fs_.add("cobblemon (gitlab)", dirFiles(res));
  const commit = git("rev-parse", "HEAD");
  log(`Fonte: GitLab ${ref} @ ${commit.slice(0, 10)}`);
  return {
    fs: fs_,
    config: {},
    jars: new Map(),
    meta: { kind: "gitlab", source: repoUrl.replace(/\.git$/, ""), ref, commit, commitDate: git("log", "-1", "--format=%cI") },
  };
}
