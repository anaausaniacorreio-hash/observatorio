import { describe, expect, it } from "vitest";
import rawSnapshot from "@/data/atlas.json";
import type { AtlasSnapshot } from "@/lib/atlas-types";
import { countrySearchText } from "@/lib/atlas-types";

const snapshot = rawSnapshot as AtlasSnapshot;

describe("Atlas political data", () => {
  it("contains exactly the 195 UN members and observers requested", () => {
    expect(snapshot.countries).toHaveLength(195);
    expect(new Set(snapshot.countries.map((country) => country.iso3)).size).toBe(195);
    expect(snapshot.countries.some((country) => country.iso3 === "PSE")).toBe(true);
    expect(snapshot.countries.some((country) => country.iso3 === "VAT")).toBe(true);
  });

  it("never labels a past or regional event as the next confirmed national election", () => {
    for (const country of snapshot.countries) {
      if (!country.nextElection) continue;
      expect(country.nextElection.date >= snapshot.sourceDate).toBe(true);
      expect(country.nextElection.url).toContain("electionindex.org/election/");
    }
  });

  it("finds a country by its current leader and by party, not only by country name", () => {
    const brazil = snapshot.countries.find((country) => country.iso3 === "BRA");
    expect(brazil).toBeDefined();
    expect(countrySearchText(brazil!)).toContain("lula");
    expect(countrySearchText(brazil!)).toContain("partido dos trabalhadores");
  });

  it("uses readable leader names and valid Wikimedia portrait addresses", () => {
    for (const country of snapshot.countries) {
      for (const leader of [...country.headsOfState, ...country.headsOfGovernment]) {
        expect(leader.name).not.toMatch(/^Q\d+$/);
        expect(leader.image ?? "").not.toContain("Special:FilePath/http");
      }
    }
  });

  it("keeps collective leadership as multiple current officeholders", () => {
    const bosnia = snapshot.countries.find((country) => country.iso3 === "BIH");
    expect(bosnia?.headsOfState).toHaveLength(3);
  });
});
