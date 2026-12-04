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
- `scripts/coletar.mjs` + `scripts/fontes.json`: coleta dos feeds dos jornais (3x/dia).
- `scripts/temas.json`: temas pré-coletados via Google Notícias (viram os chips da busca por tema).
- `worker/`: `/titulo` (lê o título de um link), `/feed` (lê RSS adicionado pelo usuário) e `/busca` (busca livre por tema). O navegador não consegue fazer isso sozinho por CORS.

## Busca no site

- **Tema**: chips com os temas pré-coletados (funcionam sem servidor). O campo "Outro tema" filtra o que já está na base; com o Worker ligado, busca na web inteira.
- **Frase**: analisa uma manchete digitada.
- **Link**: lê o título de uma matéria (precisa do Worker).
- A capa carrega em lotes conforme a rolagem (scroll infinito), com botão "Carregar mais" como alternativa.

## Publicar

1. Crie o repositório e envie estes arquivos.
2. **Settings → Pages**: branch `main`, pasta `/docs`.
3. **Actions**: rode "Coletar manchetes" manualmente uma vez (`workflow_dispatch`) para gerar o primeiro `cards.json`.
4. Worker (busca livre por tema, links e fontes do usuário): publicado em `https://o-comparativo.amonmenezes2.workers.dev`.
   Para atualizar, cole o conteúdo de `worker/index.mjs` no editor do Worker no painel da Cloudflare e clique em Deploy, ou use:
   ```
   cd worker
   npx wrangler deploy
   ```
   Ajuste `ALLOWED_ORIGIN` em `wrangler.toml` para o endereço do Pages e cole a URL do Worker na constante `WORKER` em `docs/index.html`.

## Fontes e direitos

| Fonte | O que entra |
|---|---|
| Agência Brasil | manchete, link e **foto** (reprodução livre com crédito, exceto agências parceiras) |
| Agência Senado | manchete, link e **foto** (reprodução livre citando Agência Senado e autor) |
| Agência Câmara | manchete e link (fotos sem regra clara) |
| BBC News Brasil, g1 (inclusive g1 AM), Folha, CNN Brasil, A Crítica | só manchete e link |
| Temas (Google Notícias) | só manchete, link e nome do veículo; redes sociais são descartadas |

- Foto só entra quando o crédito da foto principal é da própria agência e o arquivo não tem marca de agência parceira (Reuters, AFP…). As fotos ficam em `docs/img/`.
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
