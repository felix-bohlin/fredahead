<!--
  Fredde, Portalen's mascot: a big round head (it's Freda*head*) with spiky
  hair and headphones, waving. Decoration only (hidden from screen readers),
  and only shown in Portalen (app.css hides .fh-mascot elsewhere). A
  placeholder until someone draws a better one.
-->
<script lang="ts">
  // Without `size`, the class sets the width (the header's mascot shrinks on phones).
  let { class: className = "", size }: { class?: string; size?: string } = $props()
</script>

<svg
  class={["fh-mascot", className]}
  style:inline-size={size}
  viewBox="0 0 120 120"
  aria-hidden="true"
  focusable="false"
>
  <g stroke="var(--fh-mascot-ink, #1d2b3a)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
    <!-- Waving arm and the other one -->
    <path d="M92 74 q14 -6 16 -24" fill="none" />
    <circle cx="108" cy="46" r="6" fill="var(--fh-mascot-skin, #ff8a3d)" />
    <path d="M28 78 q-12 6 -14 18" fill="none" />
    <!-- Legs -->
    <path d="M50 100 l-6 14 h-8 M70 100 l6 14 h8" fill="none" />
    <!-- Spiky hair -->
    <path
      d="M30 46 L26 22 L40 34 L44 12 L56 30 L64 8 L72 30 L84 14 L86 36 L98 26 L92 50 Z"
      fill="var(--fh-mascot-hair, #ffd23f)"
    />
    <!-- The head -->
    <circle cx="61" cy="66" r="36" fill="var(--fh-mascot-skin, #ff8a3d)" />
    <!-- Headphones -->
    <path d="M25 62 q0 -40 36 -40 q36 0 36 40" fill="none" stroke-width="5" />
    <rect x="18" y="56" width="12" height="20" rx="5" fill="var(--fh-mascot-gear, #1ba6b8)" />
    <rect x="92" y="56" width="12" height="20" rx="5" fill="var(--fh-mascot-gear, #1ba6b8)" />
    <!-- Eyes: big, one winking -->
    <ellipse cx="50" cy="60" rx="8" ry="10" fill="#fff" />
    <circle cx="52" cy="62" r="4" fill="var(--fh-mascot-ink, #1d2b3a)" stroke="none" />
    <path d="M66 62 q7 -6 14 0" fill="none" />
    <!-- Grin with a tooth -->
    <path d="M44 78 q17 18 34 0 Z" fill="#fff" />
    <path d="M58 79 v6" fill="none" stroke-width="2.5" />
    <!-- Cheeks -->
    <circle cx="40" cy="74" r="4" fill="#ff5a7a" stroke="none" opacity="0.6" />
    <circle cx="84" cy="72" r="4" fill="#ff5a7a" stroke="none" opacity="0.6" />
  </g>
</svg>
