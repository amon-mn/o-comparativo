// Diagnóstico temporário: mostra o que o servidor devolve para o robô da coleta.
const u = process.argv[2];
for (const ua of ["OComparativo/1.0 (projeto educacional)", "Mozilla/5.0 (compatible; OComparativo/1.0; +https://github.com/amon-mn/o-comparativo)"]) {
  const r = await fetch(u, { headers: { "user-agent": ua } });
  const h = await r.text();
  console.log("\n== UA:", ua, "| status", r.status, "| bytes", h.length, "| final", r.url);
  console.log("metas:", [...h.matchAll(/<meta[^>]+(og:image|twitter:image)[^>]*>/gi)].map(m => m[0]).join("\n"));
  console.log("imgs:", [...h.matchAll(/<img[^>]*>/gi)].slice(0, 8).map(m => m[0].slice(0, 220)).join("\n"));
  console.log("ebc:", [...new Set([...h.matchAll(/https:\/\/imagens\.ebc\.com\.br\/[^"' )]+/g)].map(m => m[0]))].slice(0, 4).join("\n"));
  console.log("legenda:", (h.match(/Foto:[^<]{0,120}/) || [""])[0]);
}
