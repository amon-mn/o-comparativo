// Coleta diária: lê os feeds de fontes.json, mantém só manchetes com locução verbal
// e grava docs/cards.json. Roda no GitHub Actions (Node 20+, sem dependências).
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { parseFeed } from "./rss.mjs";

const require = createRequire(import.meta.url);
const { analisar } = require("../docs/engine.js");
const SAIDA = new URL("../docs/cards.json", import.meta.url);
const MAX = 150;
// Marca temas pesados; o "modo escola" do site esconde esses itens.
const SENS = /(mort|assassin|homic|estupr|abus|suic|tiroteio|baleado|chacina|sequestr|tráfico|violên|agress|esfaque|massacre|cadáver|corpo de)/i;
// Conteúdo de agências parceiras (Reuters, AFP etc.) não pode ser reproduzido: sem foto nesses casos.
const RUIM = /(logo|icon|avatar|sprite|placeholder|banner|selo|loading|\.svg|\.gif)/i;
const PARCEIRA = /(reuters|afp|\bap\b|associated press|\befe\b|ansa|xinhua|direitos reservados)/i;

const fontes = JSON.parse(await readFile(new URL("./fontes.json", import.meta.url), "utf8"));
let antigos = [];
try { antigos = JSON.parse(await readFile(SAIDA, "utf8")).itens || []; } catch {}

const novos = [];
// Tenta de novo a foto de itens antigos que ficaram sem foto ou com logotipo (até 25 por execução).
const permite = new Set(fontes.filter(f => f.imagens).map(f => f.nome));
for (const x of antigos.filter(x => permite.has(x.fonte) && (!x.imagem || RUIM.test(x.imagem) || !creditoOk(x.credito, x.imagem))).slice(0, 25)) {
  const pg = await pagina(x.url);
  x.credito = creditoDe(pg) || x.fonte;
  const img = foto(pg);
  x.imagem = creditoOk(creditoDe(pg), img) ? img : null;
}
for (const f of fontes) {
  try {
    const r = await fetch(f.feed, { headers: { "user-agent": "OComparativo/1.0 (projeto educacional)" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const xml = await r.text();
    const itens = parseFeed(xml);
    let k = 0;
    for (const it of itens) {
      if (!analisar(it.titulo).locucoes.length) continue;
      if (antigos.some(x => x.url === it.url) || novos.some(x => x.url === it.url)) { k++; continue; }
      // O RSS da Agência Brasil não traz foto: busca a foto e o crédito na página da matéria.
      let imagem = it.imagem, credito = f.nome;
      if (f.imagens && it.url) {
        const pg = await pagina(it.url);
        imagem = imagem || foto(pg); credito = creditoDe(pg) || f.nome;
      }
      const parceira = !creditoOk(credito, imagem);
      novos.push({
        titulo: it.titulo, url: it.url, data: toISO(it.data), fonte: f.nome,
        editoria: f.editoria || it.editoria || "Geral",
        imagem: f.imagens && !parceira ? imagem || null : null,
        credito, sensivel: SENS.test(it.titulo),
      });
      k++;
    }
    console.log(`${f.feed}: ${itens.length} itens, ${k} com locução`);
  } catch (e) { console.error(`Falha em ${f.feed}: ${e.message}`); }
}

const vistos = new Set();
const itens = [...novos, ...antigos]
  .filter(x => x.url && !vistos.has(x.url) && vistos.add(x.url))
  .sort((a, b) => String(b.data).localeCompare(String(a.data)))
  .slice(0, MAX);

await writeFile(SAIDA, JSON.stringify({ atualizado: new Date().toISOString(), itens }, null, 1));
console.log(`cards.json: ${itens.length} manchetes (${novos.length} novas nesta coleta)`);

async function pagina(u) {
  try { const r = await fetch(u, { headers: { "user-agent": "OComparativo/1.0 (projeto educacional)" }, signal: AbortSignal.timeout(15000) }); return r.ok ? await r.text() : ""; }
  catch { return ""; }
}
function meta(html, p) {
  const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]+content=["']([^"']+)`, "i")) ||
            html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${p}["']`, "i"));
  return m ? m[1].replace(/&amp;/g, "&") : null;
}
// Escolhe a foto da matéria: og:image/twitter:image se não for logotipo; senão a primeira <img> de conteúdo.
function foto(html) {
  if (!html) return null;
  const cands = [meta(html, "og:image"), meta(html, "twitter:image")];
  for (const m of html.matchAll(/<img[^>]+?(?:data-src|src)=["']([^"']+)["']/gi)) cands.push(m[1].replace(/&amp;/g, "&"));
  return cands.find(u => u && /^https?:\/\//.test(u) && /\.(jpe?g|png|webp)(\?|$)/i.test(u) && !RUIM.test(u)) || null;
}
// Crédito da foto principal: "Foto: Fulano/Agência Brasil" no alt do twitter:image ou na legenda.
function creditoDe(html) {
  const alt = meta(html, "twitter:image:alt") || "";
  const m = alt.match(/Foto:\s*([^"<]+)/i); // só o crédito da foto principal; sem ele, sem foto
  return m ? m[1].trim() : null;
}
// Foto só entra com crédito da Agência Brasil e sem marca de agência parceira no nome do arquivo.
function creditoOk(cred, img) {
  return !!cred && /ag[eê]ncia brasil/i.test(cred) && !PARCEIRA.test(cred) && !/(rtr|reuters|afp|xinhua|_efe|ansa)/i.test(img || "");
}
function toISO(d) { const t = new Date(d); return isNaN(t) ? "" : t.toISOString().slice(0, 10); }
