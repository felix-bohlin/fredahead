<!--
  Confetti the first time you see your own level-up in the feed, with a
  "Du nådde nivå 3" toast. Remembered per device (the highest level
  celebrated); only for level-ups from the last week.
-->
<script lang="ts">
  import { toast } from "opui-css/svelte"
  import { onDestroy } from "svelte"
  import Confetti from "#lib/components/Confetti.svelte"
  import { POINTS_CONFIG } from "#lib/config/points.ts"
  import { DAY } from "#lib/domain/time.ts"
  import { m } from "#lib/paraglide/messages.js"
  import { getLocale } from "#lib/paraglide/runtime.js"

  let { levelUps, me }: { levelUps: { actor: { username: string }; level: number; createdAt: number }[]; me: string } = $props()

  const KEY = "fh-level-party"
  let party = $state(false)
  // Also in memory, for browsers without storage (the feed refreshes).
  let celebrated = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  onDestroy(() => clearTimeout(timer))

  $effect(() => {
    const mine = levelUps.find((one) => one.actor.username === me && Date.now() - one.createdAt < 7 * DAY)
    if (!mine || mine.level <= celebrated) return
    celebrated = mine.level
    let seen = 0
    try {
      seen = Number(localStorage.getItem(KEY)) || 0
      if (mine.level <= seen) return
      localStorage.setItem(KEY, String(mine.level))
    } catch {
      // No storage: celebrate anyway.
    }
    const level = POINTS_CONFIG.levels[mine.level - 1]
    toast.success(m.level_party({ level: mine.level, title: level ? level[getLocale()] : "" }))
    party = true
    timer = setTimeout(() => (party = false), 9_000)
  })
</script>

{#if party}<Confetti once glyphs={["🎉", "⭐", "🏆", "✨", "🥳", "🎊"]} />{/if}
