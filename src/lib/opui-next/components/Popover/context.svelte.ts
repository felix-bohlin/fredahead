import { getContext, setContext } from "svelte"
import type { Context } from "./types"

const key = Symbol()

export const getPopoverContext = () => getContext<Context | undefined>(key)
export const setPopoverContext = (context: Context) => setContext(key, context)
