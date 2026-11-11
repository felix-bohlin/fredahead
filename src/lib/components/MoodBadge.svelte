<!--
  A mood ("Mitt humör", domain/moods.ts) as its emoji, named for screen
  readers and on hover. With `label`, the name shows too ("😴 trött").
-->
<script lang="ts" module>
  import type { Mood } from "#lib/domain/moods.ts"
  import { m } from "#lib/paraglide/messages.js"

  export const MOOD_NAMES: Record<Mood, () => string> = {
    glad: m.mood_glad,
    kar: m.mood_kar,
    bakis: m.mood_bakis,
    sur: m.mood_sur,
    pirrig: m.mood_pirrig,
    uttrakad: m.mood_uttrakad,
    trott: m.mood_trott,
    busig: m.mood_busig,
    festsugen: m.mood_festsugen,
    ledsen: m.mood_ledsen,
    nordig: m.mood_nordig,
    hungrig: m.mood_hungrig,
  }
</script>

<script lang="ts">
  import { MOODS } from "#lib/domain/moods.ts"

  let { mood, label = false }: { mood: Mood; label?: boolean } = $props()
  const name = $derived(MOOD_NAMES[mood]())
</script>

<span class="fh-mood" title={m.mood_title({ mood: name })}
  ><span aria-hidden="true">{MOODS[mood]}</span>{#if label}<span class="fh-mood-name">{name}</span>{:else}<span class="ui-sr-only"
      >{m.mood_title({ mood: name })}</span
    >{/if}</span
>
