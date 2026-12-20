export interface Leader {
  id: string;
  name: string;
  since: string | null;
  image: string | null;
  /** Página oficial de onde veio o registro (diretório da CIA ou Casa Branca). */
  sourceUrl: string;
  /** Cargo como a fonte o escreve, em inglês ("Pres.", "Prime Min."). */
  title?: string;
  parties: string[];
  partyIds: string[];
  /** party: tem partido; independent: sem partido declarado; monarch: cargo hereditário; unknown: fontes não informam. */
  partyStatus?: PartyStatus;
  /** De onde veio o partido, quando houver. */
  partySource?: string;
}

export type PartyStatus = "party" | "independent" | "monarch" | "unknown";

/** day: data exata; month: só mês e ano; year: só o ano. */
export type DatePrecision = "day" | "month" | "year";

export interface Election {
  id: string;
  date: string;
  kind: string;
  kindOriginal: string;
  url: string;
  verifiedAt: string | null;
  dateStatus: string;
  races: string[];
  /** Ausente nos dados antigos: tratar como "day". */
  precision?: DatePrecision;
  /** Nome da fonte do calendário eleitoral. */
  source?: string;
}

export interface Country {
  iso3: string;
  iso2: string;
  numeric: string;
  name: string;
  /** Página da fonte de líderes para este país; null quando nenhuma fonte cobre o país. */
  sourceUrl: string | null;
  /** Data (AAAA-MM-DD) da última atualização da ficha na fonte de líderes. */
  sourceUpdatedAt?: string | null;
  continents: string[];
  /** Quando a liderança foi conferida no site oficial do governo, por a ficha da CIA estar atrasada. */
  officialCheck?: OfficialCheck | null;
  /** Sites oficiais do governo (fonte principal) e se o nome do líder atual apareceu neles na última consulta. */
  officialSites?: OfficialSite[];
  /** Sistema de governo segundo a última edição do CIA World Factbook; null quando a fonte não cobre o país. */
  government?: GovernmentType | null;
  headsOfState: Leader[];
  headsOfGovernment: Leader[];
  sameLeader: boolean;
  collective: boolean;
  nextElection: Election | null;
}

export interface OfficialSite {
  url: string;
  /** true quando o sobrenome de um líder atual apareceu na página na última atualização. */
  confirmed: boolean;
  /** Data (AAAA-MM-DD) da consulta; null quando o site não respondeu. */
  checkedAt: string | null;
}

export interface OfficialCheck {
  /** Nome do site oficial ("Santa Sé — vatican.va"). */
  source: string;
  url: string;
  /** Data (AAAA-MM-DD) da consulta. */
  checkedAt: string;
}

export interface GovernmentType {
  /** Tradução para o português. */
  label: string;
  /** Texto original do Factbook, em inglês. */
  original: string;
}

export interface AtlasSnapshot {
  generatedAt: string;
  sourceDate: string;
  countries: Country[];
  sources: {
    leaders: string;
    leadersUrl: string;
    elections: string;
    electionsUrl: string;
    electionsLicence: string;
    electionDatasetVersion: string | null;
  };
}

