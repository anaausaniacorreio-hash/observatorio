import initialData from "@/data/atlas.json";
import type { AtlasSnapshot, Country, Leader } from "./atlas-types";

const bundled = initialData as AtlasSnapshot;
const WIKIDATA_QUERY = `SELECT ?country ?iso3 ?hos ?hosLabel ?hosParty ?hosPartyLabel ?hosStart ?hosImage ?hog ?hogLabel ?hogParty ?hogPartyLabel ?hogStart ?hogImage WHERE {
  ?country wdt:P298 ?iso3.
  OPTIONAL {
    ?country p:P35 ?hs. ?hs ps:P35 ?hos.
    FILTER NOT EXISTS { ?hs pq:P582 ?end }
    OPTIONAL { ?hs pq:P580 ?hosStart }
    OPTIONAL { ?hos wdt:P102 ?hosParty }
    OPTIONAL { ?hos wdt:P18 ?hosImage }
  }
  OPTIONAL {
    ?country p:P6 ?hg. ?hg ps:P6 ?hog.
    FILTER NOT EXISTS { ?hg pq:P582 ?end }
    OPTIONAL { ?hg pq:P580 ?hogStart }
    OPTIONAL { ?hog wdt:P102 ?hogParty }
    OPTIONAL { ?hog wdt:P18 ?hogImage }
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en,es,fr,de,it,sr,hr,bs". }
}`;

type Binding = Record<string, { value: string } | undefined>;
type MutableLeader = Leader & { partySet: Set<string>; partyIdSet: Set<string> };

type ElectionApiItem = {
  id: string;
  country: string;
  subdivision: string | null;
  date: string;
  status: string;
  kind: string;
  last_verified_at: string | null;
  date_status: string;
  url: string;
  races: Array<{ name?: string }>;
};

function value(row: Binding, key: string): string | null {
  return row[key]?.value ?? null;
}

function entityId(uri: string | null): string {
  return uri?.split("/").at(-1) ?? "";
}

function portrait(filename: string | null): string | null {
  if (!filename) return null;
  const decoded = decodeURIComponent(filename);
  const clean = decoded.includes("Special:FilePath/") ? decoded.split("Special:FilePath/").at(-1)! : decoded;
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(clean)}?width=400`;
}

function addLeader(store: Map<string, MutableLeader>, row: Binding, prefix: "hos" | "hog"): void {
  const uri = value(row, prefix);
  if (!uri) return;
  const id = entityId(uri);
  const existing = store.get(id);
  const leader: MutableLeader = existing ?? {
    id,
    name: value(row, `${prefix}Label`) ?? "Nome não informado",
    since: value(row, `${prefix}Start`)?.slice(0, 10) ?? null,
    image: portrait(value(row, `${prefix}Image`)),
    wikidata: uri,
    parties: [],
    partyIds: [],
    partySet: new Set<string>(),
    partyIdSet: new Set<string>(),
  };
  if (!leader.image) leader.image = portrait(value(row, `${prefix}Image`));
  const party = value(row, `${prefix}PartyLabel`);
  const partyId = entityId(value(row, `${prefix}Party`));
  if (party) leader.partySet.add(party);
  if (partyId) leader.partyIdSet.add(partyId);
  leader.parties = [...leader.partySet];
  leader.partyIds = [...leader.partyIdSet];
  store.set(id, leader);
}

function currentLeaders(store: Map<string, MutableLeader>, iso3: string, role: "state" | "government"): Leader[] {
  let leaders = [...store.values()];
  const dates = leaders.flatMap((leader) => leader.since ? [leader.since] : []);
  if (dates.length && !(role === "state" && iso3 === "AND")) {
    const latest = dates.sort().at(-1);
    leaders = leaders.filter((leader) => leader.since === latest);
  }
  return leaders.map(({ partySet: _partySet, partyIdSet: _partyIdSet, ...leader }) => leader);
}

async function fetchJson<T>(url: URL): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "AtlasDoPoder/1.0" },
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Fonte de dados falhou [${response.status}] ${url.hostname}: ${body.slice(0, 500)}`);
  }
  return await response.json() as T;
}

export async function buildAtlasSnapshot(now = new Date()): Promise<AtlasSnapshot> {
  const sourceDate = now.toISOString().slice(0, 10);
  const wikidataUrl = new URL("https://query.wikidata.org/sparql");
  wikidataUrl.searchParams.set("query", WIKIDATA_QUERY);
  wikidataUrl.searchParams.set("format", "json");
  const electionUrl = new URL("https://electionindex.org/v1/elections");
  electionUrl.searchParams.set("from", sourceDate);
  electionUrl.searchParams.set("to", `${now.getUTCFullYear() + 9}-12-31`);
  electionUrl.searchParams.set("level", "national");

  // Two independent sources; either failure aborts before the last good snapshot is replaced.
  const [wikidata, electionData] = await Promise.all([
    fetchJson<{ results: { bindings: Binding[] } }>(wikidataUrl),
    fetchJson<{ data: ElectionApiItem[]; meta: { meta?: { dataset_version?: string } } }>(electionUrl),
  ]);

  const state = new Map<string, Map<string, MutableLeader>>();
  const government = new Map<string, Map<string, MutableLeader>>();
  for (const row of wikidata.results.bindings) {
    const iso3 = value(row, "iso3");
    if (!iso3 || !bundled.countries.some((country) => country.iso3 === iso3)) continue;
    if (!state.has(iso3)) state.set(iso3, new Map());
    if (!government.has(iso3)) government.set(iso3, new Map());
    addLeader(state.get(iso3)!, row, "hos");
    addLeader(government.get(iso3)!, row, "hog");
  }

  const electionByCountry = new Map<string, Country["nextElection"]>();
  const kindLabels: Record<string, string> = {
    general: "Eleição geral", presidential: "Eleição presidencial", legislative: "Eleição legislativa",
    parliamentary: "Eleição parlamentar", runoff: "Segundo turno", referendum: "Referendo",
  };
  const sortedElections = [...electionData.data].sort((a, b) => a.date.localeCompare(b.date));
  for (const election of sortedElections) {
    if (election.subdivision || election.status !== "scheduled" || electionByCountry.has(election.country)) continue;
    electionByCountry.set(election.country, {
      id: election.id,
      date: election.date,
      kind: kindLabels[election.kind] ?? "Eleição nacional",
      kindOriginal: election.kind,
      url: election.url,
      verifiedAt: election.last_verified_at,
      dateStatus: election.date_status,
      races: election.races.flatMap((race) => race.name ? [race.name] : []).slice(0, 3),
    });
  }

  const countries = bundled.countries.map((country) => {
    const headsOfState = currentLeaders(state.get(country.iso3) ?? new Map(), country.iso3, "state");
    const headsOfGovernment = currentLeaders(government.get(country.iso3) ?? new Map(), country.iso3, "government");
    return {
      ...country,
      headsOfState,
      headsOfGovernment,
      nextElection: electionByCountry.get(country.iso2) ?? null,
      sameLeader: headsOfState.length === 1 && headsOfGovernment.length === 1 && headsOfState[0]?.id === headsOfGovernment[0]?.id,
      collective: [...headsOfState, ...headsOfGovernment].some((leader) => /Conselho|Council|Presidência|Presidency/i.test(leader.name)),
    };
  });

  return {
    generatedAt: now.toISOString(),
    sourceDate,
    countries,
    sources: {
      ...bundled.sources,
      electionDatasetVersion: electionData.meta.meta?.dataset_version ?? null,
    },
  };
}
