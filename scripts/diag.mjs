import { readFile } from "node:fs/promises";
const d = JSON.parse(await readFile("docs/cards.json", "utf8"));
for (const x of d.itens.filter(x => x.imagem)) for (const ref of [null, "https://amon-mn.github.io/"]) {
  const h = { "user-agent": "Mozilla/5.0 Chrome/131", accept: "image/avif,image/webp,image/*" }; if (ref) h.referer = ref;
  const r = await fetch(x.imagem, { headers: h }); const b = await r.arrayBuffer();
  console.log(ref ? "COM referer" : "SEM referer", r.status, r.headers.get("content-type"), b.byteLength, x.titulo.slice(0, 30));
}
