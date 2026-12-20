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
