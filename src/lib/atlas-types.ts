export interface Leader {
  id: string;
  name: string;
  since: string | null;
  image: string | null;
  wikidata: string;
  parties: string[];
  partyIds: string[];
}

export interface Election {
  id: string;
  date: string;
  kind: string;
  kindOriginal: string;
  url: string;
  verifiedAt: string | null;
  dateStatus: string;
  races: string[];
}

export interface Country {
  iso3: string;
  iso2: string;
  numeric: string;
  name: string;
  wikidata: string;
  continents: string[];
  headsOfState: Leader[];
  headsOfGovernment: Leader[];
  sameLeader: boolean;
  collective: boolean;
  nextElection: Election | null;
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

export function flagEmoji(iso2: string): string {
  return iso2
    .toUpperCase()
    .replace(/./g, (letter) => String.fromCodePoint(127397 + letter.charCodeAt(0)));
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
