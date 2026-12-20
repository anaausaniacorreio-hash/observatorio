#!/usr/bin/env node
// Banco SQLite local para testar o design sem depender do Lovable Cloud.
// Espelha a tabela public.atlas_snapshots (linha única id = 1, payload em JSON).
// Uso: node scripts/local-db.mjs <comando> [argumento]
//   seed                 recria o banco a partir de src/data/atlas.json
//   scenario <nome>      aplica um cenário de teste visual (veja SCENARIOS)
//   export [arquivo]     grava o payload atual num JSON para editar à mão
//   import [arquivo]     carrega um JSON editado de volta no banco
//   status               mostra o que está no banco
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dbPath = resolve(root, "local-db", "atlas.sqlite");
const bundledPath = resolve(root, "src", "data", "atlas.json");
const defaultExport = resolve(root, "local-db", "atlas.export.json");

function open() {
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`CREATE TABLE IF NOT EXISTS atlas_snapshots (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    payload TEXT NOT NULL,
    refreshed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    source_versions TEXT NOT NULL DEFAULT '{}',
    scenario TEXT
  )`);
  return db;
}

function write(db, snapshot, scenario) {
  if (!Array.isArray(snapshot?.countries))
    throw new Error("JSON inválido: falta o array 'countries'.");
  db.prepare(
    `INSERT INTO atlas_snapshots (id, payload, refreshed_at, source_versions, scenario)
    VALUES (1, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, refreshed_at = excluded.refreshed_at,
      source_versions = excluded.source_versions, scenario = excluded.scenario`,
  ).run(
    JSON.stringify(snapshot),
    new Date().toISOString(),
    JSON.stringify({
      cia_world_leaders: snapshot.sourceDate ?? null,
      ifes_electionguide: snapshot.sourceDate ?? null,
    }),
    scenario,
  );
}

function read(db) {
  const row = db
    .prepare("SELECT payload, refreshed_at, scenario FROM atlas_snapshots WHERE id = 1")
    .get();
  return row
    ? { snapshot: JSON.parse(row.payload), refreshedAt: row.refreshed_at, scenario: row.scenario }
    : null;
}

const bundled = () => JSON.parse(readFileSync(bundledPath, "utf8"));
const byIso = (snapshot, iso3) => snapshot.countries.find((c) => c.iso3 === iso3);
const isoDate = (daysFromNow) =>
  new Date(Date.now() + daysFromNow * 86_400_000).toISOString().slice(0, 10);

const SCENARIOS = {
  // Casos-limite de layout: nomes longos, muitos partidos, sem foto, governo coletivo.
  extremos(snapshot) {
    const bra = byIso(snapshot, "BRA");
    if (bra?.headsOfState[0]) {
      bra.headsOfState[0].name =
        "Maria Aparecida dos Santos Albuquerque de Oliveira Cavalcanti Neto";
      bra.headsOfState[0].parties = [
        "Partido Muito Comprido da Social-Democracia Renovada",
        "Movimento Independente",
        "Aliança Verde",
        "Frente Ampla",
      ];
      bra.headsOfState[0].image = null;
    }
    const che = byIso(snapshot, "CHE");
    if (che) {
      che.collective = true;
      che.headsOfState = Array.from({ length: 7 }, (_, i) => ({
        id: `QTEST${i}`,
        name: `Conselheira Federal ${i + 1}`,
        since: "2024-01-01",
        image: null,
        sourceUrl: "https://www.cia.gov/resources/world-leaders/foreign-governments/switzerland",
        title: "Federal Councillor",
        parties: [`Partido ${i + 1}`],
        partyIds: [],
      }));
    }
    const usa = byIso(snapshot, "USA");
    if (usa)
      usa.headsOfState.forEach((leader) => {
        leader.image = "https://example.invalid/foto-quebrada.jpg";
      });
    return snapshot;
  },
  // Nenhum líder e nenhuma eleição: testa estados vazios.
  vazio(snapshot) {
    for (const country of snapshot.countries) {
      country.headsOfState = [];
      country.headsOfGovernment = [];
      country.sameLeader = false;
      country.collective = false;
      country.nextElection = null;
    }
    return snapshot;
  },
  // Agenda eleitoral cheia, com datas próximas e incertas.
  eleicoes(snapshot) {
    snapshot.countries.forEach((country, i) => {
      if (i % 3 !== 0) return;
      country.nextElection = {
        id: `test-${country.iso3}`,
        date: isoDate(1 + i),
        kind: i % 2 ? "Eleição presidencial" : "Eleição legislativa",
        kindOriginal: i % 2 ? "presidential" : "legislative",
        url: "https://www.electionguide.org/elections/type/upcoming/",
        verifiedAt: null,
        dateStatus: i % 4 ? "declared" : "tentative",
        races: ["Presidente", "Senado", "Câmara"],
      };
    });
    return snapshot;
  },
};

const [command = "status", arg] = process.argv.slice(2);
const db = open();
try {
  switch (command) {
    case "seed": {
      write(db, bundled(), null);
      console.log(
        `Banco criado em ${dbPath} com ${bundled().countries.length} países (de src/data/atlas.json).`,
      );
      break;
    }
    case "scenario": {
      const apply = SCENARIOS[arg];
      if (!apply)
        throw new Error(`Cenário desconhecido. Opções: ${Object.keys(SCENARIOS).join(", ")}`);
      write(db, apply(bundled()), arg);
      console.log(`Cenário "${arg}" aplicado. Recarregue a página.`);
      break;
    }
    case "export": {
      const current = read(db);
      if (!current) throw new Error("Banco vazio. Rode primeiro: npm run db:seed");
      const target = resolve(arg ?? defaultExport);
      writeFileSync(target, JSON.stringify(current.snapshot, null, 2));
      console.log(`Payload exportado para ${target}. Edite e rode: npm run db:import`);
      break;
    }
    case "import": {
      const source = resolve(arg ?? defaultExport);
      if (!existsSync(source)) throw new Error(`Arquivo não encontrado: ${source}`);
      write(db, JSON.parse(readFileSync(source, "utf8")), "importado");
      console.log(`Importado de ${source}. Recarregue a página.`);
      break;
    }
    case "status": {
      const current = read(db);
      if (!current) {
        console.log("Banco vazio. Rode: npm run db:seed");
        break;
      }
      const { snapshot } = current;
      console.log(`Arquivo: ${dbPath}`);
      console.log(
        `Gravado em: ${current.refreshedAt}  |  cenário: ${current.scenario ?? "original"}`,
      );
      console.log(
        `Países: ${snapshot.countries.length}  |  com eleição: ${snapshot.countries.filter((c) => c.nextElection).length}`,
      );
      break;
    }
    default:
      throw new Error(
        `Comando desconhecido: ${command}. Use seed, scenario, export, import ou status.`,
      );
  }
} catch (error) {
  console.error(`Erro: ${error.message}`);
  process.exitCode = 1;
} finally {
  db.close();
}
