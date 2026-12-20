# World Leaders Atlas

ajuda-me a fazer uma plataforma on-line que apresente um mapa mundi interativo com cada país apresentando seus líderes de Estado e de governo atuais e o partido político ao qual estão associados

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://world-leaders-atlas.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/a42ff503-61d5-4607-9ffa-e37b836e7876).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Banco local para testes de design

Um banco SQLite local (`local-db/atlas.sqlite`, fora do git) imita a tabela `atlas_snapshots` do Lovable Cloud. Precisa de Node 22.13 ou mais recente; não usa Docker.

```sh
npm run db:seed                 # cria o banco a partir de src/data/atlas.json
npm run dev:local               # sobe o site lendo o banco local
npm run db:scenario -- extremos # nomes longos, muitos partidos, sem foto, governo coletivo
npm run db:scenario -- vazio    # nenhum líder nem eleição
npm run db:scenario -- eleicoes # agenda eleitoral cheia
npm run db:export               # gera local-db/atlas.export.json para editar à mão
npm run db:import               # carrega o JSON editado de volta
npm run db:status               # mostra o que está no banco
```

Depois de cada comando `db:*`, recarregue a página. `npm run dev` continua usando o Lovable Cloud.

## Fontes dos dados

O atlas usa só fontes oficiais: nada vem da Wikipédia, do Wikidata ou de sites que dependem deles.

| Dado | Fonte |
|---|---|
| Chefes de Estado e de governo | Diretório "World Leaders" da CIA (domínio público), uma página por país |
| Presidente dos EUA (fora do diretório da CIA) | Página oficial da Casa Branca |
| Correções de fichas atrasadas da CIA | Sites oficiais: vatican.va (papa), kantei.go.jp (primeiro-ministro do Japão), reggenzadellarepubblica.sm (capitães-regentes de San Marino) |
| Próximas eleições nacionais | Lista pública do IFES ElectionGuide (uso não comercial, com atribuição) |
| Nomes em português e regiões | Unicode CLDR, gravados em `src/data/countries.json` |
| Sistema de governo | Campo "Government type" da última edição do CIA World Factbook (encerrado em 2026), gravado em `src/data/countries.json` por `scripts/build-government.mjs` |
| Bandeiras e contornos do mapa | Pacotes flag-icons e world-atlas (Natural Earth), dentro do projeto |

Partido, foto e data de posse não aparecem porque nenhuma dessas fontes os publica.

```sh
npm run db:refresh               # consulta as fontes e grava no banco local
npm run db:refresh -- --bundle   # também regrava src/data/atlas.json, a reserva do site
```

Para refazer a lista de países: `node scripts/build-countries.mjs <territoryContainment.json do CLDR> <JSON de países da CIA>` (os endereços estão no início do script).

## Banco de dados próprio (Supabase)

Este repositório guarda o atlas num projeto Supabase seu, não no Lovable Cloud. A tabela é uma só,
`atlas_snapshots`, com uma linha que contém o atlas inteiro em JSON.

1. Crie um projeto em [supabase.com](https://supabase.com) (o plano gratuito basta).
2. No **SQL Editor**, cole e rode `database/migrations/0001_create_atlas_snapshots.sql`.
   Ela cria a tabela, libera só a leitura para o público e deixa a gravação para a chave secreta.
   Pode rodar de novo sem erro.
3. Em **Project Settings → API**, copie a URL e as chaves para um arquivo `.env.local`
   (não vai para o git):

   ```
   SUPABASE_URL=https://<seu-projeto>.supabase.co
   SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
   ```

4. Carregue os dados: `npm run db:seed:supabase` envia os dados empacotados em
   `src/data/atlas.json`; com `-- --refresh` baixa tudo das fontes antes (≈2,5 min);
   com `-- --dry-run` só confere. O script recusa o envio se não houver os 195 países e,
   no fim, confere a leitura pública do mesmo jeito que o site lê.
5. Use as mesmas três variáveis na Vercel (próxima seção).

## Deploy na Vercel

O projeto publica na Vercel sem mudar o código: no build de lá, o nitro detecta a Vercel e gera
`.vercel/output` (no Lovable o build continua indo para o Cloudflare).

1. Na Vercel, **Add New → Project** e importe o repositório. Deixe o *Framework Preset* em **Other**;
   o comando de build é o `build` do `package.json`.
2. Em **Settings → Environment Variables**, cadastre:

   | Variável | Para quê | Obrigatória |
   |---|---|---|
   | `SUPABASE_URL` | ler a versão mais recente salva no seu Supabase | não¹ |
   | `SUPABASE_PUBLISHABLE_KEY` | idem (chave pública) | não¹ |
   | `SUPABASE_SERVICE_ROLE_KEY` | salvar a atualização semanal no banco | só para a atualização |
   | `CRON_SECRET` | proteger a rota de atualização (a Vercel envia esse valor) | só para a atualização |

   ¹ Sem elas o site mostra os dados empacotados em `src/data/atlas.json`.
   Os valores estão em Supabase → Project Settings → API (seção anterior).

3. A atualização roda toda segunda-feira às 06:00 UTC (agendada em `vite.config.ts`), com até
   300 s de execução. Sem `CRON_SECRET` a rota responde 404 e nada é alterado; a versão salva só é
   substituída quando os 195 países chegam completos.
