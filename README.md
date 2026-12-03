# O Comparativo

Jornal fictício e didático feito com **manchetes reais**. O verbo auxiliar de cada manchete é recortado; o aluno arrasta a forma certa para a lacuna e compara o que muda no sentido (aspecto, modalidade, tempo). Baseado no método comparativo das locuções verbais (Bertucci, 2021).

## Como funciona

```
fontes RSS ──(GitHub Actions, 3x/dia)──> scripts/coletar.mjs ──> docs/cards.json ──> site (GitHub Pages)
                                                │
                                        docs/engine.js  (detecta a locução, gera lacuna e alternativas)
link/RSS do usuário ──> Worker (Cloudflare) ──> site
```

- `docs/engine.js`: motor de regras. Detecta auxiliar + (preposição) + infinitivo/gerúndio, classifica, conjuga as alternativas no mesmo tempo/pessoa e gera alertas de contexto. É o mesmo arquivo no site e na coleta.
- `docs/index.html`: capa de jornal + matéria com o jogo de lacunas + "Analise uma manchete" + "Minhas fontes".
- `scripts/coletar.mjs` + `scripts/fontes.json`: coleta diária dos feeds.
- `worker/`: busca o título de um link e lê RSS adicionado pelo usuário (o navegador não consegue por CORS).

## Publicar

1. Crie o repositório e envie estes arquivos.
2. **Settings → Pages**: branch `main`, pasta `/docs`.
3. **Actions**: rode "Coletar manchetes" manualmente uma vez (`workflow_dispatch`) para gerar o primeiro `cards.json`.
4. (Opcional, para links e fontes do usuário) Worker:
   ```
   cd worker
   npx wrangler deploy
   ```
   Ajuste `ALLOWED_ORIGIN` em `wrangler.toml` para o endereço do Pages e cole a URL do Worker na constante `WORKER` em `docs/index.html`.

## Fontes e direitos

- **Agência Brasil**: reprodução livre com crédito, **exceto** conteúdo de agências parceiras (a coleta tenta descartar a foto nesses casos; vale conferir).
- Fontes adicionadas pelo usuário entram **sem foto**, só com manchete e link, porque a licença de cada site é desconhecida.
- NewsAPI.org **não** foi usada: o plano gratuito não permite produção.

## Limitações conhecidas

- Detecção por regras: casos ambíguos (ex.: "dever" de obrigação × previsão) aparecem como alerta, não como decisão.
- Locuções com particípio (tempos compostos, "tem feito") e "haver de" ainda não entram.
- "Modo escola" esconde temas violentos por palavra-chave; não substitui a curadoria de um professor.

## Testar o motor

```
node -e "console.log(JSON.stringify(require('./docs/engine.js').analisar('Inflação volta a subir em novembro'),null,1))"
```
