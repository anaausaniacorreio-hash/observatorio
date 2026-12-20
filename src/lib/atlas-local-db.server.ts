// Leitor do banco SQLite local (local-db/atlas.sqlite), usado só em `npm run dev:local`.
// Nunca entra no build de produção: o import fica atrás de import.meta.env.DEV.
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { AtlasSnapshot } from "./atlas-types";

export function readLocalSnapshot(): {
  snapshot: AtlasSnapshot;
  refreshedAt: string;
  live: boolean;
} | null {
  const dbPath = resolve(process.cwd(), "local-db", "atlas.sqlite");
  if (!existsSync(dbPath)) {
    console.warn("Banco local ausente. Rode: npm run db:seed");
    return null;
  }
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const row = db
      .prepare("SELECT payload, refreshed_at FROM atlas_snapshots WHERE id = 1")
      .get() as { payload: string; refreshed_at: string } | undefined;
    if (!row) return null;
    return {
      snapshot: JSON.parse(row.payload) as AtlasSnapshot,
      refreshedAt: row.refreshed_at,
      live: true,
    };
  } finally {
    db.close();
  }
}
