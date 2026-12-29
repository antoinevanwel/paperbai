// The line of text at the bottom of a window that goes away by itself.
import { createSignal, onSettled } from "solid-js"

export function createNotice(ms: number) {
  let [notice, setNotice] = createSignal<string | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  onSettled(() => () => clearTimeout(timer))
  return {
    notice,
    /** Shows `text`, for `duration` ms when it takes longer to read. */
    flash(text: string, duration = ms) {
      setNotice(text)
      clearTimeout(timer)
      timer = setTimeout(() => setNotice(null), duration)
    },
  }
}

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}
