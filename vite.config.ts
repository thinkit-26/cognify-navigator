import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import viteReact from "@vitejs/plugin-react";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

// Writes route-versions.json: one fingerprint per page, made from the source files that page ships
// (its own file, the components and server functions it imports). The site compares it with what the
// visitor loaded, so a deploy only moves people whose page changed.
function routeVersions() {
  return {
    name: "route-versions",
    generateBundle(this: any, _o: unknown, bundle: Record<string, any>) {
      if (this.environment?.name !== "client") return;
      const chunks = Object.values(bundle).filter((c) => c.type === "chunk");
      const byName = new Map(chunks.map((c) => [c.fileName, c]));
      const skip = /\/(routeTree\.gen|router|__root)\.tsx?$/;
      const versions: Record<string, string> = {};
      for (const c of chunks) {
        for (const id of Object.keys(c.modules)) {
          const m = id.match(/\/src\/routes\/(.+)\.tsx(\?|$)/);
          if (!m || m[1] === "__root") continue;
          const route = "/" + m[1].replace(/(^|\/)index$/, "");
          const seen = new Set<string>();
          const todo = [c.fileName];
          while (todo.length) {
            const f = todo.pop()!;
            // the entry chunk holds the router and every page's route definition, so it would tie all pages together
            if (seen.has(f) || !byName.has(f) || byName.get(f).isEntry) continue;
            seen.add(f);
            todo.push(...byName.get(f).imports);
          }
          const files = new Set<string>([`${process.cwd()}/src/routes/${m[1]}.tsx`]);
          for (const f of seen)
            for (const mid of Object.keys(byName.get(f).modules)) {
              const path = mid.replace(/^\0/, "").split("?")[0];
              if (path.includes("/node_modules/") || skip.test(path) || !existsSync(path)) continue;
              files.add(path);
            }
          const h = createHash("sha1");
          for (const f of [...files].sort()) h.update(f.slice(process.cwd().length)).update(readFileSync(f));
          const prev = versions[route] ?? "";
          versions[route || "/"] = createHash("sha1").update(prev).update(h.digest("hex")).digest("hex").slice(0, 12);
        }
      }
      this.emitFile({ type: "asset", fileName: "route-versions.json", source: JSON.stringify(versions) });
    },
  };
}

// Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
// nitro's cloudflare-module preset builds from this — wrangler.jsonc main alone is insufficient.
export default defineConfig(async ({ command, mode }) => {
  const isDevBuild = command === "build" && mode === "development";

  const plugins = [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
      server: { entry: "server" },
    }),
    viteReact(),
    routeVersions(),
  ];

  if (command === "build") {
    const { nitro } = await import("nitro/vite");
    plugins.push(nitro({ defaultPreset: "cloudflare-module" }));
  }

  // Vite already exposes VITE_-prefixed vars via import.meta.env automatically;
  // this mirrors that as static `define` replacements so the same literals are
  // available in code paths (e.g. the Nitro SSR bundle) that read them at build time.
  const define: Record<string, string> = {};
  for (const [key, value] of Object.entries(loadEnv(mode, process.cwd(), "VITE_"))) {
    define[`import.meta.env.${key}`] = JSON.stringify(value);
  }

  return {
    define,
    ...(isDevBuild
      ? {
          environments: { client: { define: { "process.env.NODE_ENV": JSON.stringify("development") } } },
          esbuild: { keepNames: true },
        }
      : {}),
    resolve: {
      alias: { "@": `${process.cwd()}/src` },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    // lucide-react's barrel opens ~1700 icon files at once; Cloudflare's build container hits EMFILE.
    build: { rollupOptions: { maxParallelFileOps: 20 } },
    optimizeDeps: {
      include: ["react", "react-dom", "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime"],
      ignoreOutdatedRequests: true,
    },
    server: {
      host: "::",
      port: 8080,
      watch: { awaitWriteFinish: { stabilityThreshold: 1000, pollInterval: 100 } },
    },
    plugins,
  };
});
