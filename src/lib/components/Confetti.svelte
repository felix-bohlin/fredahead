<!--
  Falling emoji, CSS only (app.css .fh-confetti), still for reduced motion.
  Fixed positions and timings (no randomness: same on server and client).
  `once` lets each piece fall a single time (a burst, not a party).
-->
<script lang="ts">
  let {
    glyphs = ["🎉", "🎂", "🎈", "✨", "🥳", "🎁", "🍰", "💖"],
    once = false,
  }: { glyphs?: string[]; once?: boolean } = $props()

  const pieces = $derived(
    Array.from({ length: 36 }, (_, i) => ({
      glyph: glyphs[i % glyphs.length],
      left: (i * 37) % 100,
      delay: ((i * 7) % 30) / 10,
      duration: 4 + ((i * 3) % 5),
    })),
  )
</script>

<div class={["fh-confetti", { "fh-confetti-once": once }]} aria-hidden="true">
  {#each pieces as piece, i (i)}
    <span style="left: {piece.left}%; animation-delay: {piece.delay}s; animation-duration: {piece.duration}s">{piece.glyph}</span>
  {/each}
</div>
