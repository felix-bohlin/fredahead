import { error } from "@sveltejs/kit"
import { db } from "#lib/server/db/index.ts"
import { birthdayPerson } from "#lib/server/services/birthday.ts"
import type { PageServerLoad } from "./$types"

export const load: PageServerLoad = async () => {
  const bp = await birthdayPerson(db())
  if (!bp) error(404)
  return { name: bp.displayName }
}
