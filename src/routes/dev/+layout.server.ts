import { error } from "@sveltejs/kit"
import { env } from "cloudflare:workers"

/** Developer-only routes (spikes, diagnostics). Never served in production. */
export const load = () => {
  if (env.ENVIRONMENT === "production") error(404)
}
