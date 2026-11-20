<!--
  Lightbox: photos full screen, whole, one at a time. A dark block-end Drawer
  as tall as the screen with a Carousel in it. Swipe sideways between the
  photos; swipe a photo or the header down (or ✕, or Esc) to close. It opens at `start`
  when it mounts and calls `onclose` once its closing animation is over, so
  an app renders it only while someone is looking.

  Upstream-shaped for Open Props UI: the Lightbox block from a full-height
  Drawer, whose swipe to close also starts on the photos through
  `data-drawer-swipe` (rc.6), and the Carousel with `--_media-fit: contain`.
  Unlike the block, the count is kept in script, so it also shows where
  scroll timelines don't.
-->
<script lang="ts">
  import { Drawer, DrawerContent, DrawerHeader } from "opui-css/svelte"
  import type { Attachment } from "svelte/attachments"
  import type { Props } from "./types"

  let { id, label, closeLabel, photos, start = 0, onclose }: Props = $props()

  let index = $state(start)
  let dialog: HTMLDialogElement | null = null
  let track = $state<HTMLUListElement>()

  const open: Attachment<HTMLUListElement> = (list) => {
    dialog = list.closest("dialog")
    if (!dialog) return
    dialog.showModal()
    // At the photo that was tapped, without scrolling past the others.
    requestAnimationFrame(() => list.scrollTo({ left: start * list.clientWidth, behavior: "instant" }))
    const closed = () => setTimeout(() => onclose?.(), 350)
    dialog.addEventListener("close", closed, { once: true })
    return () => dialog?.removeEventListener("close", closed)
  }

  const onscroll = () => {
    if (track) index = Math.round(track.scrollLeft / Math.max(1, track.clientWidth))
  }
</script>

<Drawer {id} side="block-end" class="ui-lightbox" aria-label={label}>
  <DrawerHeader closeButton {closeLabel}>
    <!-- A span, not a <p>: a header's <p> is its description, on a row of its own. -->
    <span class="ui-lightbox-count" aria-hidden="true">{index + 1} / {photos.length}</span>
  </DrawerHeader>
  <DrawerContent>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex: arrow keys scroll it. -->
    <ul class="ui-carousel ui-lightbox-track" aria-label={label} tabindex="0" data-drawer-swipe="" bind:this={track} {onscroll} {@attach open}>
      {#each photos as photo, i (i)}
        <li>
          <img src={photo.src} srcset={photo.srcset} sizes="100vw" width={photo.width} height={photo.height} alt={photo.alt} />
        </li>
      {/each}
    </ul>
  </DrawerContent>
</Drawer>
