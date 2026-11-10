export type FileUploadState = "queued" | "uploading" | "done" | "error"

export type FileUploadItem = {
  /** Stable id (the app's; used for keys and `onremove`). */
  id: string
  name: string
  /** Object URL or URL of a preview image. */
  preview?: string
  state: FileUploadState
  /** 0–1 while uploading. */
  progress?: number
  /** Shown under the name, e.g. an error. */
  message?: string
}

export type Props = {
  /** Text of the button that opens the file picker. */
  label: string
  /** Supporting text in the drop zone, e.g. "or drop photos here". */
  description?: string
  accept?: string
  multiple?: boolean
  disabled?: boolean
  name?: string
  items?: FileUploadItem[]
  /** Accessible name of each item's remove button; `{name}` is replaced. */
  removeLabel?: string
  /** Accessible name of each item's progress bar; `{name}` is replaced. */
  progressLabel?: string
  /**
   * Text for the list's polite live region, e.g. "2 photos failed". Rows show
   * their own message; this is what gets announced.
   */
  status?: string
}
