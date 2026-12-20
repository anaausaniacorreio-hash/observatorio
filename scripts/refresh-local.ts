// Roda a mesma atualização semanal da produção e grava o resultado no banco local.
// Uso: npm run db:refresh            (grava em local-db/atlas.sqlite)
//      npm run db:refresh -- --json  (também salva local-db/atlas.refresh.json para inspecionar)
//      npm run db:refresh -- --bundle (também regrava src/data/atlas.json, a reserva do site)
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildAtlasSnapshot } from "../src/lib/atlas-refresh.server";
import type { AtlasSnapshot, Leader } from "../src/lib/atlas-types";

const dir = resolve(process.cwd(), "local-db");
mkdirSync(dir, { recursive: true });

function stats(snapshot: AtlasSnapshot) {
  const leaders = [
    ...new Map(
      snapshot.countries.flatMap((c) =>
        [...c.headsOfState, ...c.headsOfGovernment].map((l): [string, Leader] => [
          `${c.iso3}:${l.id}`,
          l,
        ]),
      ),
    ).values(),
  ];
  const count = (test: (l: Leader) => boolean) => leaders.filter(test).length;
  return {
    países: snapshot.countries.length,
    "sem chefe de Estado": snapshot.countries.filter((c) => !c.headsOfState.length).length,
    "sem chefe de governo": snapshot.countries.filter((c) => !c.headsOfGovernment.length).length,
    líderes: leaders.length,
    monarcas: count((l) => l.partyStatus === "monarch"),
    "com próxima eleição": snapshot.countries.filter((c) => c.nextElection).length,
    "  …com data confirmada": snapshot.countries.filter(
      (c) => c.nextElection?.dateStatus === "declared",
    ).length,
    "com site oficial": snapshot.countries.filter((c) => c.officialSites?.length).length,
    "  …líder citado no site oficial": snapshot.countries.filter((c) =>
      c.officialSites?.some((s) => s.confirmed),
    ).length,
    "ficha da CIA com mais de 1 ano": snapshot.countries.filter(
      (c) =>
        c.sourceUpdatedAt &&
        c.sourceUpdatedAt < new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10),
    ).length,
  };
}

const started = Date.now();
console.log(
  "Consultando o diretório da CIA, a Casa Branca, o IFES ElectionGuide e os sites oficiais dos governos (leva alguns minutos)…",
);
const snapshot = await buildAtlasSnapshot();
if (snapshot.countries.length !== 195)
  throw new Error(`Esperados 195 países, recebidos ${snapshot.countries.length}`);

const db = new DatabaseSync(resolve(dir, "atlas.sqlite"));
db.exec(`CREATE TABLE IF NOT EXISTS atlas_snapshots (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  payload TEXT NOT NULL,
  refreshed_at TEXT NOT NULL,
  source_versions TEXT NOT NULL DEFAULT '{}',
  scenario TEXT
)`);
db.prepare(
  `INSERT INTO atlas_snapshots (id, payload, refreshed_at, source_versions, scenario) VALUES (1, ?, ?, ?, 'atualizado')
  ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, refreshed_at = excluded.refreshed_at,
    source_versions = excluded.source_versions, scenario = excluded.scenario`,
).run(
  JSON.stringify(snapshot),
  snapshot.generatedAt,
  JSON.stringify({
    cia_world_leaders: snapshot.sourceDate,
    ifes_electionguide: snapshot.sourceDate,
  }),
);
db.close();
if (process.argv.includes("--json"))
  writeFileSync(resolve(dir, "atlas.refresh.json"), JSON.stringify(snapshot, null, 2));
// --bundle: também regrava src/data/atlas.json, a cópia de reserva que vai junto com o site.
if (process.argv.includes("--bundle"))
  writeFileSync(
    resolve(process.cwd(), "src/data/atlas.json"),
    `${JSON.stringify(snapshot, null, 2)}\n`,
  );

console.table(stats(snapshot));
console.log(
  `Banco local atualizado em ${((Date.now() - started) / 1000).toFixed(0)} s. Recarregue a página.`,
);
