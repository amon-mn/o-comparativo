// Cloudflare Worker: busca o título de um link (/titulo) ou os itens de um RSS (/feed)
// para o site, que não pode fazer isso direto do navegador por causa de CORS.
// Variável de ambiente: ALLOWED_ORIGIN = https://SEU-USUARIO.github.io
import { parseFeed, decode } from "../scripts/rss.mjs";

const MAX_BYTES = 2_000_000;
const PRIVADO = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?$|\[?f[cd])/i;

export default {
  async fetch(req, env) {
    const cors = { "access-control-allow-origin": env.ALLOWED_ORIGIN || "null", "vary": "origin" };
    if (req.method === "OPTIONS") return new Response(null, { headers: { ...cors, "access-control-allow-methods": "GET" } });
    const u = new URL(req.url);
    const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { ...cors, "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=900" } });

    // Busca por tema: monta a consulta no Google Notícias (só manchete + link + veículo).
    if (u.pathname === "/busca") {
      const q = (u.searchParams.get("q") || "").trim().slice(0, 80);
      if (q.length < 2) return json({ erro: "tema muito curto" }, 400);
      const gn = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
      try {
        const r = await fetch(gn, { headers: { "user-agent": "OComparativo/1.0 (projeto educacional)" }, signal: AbortSignal.timeout(8000) });
        if (!r.ok) return json({ erro: "HTTP " + r.status }, 502);
        const itens = parseFeed(await lerLimitado(r)).slice(0, 100).map(({ imagem, ...x }) => ({ ...x, fonte: x.fonte || "Google Notícias", tema: q }));
        return json({ itens });
      } catch { return json({ erro: "falha ao buscar" }, 502); }
    }

    let alvo;
    try { alvo = new URL(u.searchParams.get("url") || ""); } catch { return json({ erro: "url inválida" }, 400); }
    if (!/^https?:$/.test(alvo.protocol) || PRIVADO.test(alvo.hostname) || alvo.port && !["80", "443"].includes(alvo.port))
      return json({ erro: "endereço não permitido" }, 400);

    let corpo;
    try {
      const r = await fetch(alvo, { redirect: "follow", headers: { "user-agent": "OComparativo/1.0 (projeto educacional)" }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) return json({ erro: "HTTP " + r.status }, 502);
      corpo = await lerLimitado(r);
    } catch (e) { return json({ erro: "falha ao buscar" }, 502); }

    if (u.pathname === "/feed") return json({ itens: parseFeed(corpo).slice(0, 50).map(({ imagem, ...x }) => ({ ...x, fonte: x.fonte || alvo.hostname })) });
    if (u.pathname === "/titulo") {
      const meta = p => { const m = corpo.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]+content=["']([^"']+)`, "i")); return m ? decode(m[1]).trim() : "" };
      const titulo = meta("og:title") || decode((corpo.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").trim();
      return json({ titulo, fonte: meta("og:site_name") || alvo.hostname, imagem: meta("og:image") || null });
    }
    return json({ erro: "rota desconhecida" }, 404);
  },
};

async function lerLimitado(r) {
  const leitor = r.body.getReader(); const dec = new TextDecoder(); let txt = "", n = 0;
  for (;;) { const { done, value } = await leitor.read(); if (done) break; n += value.length; if (n > MAX_BYTES) { leitor.cancel(); break; } txt += dec.decode(value, { stream: true }); }
  return txt;
}
