// Acrescenta o sistema de governo de cada país a src/data/countries.json.
// Fonte: campo "Government type" da última edição do CIA World Factbook (domínio público; a CIA encerrou
// a publicação em 2026). Os arquivos vêm do espelho https://github.com/factbook/factbook.json, que exporta
// o texto da CIA sem alterações.
// Uso: node scripts/build-government.mjs <pasta com os JSON do Factbook> <pasta com as páginas da CIA World Leaders>
//   Os JSON do Factbook ficam como <região>_<código>.json (ex.: africa_ag.json); as páginas da CIA como <slug>.json.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [factbookDir, ciaPagesDir] = process.argv.slice(2);
if (!factbookDir || !ciaPagesDir)
  throw new Error("Uso: node scripts/build-government.mjs <factbook> <páginas da CIA>");

// Tradução de cada descrição do Factbook. O texto original também é guardado e mostrado como fonte.
const LABELS = {
  "presidential republic": "República presidencialista",
  "parliamentary republic": "República parlamentarista",
  "semi-presidential republic": "República semipresidencialista",
  "parliamentary constitutional monarchy": "Monarquia constitucional parlamentarista",
  "federal parliamentary republic": "República federal parlamentarista",
  "parliamentary democracy under a constitutional monarchy; a Commonwealth realm":
    "Monarquia constitucional parlamentarista (reino da Commonwealth)",
  "constitutional monarchy": "Monarquia constitucional",
  "federal presidential republic": "República federal presidencialista",
  "absolute monarchy": "Monarquia absoluta",
  "parliamentary democracy": "Democracia parlamentarista",
  "communist party-led state": "Estado comunista de partido único",
  "in transition": "Em transição",
  authoritarian: "Regime autoritário",
  "formerly, semi-presidential republic":
    "Regime militar de transição (antes, república semipresidencialista)",
  "federal parliamentary democracy under a constitutional monarchy; a Commonwealth realm":
    "Monarquia constitucional federal parlamentarista (reino da Commonwealth)",
  "federal republic in free association with the US":
    "República federal em livre associação com os EUA",
  "presidential republic in free association with the US":
    "República presidencialista em livre associação com os EUA",
  "mixed presidential-parliamentary system in free association with the US":
    "Sistema misto presidencial-parlamentar em livre associação com os EUA",
  "parliamentary republic; a Commonwealth realm": "República parlamentarista",
  "parliamentary democracy (National Assembly) under a constitutional monarchy; a Commonwealth realm":
    "Monarquia constitucional parlamentarista (reino da Commonwealth)",
  "communist state": "Estado comunista",
  "parliamentary democracy (Parliament) under a constitutional monarchy; a Commonwealth realm":
    "Monarquia constitucional parlamentarista (reino da Commonwealth)",
  "parliamentary democracy; note - constitutional changes adopted in December 2015 transformed the government to a parliamentary system":
    "Democracia parlamentarista",
  "semi-presidential federation": "Federação semipresidencialista",
  "presidential republic; authoritarian": "República presidencialista autoritária",
  "presidential republic; highly authoritarian": "República presidencialista altamente autoritária",
  "military regime": "Regime militar",
  "absolute monarchy or sultanate": "Monarquia absoluta (sultanato)",
  "dictatorship, single-party communist state": "Ditadura comunista de partido único",
  "federal parliamentary constitutional monarchy":
    "Monarquia constitucional federal parlamentarista",
  "parliamentary democracy (since March 1993) that retains its chiefs of state in the form of a co-principality; the two princes are the President of France and Bishop of Seu d'Urgell, Spain":
    "Democracia parlamentarista com coprincipado",
  "federal parliamentary democracy under a constitutional monarchy":
    "Monarquia constitucional federal parlamentarista",
  "presidential republic in name, although in fact a dictatorship":
    "Ditadura (república presidencialista no nome)",
  'Republic of Cyprus - presidential republic; self-declared "Turkish Republic of Northern Cyprus" (TRNC) - parliamentary republic with enhanced presidency':
    "República presidencialista",
  "unitary parliamentary republic": "República parlamentarista unitária",
  "parliamentary constitutional monarchy; part of the Kingdom of the Netherlands":
    "Monarquia constitucional parlamentarista",
  "federal republic (formally a confederation)": "República federal (formalmente uma confederação)",
  "parliamentary constitutional monarchy; a Commonwealth realm":
    "Monarquia constitucional parlamentarista",
  'ecclesiastical elective monarchy; self-described as an "absolute monarchy"':
    "Monarquia eletiva eclesiástica (absoluta)",
  "federation of monarchies": "Federação de monarquias",
  "theocratic republic": "República teocrática",
  "constitutional monarchy (emirate)": "Monarquia constitucional (emirado)",
  "parliamentary democratic republic": "República democrática parlamentarista",
  "transitional presidential republic": "República presidencialista de transição",
  "federal parliamentary democracy (Parliament of Canada) under a constitutional monarchy; a Commonwealth realm; federal and state authorities and responsibilities regulated in constitution":
    "Monarquia constitucional federal parlamentarista (reino da Commonwealth)",
  "constitutional federal republic": "República federal constitucional",
  "theocratic; the United States does not recognize the Taliban Government":
    "Teocracia (governo talibã, não reconhecido pelos EUA)",
};

const clean = (text) =>
  text
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

// Código do país no Factbook = campo "code" das páginas da CIA World Leaders (EUA: "us").
const codeByCia = new Map([["United States", "us"]]);
for (const file of readdirSync(ciaPagesDir)) {
  const page = JSON.parse(readFileSync(join(ciaPagesDir, file), "utf8")).result.data.page;
  codeByCia.set(page.country, page.code.toLowerCase());
}
const typeByCode = new Map();
for (const file of readdirSync(factbookDir)) {
  const code = file
    .replace(/\.json$/, "")
    .split("_")
    .pop();
  const text = JSON.parse(readFileSync(join(factbookDir, file), "utf8")).Government?.[
    "Government type"
  ]?.text;
  if (text) typeByCode.set(code, clean(text));
}

const path = resolve("src/data/countries.json");
const countries = JSON.parse(readFileSync(path, "utf8"));
const untranslated = new Set();
for (const country of countries) {
  const code = codeByCia.get(country.iso3 === "USA" ? "United States" : country.cia);
  const original = code ? typeByCode.get(code) : undefined;
  if (!original) {
    country.government = null;
    continue;
  }
  const label = LABELS[original];
  if (!label) untranslated.add(original);
  country.government = { label: label ?? original, original };
}
writeFileSync(path, `${JSON.stringify(countries, null, 2)}\n`);
console.log(
  `Com sistema de governo: ${countries.filter((c) => c.government).length} de ${countries.length}`,
);
console.log(
  `Sem dado: ${
    countries
      .filter((c) => !c.government)
      .map((c) => c.iso3)
      .join(", ") || "nenhum"
  }`,
);
if (untranslated.size) console.log(`Sem tradução: ${[...untranslated].join(" | ")}`);
