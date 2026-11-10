// See https://svelte.dev/docs/kit/types#app.d.ts
//
// adapter-cloudflare 8 no longer passes `platform` to SvelteKit. Bindings and
// vars come from `import { env } from "cloudflare:workers"` (backed by
// Wrangler's platform proxy in `vite dev`), typed by Cloudflare.Env below.
declare global {
  namespace App {
    // interface Locals {}
    // interface PageData {}
    // interface PageState {}
    // interface Error {}
  }

  namespace Cloudflare {
    interface Env {
      DB: D1Database
      MEDIA: R2Bucket
      ASSETS: Fetcher
      /** Comma-separated list of origins allowed for WebAuthn and CSRF checks. */
      ORIGINS: string
      /** WebAuthn relying party id, e.g. fredahead.se */
      RP_ID: string
      ENVIRONMENT: "production" | "staging" | "development"
    }
  }
}

export {}
