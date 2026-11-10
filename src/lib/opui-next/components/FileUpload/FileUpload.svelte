<!--
  File upload: a drop zone with a real <input type="file"> (so the picker,
  keyboard and screen readers work as usual) and a list of picked files with
  previews, progress and errors. It doesn't upload anything itself: the app
  gets the files through `onselect` and passes their state back as `items`.

  Upstream-shaped for Open Props UI (see felix-bohlin/ui#441).
-->
<script lang="ts">
  import type { Props } from "./types.svelte"

  let {
    label,
    description,
    accept,
    multiple = false,
    disabled = false,
    name,
    items = [],
    removeLabel = "Remove {name}",
    progressLabel = "Uploading {name}",
    status = "",
    onselect,
    onremove,
    class: className,
    ...rest
  }: Props = $props()

  let dragging = $state(false)

  function accepted(file: File) {
    if (!accept) return true
    return accept.split(",").some((rule) => {
      const pattern = rule.trim().toLowerCase()
      if (pattern.startsWith(".")) return file.name.toLowerCase().endsWith(pattern)
      if (pattern.endsWith("/*")) return file.type.startsWith(pattern.slice(0, -1))
      return file.type === pattern
    })
  }

  function pick(list: FileList | null | undefined) {
    const files = [...(list ?? [])].filter(accepted)
    if (files.length) onselect?.(multiple ? files : files.slice(0, 1))
  }

  function onchange(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    pick(input.files)
    // Picking the same file again should fire again.
    input.value = ""
  }

  function ondragover(event: DragEvent) {
    if (disabled || !event.dataTransfer?.types.includes("Files")) return
    event.preventDefault()
    event.dataTransfer.dropEffect = "copy"
    dragging = true
  }

  function ondrop(event: DragEvent) {
    if (disabled) return
    event.preventDefault()
    dragging = false
    pick(event.dataTransfer?.files)
  }
</script>

<div class={["ui-file-upload", className]} {...rest}>
  <label
    class={["ui-file-upload-zone", { "ui-dragging": dragging }]}
    {ondragover}
    ondragleave={() => (dragging = false)}
    {ondrop}
  >
    <input class="ui-sr-only" type="file" {accept} {multiple} {disabled} {name} {onchange} />
    <span class="ui-button ui-outlined">{label}</span>
    {#if description}
      <span class="ui-file-upload-description">{description}</span>
    {/if}
  </label>

  {#if items.length}
    <ul class="ui-file-upload-list">
      {#each items as item (item.id)}
        <li class="ui-file-upload-item" data-state={item.state}>
          {#if item.preview}
            <img src={item.preview} alt="" />
          {:else if item.state !== "error"}
            <span class="ui-skeleton ui-file-upload-placeholder" aria-hidden="true"></span>
          {/if}
          <span class="ui-file-upload-name">{item.name}</span>
          {#if item.state === "uploading" || item.state === "queued"}
            <!-- OPUI Progress markup; queued items are indeterminate. -->
            <div class="ui-progress">
              {#key item.state}
                <progress
                  max="1"
                  value={item.state === "uploading" ? (item.progress ?? 0) : undefined}
                  aria-label={progressLabel.replace("{name}", item.name)}
                ></progress>
              {/key}
            </div>
          {/if}
          {#if item.message}
            <span class="ui-file-upload-message">{item.message}</span>
          {/if}
          {#if onremove}
            <button
              type="button"
              class="ui-button ui-transparent ui-x-small ui-file-upload-remove"
              aria-label={removeLabel.replace("{name}", item.name)}
              onclick={() => onremove(item.id)}
            >
              <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
                <path fill="currentColor" d="M6.4 19 5 17.6l5.6-5.6L5 6.4 6.4 5l5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6Z" />
              </svg>
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  <!-- One polite region for the whole list (e.g. "2 files failed"), always
       present so changes are announced. -->
  <span class="ui-sr-only" role="status">{status}</span>
</div>
