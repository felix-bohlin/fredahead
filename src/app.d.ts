// See https://svelte.dev/docs/kit/types#app.d.ts
//
// adapter-cloudflare 8 no longer passes `platform` to SvelteKit. Bindings and
// vars come from `import { env } from "cloudflare:workers"` (backed by
// Wrangler's platform proxy in `vite dev`), typed by Cloudflare.Env below.
declare global {
  namespace App {
    interface Locals {
      /** The logged-in, active member, or null. Set in hooks.server.ts. */
      user: import("#lib/server/auth/session.ts").SessionUser | null
      sessionId: string | null
    }
    // interface PageData {}
    // interface PageState {}
    // interface Error {}
  }

  namespace Cloudflare {
    interface Env {
      DB: D1Database
      MEDIA: R2Bucket
      /**
       * The old media bucket (North America) while its objects move to MEDIA
       * (Western Europe). Production only; reads fall back to it.
       */
      MEDIA_OLD?: R2Bucket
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
