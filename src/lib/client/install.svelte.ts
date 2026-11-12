/**
 * Putting Fredahead on the home screen. Android's browsers offer an install
 * prompt (`beforeinstallprompt`) early, often before any component mounts,
 * so this module catches it as soon as it loads (the root layout imports
 * it). iPhones have no prompt: people add it from Safari's Share menu.
 */
type InstallPrompt = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}

let deferred: InstallPrompt | null = null

export const install = $state({
  /** The browser offered a prompt we can show from a button. */
  canPrompt: false,
  /** Running as the installed app (or added to an iPhone's home screen). */
  installed: false,
  /** An iPhone or iPad (Safari's Share → Add to Home Screen). */
  ios: false,
})

if (typeof window !== "undefined") {
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  install.installed = Boolean(standalone)
  install.ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault()
    deferred = event as InstallPrompt
    install.canPrompt = true
  })
  window.addEventListener("appinstalled", () => {
    install.installed = true
    install.canPrompt = false
    deferred = null
  })
}

export async function promptInstall() {
  if (!deferred) return
  await deferred.prompt()
  const { outcome } = await deferred.userChoice
  if (outcome === "accepted") install.installed = true
  deferred = null
  install.canPrompt = false
}
