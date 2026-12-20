// Atualização semanal do atlas. Fontes, todas oficiais e sem Wikipédia ou Wikidata:
//   - Líderes: diretório "World Leaders" da CIA (governo dos EUA, domínio público), uma página por país.
//   - EUA (fora do diretório da CIA, que cobre só governos estrangeiros): página oficial da Casa Branca.
//   - Eleições: lista pública de próximas eleições do IFES ElectionGuide (uso não comercial, com atribuição).
//   - Fonte principal de conferência: o site oficial do governo de cada país (src/data/official-sites.json).
//     A cada atualização o atlas abre esses sites e marca se o nome do líder atual aparece neles.
//   - Países, nomes, regiões e sistema de governo: arquivo fixo src/data/countries.json
//     (ISO 3166, Unicode CLDR e a última edição do CIA World Factbook).
import countryList from "@/data/countries.json";
import officialSiteList from "@/data/official-sites.json";
import type { AtlasSnapshot, Country, Leader, OfficialSite } from "./atlas-types";
import {
  ciaPageDataUrl,
  ciaPageUrl,
  classifyLeaders,
  foldName,
  formatCiaName,
  nextElectionsByCountry,
  parseCiaPage,
  parseElectionGuide,
  parseKanteiCabinetPath,
  parseKanteiPrimeMinister,
  parseSanMarinoRegents,
  parseVaticanPope,
  pageMentionsLeader,
  parseWhiteHousePresident,
  slugify,
  type CiaPage,
} from "./atlas-parse";

interface CountryRecord {
  iso3: string;
  iso2: string;
  numeric: string;
  name: string;
  region: string;
  cia: string | null;
  government: { label: string; original: string } | null;
}

const COUNTRIES = countryList as CountryRecord[];
const USER_AGENT = "Observatorio/1.0 (+https://world-leaders-atlas.lovable.app)";
const CIA_INDEX_URL = "https://www.cia.gov/resources/world-leaders/foreign-governments/";
const WHITE_HOUSE_URL = "https://www.whitehouse.gov/administration/";
const ELECTION_GUIDE_URL = "https://www.electionguide.org/elections/type/upcoming/";
// Se mais páginas da CIA que isso falharem, a atualização é recusada e a última versão boa continua no ar.
const MAX_CIA_FAILURES = 5;

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json, text/html" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`${url} respondeu ${response.status}`);
  return response.text();
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  task: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array<R>(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index] as T);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

