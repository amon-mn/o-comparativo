// Coleta: lê os feeds de fontes.json e as buscas por tema de temas.json (Google Notícias),
// mantém só manchetes com locução verbal e grava docs/cards.json + fotos em docs/img/.
// Roda no GitHub Actions (Node 20+, sem dependências).
import { readFile, writeFile, mkdir, readdir, unlink } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { parseFeed } from "./rss.mjs";

const require = createRequire(import.meta.url);
const { analisar } = require("../docs/engine.js");
const SAIDA = new URL("../docs/cards.json", import.meta.url);
const PASTA = new URL("../docs/img/", import.meta.url);
const MAX = 400;          // manchetes guardadas
const MAX_PAGINAS = 150;  // páginas de matéria abertas por execução (busca de foto)
const UA = { "user-agent": "OComparativo/1.0 (projeto educacional; +https://github.com/amon-mn/o-comparativo)" };
// Marca temas pesados; o "modo escola" do site esconde esses itens.
const SENS = /(mort|assassin|homic|estupr|abus|suic|tiroteio|baleado|chacina|sequestr|tráfico|violên|agress|esfaque|massacre|cadáver|corpo de|ataque|guerra|bomba|crime|criminos|facç|presos?\b|prisão|polícia|policia|droga|\barmas?\b|\btiros?\b|\bmat(a|ou|ei|aram|ar)\b|feminic|vítima)/i;
// Busca por tema pode trazer posts de redes sociais: fora.
const REDE = /^(instagram|facebook|youtube|tiktok|x|twitter|linkedin|threads|kwai|pinterest|reddit)$/i;
const RUIM = /(logo|icon|avatar|sprite|placeholder|banner|selo|loading|\.svg|\.gif)/i;
// Fotos de agências parceiras (Reuters, AFP etc.) não podem ser reproduzidas.
const PARCEIRA = /(reuters|afp|\bap\b|associated press|\befe\b|ansa|xinhua|direitos reservados)/i;

const fontes = JSON.parse(await readFile(new URL("./fontes.json", import.meta.url), "utf8"));
const temas = JSON.parse(await readFile(new URL("./temas.json", import.meta.url), "utf8"));
let antigos = [];
try { antigos = JSON.parse(await readFile(SAIDA, "utf8")).itens || []; } catch {}
// Limpa itens antigos com acento quebrado ou de rede social, e reavalia o filtro de temas pesados.
antigos = antigos.filter(x => !x.titulo.includes("\ufffd") && !REDE.test(x.fonte || ""));
for (const x of antigos) x.sensivel = SENS.test(x.titulo);

const norm = t => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
const conhecidos = new Set(antigos.flatMap(x => [x.url, norm(x.titulo)]));
const novos = [];
let paginas = 0;
const resumo = [];

// ---------- 1) Feeds RSS dos jornais ----------
for (const f of fontes) {
  try {
    const itens = f.lista ? await lerLista(f) : await lerFeed(f.feed);
    let k = 0;
    for (const it of itens) {
      if (!analisar(it.titulo).locucoes.length || conhecidos.has(it.url) || conhecidos.has(norm(it.titulo))) continue;
      conhecidos.add(it.url); conhecidos.add(norm(it.titulo));
      let imagem = null, credito = f.nome, imagemExterna = null;
      // Foto só de fontes com licença que permite reprodução; buscada na página da matéria.
      if (f.imagens && it.url && paginas < MAX_PAGINAS) {
        paginas++;
        const pg = await pagina(it.url);
        const cand = it.imagem || foto(pg);
        // Algumas agências (ex.: Senado) não creditam a foto; a autorização fica no rodapé da matéria.
        const cred = creditoDe(pg) || (f.creditoPagina && plano(pg).includes(plano(f.creditoPagina)) ? f.nome : null);
        if (creditoOk(cred, cand, f.credito)) { imagem = cand; credito = cred; }
      } else if (it.url && (it.imagem || paginas < MAX_PAGINAS)) {
        // Uso pessoal: guarda só o endereço da foto (não baixa); o navegador carrega do site do jornal.
        imagemExterna = it.imagem || (paginas++, foto(await pagina(it.url)));
      }
      novos.push({ titulo: it.titulo, url: it.url, data: toISO(it.data), fonte: f.nome,
        editoria: f.editoria || it.editoria || "Geral", imagem, imagemExterna, credito, sensivel: SENS.test(it.titulo) });
      k++;
    }
    resumo.push(`${f.nome} (${f.feed || f.lista}): ${itens.length} itens, ${k} novas com locução`);
  } catch (e) { resumo.push(`FALHA ${f.nome} (${f.feed || f.lista}): ${e.message}`); }
}

