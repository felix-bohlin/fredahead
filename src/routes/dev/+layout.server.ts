import { error } from "@sveltejs/kit"
import { env } from "cloudflare:workers"

/** Developer-only routes (spikes, diagnostics): local development only, never on previews or production. */
export const load = () => {
  if (env.ENVIRONMENT !== "development") error(404)
}
