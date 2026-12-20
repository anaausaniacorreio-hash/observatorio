// Regras puras (sem rede) que transformam as fontes oficiais nos dados do atlas.
// Fontes: diretório "World Leaders" da CIA (cargos e nomes) e IFES ElectionGuide (eleições).
import type { Election, Leader } from "./atlas-types";
import { COMMONWEALTH_REALMS, MONARCHIES } from "./atlas-types";

export interface CiaEntry {
  name: string;
  title: string;
}

export interface CiaPage {
  country: string;
  dateUpdated: string | null;
  leaders: CiaEntry[];
}

export { COMMONWEALTH_REALMS, MONARCHIES } from "./atlas-types";

// Cargos de chefe de Estado, em ordem de prioridade. Todos os ocupantes do primeiro padrão encontrado
// entram (chefias coletivas, como os capitães-regentes de San Marino).
const HEAD_OF_STATE: RegExp[] = [
  /^Supreme Pontiff/,
  /^(King|Queen|Emperor|Sultan|Amir|Grand Duke)\b/,
  /^(Head of State|Chief of State)\b/,
  /^Captain Regent/,
  /^Presidency Member/,
  /^Co-President/,
  /^(Supreme Leader|Overall Taliban Leader)$/,
  /^(Chmn\., Sovereignty Council|Chairperson, Presidential Council|President, State Affairs Commission)/,
  /^(Acting |Transition )?(Fed\. )?(Pres\.|President)(?! of the (Govt|Government|Council))(?!,? (SAC|Executive))/,
];

const HEAD_OF_GOVERNMENT: RegExp[] = [
  /^(Caretaker )?(Prime Min\.|Prime Minister)/,
  /& Prime Min\./,
  /^Premier\b/,
  /^Chancellor$/,
  /^Taoiseach/,
  /^Head of Govt\./,
  /^Pres\. of the Govt\./,
  /^Chmn\., Council of Ministers/,
  /^Chairman, Cabinet of Ministers/,
  /^Pres\. of the Council of Ministers$/,
  /^Min\. of State & Pres\. of the Governing Council/,
];

// Só os primeiros nomes da lista são cargos de chefia; depois vêm os ministérios.
const HEAD_WINDOW = 10;

function usable(entry: CiaEntry): boolean {
  const name = entry.name.trim();
  return name !== "" && !/^vacant$/i.test(name);
}

function findHeads(entries: CiaEntry[], patterns: RegExp[]): CiaEntry[] {
  const window = entries.slice(0, HEAD_WINDOW).filter(usable);
  for (const pattern of patterns) {
    const matches = window.filter((entry) => pattern.test(entry.title.trim()));
    if (matches.length) return matches;
  }
  return [];
}

const ROMAN = /^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII|XVI)$/;
const PARTICLES = new Set([
  "bin",
  "bint",
  "al",
  "el",
  "van",
  "von",
  "de",
  "da",
  "das",
  "do",
  "dos",
  "der",
  "den",
  "di",
  "du",
  "la",
  "le",
]);