// Itens antigos de jornais (não do Google Notícias) que ainda não têm endereço de foto.
for (const x of antigos.filter(x => !x.imagem && !x.imagemExterna && !x.via && x.url)) {
  if (paginas >= MAX_PAGINAS) break;
  paginas++; x.imagemExterna = foto(await pagina(x.url));
}

// ---------- 2) Temas via Google Notícias (só manchete + link; sem foto) ----------
for (const t of temas) {
  const u = `https://news.google.com/rss/search?q=${encodeURIComponent(t)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
  try {
    const itens = await lerFeed(u);
    let k = 0;
    for (const it of itens) {
      if (REDE.test(it.fonte || "") || !analisar(it.titulo).locucoes.length || conhecidos.has(norm(it.titulo))) continue;
      conhecidos.add(norm(it.titulo));
      novos.push({ titulo: it.titulo, url: it.url, data: toISO(it.data), fonte: it.fonte || "Google Notícias",
        editoria: t, tema: t, imagem: null, credito: null, sensivel: SENS.test(it.titulo), via: "Google Notícias" });
      k++;
    }
    resumo.push(`Tema "${t}": ${itens.length} itens, ${k} novas com locução`);
  } catch (e) { resumo.push(`FALHA tema "${t}": ${e.message}`); }
}

// ---------- 3) Junta, ordena, baixa fotos ----------
const itens = [...novos, ...antigos]
  .sort((a, b) => String(b.data).localeCompare(String(a.data)))
  .slice(0, MAX);

await mkdir(PASTA, { recursive: true });
for (const x of itens) await guardar(x);
const usadas = new Set(itens.map(x => x.imagem).filter(Boolean).map(i => i.replace("img/", "")));
for (const f of await readdir(PASTA)) if (!usadas.has(f)) await unlink(new URL(f, PASTA));

await writeFile(SAIDA, JSON.stringify({ atualizado: new Date().toISOString(), temas, itens }, null, 1));
console.log(resumo.join("\n"));
console.log(`fotos: ${usadas.size} baixadas (licença aberta) + ${itens.filter(x => !x.imagem && x.imagemExterna).length} externas, de ${itens.length} manchetes`);
console.log(`cards.json: ${itens.length} manchetes (${novos.length} novas nesta coleta)`);

// ---------- auxiliares ----------
async function lerFeed(u) {
  const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  // Respeita a codificação declarada (alguns feeds, como o da Folha, usam ISO-8859-1).
  const buf = Buffer.from(await r.arrayBuffer());
  const cab = buf.subarray(0, 300).toString("latin1");
  const cs = ((r.headers.get("content-type") || "").match(/charset=([\w-]+)/i) || cab.match(/encoding=["']([\w-]+)/i) || [, "utf-8"])[1].toLowerCase();
  const xml = new TextDecoder(/8859-1|latin1|windows-1252/.test(cs) ? "windows-1252" : "utf-8").decode(buf);
  if (!/<(rss|feed|rdf)/i.test(xml.slice(0, 2000))) throw new Error("não é RSS");
  return parseFeed(xml);
}
// Fonte sem RSS útil: lê os links de matérias de uma página de "últimas notícias".
async function lerLista(f) {
  const html = await pagina(f.lista);
  if (!html) throw new Error("página indisponível");
  const vistos = new Set(), out = [];
  for (const m of html.matchAll(/<a[^>]+href=["']([^"']*?)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = new URL(m[1].replace(/&amp;/g, "&"), f.lista).href.split("#")[0];
    const titulo = m[2].replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    if (!href.includes(f.padrao) || /\.(jpe?g|png|webp)/i.test(href) || titulo.length < 25 || vistos.has(href)) continue;
    const d = href.match(/(\d{4})\/(\d{2})\/(\d{2})/);
    vistos.add(href); out.push({ titulo, url: href, data: d ? `${d[1]}-${d[2]}-${d[3]}` : "", imagem: null });
  }
  return out.slice(0, 40);
}
// Texto comparável: sem tags, sem entidades HTML e sem acentos.
function plano(t) {
  const ent = { aacute:"á", eacute:"é", iacute:"í", oacute:"ó", uacute:"ú", atilde:"ã", otilde:"õ", ccedil:"ç", ecirc:"ê", acirc:"â", ocirc:"ô", agrave:"à", nbsp:" ", amp:"&" };
  return String(t).replace(/<[^>]+>/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&([a-z]+);/gi, (m, n) => ent[n.toLowerCase()] ?? m)
    .toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
}
async function pagina(u) {
  try { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(15000) }); return r.ok ? await r.text() : ""; }
  catch { return ""; }
}
function meta(html, p) {
  const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]+content=["']([^"']+)`, "i")) ||
            html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${p}["']`, "i"));
  return m ? m[1].replace(/&amp;/g, "&") : null;
}
// Foto da matéria: og:image/twitter:image se não for logotipo; senão a primeira <img> de conteúdo.
function foto(html) {
  if (!html) return null;
  const cands = [meta(html, "og:image"), meta(html, "twitter:image")];
  for (const m of html.matchAll(/<img[^>]+?(?:data-src|src)=["']([^"']+)["']/gi)) cands.push(m[1].replace(/&amp;/g, "&"));
  return cands.find(u => u && /^https?:\/\//.test(u) && /\.(jpe?g|png|webp)(\?|$)/i.test(u) && !RUIM.test(u)) || null;
}
// Crédito da foto principal ("Foto: Fulano/Agência X"), no alt do twitter:image ou do og:image.
function creditoDe(html) {
  if (!html) return null;
  const alt = (meta(html, "twitter:image:alt") || "") + " " + (meta(html, "og:image:alt") || "");
  const m = alt.match(/(?:Foto|Fotos|Imagem):\s*([^"<]+)/i);
  return m ? m[1].trim() : null;
}
// Foto só entra com crédito da própria agência e sem marca de agência parceira.
function creditoOk(cred, img, padrao) {
  return !!cred && !!img && new RegExp(padrao || "^$", "i").test(cred) && !PARCEIRA.test(cred) &&
    !/(rtr|reuters|afp|xinhua|_efe|ansa)/i.test(img);
}
// Baixa a foto para docs/img/: o site não depende do servidor de origem.
async function guardar(x) {
  if (!x.imagem || x.imagem.startsWith("img/")) return;
  const nome = createHash("sha1").update(x.imagem).digest("hex").slice(0, 16);
  try {
    const r = await fetch(x.imagem, { headers: { ...UA, accept: "image/jpeg,image/png,image/webp" }, signal: AbortSignal.timeout(20000) });
    const tipo = r.headers.get("content-type") || "";
    const buf = Buffer.from(await r.arrayBuffer());
    const ext = /png/.test(tipo) ? "png" : /webp/.test(tipo) ? "webp" : /jpe?g/.test(tipo) ? "jpg" : null;
    if (!r.ok || !ext || buf.length < 5000 || buf.length > 3_000_000) throw new Error(`HTTP ${r.status} ${tipo} ${buf.length}B`);
    await writeFile(new URL(`${nome}.${ext}`, PASTA), buf);
    x.imagemOrigem = x.imagem; x.imagem = `img/${nome}.${ext}`;
  } catch (e) { console.error(`Foto não baixada (${x.titulo.slice(0, 40)}): ${e.message}`); x.imagem = null; }
}
function toISO(d) { const t = new Date(d); return isNaN(t) ? "" : t.toISOString().slice(0, 10); }
