import { describe, expect, it } from "vitest";
import {
  classifyLeaders,
  formatCiaName,
  nextElectionsByCountry,
  parseElectionGuide,
  parseKanteiCabinetPath,
  parseKanteiPrimeMinister,
  parseSanMarinoRegents,
  parseVaticanPope,
  parseWhiteHousePresident,
  type CiaPage,
  pageMentionsLeader,
} from "@/lib/atlas-parse";
import { titleLabel } from "@/lib/atlas-types";

const page = (...leaders: [string, string][]): CiaPage => ({
  country: "Test",
  dateUpdated: "2026-01-01",
  leaders: leaders.map(([title, name]) => ({ title, name })),
});
const names = (list: { name: string }[]) => list.map((leader) => leader.name);

describe("formatCiaName", () => {
  it("turns the CIA's capitalised surnames into normal names", () => {
    expect(formatCiaName("Luiz Inacio LULA da Silva")).toBe("Luiz Inacio Lula da Silva");
    expect(formatCiaName("Denis SASSOU-Nguesso")).toBe("Denis Sassou-Nguesso");
    expect(formatCiaName("MUHAMMAD BIN SALMAN bin Abd al-Aziz Al Saud")).toBe(
      "Muhammad bin Salman bin Abd al-Aziz Al Saud",
    );
  });

  it("keeps regnal numbers but not surnames that look like them", () => {
    expect(formatCiaName("FREDERIK X")).toBe("Frederik X");
    expect(formatCiaName("CHARLES III")).toBe("Charles III");
    expect(formatCiaName("XI Jinping")).toBe("Xi Jinping");
  });

  it("drops the acting and a.k.a. notes from the name", () => {
    expect(formatCiaName("Mohammad HASSAN Akhund (Acting)")).toBe("Mohammad Hassan Akhund");
    expect(formatCiaName("LAI Ching-te (a.k.a. William LAI)")).toBe("Lai Ching-te");
  });
});

describe("classifyLeaders", () => {
  it("treats a president without a prime minister as both heads", () => {
    const result = classifyLeaders(
      "BRA",
      page(["Pres.", "Luiz Inacio LULA da Silva"], ["Vice Pres.", "Geraldo ALCKMIN"]),
      "u",
      null,
    );
    expect(names(result.headsOfState)).toEqual(["Luiz Inacio Lula da Silva"]);
    expect(result.sameLeader).toBe(true);
  });

  it("separates president and prime minister, ignoring deputies", () => {
    const result = classifyLeaders(
      "IND",
      page(
        ["Pres.", "Drupadi MURMU"],
        ["Vice Pres.", "C.P. RADHAKRISHNAN"],
        ["Prime Min.", "Narendra MODI"],
        ["Dep. Prime Min.", "X Y"],
      ),
      "u",
      null,
    );
    expect(names(result.headsOfState)).toEqual(["Drupadi Murmu"]);
    expect(names(result.headsOfGovernment)).toEqual(["Narendra Modi"]);
    expect(result.sameLeader).toBe(false);
  });

  it("puts Iran's supreme leader as head of state and the president as head of government", () => {
    const result = classifyLeaders(
      "IRN",
      page(["Supreme Leader", "Ali Hoseini-KHAMENEI"], ["Pres.", "Masud PEZESHKIAN"]),
      "u",
      null,
    );
    expect(names(result.headsOfState)).toEqual(["Ali Hoseini-Khamenei"]);
    expect(names(result.headsOfGovernment)).toEqual(["Masud Pezeshkian"]);
  });

  it("recognises a king who is also prime minister as one monarch", () => {
    const result = classifyLeaders(
      "SAU",
      page(
        ["King & Prime Min.", "SALMAN bin Abd al-Aziz Al Saud"],
        ["Crown Prince & Dep. Prime Min.", "MUHAMMAD BIN SALMAN"],
      ),
      "u",
      null,
    );
    expect(result.sameLeader).toBe(true);
    expect(result.headsOfState[0]?.partyStatus).toBe("monarch");
  });

  it("keeps collective presidencies together", () => {
    const result = classifyLeaders(
      "BIH",
      page(
        ["Presidency Member (Bosniak)", "Denis BECIROVIC"],
        ["Presidency Member (Croat)", "Zeljko KOMSIC"],
        ["Presidency Member (Serb)", "Zeljka CVIJANOVIC"],
        ["Chmn., Council of Ministers", "Borjana KRISTO"],
      ),
      "u",
      null,
    );
    expect(result.headsOfState).toHaveLength(3);
    expect(result.collective).toBe(true);
    expect(names(result.headsOfGovernment)).toEqual(["Borjana Kristo"]);
  });

  it("uses the British king for Commonwealth realms instead of the governor-general", () => {
    const king =
      classifyLeaders("GBR", page(["King", "CHARLES III"], ["Prime Min.", "A B"]), "uk", null)
        .headsOfState[0] ?? null;
    const result = classifyLeaders(
      "CAN",
      page(["Governor Gen.", "Mary SIMON"], ["Prime Min.", "Mark CARNEY"]),
      "ca",
      king,
    );
    expect(names(result.headsOfState)).toEqual(["Charles III"]);
    expect(names(result.headsOfGovernment)).toEqual(["Mark Carney"]);
  });

  it("does not confuse the president of the council of ministers with the head of state", () => {
    const result = classifyLeaders(
      "TGO",
      page(
        ["Pres. of the Republic", "Jean-Lucien SAVI DE TOVE"],
        ["Pres. of the Council of Ministers", "Faure GNASSINGBE"],
      ),
      "u",
      null,
    );
    expect(names(result.headsOfState)).toEqual(["Jean-Lucien Savi de Tove"]);
    expect(names(result.headsOfGovernment)).toEqual(["Faure Gnassingbe"]);
  });

  it("skips vacant posts", () => {
    const result = classifyLeaders(
      "HTI",
      page(["Prime Min.", "Alix Didier FILS-AIME"], ["Pres.", "Vacant"]),
      "u",
      null,
    );
    expect(result.headsOfState).toHaveLength(0);
    expect(names(result.headsOfGovernment)).toEqual(["Alix Didier Fils-Aime"]);
  });
});