/** "Luiz Inacio LULA da Silva" → "Luiz Inacio Lula da Silva". A CIA escreve o sobrenome em maiúsculas. */
export function formatCiaName(raw: string): string {
  const cleaned = raw
    .replace(/\((acting|a\.k\.a\.[^)]*)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned
    .split(" ")
    .map((word, index) => {
      // Algarismo romano só depois do nome ("Frederik X"); no começo é sobrenome ("XI Jinping").
      if (index > 0 && ROMAN.test(word)) return word;
      return word
        .split("-")
        .map((part) => {
          const letters = part.replace(/[^\p{L}]/gu, "");
          if (letters.length < 2 || letters !== letters.toUpperCase()) return part;
          const lower = part.toLocaleLowerCase("en");
          if (index > 0 && PARTICLES.has(lower)) return lower;
          return lower.replace(/\p{L}/u, (first) => first.toLocaleUpperCase("en"));
        })
        .join("-");
    })
    .join(" ");
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’'.,()]/g, "")
    .replace(/&/g, "and")
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function ciaPageUrl(ciaCountry: string): string {
  return `https://www.cia.gov/resources/world-leaders/foreign-governments/${slugify(ciaCountry)}`;
}

export function ciaPageDataUrl(ciaCountry: string): string {
  return `https://www.cia.gov/resources/world-leaders/page-data/foreign-governments/${slugify(ciaCountry)}/page-data.json`;
}

function toLeader(entry: CiaEntry, sourceUrl: string, monarch: boolean): Leader {
  const name = formatCiaName(entry.name);
  const acting = /\(acting\)/i.test(entry.name);
  return {
    id: slugify(name),
    name,
    title:
      acting && !/acting/i.test(entry.title)
        ? `${entry.title.trim()} (Acting)`
        : entry.title.trim(),
    since: null,
    image: null,
    sourceUrl,
    parties: [],
    partyIds: [],
    partyStatus: monarch ? "monarch" : "unknown",
  };
}

export interface CountryLeaders {
  headsOfState: Leader[];
  headsOfGovernment: Leader[];
  sameLeader: boolean;
  collective: boolean;
}

/**
 * Separa chefe de Estado e chefe de governo a partir dos cargos da CIA.
 * `realmMonarch`: o rei do Reino Unido, para os reinos da Commonwealth.
 */
export function classifyLeaders(
  iso3: string,
  page: CiaPage,
  sourceUrl: string,
  realmMonarch: Leader | null,
): CountryLeaders {
  const monarchy = MONARCHIES.has(iso3);
  let stateEntries = findHeads(page.leaders, HEAD_OF_STATE);
  let governmentEntries = findHeads(page.leaders, HEAD_OF_GOVERNMENT);

  // Irã e Afeganistão: o líder supremo chefia o Estado; o presidente, quando há, chefia o governo.
  if (
    stateEntries[0] &&
    /^(Supreme Leader|Overall Taliban Leader)$/.test(stateEntries[0].title.trim()) &&
    !governmentEntries.length
  ) {
    governmentEntries = findHeads(page.leaders, [/^(Pres\.|President)$/]);
  }

  let headsOfState = stateEntries.map((entry) => toLeader(entry, sourceUrl, monarchy));
  if (COMMONWEALTH_REALMS.has(iso3) && realmMonarch) {
    headsOfState = [realmMonarch];
    stateEntries = [];
  }

  const byName = new Map(headsOfState.map((leader) => [leader.id, leader]));
  let headsOfGovernment = governmentEntries.map((entry) => {
    const leader = toLeader(entry, sourceUrl, false);
    // A mesma pessoa nos dois cargos (Brunei, Omã, Arábia Saudita): reaproveita a ficha de chefe de Estado.
    return byName.get(leader.id) ?? leader;
  });

  const collective = headsOfState.length > 1;
  // Sem cargo de governo separado (regime presidencialista, Vaticano, copresidência): quem chefia o Estado também governa.
  if (!headsOfGovernment.length && headsOfState.length && !COMMONWEALTH_REALMS.has(iso3)) {
    headsOfGovernment = headsOfState;
  }

  const sameLeader =
    headsOfState.length > 0 &&
    headsOfState.length === headsOfGovernment.length &&
    headsOfState.every((leader, index) => leader.id === headsOfGovernment[index]?.id);

  return { headsOfState, headsOfGovernment, sameLeader, collective };
}

export function parseCiaPage(json: unknown): CiaPage {
  const page = (json as { result?: { data?: { page?: Record<string, unknown> } } })?.result?.data
    ?.page;
  if (!page || !Array.isArray(page["leaders"]))
    throw new Error("Formato inesperado na página da CIA");
  const leaders = (page["leaders"] as { name?: unknown; title?: unknown }[]).map((entry) => ({
    name: typeof entry.name === "string" ? entry.name : "",
    title: typeof entry.title === "string" ? entry.title : "",
  }));
  const updated = page["date_updated"];
  return {
    country: typeof page["country"] === "string" ? page["country"] : "",
    dateUpdated: typeof updated === "string" && updated ? updated.slice(0, 10) : null,
    leaders,
  };
}

/** Presidente dos EUA a partir da página oficial da Casa Branca (os EUA não estão no diretório da CIA). */
export function parseWhiteHousePresident(html: string): string | null {
  const match =
    /about President ([^,<"]+?), First Lady/i.exec(html) ??
    /"caption":"President ([^"]+?) Official Presidential Portrait"/.exec(html);
  return match?.[1]?.trim() ?? null;
}

export interface ElectionGuideRow {
  countryName: string;
  electionId: string;
  name: string;
  startDate: string;
  tentative: boolean;
}

function cellText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lê a tabela pública de próximas eleições do IFES ElectionGuide. */
export function parseElectionGuide(html: string): ElectionGuideRow[] {
  const start = html.indexOf('id="electionsTable"');
  if (start < 0) throw new Error("Tabela de eleições não encontrada no ElectionGuide");
  const table = html.slice(start, html.indexOf("</table>", start));
  const rows: ElectionGuideRow[] = [];
  for (const row of table.split("<tr>").slice(2)) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)(?=<td|<\/tr>|$)/g)].map((match) =>
      cellText(match[1] ?? ""),
    );
    const electionId = /elections\/id\/(\d+)/.exec(row)?.[1];
    const date = /(\d{4}-\d{2}-\d{2})\s*\((d|t)\)/.exec(cells[3] ?? "");
    if (!electionId || !date?.[1] || !cells[1] || !cells[2]) continue;
    rows.push({
      countryName: cells[1],
      electionId,
      name: cells[2],
      startDate: date[1],
      tentative: date[2] === "t",
    });
  }
  return rows;
}

