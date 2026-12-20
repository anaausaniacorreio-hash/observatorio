// Carrega o atlas no seu projeto Supabase (tabela criada por database/migrations/0001_create_atlas_snapshots.sql).
//
//   npm run db:seed:supabase              envia os dados empacotados em src/data/atlas.json
//   npm run db:seed:supabase -- --refresh baixa tudo das fontes agora (≈2,5 min) e envia
//   npm run db:seed:supabase -- --dry-run só confere os dados, sem enviar nada
//
// Lê SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e (opcional) SUPABASE_PUBLISHABLE_KEY do ambiente
// ou do arquivo .env.local, que não vai para o git.
import { createClient } from "@supabase/supabase-js";
import bundled from "@/data/atlas.json";
import type { Database, Json } from "@/integrations/supabase/types";
import type { AtlasSnapshot } from "@/lib/atlas-types";

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");

function apiKeyFetch(key: string): typeof fetch {
  // As chaves novas do Supabase (sb_secret_…, sb_publishable_…) não são tokens Bearer.
  return (input, init) => {
    const headers = new Headers(init?.headers);
    if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
      headers.delete("Authorization");
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
}

function connect(url: string, key: string) {
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: { fetch: apiKeyFetch(key) },
  });
}

let snapshot: AtlasSnapshot;
if (args.has("--refresh")) {
  console.log("Baixando o atlas das fontes (leva cerca de 2 minutos e meio)…");
  const { buildAtlasSnapshot } = await import("@/lib/atlas-refresh.server");
  snapshot = await buildAtlasSnapshot();
} else {
  snapshot = bundled as AtlasSnapshot;
  console.log(`Usando os dados empacotados de ${snapshot.sourceDate}.`);
}

if (snapshot.countries.length !== 195)
  throw new Error(`Envio cancelado: esperados 195 países, recebidos ${snapshot.countries.length}.`);
console.log(
  `Dados conferidos: ${snapshot.countries.length} países, gerados em ${snapshot.generatedAt}.`,
);
if (dryRun) {
  console.log("--dry-run: nada foi enviado.");
  process.exit(0);
}

const url = process.env["SUPABASE_URL"];
const secretKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
if (!url || !secretKey) {
  console.error(
    "Faltam SUPABASE_URL e/ou SUPABASE_SERVICE_ROLE_KEY. Coloque-as no .env.local " +
      "(Supabase → Project Settings → API) e rode de novo.",
  );
  process.exit(1);
}

const admin = connect(url, secretKey);
const { error } = await admin.from("atlas_snapshots").upsert({
  id: 1,
  payload: snapshot as unknown as NonNullable<Json>,
  refreshed_at: snapshot.generatedAt,
  source_versions: {
    cia_world_leaders: snapshot.sourceDate,
    ifes_electionguide: snapshot.sourceDate,
  },
});
if (error) {
  console.error(`O Supabase recusou o envio: ${error.message}`);
  if (/atlas_snapshots/.test(error.message))
    console.error(
      "A tabela existe? Rode antes database/migrations/0001_create_atlas_snapshots.sql.",
    );
  process.exit(1);
}
console.log("Atlas salvo na tabela atlas_snapshots.");

// Confere a leitura pública, do mesmo jeito que o site lê.
const publishableKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
if (publishableKey) {
  const { data, error: readError } = await connect(url, publishableKey)
    .from("atlas_snapshots")
    .select("refreshed_at")
    .eq("id", 1)
    .maybeSingle();
  if (data && !readError) {
    console.log(`Leitura pública conferida (versão de ${data.refreshed_at}).`);
  } else {
    console.error(
      `Gravou, mas a leitura pública falhou: ${readError?.message ?? "linha não encontrada"}. ` +
        "Confira a política de leitura criada pela migration.",
    );
    process.exit(1);
  }
} else {
  console.log("Defina SUPABASE_PUBLISHABLE_KEY para conferir também a leitura pública.");
}