describe("titleLabel", () => {
  it("translates common titles and keeps unknown ones as written", () => {
    expect(titleLabel("Pres.")).toBe("Presidente");
    expect(titleLabel("Prime Min. (Acting)")).toBe("Primeiro-ministro (interino)");
    expect(titleLabel("Overall Taliban Leader")).toBe("Líder supremo do Talibã");
    expect(titleLabel("Chief Commissioner")).toBe("Chief Commissioner");
  });
});

const ELECTION_HTML = `<table id="electionsTable"><thead><tr><th>Country</th></tr></thead><tbody>
<tr><td><img></td><td><a href="/countries/id/158/">Nigeria</a></td><td><a href="/elections/id/5203/">Nigerian Senate</a></td><td> 2027-01-16 <small>(d)</small></td><td>2027-01-16 (d)</td><td>Confirmed</td><td>No</td></tr>
<tr><td><img></td><td><a href="/countries/id/158/">Nigeria</a></td><td><a href="/elections/id/5204/">Nigerian Presidency</a></td><td> 2027-01-16 <small>(d)</small></td><td>2027-01-16 (d)</td><td>Confirmed</td><td>No</td></tr>
<tr><td><img></td><td><a href="/countries/id/73/">Fiji</a></td><td><a href="/elections/id/5206/">Fijian Parliament</a></td><td> 2027-02-03 <small>(t)</small></td><td>2027-02-03 (t)</td><td>Date not confirmed</td><td>No</td></tr>
<tr><td><img></td><td><a href="/countries/id/207/">Switzerland</a></td><td><a href="/elections/id/5209/">Referendum</a></td><td> 2027-02-28 <small>(t)</small></td><td>2027-02-28 (t)</td><td>Date not confirmed</td><td>No</td></tr>
</tbody></table>`;

describe("ElectionGuide", () => {
  it("reads the public table and groups races on the same day", () => {
    const elections = nextElectionsByCountry(parseElectionGuide(ELECTION_HTML), "2026-12-20");
    const nigeria = elections.get("Nigeria");
    expect(nigeria?.kind).toBe("Eleições gerais");
    expect(nigeria?.dateStatus).toBe("declared");
    expect(nigeria?.url).toBe("https://www.electionguide.org/elections/id/5203/");
    expect(elections.get("Fiji")?.dateStatus).toBe("tentative");
    expect(elections.has("Switzerland")).toBe(false);
  });

  it("ignores elections that already happened", () => {
    expect(
      nextElectionsByCountry(parseElectionGuide(ELECTION_HTML), "2027-01-20").has("Nigeria"),
    ).toBe(false);
  });
});

it("reads the US president from the White House page", () => {
  expect(
    parseWhiteHousePresident(
      `"description":"Learn more about President Donald J. Trump, First Lady Melania Trump"`,
    ),
  ).toBe("Donald J. Trump");
});

describe("official government sites", () => {
  it("reads the reigning pope from the Vatican home page", () => {
    const html = `<a href="/content/leo-xiv/en.html">x</a><a href="/content/leo-xiv/en/events.html">y</a><a href="/content/francesco/en.html">z</a>`;
    expect(parseVaticanPope(html)).toBe("Leo XIV");
  });

  it("reads Japan's prime minister from the current cabinet page", () => {
    expect(parseKanteiCabinetPath(`<a href="/105/meibo/index.html">Cabinet</a>`)).toBe(
      "/105/meibo/index.html",
    );
    const html = `<h2 class="heading-lv2">Profile of the Prime Minister</h2> <div><img alt="Face Photo: TAKAICHI Sanae" src="/a.jpeg">`;
    expect(parseKanteiPrimeMinister(html)).toBe("TAKAICHI Sanae");
  });

  it("reads San Marino's two captains regent and the start of their term", () => {
    const regent = (name: string) =>
      `<span class="labCont2">1/10/2026 - 1/04/2027</span><span class="lab1">SUA ECCELLENZA</span><br> <span class="labName">${name}</span>`;
    expect(parseSanMarinoRegents(regent("Gerardo Giovagnoli") + regent("William Casali"))).toEqual({
      names: ["Gerardo Giovagnoli", "William Casali"],
      since: "2026-10-01",
    });
  });
});

describe("conferência no site oficial", () => {
  it("encontra o sobrenome do líder como palavra inteira, sem acento", () => {
    const html =
      "<h1>Presidente Luiz Inácio <b>Lula</b> da Silva</h1><script>var x='Macron'</script>";
    expect(pageMentionsLeader(html, ["Luiz Inacio Lula da Silva"])).toBe(true);
    expect(pageMentionsLeader(html, ["Emmanuel Macron"])).toBe(false);
    expect(pageMentionsLeader("<p>Silvanópolis</p>", ["Lula da Silva"])).toBe(false);
  });
});