export function formatDate(value: string | null, style: "short" | "long" = "long"): string {
  if (!value) return "Data não informada";
  const parsed = new Date(`${value.slice(0, 10)}T12:00:00Z`);
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: style === "long" ? "long" : "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

/** Data de eleição respeitando a precisão: "27 de dezembro de 2026", "outubro de 2027" ou "2030". */
export function formatElectionDate(election: Election, style: "short" | "long" = "long"): string {
  const precision = election.precision ?? "day";
  if (precision === "day") return formatDate(election.date, style);
  const parsed = new Date(`${election.date.slice(0, 10)}T12:00:00Z`);
  if (precision === "year") return String(parsed.getUTCFullYear());
  return new Intl.DateTimeFormat("pt-BR", {
    month: style === "long" ? "long" : "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

export function partyLabel(leader: Leader): string {
  if (leader.parties.length) return leader.parties.join(" · ");
  switch (leader.partyStatus) {
    case "independent":
      return "Sem partido (independente)";
    case "monarch":
      return "Não se aplica: monarca";
    default:
      return "Não informado nas fontes";
  }
}

export function countrySearchText(country: Country): string {
  return [
    country.name,
    country.iso3,
    ...country.headsOfState.flatMap((leader) => [leader.name, ...leader.parties]),
    ...country.headsOfGovernment.flatMap((leader) => [leader.name, ...leader.parties]),
  ]
    .join(" ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR");
}

export function getCountryRegion(country: Country): string {
  return country.continents[0] ?? "Região não informada";
}

export function nextElections(countries: Country[]): Country[] {
  return countries
    .filter((country) => country.nextElection)
    .sort((a, b) => (a.nextElection?.date ?? "").localeCompare(b.nextElection?.date ?? ""));
}

// Tradução dos cargos mais comuns do diretório da CIA. O que não está aqui aparece como a fonte escreve.
const TITLE_LABELS: [RegExp, string][] = [
  [/^Supreme Pontiff.*/, "Sumo Pontífice"],
  [/^King & Prime Min\.$/, "Rei e primeiro-ministro"],
  [/^King$/, "Rei"],
  [/^Queen$/, "Rainha"],
  [/^Emperor$/, "Imperador"],
  [/^Sultan$/, "Sultão"],
  [/^Amir$/, "Emir"],
  [/^Grand Duke$/, "Grão-duque"],
  [/^Head of State \(Co-Prince\)$/, "Copríncipe"],
  [/^(Head of State|Chief of State)$/, "Chefe de Estado"],
  [/^Captain Regent.*/, "Capitão-regente"],
  [/^Presidency Member \((\w+)\)$/, "Membro da Presidência ($1)"],
  [/^Co-President$/, "Copresidente"],
  [/^Supreme Leader$/, "Líder supremo"],
  [/^Overall Taliban Leader$/, "Líder supremo do Talibã"],
  [/^Chmn\., Sovereignty Council.*/, "Presidente do Conselho Soberano"],
  [/^Chairperson, Presidential Council$/, "Presidente do Conselho Presidencial"],
  [/^President, State Affairs Commission.*/, "Presidente da Comissão de Assuntos de Estado"],
  [/^Pres\., Presidency Council$/, "Presidente do Conselho Presidencial"],
  [/^Pres\., Swiss Confederation$/, "Presidente da Confederação"],
  [/^Transition Pres\..*/, "Presidente de transição"],
  [/^Acting Pres\..*/, "Presidente interino"],
  [/^Pres\. \(Acting\)$/, "Presidente interino"],
  [/^Fed\. Pres\.$/, "Presidente federal"],
  [/^(Pres\.|President)( of the Republic)?$/, "Presidente"],
  [/^President of the Republic, Head of Government.*/, "Presidente"],
  [/^(Caretaker )?(Prime Min\.|Prime Minister).*/, "Primeiro-ministro"],
  [/^Premier.*/, "Premiê"],
  [/^Chancellor$/, "Chanceler federal"],
  [/^Taoiseach.*/, "Taoiseach (primeiro-ministro)"],
  [/^Head of Govt\.$/, "Chefe de governo"],
  [/^Pres\. of the Govt\.$/, "Presidente do governo"],
  [/^Chmn\., Council of Ministers$/, "Presidente do Conselho de Ministros"],
  [/^Chairman, Cabinet of Ministers$/, "Presidente do Gabinete de Ministros"],
  [/^Pres\. of the Council of Ministers$/, "Presidente do Conselho de Ministros"],
  [/^Min\. of State & Pres\. of the Governing Council$/, "Ministro de Estado"],
];

export function titleLabel(title: string | undefined): string | null {
  if (!title) return null;
  const clean = title.replace(/\s*\(Acting\)$/, "");
  const acting = clean !== title;
  for (const [pattern, label] of TITLE_LABELS) {
    if (pattern.test(clean))
      return `${clean.replace(pattern, label)}${acting ? " (interino)" : ""}`;
  }
  return title;
}

/** Monarquias (chefe de Estado hereditário ou vitalício), por ISO alfa-3. Fato constitucional estável. */
export const MONARCHIES = new Set([
  "ARE",
  "BEL",
  "BHR",
  "BRN",
  "BTN",
  "DNK",
  "ESP",
  "GBR",
  "JOR",
  "JPN",
  "KHM",
  "KWT",
  "LIE",
  "LSO",
  "LUX",
  "MAR",
  "MCO",
  "MYS",
  "NLD",
  "NOR",
  "OMN",
  "QAT",
  "SAU",
  "SWE",
  "SWZ",
  "THA",
  "TON",
  "VAT",
]);

/** Reinos da Commonwealth: o rei do Reino Unido é o chefe de Estado, representado por um governador-geral. */
export const COMMONWEALTH_REALMS = new Set([
  "ATG",
  "AUS",
  "BHS",
  "BLZ",
  "CAN",
  "GRD",
  "JAM",
  "KNA",
  "LCA",
  "NZL",
  "PNG",
  "SLB",
  "TUV",
  "VCT",
]);

/**
 * Países que são monarquias: os de MONARCHIES, os reinos da Commonwealth e Andorra (coprincipado).
 * Em Andorra os copríncipes não são hereditários, por isso ficam fora de MONARCHIES e não recebem a
 * etiqueta "monarca" na ficha, mas o país conta como monarquia.
 */
export function isMonarchy(country: Pick<Country, "iso3" | "headsOfState">): boolean {
  return (
    MONARCHIES.has(country.iso3) ||
    COMMONWEALTH_REALMS.has(country.iso3) ||
    country.iso3 === "AND" ||
    country.headsOfState.some((leader) => leader.partyStatus === "monarch")
  );
}
