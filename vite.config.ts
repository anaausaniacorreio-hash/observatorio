// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Opções do nitro para o deploy pela Vercel (o nitro detecta a Vercel sozinho no build de lá).
// No Lovable o build continua indo para o Cloudflare e estas opções são ignoradas.
// Os tipos do @lovable.dev/vite-tanstack-config só declaram as opções do Cloudflare, mas ele
// repassa ao nitro tudo o que recebe; por isso o objeto é tipado de forma genérica.
const vercelNitroOptions: Record<string, unknown> = {
  vercel: {
    // A atualização semanal leva cerca de 2 minutos e meio (CIA, ElectionGuide e sites oficiais).
    functions: { maxDuration: 300 },
    // Toda segunda-feira às 06:00 UTC; a Vercel chama a rota com "Authorization: Bearer <CRON_SECRET>".
    config: { crons: [{ path: "/api/public/jobs/refresh-atlas", schedule: "0 6 * * 1" }] },
  },
};

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  nitro: { ...vercelNitroOptions },
});
