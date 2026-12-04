// Leitor mínimo de RSS/Atom, sem dependências. Usado pela coleta e pelo Worker.
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const decode = s => String(s || "")
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
const strip = s => decode(s).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, "i")); return m ? m[1] : "" };
const attr = (x, t, a) => { const m = x.match(new RegExp(`<${t}[^>]*\\s${a}=["']([^"']+)["']`, "i")); return m ? decode(m[1]) : "" };

export function parseFeed(xml) {
  const blocos = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocos.map(b => {
    const desc = tag(b, "content:encoded") || tag(b, "description") || tag(b, "summary") || tag(b, "content");
    const img = attr(b, "media:content", "url") || attr(b, "media:thumbnail", "url") ||
      (/type=["']image/i.test(b) ? attr(b, "enclosure", "url") : "") || attr(decode(desc), "img", "src");
    const fonte = strip(tag(b, "source")) || strip(tag(b, "News:Source"));
    let titulo = strip(tag(b, "title"));
    if (fonte && titulo.endsWith(" - " + fonte)) titulo = titulo.slice(0, -(fonte.length + 3));
    return {
      titulo, fonte: fonte || null,
      url: strip(tag(b, "link")) || attr(b, "link", "href"),
      data: strip(tag(b, "pubDate") || tag(b, "dc:date") || tag(b, "updated") || tag(b, "published")),
      editoria: strip(tag(b, "category")) || "",
      imagem: img || null,
    };
  }).filter(x => x.titulo);
}
