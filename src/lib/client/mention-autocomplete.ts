/**
 * @mention autocomplete for any text field: `{@attach mentionAutocomplete()}`
 * on the `<textarea>` or `<input>` in a Field. Typing "@" and a few letters
 * shows matching members under the field. Arrow keys move, Enter or Tab
 * picks, Escape closes. Without JavaScript you just type the username.
 *
 * OPUI has no Combobox yet (planned upstream, after the birthday), so this is
 * a small listbox popover in the ARIA 1.2 "list autocomplete" pattern: the
 * field keeps focus and points at the active option.
 */
import type { Attachment } from "svelte/attachments"
import { mentionQueryAt, suggestMentions } from "#lib/domain/text.ts"
import { m } from "#lib/paraglide/messages.js"

type Member = { username: string; displayName: string }

let members: Promise<Member[]> | null = null
function loadMembers(): Promise<Member[]> {
  members ??= fetch("/api/members", { headers: { accept: "application/json" } })
    .then((response) =>
      response.ok ? (response.json() as Promise<Member[]>) : [],
    )
    .catch(() => {
      members = null
      return []
    })
  return members
}

let counter = 0

export function mentionAutocomplete(): Attachment<
  HTMLTextAreaElement | HTMLInputElement
> {
  return (field) => {
    const id = `fh-mentions-${++counter}`
    const list = document.createElement("div")
    list.id = id
    list.className = "fh-mention-list"
    list.setAttribute("role", "listbox")
    list.setAttribute("aria-label", m.mention_suggestions())
    list.popover = "manual"
    const status = document.createElement("div")
    status.className = "ui-sr-only"
    status.setAttribute("role", "status")
    // In the field's form: inside any dialog (outside one it would be inert)
    // but outside the field's label (it would join the field's name).
    // (appendChild: the Workers types shadow the DOM's append() here.)
    const host = field.form ?? field.parentElement!
    host.appendChild(list)
    host.appendChild(status)
    field.setAttribute("aria-autocomplete", "list")

    let options: Member[] = []
    let active = 0
    let open = false
    let generation = 0

    const optionId = (i: number) => `${id}-${i}`

    function render() {
      list.replaceChildren(
        ...options.map((member, i) => {
          const option = document.createElement("div")
          option.id = optionId(i)
          option.className = "fh-mention-option"
          option.setAttribute("role", "option")
          option.setAttribute("aria-selected", String(i === active))
          const name = document.createElement("span")
          name.textContent = member.displayName
          const handle = document.createElement("span")
          handle.className = "fh-muted"
          handle.textContent = `@${member.username}`
          option.appendChild(name)
          option.appendChild(document.createTextNode(" "))
          option.appendChild(handle)
          // pointerdown, not click: the field keeps focus (and the caret).
          option.addEventListener("pointerdown", (event) => {
            event.preventDefault()
            choose(member)
          })
          return option
        }),
      )
      field.setAttribute("aria-activedescendant", optionId(active))
    }

    function place() {
      const rect = field.getBoundingClientRect()
      const below = window.innerHeight - rect.bottom
      list.style.left = `${Math.max(8, rect.left)}px`
      list.style.minWidth = `${Math.min(rect.width, 320)}px`
      if (below < list.offsetHeight + 8 && rect.top > below) {
        list.style.top = ""
        list.style.bottom = `${window.innerHeight - rect.top + 4}px`
      } else {
        list.style.bottom = ""
        list.style.top = `${rect.bottom + 4}px`
      }
    }

    function close() {
      generation += 1
      if (!open) return
      open = false
      options = []
      list.hidePopover()
      field.removeAttribute("aria-controls")
      field.removeAttribute("aria-activedescendant")
      status.textContent = ""
    }

    async function update() {
      const query = mentionQueryAt(
        field.value,
        field.selectionStart ?? field.value.length,
      )
      if (!query || document.activeElement !== field) return close()
      const mine = ++generation
      const found = suggestMentions(await loadMembers(), query.query)
      // Something newer happened while the members loaded.
      if (mine !== generation) return
      if (!found.length) return close()
      const wasOpen = open
      options = found
      active = wasOpen ? Math.min(active, found.length - 1) : 0
      render()
      if (!wasOpen) {
        open = true
        list.showPopover()
        field.setAttribute("aria-controls", id)
      }
      place()
      status.textContent = m.mention_suggestions_count({ count: found.length })
    }

    function choose(member: Member) {
      const cursor = field.selectionStart ?? field.value.length
      const query = mentionQueryAt(field.value, cursor)
      close()
      if (!query) return
      field.setRangeText(`@${member.username} `, query.start, cursor, "end")
      // Lets Svelte bindings, auto-fit and character counts catch up.
      field.dispatchEvent(new Event("input", { bubbles: true }))
      status.textContent = m.mention_inserted({ username: member.username })
    }

    function onKeydown(event: Event) {
      if (!(event instanceof KeyboardEvent)) return
      if (!open || event.isComposing) return
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault()
        const step = event.key === "ArrowDown" ? 1 : -1
        active = (active + step + options.length) % options.length
        render()
        // Many screen readers ignore aria-activedescendant on a plain text
        // field: say the highlighted option too.
        const member = options[active]
        status.textContent = m.mention_option({
          name: member.displayName,
          username: member.username,
          n: active + 1,
          count: options.length,
        })
      } else if (event.key === "Enter") {
        event.preventDefault()
        choose(options[active])
      } else if (event.key === "Tab") {
        // Tab moves on, as everywhere else; the list just closes.
        close()
      } else if (event.key === "Escape") {
        // Close the list, not the drawer it's in.
        event.preventDefault()
        event.stopPropagation()
        close()
      }
    }

    function onKeyup(event: Event) {
      if (!(event instanceof KeyboardEvent)) return
      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
        void update()
    }

    const onInput = () => void update()
    // Fetch the members on focus, so the first "@" suggests straight away.
    const onFocus = () => void loadMembers()
    const onBlur = () => close()
    const onScroll = () => open && place()
    field.addEventListener("focus", onFocus, { once: true })
    field.addEventListener("input", onInput)
    field.addEventListener("click", onInput)
    field.addEventListener("keydown", onKeydown)
    field.addEventListener("keyup", onKeyup)
    field.addEventListener("blur", onBlur)
    window.addEventListener("resize", onScroll)
    window.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    })

    return () => {
      close()
      field.removeEventListener("focus", onFocus)
      field.removeEventListener("input", onInput)
      field.removeEventListener("click", onInput)
      field.removeEventListener("keydown", onKeydown)
      field.removeEventListener("keyup", onKeyup)
      field.removeEventListener("blur", onBlur)
      window.removeEventListener("resize", onScroll)
      window.removeEventListener("scroll", onScroll, { capture: true })
      field.removeAttribute("aria-autocomplete")
      list.remove()
      status.remove()
    }
  }
}
