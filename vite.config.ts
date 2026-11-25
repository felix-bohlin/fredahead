import { paraglideVitePlugin } from "@inlang/paraglide-js"
import adapter from "@sveltejs/adapter-cloudflare"
import { sveltekit } from "@sveltejs/kit/vite"
import { defineConfig } from "vite-plus"

export default defineConfig({
  plugins: [
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./src/lib/paraglide",
      // Saved choice first, then the browser language (sv/en), then Swedish.
      strategy: ["cookie", "preferredLanguage", "baseLocale"],
      cookieName: "fh_lang",
    }),
    sveltekit({
      adapter: adapter({
        platformProxy: {
          environment: "dev",
          persist: { path: ".wrangler/state/v3" },
        },
      }),
      csp: {
        mode: "auto",
        directives: {
          "default-src": ["self"],
          "script-src": ["self", "wasm-unsafe-eval"],
          "style-src": ["self", "unsafe-inline"],
          "img-src": ["self", "data:", "blob:"],
          "font-src": ["self"],
          "connect-src": ["self"],
          "worker-src": ["self", "blob:"],
          "object-src": ["none"],
          "base-uri": ["self"],
          "frame-ancestors": ["none"],
          "form-action": ["self"],
        },
      },
    }),
  ],

  build: {
    // OPUI v6 relies on light-dark(). Without this target Vite 8 lowers it, and
    // a .ui-dark / .ui-light class on part of the page (profile theming) stops
    // working.
    cssTarget: ["chrome123", "edge123", "firefox120", "safari17.5"],
  },

  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: [
            "src/lib/*.test.ts",
            "src/lib/domain/**/*.test.ts",
            "src/lib/server/**/*.test.ts",
            "src/lib/client/**/*.test.ts",
            "scripts/**/*.test.ts",
          ],
          environment: "node",
        },
      },
      {
        extends: true,
        test: {
          // Real D1 (Miniflare, in memory) with every migration applied.
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          environment: "node",
          testTimeout: 20_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },

  // Same formatter settings as felix-bohlin/ui, so code ported upstream
  // (Reactions, gap components) needs no reformatting.
  fmt: {
    printWidth: 80,
    semi: false,
    sortPackageJson: false,
    ignorePatterns: [
      ".claude/skills/opui",
      ".svelte-kit",
      ".wrangler",
      "drizzle/meta",
      "pnpm-lock.yaml",
      "src/lib/paraglide",
      "vendor",
    ],
  },

  lint: {
    categories: { correctness: "error" },
    env: { browser: true, builtin: true, node: true },
    ignorePatterns: [".svelte-kit/**", ".wrangler/**", "src/lib/paraglide/**"],
  },
})
