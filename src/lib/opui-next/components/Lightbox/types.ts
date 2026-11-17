export type LightboxPhoto = {
  src: string
  srcset?: string
  width: number
  height: number
  /** Says which photo it is too, e.g. "Foto 2 av 4". */
  alt: string
}

export type Props = {
  /** The id of the Drawer. */
  id: string
  /** The name of the viewer and of its row of photos. */
  label: string
  closeLabel: string
  photos: LightboxPhoto[]
  /** The photo it opens at. Default 0. */
  start?: number
  /** Called once it has closed, so the app can stop rendering it. */
  onclose?: () => void
}