async function fetchCiaPages(): Promise<Map<string, CiaPage>> {
  const targets = COUNTRIES.filter((country) => country.cia);
  const failures: string[] = [];
  const pages = await mapLimit(targets, 6, async (country) => {
    try {
      return parseCiaPage(JSON.parse(await fetchText(ciaPageDataUrl(country.cia ?? ""))));
    } catch (error) {
      failures.push(`${country.iso3}: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  });
  if (failures.length > MAX_CIA_FAILURES) {
    throw new Error(
      `Diretório da CIA indisponível (${failures.length} falhas): ${failures.slice(0, 3).join("; ")}`,
    );
  }
  if (failures.length) console.warn("Páginas da CIA que falharam:", failures.join("; "));
  const byIso = new Map<string, CiaPage>();
  targets.forEach((country, index) => {
    const page = pages[index];
    if (page) byIso.set(country.iso3, page);
  });
  return byIso;
}

async function fetchUsPresident(): Promise<Leader | null> {
  try {
    const name = parseWhiteHousePresident(await fetchText(WHITE_HOUSE_URL));
    if (!name) return null;
    return {
      id: slugify(name),
      name,
      title: "President",
      since: null,
      image: null,
      sourceUrl: WHITE_HOUSE_URL,
      parties: [],
      partyIds: [],
      partyStatus: "unknown",
    };
  } catch (error) {
    console.warn("Casa Branca indisponível:", error instanceof Error ? error.message : error);
    return null;
  }
}

// Fichas da CIA sabidamente atrasadas, conferidas no site oficial de cada governo.
const VATICAN_URL = "https://www.vatican.va/content/vatican/en.html";
const KANTEI_URL = "https://japan.kantei.go.jp/";
const SAN_MARINO_URL =
  "https://www.reggenzadellarepubblica.sm/pub1/ReggenzaSM/Capitani_Reggenti/Capitani_Reggenti_In_Carica.html";

interface OfficialCorrection {
  source: string;
  url: string;
  apply: (country: Country) => Country;
}

function officialLeader(
  name: string,
  title: string,
  sourceUrl: string,
  extra: Partial<Leader> = {},
): Leader {
  return {
    id: slugify(name),
    name,
    title,
    since: null,
    image: null,
    sourceUrl,
    parties: [],
    partyIds: [],
    partyStatus: "unknown",
    ...extra,
  };
}

async function vaticanCorrection(): Promise<OfficialCorrection | null> {
  const pope = parseVaticanPope(await fetchText(VATICAN_URL));
  if (!pope) return null;
  const leader = officialLeader(pope, "Supreme Pontiff", VATICAN_URL, { partyStatus: "monarch" });
  return {
    source: "Santa Sé — vatican.va",
    url: VATICAN_URL,
    apply: (country) => ({
      ...country,
      headsOfState: [leader],
      headsOfGovernment: [leader],
      sameLeader: true,
      collective: false,
    }),
  };
}

async function japanCorrection(): Promise<OfficialCorrection | null> {
  const path = parseKanteiCabinetPath(await fetchText(KANTEI_URL));
  if (!path) return null;
  const url = new URL(path, KANTEI_URL).toString();
  const name = parseKanteiPrimeMinister(await fetchText(url));
  if (!name) return null;
  const leader = officialLeader(formatCiaName(name), "Prime Min.", url);
  return {
    source: "Gabinete do Primeiro-Ministro do Japão — kantei.go.jp",
    url,
    apply: (country) => ({ ...country, headsOfGovernment: [leader], sameLeader: false }),
  };
}

async function sanMarinoCorrection(): Promise<OfficialCorrection | null> {
  const { names, since } = parseSanMarinoRegents(await fetchText(SAN_MARINO_URL));
  if (names.length !== 2) return null;
  const regents = names.map((name) =>
    officialLeader(name, "Captain Regent (Co-Head of State)", SAN_MARINO_URL, { since }),
  );
  return {
    source: "Regência da República de San Marino — reggenzadellarepubblica.sm",
    url: SAN_MARINO_URL,
    apply: (country) => ({
      ...country,
      headsOfState: regents,
      headsOfGovernment: regents,
      sameLeader: true,
      collective: true,
    }),
  };
}

const OFFICIAL_CORRECTIONS: Record<string, () => Promise<OfficialCorrection | null>> = {
  VAT: vaticanCorrection,
  JPN: japanCorrection,
  SMR: sanMarinoCorrection,
};

async function fetchOfficialCorrections(): Promise<Map<string, OfficialCorrection>> {
  const entries = await Promise.all(
    Object.entries(OFFICIAL_CORRECTIONS).map(async ([iso3, load]) => {
      try {
        const correction = await load();
        if (!correction)
          console.warn(`Site oficial de ${iso3}: formato não reconhecido, mantida a ficha da CIA`);
        return [iso3, correction] as const;
      } catch (error) {
        console.warn(
          `Site oficial de ${iso3} indisponível, mantida a ficha da CIA:`,
          error instanceof Error ? error.message : error,
        );
        return [iso3, null] as const;
      }
    }),
  );
  return new Map(
    entries.flatMap(([iso3, correction]) => (correction ? [[iso3, correction] as const] : [])),
  );
}

const OFFICIAL_SITES = officialSiteList as Record<string, string[]>;

// Abre os sites oficiais do país e marca se o nome de algum líder atual aparece neles.
// Nunca derruba a atualização: site fora do ar ou bloqueado fica como "não conferido".
async function checkOfficialSites(country: Country, checkedAt: string): Promise<OfficialSite[]> {
  const names = [...country.headsOfState, ...country.headsOfGovernment].map(
    (leader) => leader.name,
  );
  const urls = OFFICIAL_SITES[country.iso3] ?? [];
  const sites: OfficialSite[] = [];
  for (const url of urls) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
        signal: AbortSignal.timeout(12_000),
      });
      const html = response.ok ? await response.text() : "";
      sites.push({
        url,
        confirmed: names.length > 0 && pageMentionsLeader(html, names),
        checkedAt: response.ok ? checkedAt : null,
      });
    } catch {
      sites.push({ url, confirmed: false, checkedAt: null });
    }
  }
  return sites;
}

export async function buildAtlasSnapshot(now = new Date()): Promise<AtlasSnapshot> {
  const sourceDate = now.toISOString().slice(0, 10);

  // O calendário eleitoral é obrigatório: sem ele a atualização falha e a versão anterior permanece.
  const [ciaPages, usPresident, electionHtml, corrections] = await Promise.all([
    fetchCiaPages(),
    fetchUsPresident(),
    fetchText(ELECTION_GUIDE_URL),
    fetchOfficialCorrections(),
  ]);
  const elections = nextElectionsByCountry(parseElectionGuide(electionHtml), sourceDate);
  const electionsByFolded = new Map(
    [...elections].map(([name, election]) => [foldName(name), election]),
  );
  const english = new Intl.DisplayNames(["en"], { type: "region" });

  const ukPage = ciaPages.get("GBR");
  const realmMonarch = ukPage
    ? (classifyLeaders("GBR", ukPage, ciaPageUrl(ukPage.country), null).headsOfState[0] ?? null)
    : null;

  const countries: Country[] = COUNTRIES.map((record) => {
    const page = ciaPages.get(record.iso3);
    let leaders = {
      headsOfState: [] as Leader[],
      headsOfGovernment: [] as Leader[],
      sameLeader: false,
      collective: false,
    };
    let sourceUrl: string | null = null;
    if (page && record.cia) {
      sourceUrl = ciaPageUrl(record.cia);
      leaders = classifyLeaders(record.iso3, page, sourceUrl, realmMonarch);
    } else if (record.iso3 === "USA" && usPresident) {
      sourceUrl = WHITE_HOUSE_URL;
      leaders = {
        headsOfState: [usPresident],
        headsOfGovernment: [usPresident],
        sameLeader: true,
        collective: false,
      };
    }

    const nextElection =
      electionsByFolded.get(foldName(record.cia ?? "")) ??
      electionsByFolded.get(foldName(english.of(record.iso2.toUpperCase()) ?? "")) ??
      null;

    const country: Country = {
      iso3: record.iso3,
      iso2: record.iso2,
      numeric: record.numeric,
      name: record.name,
      sourceUrl,
      sourceUpdatedAt: page?.dateUpdated ?? null,
      officialCheck: null,
      continents: [record.region],
      government: record.government,
      ...leaders,
      nextElection,
    };
    const correction = corrections.get(record.iso3);
    if (!correction) return country;
    return {
      ...correction.apply(country),
      officialCheck: { source: correction.source, url: correction.url, checkedAt: sourceDate },
    };
  });

  const officialSites = await mapLimit(countries, 8, (country) =>
    checkOfficialSites(country, sourceDate),
  );
  countries.forEach((country, index) => {
    country.officialSites = officialSites[index] ?? [];
  });

  const matched = new Set(
    countries.flatMap((country) => (country.nextElection ? [country.nextElection.id] : [])),
  );
  const unmatched = [...elections]
    .filter(([, election]) => !matched.has(election.id))
    .map(([name]) => name);
  if (unmatched.length) console.warn("Eleições sem país correspondente:", unmatched.join(", "));

  return {
    generatedAt: now.toISOString(),
    sourceDate,
    countries,
    sources: {
      leaders: "CIA World Leaders",
      leadersUrl: CIA_INDEX_URL,
      elections: "IFES ElectionGuide",
      electionsUrl: ELECTION_GUIDE_URL,
      electionsLicence: "Uso não comercial, com atribuição ao IFES ElectionGuide",
      electionDatasetVersion: null,
    },
  };
}