function electionKind(names: string[]): string {
  const presidential = names.some((name) => /Presiden(cy|t)/i.test(name));
  const legislative = names.some((name) => !/Presiden(cy|t)/i.test(name));
  if (presidential && legislative) return "Eleições gerais";
  return presidential ? "Eleição presidencial" : "Eleição legislativa";
}

/** Próxima eleição nacional de cada país (referendos ficam de fora). Chave: nome do país no ElectionGuide. */
export function nextElectionsByCountry(
  rows: ElectionGuideRow[],
  today: string,
): Map<string, Election> {
  const grouped = new Map<string, ElectionGuideRow[]>();
  for (const row of rows) {
    if (row.startDate < today || /referendum|plebiscite/i.test(row.name)) continue;
    const list = grouped.get(row.countryName) ?? [];
    list.push(row);
    grouped.set(row.countryName, list);
  }
  const result = new Map<string, Election>();
  for (const [country, list] of grouped) {
    const first = [...list].sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    if (!first) continue;
    const sameDay = list.filter((row) => row.startDate === first.startDate);
    const names = sameDay.map((row) => row.name);
    const tentative = sameDay.every((row) => row.tentative);
    result.set(country, {
      id: `eg-${first.electionId}`,
      date: first.startDate,
      kind: electionKind(names),
      kindOriginal: names.join(" · "),
      url: `https://www.electionguide.org/elections/id/${first.electionId}/`,
      verifiedAt: null,
      dateStatus: tentative ? "tentative" : "declared",
      races: names,
      precision: "day",
      source: "IFES ElectionGuide",
    });
  }
  return result;
}

/** Compara nomes de país entre fontes ("Gambia, The" = "gambiathe"). */
export function foldName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

// ── Correções a partir de sites oficiais de governo, para fichas da CIA sabidamente atrasadas. ──

/** Papa atual pela página inicial do Vaticano: a seção do pontífice vigente ("/content/leo-xiv/") é a mais citada. */
export function parseVaticanPope(html: string): string | null {
  const counts = new Map<string, number>();
  for (const match of html.matchAll(/\/content\/([a-z]+)-([ivxlc]+)\//g)) {
    const key = `${match[1]}-${match[2]}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const best = [...counts].sort((a, b) => b[1] - a[1])[0];
  if (!best || best[1] < 2) return null;
  const [name = "", numeral = ""] = best[0].split("-");
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${numeral.toUpperCase()}`;
}

/** Link para a página do gabinete atual ("/105/meibo/index.html") na página inicial do primeiro-ministro do Japão. */
export function parseKanteiCabinetPath(html: string): string | null {
  return /href="(\/\d+\/meibo\/index\.html)"/.exec(html)?.[1] ?? null;
}

/** Nome do primeiro-ministro na página do gabinete, no formato "SOBRENOME Nome" (ex.: "TAKAICHI Sanae"). */
export function parseKanteiPrimeMinister(html: string): string | null {
  const match = /Profile of the Prime Minister<\/h2>[\s\S]*?alt="Face Photo: ([^"]+)"/.exec(html);
  return match?.[1]?.trim() ?? null;
}

/** Capitães-regentes em exercício e o início do semestre, pelo site oficial da Regência de San Marino. */
export function parseSanMarinoRegents(html: string): { names: string[]; since: string | null } {
  const names = [...html.matchAll(/class="labName">\s*([^<]+?)\s*</g)]
    .map((match) => (match[1] ?? "").trim())
    .filter(Boolean);
  const start = /class="labCont2">\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(html);
  const since = start
    ? `${start[3]}-${start[2]?.padStart(2, "0")}-${start[1]?.padStart(2, "0")}`
    : null;
  return { names: [...new Set(names)], since };
}

function foldWords(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z]+/g, " ");
}

/** Sobrenomes (última palavra com 3+ letras) dos líderes, para procurar numa página. */
export function leaderSurnames(names: string[]): string[] {
  const surnames = names.flatMap((name) => {
    const words = foldWords(name)
      .trim()
      .split(" ")
      .filter((word) => word.length >= 3);
    const last = words.at(-1);
    return last ? [last] : [];
  });
  return [...new Set(surnames)];
}

/** true quando algum dos sobrenomes aparece como palavra inteira no texto da página. */
export function pageMentionsLeader(html: string, names: string[]): boolean {
  const text = ` ${foldWords(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "))} `;
  return leaderSurnames(names).some((surname) => text.includes(` ${surname} `));
}
