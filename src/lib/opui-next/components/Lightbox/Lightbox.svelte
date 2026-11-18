<!--
  Lightbox: photos full screen, whole, one at a time. A dark block-end Drawer
  as tall as the screen with a Carousel in it. Swipe sideways between the
  photos, and down (or ✕, or Esc) to close. It opens at `start` when it
  mounts and calls `onclose` once its closing animation is over, so an app
  renders it only while someone is looking.

  Upstream-shaped for Open Props UI: the Lightbox block from a full-height
  Drawer and the Carousel with `--_media-fit: contain` (felix-bohlin/ui#459).
  OPUI's Drawer swipe (felix-bohlin/ui#455) closes it from the header; a
  downward swipe on the photo is this script's, since OPUI's swipe only
  starts on the grab handle or the header.
-->
<script lang="ts">
  import { Drawer, DrawerContent, DrawerHeader } from "opui-css/svelte"
  import type { Attachment } from "svelte/attachments"
  import type { Props } from "./types"

  let { id, label, closeLabel, photos, start = 0, onclose }: Props = $props()

  let index = $state(start)
  let dialog: HTMLDialogElement | null = null
  let track = $state<HTMLUListElement>()

  // Past this, or with a flick, a downward swipe closes it.
  const DISTANCE = 120
  const SPEED = 0.5

  const open: Attachment<HTMLUListElement> = (list) => {
    dialog = list.closest("dialog")
    if (!dialog) return
    dialog.showModal()
    // At the photo that was tapped, without scrolling past the others.
    requestAnimationFrame(() => list.scrollTo({ left: start * list.clientWidth, behavior: "instant" }))
    const closed = () => setTimeout(() => onclose?.(), 350)
    dialog.addEventListener("close", closed, { once: true })
    const unswipe = swipe(list)
    return () => {
      dialog?.removeEventListener("close", closed)
      unswipe()
    }
  }

  const onscroll = () => {
    if (track) index = Math.round(track.scrollLeft / Math.max(1, track.clientWidth))
  }

  // A downward swipe on a photo closes it (OPUI's Drawer swipe has the
  // header); sideways stays with the Carousel, whose touch-action lets the
  // browser pan only sideways.
  function swipe(zone: HTMLElement) {
    const down = (event: PointerEvent) => {
      if (event.pointerType === "mouse" || !event.isPrimary || !dialog) return
      if ((event.target as Element).closest("button, a")) return
      const drawer = dialog
      const x0 = event.clientX
      const y0 = event.clientY
      let axis: "x" | "y" | null = null
      let dy = 0
      let speed = 0
      let lastY = y0
      let lastTime = event.timeStamp
      const controller = new AbortController()
      const move = (moved: PointerEvent) => {
        if (moved.pointerId !== event.pointerId) return
        dy = moved.clientY - y0
        if (!axis) {
          if (Math.hypot(moved.clientX - x0, dy) < 8) return
          axis = Math.abs(dy) > Math.abs(moved.clientX - x0) && dy > 0 ? "y" : "x"
          if (axis === "x") return controller.abort()
          drawer.style.transition = "none"
        }
        const elapsed = moved.timeStamp - lastTime
        if (elapsed > 0) speed = 0.8 * ((moved.clientY - lastY) / elapsed) + 0.2 * speed
        lastY = moved.clientY
        lastTime = moved.timeStamp
        drawer.style.translate = `0 ${Math.max(0, dy)}px`
      }
      const up = (released: PointerEvent) => {
        if (released.pointerId !== event.pointerId) return
        controller.abort()
        if (axis !== "y") return
        if (released.timeStamp - lastTime > 100) speed = 0
        // In one go, so it animates from where it was let go.
        drawer.style.transition = ""
        if (released.type === "pointerup" && (dy > DISTANCE || speed > SPEED)) {
          if (typeof drawer.requestClose === "function") drawer.requestClose()
          else drawer.close()
        }
        drawer.style.translate = ""
      }
      const options = { signal: controller.signal }
      addEventListener("pointermove", move, options)
      addEventListener("pointerup", up, options)
      addEventListener("pointercancel", up, options)
    }
    zone.addEventListener("pointerdown", down)
    return () => zone.removeEventListener("pointerdown", down)
  }
</script>

<Drawer {id} side="block-end" class="ui-lightbox" aria-label={label}>
  <DrawerHeader closeButton {closeLabel}>
    <!-- A span, not a <p>: a header's <p> is its description, on a row of its own. -->
    <span class="ui-lightbox-count" aria-hidden="true">{index + 1} / {photos.length}</span>
  </DrawerHeader>
  <DrawerContent>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex: arrow keys scroll it. -->
    <ul class="ui-carousel ui-lightbox-track" aria-label={label} tabindex="0" bind:this={track} {onscroll} {@attach open}>
      {#each photos as photo, i (i)}
        <li>
          <img src={photo.src} srcset={photo.srcset} sizes="100vw" width={photo.width} height={photo.height} alt={photo.alt} />
        </li>
      {/each}
    </ul>
  </DrawerContent>
</Drawer>
