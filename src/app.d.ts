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
      ENVIRONMENT: "production" | "preview" | "development"
      /** Origin other hosts redirect to (production only), e.g. https://fredahead.party */
      CANONICAL_ORIGIN: string
      /** Comma-separated origins allowed for WebAuthn and CSRF; "*-" wildcard for previews. */
      ORIGINS: string
      /** WebAuthn relying party id; empty means the request's hostname. */
      RP_ID: string
    }
  }
}

export {}
