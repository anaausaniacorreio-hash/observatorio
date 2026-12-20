import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import type { Json } from "@/integrations/supabase/types";

const bodySchema = z.object({ source: z.literal("weekly") }).strict();

export const Route = createFileRoute("/api/public/jobs/refresh-atlas")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "JSON body is required" }, { status: 400 });
        }
        const parsed = bodySchema.safeParse(body);
        if (!parsed.success)
          return Response.json({ error: "Invalid refresh request" }, { status: 400 });

        try {
          const { buildAtlasSnapshot } = await import("@/lib/atlas-refresh.server");
          const snapshot = await buildAtlasSnapshot();
          if (snapshot.countries.length !== 195) {
            throw new Error(
              `Atualização recusada: esperados 195 países, recebidos ${snapshot.countries.length}`,
            );
          }
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { error } = await supabaseAdmin.from("atlas_snapshots").upsert({
            id: 1,
            payload: snapshot as unknown as NonNullable<Json>,
            refreshed_at: snapshot.generatedAt,
            source_versions: {
              cia_world_leaders: snapshot.sourceDate,
              ifes_electionguide: snapshot.sourceDate,
            },
          });
          if (error) throw new Error(`Falha ao salvar a atualização: ${error.message}`);

          return Response.json({
            success: true,
            refreshedAt: snapshot.generatedAt,
            countries: snapshot.countries.length,
            elections: snapshot.countries.filter((country) => country.nextElection).length,
          });
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Erro desconhecido na atualização";
          console.error("Weekly atlas refresh failed:", message);
          return Response.json({ success: false, error: message }, { status: 502 });
        }
      },
    },
  },
});
