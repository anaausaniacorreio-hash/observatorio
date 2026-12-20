// Gera src/data/countries.json: a lista fixa dos 195 países do atlas (193 membros da ONU + Vaticano e Palestina).
// Fontes, sem Wikipédia nem Wikidata:
//   - códigos ISO 3166 (alfa-2, alfa-3 e numérico): os mesmos já usados pelo mapa;
//   - nomes em português: Unicode CLDR, embutido no Node (Intl.DisplayNames);
//   - regiões: tabela de continentes do CLDR (classificação M49 da ONU).
// Uso: node scripts/build-countries.mjs <territoryContainment.json> <cia-all.json>
//   territoryContainment.json: https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-core/supplemental/territoryContainment.json
//   cia-all.json: https://www.cia.gov/resources/world-leaders/page-data/sq/d/3338022342.json
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const [containmentPath, ciaPath] = process.argv.slice(2);
if (!containmentPath || !ciaPath)
  throw new Error(
    "Uso: node scripts/build-countries.mjs <territoryContainment.json> <cia-all.json>",
  );

const containment = JSON.parse(readFileSync(containmentPath, "utf8")).supplemental
  .territoryContainment;
const ciaNames = JSON.parse(readFileSync(ciaPath, "utf8")).data.leaders.nodes.map(
  (node) => node.country,
);
const current = JSON.parse(readFileSync(resolve("src/data/atlas.json"), "utf8")).countries;
// Preserva o sistema de governo gravado por scripts/build-government.mjs.
const previous = new Map(
  existsSync(resolve("src/data/countries.json"))
    ? JSON.parse(readFileSync(resolve("src/data/countries.json"), "utf8")).map((c) => [
        c.iso3,
        c.government ?? null,
      ])
    : [],
);

// Sub-região M49 → região exibida no atlas.
const REGION_BY_GROUP = {
  "002": "África",
  "005": "América do Sul",
  "013": "América do Norte",
  "021": "América do Norte",
  "029": "América do Norte",
  142: "Ásia",
  150: "Europa",
  "009": "Oceania",
};

function regionOf(iso2) {
  for (const [group, label] of Object.entries(REGION_BY_GROUP)) {
    const stack = [group];
    while (stack.length) {
      const code = stack.pop();
      const members = containment[code]?._contains ?? [];
      if (members.includes(iso2)) return label;
      stack.push(...members.filter((item) => /^\d{3}$/.test(item)));
    }
  }
  throw new Error(`Sem região no CLDR: ${iso2}`);
}

// Nomes do CLDR que pedem ajuste para o uso corrente no Brasil.
const NAME_OVERRIDES = {
  PS: "Palestina",
  VA: "Vaticano",
  MM: "Mianmar",
  CZ: "Tchéquia",
  CD: "República Democrática do Congo",
  CG: "República do Congo",
};

// Nome do país no diretório da CIA, quando difere do nome em inglês do CLDR.
const CIA_ALIASES = {
  BS: "Bahamas, The",
  GM: "Gambia, The",
  MM: "Burma",
  CD: "Congo, Democratic Republic of the",
  CG: "Congo, Republic of the",
  CI: "Cote d'Ivoire",
  KP: "Korea, North",
  KR: "Korea, South",
  FM: "Micronesia, Federated States of",
  VA: "Holy See (Vatican City)",
  CV: "Cabo Verde",
  CZ: "Czechia",
  TR: "Turkey",
  SZ: "Eswatini",
  ST: "Sao Tome and Principe",
  TL: "Timor-Leste",
  MK: "North Macedonia",
  BA: "Bosnia and Herzegovina",
  AG: "Antigua and Barbuda",
  KN: "Saint Kitts and Nevis",
  LC: "Saint Lucia",
  VC: "Saint Vincent and the Grenadines",
  TT: "Trinidad and Tobago",
};

const english = new Intl.DisplayNames(["en"], { type: "region" });
const portuguese = new Intl.DisplayNames(["pt-BR"], { type: "region" });
const fold = (value) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
const ciaByFolded = new Map(ciaNames.map((name) => [fold(name), name]));

const missing = [];
const countries = current
  .map((country) => {
    const iso2 = country.iso2.toUpperCase();
    const wanted = CIA_ALIASES[iso2] ?? english.of(iso2);
    const cia = ciaByFolded.get(fold(wanted)) ?? null;
    if (!cia) missing.push(`${country.iso3} (${wanted})`);
    return {
      iso3: country.iso3,
      iso2: country.iso2,
      numeric: country.numeric,
      name: NAME_OVERRIDES[iso2] ?? portuguese.of(iso2),
      region: regionOf(iso2),
      cia,
      government: previous.get(country.iso3) ?? null,
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

writeFileSync(resolve("src/data/countries.json"), `${JSON.stringify(countries, null, 2)}\n`);
console.log(`${countries.length} países gravados em src/data/countries.json`);
console.log(`Sem página na CIA: ${missing.join(", ") || "nenhum"}`);
