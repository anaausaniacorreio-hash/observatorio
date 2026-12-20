import { describe, expect, it } from "vitest";
import rawSnapshot from "@/data/atlas.json";
import type { AtlasSnapshot } from "@/lib/atlas-types";
import { countrySearchText, isMonarchy } from "@/lib/atlas-types";

const snapshot = rawSnapshot as AtlasSnapshot;

describe("Atlas political data", () => {
  it("contains exactly the 195 UN members and observers requested", () => {
    expect(snapshot.countries).toHaveLength(195);
    expect(new Set(snapshot.countries.map((country) => country.iso3)).size).toBe(195);
    expect(snapshot.countries.some((country) => country.iso3 === "PSE")).toBe(true);
    expect(snapshot.countries.some((country) => country.iso3 === "VAT")).toBe(true);
  });

  it("never uses Wikipedia, Wikidata or Wikimedia anywhere in the data", () => {
    expect(JSON.stringify(snapshot)).not.toMatch(/wiki(pedia|data|media)/i);
  });

  it("never labels a past or regional event as the next national election", () => {
    for (const country of snapshot.countries) {
      if (!country.nextElection) continue;
      expect(country.nextElection.date >= snapshot.sourceDate).toBe(true);
      expect(country.nextElection.url).toContain("electionguide.org/elections/id/");
    }
  });

  it("finds a country by its current leader, not only by country name", () => {
    const brazil = snapshot.countries.find((country) => country.iso3 === "BRA");
    expect(brazil).toBeDefined();
    expect(countrySearchText(brazil!)).toContain("lula");
  });

  it("links every leader to an official source", () => {
    for (const country of snapshot.countries) {
      for (const leader of [...country.headsOfState, ...country.headsOfGovernment]) {
        expect(leader.sourceUrl).toMatch(
          /^https:\/\/(www\.(cia|whitehouse)\.gov|www\.vatican\.va|japan\.kantei\.go\.jp|www\.reggenzadellarepubblica\.sm)\//,
        );
      }
    }
  });

  it("shows a translated system of government for every country the Factbook covers", () => {
    const missing = snapshot.countries
      .filter((country) => !country.government)
      .map((country) => country.iso3);
    expect(missing).toEqual(["PSE"]);
    const algeria = snapshot.countries.find((country) => country.iso3 === "DZA");
    expect(algeria?.government).toEqual({
      label: "República presidencialista",
      original: "presidential republic",
    });
  });

  it("counts monarchies from the constitutional list, even in snapshots without leader tags", () => {
    expect(snapshot.countries.filter(isMonarchy)).toHaveLength(43);
    const untagged = { iso3: "JPN", headsOfState: [] };
    expect(isMonarchy(untagged)).toBe(true);
    expect(isMonarchy({ iso3: "BRA", headsOfState: [] })).toBe(false);
  });

  it("keeps collective leadership as multiple current officeholders", () => {
    const bosnia = snapshot.countries.find((country) => country.iso3 === "BIH");
    expect(bosnia?.headsOfState).toHaveLength(3);
  });
});

describe("sites oficiais", () => {
  it("cobrem quase todos os países e nunca apontam para wikis", () => {
    const countries = snapshot.countries;
    const withSites = countries.filter((country) => country.officialSites?.length);
    expect(withSites.length).toBeGreaterThan(180);
    for (const country of withSites)
      for (const site of country.officialSites ?? []) {
        expect(site.url).toMatch(/^https?:\/\//);
        expect(site.url).not.toMatch(/wiki/i);
      }
  });
});
