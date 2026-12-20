import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { AtlasSnapshot } from "./atlas-types";

export const getAtlasSnapshot = createServerFn({ method: "GET" }).handler(async () => {
  // `npm run dev:local` lê o banco SQLite local em vez do Lovable Cloud.
  if (import.meta.env.DEV && import.meta.env.MODE === "localdb") {
    const { readLocalSnapshot } = await import("./atlas-local-db.server");
    return readLocalSnapshot();
  }

  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return null;

  try {
    const client = createClient<Database>(url, key, {
      auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
          headers.set("apikey", key);
          return fetch(input, { ...init, headers });
        },
      },
    });
    const { data, error } = await client.from("atlas_snapshots").select("payload, refreshed_at").eq("id", 1).maybeSingle();
    if (error || !data) {
      if (error) console.error("Atlas snapshot read failed:", error.message);
      return null;
    }
    return { snapshot: data.payload as unknown as AtlasSnapshot, refreshedAt: data.refreshed_at, live: true };
  } catch (error) {
    console.error("Atlas snapshot unavailable:", error instanceof Error ? error.message : "unknown error");
    return null;
  }
});
