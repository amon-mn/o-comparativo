/* Motor de análise de locuções verbais em manchetes (PT-BR).
   Detecta auxiliar + (preposição) + infinitivo/gerúndio, classifica o sentido,
   gera a lacuna e as alternativas conjugadas no mesmo tempo/pessoa.
   Baseado em regras: acerta os casos comuns; casos ambíguos pedem revisão humana. */
(function (g) {
  "use strict";

  // ---------- Conjugação (só as células que aparecem em manchete) ----------
  const CELLS = ["p1s","p3s","p3p","pf3s","pf3p","im3s","im3p","fu3s","fu3p","c1s","c3s","c3p","inf"];
  function reg(inf) {
    const st = inf.slice(0, -2), t = inf.slice(-2);
    if (t === "ar") return { p1s: st+"o", p3s: st+"a", p3p: st+"am", pf3s: st+"ou", pf3p: st+"aram",
      im3s: st+"ava", im3p: st+"avam", fu3s: st+"ará", fu3p: st+"arão", c1s: st+"aria", c3s: st+"aria", c3p: st+"ariam", inf };
    return { p1s: st+"o", p3s: st+"e", p3p: st+"em", pf3s: st+"eu", pf3p: st+"eram",
      im3s: st+"ia", im3p: st+"iam", fu3s: st+"erá", fu3p: st+"erão", c1s: st+"eria", c3s: st+"eria", c3p: st+"eriam", inf };
  }
  const irr = (a) => Object.fromEntries(CELLS.map((c, i) => [c, a[i]]));
  const P = {
    ir:     irr(["vou","vai","vão","foi","foram","ia","iam","irá","irão","iria","iria","iriam","ir"]),
    poder:  irr(["posso","pode","podem","pôde","puderam","podia","podiam","poderá","poderão","poderia","poderia","poderiam","poder"]),
    estar:  irr(["estou","está","estão","esteve","estiveram","estava","estavam","estará","estarão","estaria","estaria","estariam","estar"]),
    ter:    irr(["tenho","tem","têm","teve","tiveram","tinha","tinham","terá","terão","teria","teria","teriam","ter"]),
    seguir: irr(["sigo","segue","seguem","seguiu","seguiram","seguia","seguiam","seguirá","seguirão","seguiria","seguiria","seguiriam","seguir"]),
    vir:    irr(["venho","vem","vêm","veio","vieram","vinha","vinham","virá","virão","viria","viria","viriam","vir"]),
  };
  ["começar","passar","voltar","continuar","deixar","parar","acabar","precisar","andar","ficar","dever"].forEach(v => P[v] = reg(v));
  P["começar"].p1s = "começo"; // ç antes de o

  // ---------- Léxico de auxiliares ----------
  // grupo: com quem se compara; comp: inf | ger; prep: preposição exigida
  const L = {
    comecar_a:  { v:"começar", prep:["a"], comp:"inf", grupo:"asp", cat:"Aspecto · início",
      e6:"Indica que a ação começa agora; antes não acontecia.",
      eg:"Aspecto incoativo: focaliza o início da situação e pressupõe que ela não ocorria antes." },
    passar_a:   { v:"passar", prep:["a"], comp:"inf", grupo:"asp", cat:"Aspecto · mudança de estado",
      e6:"Indica uma mudança: a partir de agora passa a ser assim.",
      eg:"Incoativo com ênfase na mudança de estado; pressupõe situação anterior diferente. Frequente em linguagem normativa ('passa a valer')." },
    voltar_a:   { v:"voltar", prep:["a"], comp:"inf", grupo:"asp", cat:"Aspecto · retomada",
      e6:"Indica que a ação já aconteceu, parou e agora acontece de novo.",
      eg:"Iterativo de retomada: pressupõe ocorrência anterior seguida de interrupção." },
    continuar_a:{ v:"continuar", prep:["a"], comp:"inf", grupo:"asp", cat:"Aspecto · continuação",
      e6:"Indica que a ação já vinha acontecendo e segue acontecendo.",
      eg:"Continuativo: pressupõe que a situação já ocorria e não foi interrompida." },
    deixar_de:  { v:"deixar", prep:["de"], comp:"inf", grupo:"asp", cat:"Aspecto · término",
      e6:"Indica que a ação para de acontecer.",
      eg:"Cessativo: pressupõe que a situação ocorria antes e afirma o seu fim." },
    parar_de:   { v:"parar", prep:["de"], comp:"inf", grupo:"asp", cat:"Aspecto · interrupção",
      e6:"Indica que a ação é interrompida.",
      eg:"Cessativo; comparado a 'deixar de', sugere interrupção mais pontual, às vezes temporária." },
    acabar_de:  { v:"acabar", prep:["de"], comp:"inf", grupo:"asp", cat:"Aspecto · passado recente",
      e6:"Indica que a ação aconteceu agora há pouco.",
      eg:"Perfectivo de passado recente: localiza o evento logo antes do momento de referência." },
    ir:         { v:"ir", prep:null, comp:"inf", grupo:"mod", cat:"Tempo · futuro certo", forca:3,
      e6:"Apresenta o fato como algo que com certeza vai acontecer.",
      eg:"Futuro perifrástico: alto comprometimento do enunciador com a ocorrência do evento." },
    dever:      { v:"dever", prep:null, comp:"inf", grupo:"mod", cat:"Modalidade · probabilidade ou obrigação", forca:2,
      e6:"Pode indicar previsão (é provável) ou obrigação (tem que). O contexto decide.",
      eg:"Ambíguo entre leitura epistêmica (probabilidade) e deôntica (obrigação); o contexto desfaz a ambiguidade." },
    poder:      { v:"poder", prep:null, comp:"inf", grupo:"mod", cat:"Modalidade · possibilidade", forca:1,
      e6:"Indica que é possível, mas não certo.",
      eg:"Epistêmico (possibilidade) ou deôntico (permissão). Em manchetes, funciona como atenuação (hedging)." },
    precisar:   { v:"precisar", prep:null, comp:"inf", grupo:"mod", cat:"Modalidade · necessidade",
      e6:"Indica que algo é necessário, obrigatório.",
      eg:"Deôntico de necessidade, sem a ambiguidade de 'dever'; registro mais coloquial." },
    ter_que:    { v:"ter", prep:["que","de"], comp:"inf", grupo:"mod", cat:"Modalidade · obrigação forte",
      e6:"Indica obrigação forte.",
      eg:"Deôntico de obrigação, mais categórico que 'dever'." },
    estar_g:    { v:"estar", prep:null, comp:"ger", grupo:"ger", cat:"Aspecto · em andamento",
      e6:"Indica que a ação está acontecendo agora.",
      eg:"Progressivo: apresenta a situação em curso no momento de referência." },
    continuar_g:{ v:"continuar", prep:null, comp:"ger", grupo:"ger", cat:"Aspecto · continuação",
      e6:"Indica que a ação já vinha acontecendo e segue.",
      eg:"Continuativo: pressupõe que a situação já ocorria e não foi interrompida." },
    seguir_g:   { v:"seguir", prep:null, comp:"ger", grupo:"ger", cat:"Aspecto · continuação",
      e6:"Indica que a ação segue acontecendo.",
      eg:"Continuativo, próximo de 'continuar', muito usado no texto jornalístico." },
    vir_g:      { v:"vir", prep:null, comp:"ger", grupo:"ger", cat:"Aspecto · progressão gradual",
      e6:"Indica que a ação vem acontecendo aos poucos, de um tempo para cá.",
      eg:"Progressivo com origem no passado e extensão até o presente (gradual)." },
    andar_g:    { v:"andar", prep:null, comp:"ger", grupo:"ger", cat:"Aspecto · frequência recente",
      e6:"Indica que a ação tem acontecido com frequência ultimamente.",
      eg:"Progressivo iterativo/habitual, com nuance de recência; muitas vezes avaliativo." },
    ficar_g:    { v:"ficar", prep:null, comp:"ger", grupo:"ger", cat:"Aspecto · duração",
      e6:"Indica que a ação dura, se prolonga.",
      eg:"Durativo, com nuance de prolongamento ou insistência." },
  };
  const PREF = {
    asp: ["comecar_a","continuar_a","voltar_a","deixar_de","passar_a","acabar_de","parar_de"],
    mod: ["ir","dever","poder","precisar","ter_que"],
    ger: ["estar_g","continuar_g","vir_g","andar_g","seguir_g","ficar_g"],
  };
  const NOME_GRUPO = { asp:"aspecto (auxiliar + infinitivo)", mod:"tempo e modalidade", ger:"aspecto (auxiliar + gerúndio)" };

  // índice forma -> [{lex, cell}]
  const IDX = {};
  for (const [k, l] of Object.entries(L)) for (const [cell, f] of Object.entries(P[l.v])) {
    if (cell === "inf") continue;
    (IDX[f] ||= []).push({ k, cell });
  }
  // infinitivo do auxiliar também conta ("vai voltar a subir", "pode continuar subindo")
  for (const [k, l] of Object.entries(L)) (IDX[P[l.v].inf] ||= []).push({ k, cell: "inf" });

  // ---------- Reconhecimento do verbo principal ----------
  const NAO_INF = new Set(("lugar mar bar par jantar olhar mulher colher prazer lazer açúcar celular militar popular familiar escolar " +
    "nuclear solar regular particular similar titular polar milhar pilar lar altar luar radar dólar lagar alugar").split(" "));
  const isInf = w => w.length > 2 && !NAO_INF.has(w) && (/(ar|er|ir)$/.test(w) || /p[oô]r$/.test(w) || w === "pôr");
  const NAO_GER = new Set("quando comando bando brando lindo mundo fundo segundo profundo oriundo".split(" "));
  const isGer = w => w.length > 4 && !NAO_GER.has(w) && /(ando|endo|indo|ondo)$/.test(w);
  const PART_IRR = new Set("pago paga pagos pagas feito feita feitos feitas dito dita visto vista posto posta aberto aberta escrito escrita eleito eleita preso presa aceito aceita entregue entregues ganho gasto morto morta suspenso suspensa solto solta".split(" "));
  const isPart = w => /(ad|id)(o|a|os|as)$/.test(w) || PART_IRR.has(w);
  const PULA = new Set("se não nem ainda já mais também lhe lhes".split(" "));

  function tokens(s) {
    const out = []; const re = /[\p{L}]+(?:-[\p{L}]+)*/gu; let m;
    while ((m = re.exec(s))) out.push({ w: m[0].toLowerCase(), raw: m[0], i: m.index, j: m.index + m[0].length });
    return out;
  }

  function detectar(texto) {
    const t = tokens(texto), achados = [];
    for (let a = 0; a < t.length; a++) {
      for (const { k, cell } of IDX[t[a].w] || []) {
        const l = L[k]; let b = a + 1, prepTok = null;
        if (l.prep) { if (!t[b] || !l.prep.includes(t[b].w)) continue; prepTok = t[b]; b++; }
        if (t[b] && PULA.has(t[b].w) && t[b + 1]) b++;
        const m = t[b]; if (!m) continue;
        if (l.comp === "inf" ? !isInf(m.w) : !isGer(m.w)) continue;
        // "ser/estar/ficar" + particípio formam o predicado ("deve ser paga")
        let fim = m;
        if (/^(ser|estar|ficar|sendo|estando)$/.test(m.w) && t[b + 1] && isPart(t[b + 1].w)) fim = t[b + 1];
        // evita contar "ir" como infinitivo principal de outro "ir" etc. e duplicatas
        if (achados.some(x => x.ini === t[a].i)) continue;
        achados.push({ k, cell, ini: t[a].i, fimAux: (prepTok || t[a]).j, iniPrinc: m.i, fim: fim.j,
          aux: texto.slice(t[a].i, (prepTok || t[a]).j), principal: texto.slice(m.i, fim.j) });
      }
    }
    return achados;
  }

  // ---------- Alertas de contexto (heurísticos) ----------
  function alertas(texto, k) {
    const s = texto.toLowerCase(), out = [];
    const trecho = (re) => { const m = s.match(re); return m ? texto.substr(m.index, 40).split(/[;,.]/)[0] : ""; };
    const apos = /\b(após|depois d[eoa]s?)\b/;
    if (apos.test(s) && ["continuar_a","continuar_g","seguir_g"].includes(k))
      out.push(`O trecho "${trecho(apos)}" indica mudança de rumo; continuação tende a ficar incoerente com ele.`);
    if (apos.test(s) && k === "voltar_a")
      out.push(`Combina com "${trecho(apos)}", que deixa explícita a interrupção que "voltar a" pressupõe.`);
    const conf = /(oficializ|confirm|aprovad|sancionad|decretad|publicad)/;
    if (conf.test(s) && (k === "poder" || k === "dever"))
      out.push("A manchete indica que algo já foi confirmado; marcar só possibilidade ou probabilidade enfraquece a informação.");
    if (conf.test(s) && k === "ir") out.push("Combina com a confirmação expressa na própria manchete.");
    const cien = /(estudo|pesquisa|cientist|laborat|tratamento|diagn|vacina|remédio)/;
    if (cien.test(s) && k === "ir") out.push("Em divulgação científica, 'vai' tende a transformar hipótese em certeza.");
    if (cien.test(s) && k === "poder") out.push("Atenuação típica de divulgação científica responsável.");
    if (k === "dever" && /(prazo|lei|até|obrigat|pago|paga|salário)/.test(s))
      out.push("O contexto (prazo, lei, pagamento) favorece a leitura de obrigação.");
    return out;
  }

  const cap = (s, ref) => /^\p{Lu}/u.test(ref) ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  function forma(k, cell, ref) {
    const l = L[k], f = P[l.v][cell] + (l.prep ? " " + l.prep[0] : "");
    return cap(f, ref);
  }

  // Gera a carta do jogo a partir de um achado
  function carta(texto, ach, n = 4) {
    const l = L[ach.k];
    const outros = PREF[l.grupo].filter(k => k !== ach.k && L[k].comp === l.comp);
    const ks = [ach.k, ...outros].slice(0, n);
    const opcoes = ks.map(k => ({ k, texto: k === ach.k ? ach.aux : forma(k, ach.cell, ach.aux),
      cat: L[k].cat, e6: L[k].e6, eg: L[k].eg, forca: L[k].forca || null, alertas: alertas(texto, k), original: k === ach.k }));
    return { pre: texto.slice(0, ach.ini), post: texto.slice(ach.fimAux), resposta: ach.aux,
      principal: ach.principal, grupo: NOME_GRUPO[l.grupo], cat: l.cat, opcoes };
  }

  function analisar(texto) {
    texto = String(texto || "").replace(/\s+/g, " ").trim();
    const achados = detectar(texto);
    return { texto, locucoes: achados.map(a => ({ ...a, cat: L[a.k].cat, carta: carta(texto, a) })) };
  }

  const api = { analisar, detectar, L };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.Locucoes = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
